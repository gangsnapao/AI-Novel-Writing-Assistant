import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiResponse } from "@ai-novel/shared/types/api";
import type {
  CreativeHubIncomingAssetSummary,
  CreativeHubResourceBinding,
  CreativeHubThread,
} from "@ai-novel/shared/types/creativeHub";
import type { CreativeHubApplyRecord } from "@ai-novel/shared/types/creativeHubAssets";
import type { LangChainMessage } from "@assistant-ui/react-langgraph";
import { useSearchParams } from "react-router-dom";
import {
  applyCreativeHubDraftAsset,
  createCreativeHubThread,
  deleteCreativeHubThread,
  getCreativeHubApplyRecords,
  getCreativeHubThreadAssets,
  getCreativeHubThreadHistory,
  getCreativeHubThreadState,
  listCreativeHubThreads,
  refineCreativeHubDraftAsset,
  resolveCreativeHubInterrupt,
  updateCreativeHubThread,
} from "@/api/creativeHub";
import { getNovelList } from "@/api/novel";
import { queryKeys } from "@/api/queryKeys";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { useLLMStore } from "@/store/llmStore";
import { hasCreativeHubBindings } from "@/lib/creativeHubLinks";
import CreativeHubConversation from "./components/CreativeHubConversation";
import CreativeHubSidebar from "./components/CreativeHubSidebar";
import CreativeHubThreadList from "./components/CreativeHubThreadList";
import { useCreativeHubRuntime } from "./hooks/useCreativeHubRuntime";

const RUNTIME_DETAILS_COLLAPSED_STORAGE_KEY = "creative-hub.runtime-details-collapsed";
const DEFAULT_THREAD_TITLE = "\u65b0\u5bf9\u8bdd";
const pendingAutoCreateThreadKeys = new Set<string>();

const ASSET_TYPE_LABELS: Record<string, string> = {
  world_package: "世界观包",
  character_package: "角色包",
  chapter_package: "章节包",
};

const ASSET_STATUS_LABELS: Record<string, string> = {
  incoming: "待整理",
  ready_for_refinement: "待规范化",
  refining: "整理中",
  refined: "已整理",
  approved_for_apply: "待应用",
  applied: "已应用",
  rejected: "已拒绝",
};

const APPLY_TARGET_LABELS: Record<string, string> = {
  world: "世界观",
  character: "角色",
  chapter: "章节",
  novel: "小说",
};

function summarizeAssetPreview(normalizedPayload: Record<string, unknown> | null | undefined): string | null {
  if (!normalizedPayload) {
    return null;
  }

  const refinedText = normalizedPayload.refinedText;
  if (typeof refinedText === "string" && refinedText.trim()) {
    return refinedText.trim();
  }

  try {
    return JSON.stringify(normalizedPayload, null, 2);
  } catch {
    return String(normalizedPayload);
  }
}

function buildBindingsFromSearch(searchParams: URLSearchParams): CreativeHubResourceBinding {
  const knowledgeIds = searchParams.getAll("knowledgeDocumentId").map((item) => item.trim()).filter(Boolean);
  return {
    novelId: searchParams.get("novelId")?.trim() || null,
    chapterId: searchParams.get("chapterId")?.trim() || null,
    worldId: searchParams.get("worldId")?.trim() || null,
    taskId: searchParams.get("taskId")?.trim() || null,
    bookAnalysisId: searchParams.get("bookAnalysisId")?.trim() || null,
    formulaId: searchParams.get("formulaId")?.trim() || null,
    styleProfileId: searchParams.get("styleProfileId")?.trim() || null,
    baseCharacterId: searchParams.get("baseCharacterId")?.trim() || null,
    knowledgeDocumentIds: knowledgeIds,
  };
}

function applyBindingsToSearchParams(searchParams: URLSearchParams, bindings: CreativeHubResourceBinding) {
  const next = new URLSearchParams(searchParams);
  const singleValueKeys = [
    "novelId",
    "chapterId",
    "worldId",
    "taskId",
    "bookAnalysisId",
    "formulaId",
    "styleProfileId",
    "baseCharacterId",
  ] as const;

  for (const key of singleValueKeys) {
    const value = bindings[key];
    if (typeof value === "string" && value.trim()) {
      next.set(key, value); 
    } else {
      next.delete(key);
    }
  }

  next.delete("knowledgeDocumentId");
  for (const knowledgeId of bindings.knowledgeDocumentIds ?? []) {
    if (knowledgeId.trim()) {
      next.append("knowledgeDocumentId", knowledgeId);
    }
  }

  return next;
}

function sameBindings(a: CreativeHubResourceBinding, b: CreativeHubResourceBinding): boolean {
  const normalizeList = (value?: string[]) => (value ?? []).filter(Boolean).slice().sort();
  return (a.novelId ?? null) === (b.novelId ?? null)
    && (a.chapterId ?? null) === (b.chapterId ?? null)
    && (a.worldId ?? null) === (b.worldId ?? null)
    && (a.taskId ?? null) === (b.taskId ?? null)
    && (a.bookAnalysisId ?? null) === (b.bookAnalysisId ?? null)
    && (a.formulaId ?? null) === (b.formulaId ?? null)
    && (a.styleProfileId ?? null) === (b.styleProfileId ?? null)
    && (a.baseCharacterId ?? null) === (b.baseCharacterId ?? null)
    && JSON.stringify(normalizeList(a.knowledgeDocumentIds)) === JSON.stringify(normalizeList(b.knowledgeDocumentIds));
}

function buildAutoCreateThreadKey(bindings: CreativeHubResourceBinding, shouldCreateBoundThread: boolean): string {
  if (!shouldCreateBoundThread) {
    return "blank";
  }
  return `bound:${JSON.stringify({
    novelId: bindings.novelId ?? null,
    chapterId: bindings.chapterId ?? null,
    worldId: bindings.worldId ?? null,
    taskId: bindings.taskId ?? null,
    bookAnalysisId: bindings.bookAnalysisId ?? null,
    formulaId: bindings.formulaId ?? null,
    styleProfileId: bindings.styleProfileId ?? null,
    baseCharacterId: bindings.baseCharacterId ?? null,
    knowledgeDocumentIds: (bindings.knowledgeDocumentIds ?? []).filter(Boolean).slice().sort(),
  })}`;
}

export default function CreativeHubPage() {
  const llm = useLLMStore();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeThreadId, setActiveThreadId] = useState(searchParams.get("threadId")?.trim() ?? "");
  const [approvalNote, setApprovalNote] = useState("");
  const [defaultRuntimeDetailsCollapsed, setDefaultRuntimeDetailsCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") {
      return true;
    }
    return window.localStorage.getItem(RUNTIME_DETAILS_COLLAPSED_STORAGE_KEY) !== "expanded";
  });

  const initialBindings = useMemo(
    () => buildBindingsFromSearch(searchParams),
    [searchParams],
  );
  const shouldCreateBoundThread = useMemo(
    () => !searchParams.get("threadId") && hasCreativeHubBindings(initialBindings),
    [initialBindings, searchParams],
  );
  const autoCreateThreadKey = useMemo(
    () => buildAutoCreateThreadKey(initialBindings, shouldCreateBoundThread),
    [initialBindings, shouldCreateBoundThread],
  );

  const threadsQuery = useQuery({
    queryKey: queryKeys.creativeHub.threads,
    queryFn: listCreativeHubThreads,
    staleTime: 30_000,
  });
  const threads = threadsQuery.data?.data ?? [];
  const novelsQuery = useQuery({
    queryKey: queryKeys.novels.list(1, 100),
    queryFn: () => getNovelList({ page: 1, limit: 100 }),
    staleTime: 60_000,
  });
  const novels = (novelsQuery.data?.data?.items ?? []).map((item) => ({
    id: item.id,
    title: item.title,
  }));

  const createThreadMutation = useMutation({
    mutationFn: createCreativeHubThread,
    onSuccess: async (response, variables) => {
      const threadId = response.data?.id;
      queryClient.setQueryData<ApiResponse<CreativeHubThread[]>>(queryKeys.creativeHub.threads, (previous) => {
        const createdThread = response.data;
        if (!createdThread) {
          return previous;
        }
        const existingThreads = previous?.data ?? [];
        if (existingThreads.some((thread) => thread.id === createdThread.id)) {
          return previous;
        }
        return previous
          ? { ...previous, data: [createdThread, ...existingThreads] }
          : {
            success: true,
            data: [createdThread],
            message: "Creative Hub thread list updated.",
          };
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
      if (threadId) {
        setActiveThreadId(threadId);
        setSearchParams((prev) => {
          const next = applyBindingsToSearchParams(prev, variables?.resourceBindings ?? {});
          next.set("threadId", threadId);
          return next;
        }, { replace: true });
      }
    },
  });

  const autoCreateThread = useCallback(() => {
    if (!threadsQuery.isSuccess) {
      return;
    }
    if (pendingAutoCreateThreadKeys.has(autoCreateThreadKey)) {
      return;
    }
    pendingAutoCreateThreadKeys.add(autoCreateThreadKey);
    createThreadMutation.mutate({
      title: DEFAULT_THREAD_TITLE,
      resourceBindings: shouldCreateBoundThread ? initialBindings : {},
    }, {
      onSettled: () => {
        pendingAutoCreateThreadKeys.delete(autoCreateThreadKey);
      },
    });
  }, [
    autoCreateThreadKey,
    createThreadMutation,
    initialBindings,
    shouldCreateBoundThread,
    threadsQuery.isSuccess,
  ]);

  useEffect(() => {
    if (activeThreadId) return;
    if (!threadsQuery.isSuccess) return;
    if (threads.length > 0) {
      const matchedThread = shouldCreateBoundThread
        ? threads.find((thread) => sameBindings(thread.resourceBindings, initialBindings))
        : null;
      const nextThread = matchedThread ?? threads[0];
      setActiveThreadId(nextThread.id);
      setSearchParams((prev) => {
        const next = applyBindingsToSearchParams(prev, nextThread.resourceBindings);
        next.set("threadId", nextThread.id);
        return next;
      }, { replace: true });
    }
  }, [activeThreadId, initialBindings, setSearchParams, shouldCreateBoundThread, threads, threadsQuery.isSuccess]);

  useEffect(() => {
    if (activeThreadId) return;
    if (!threadsQuery.isSuccess) return;
    if (threads.length > 0) return;
    autoCreateThread();
  }, [activeThreadId, autoCreateThread, threads, threadsQuery.isSuccess]);

  const stateQuery = useQuery({
    queryKey: queryKeys.creativeHub.state(activeThreadId || "none"),
    queryFn: () => getCreativeHubThreadState(activeThreadId),
    enabled: Boolean(activeThreadId),
  });

  const historyQuery = useQuery({
    queryKey: queryKeys.creativeHub.history(activeThreadId || "none"),
    queryFn: () => getCreativeHubThreadHistory(activeThreadId),
    enabled: Boolean(activeThreadId),
  });

  const assetsQuery = useQuery({
    queryKey: queryKeys.creativeHub.assets(activeThreadId || "none"),
    queryFn: () => getCreativeHubThreadAssets(activeThreadId),
    enabled: Boolean(activeThreadId),
  });

  const applyRecordsQuery = useQuery({
    queryKey: queryKeys.creativeHub.applyRecords(activeThreadId || "none"),
    queryFn: () => getCreativeHubApplyRecords(activeThreadId),
    enabled: Boolean(activeThreadId),
  });

  const refineAssetMutation = useMutation({
    mutationFn: async (assetId: string) => {
      if (!activeThreadId) {
        throw new Error("当前没有可用的 Creative Hub 线程。");
      }
      return refineCreativeHubDraftAsset(activeThreadId, assetId, {
        provider: llm.provider,
        model: llm.model,
        temperature: llm.temperature,
        maxTokens: llm.maxTokens,
      });
    },
    onSuccess: async () => {
      toast.success("资产已完成 AI 整理。");
      if (activeThreadId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.assets(activeThreadId) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.state(activeThreadId) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.history(activeThreadId) });
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
    },
  });

  const applyAssetMutation = useMutation({
    mutationFn: async (assetId: string) => {
      if (!activeThreadId) {
        throw new Error("当前没有可用的 Creative Hub 线程。");
      }
      const asset = (assetsQuery.data?.data ?? []).find((item) => item.id === assetId);
      return applyCreativeHubDraftAsset(activeThreadId, assetId, {
        targetNovelId: asset?.targetNovelId ?? currentBindings.novelId ?? null,
        targetWorldId: asset?.targetWorldId ?? currentBindings.worldId ?? null,
        targetChapterId: asset?.targetChapterId ?? currentBindings.chapterId ?? null,
      });
    },
    onSuccess: async () => {
      toast.success("资产已正式写入小说资产。");
      if (activeThreadId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.assets(activeThreadId) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.applyRecords(activeThreadId) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.state(activeThreadId) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.history(activeThreadId) });
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
      await queryClient.invalidateQueries({ queryKey: queryKeys.novels.all });
    },
  });

  const rawThreadBindings = stateQuery.data?.data?.thread.resourceBindings ?? initialBindings;
  const currentThread = stateQuery.data?.data?.thread ?? threads.find((item) => item.id === activeThreadId);
  const productionStatus = stateQuery.data?.data?.metadata?.productionStatus ?? null;
  const novelSetup = stateQuery.data?.data?.metadata?.novelSetup ?? null;
  const persistedLatestTurnSummary = stateQuery.data?.data?.metadata?.latestTurnSummary ?? null;
  const currentBindings = useMemo<CreativeHubResourceBinding>(() => ({
    ...rawThreadBindings,
    worldId: rawThreadBindings.worldId ?? productionStatus?.worldId ?? null,
  }), [productionStatus?.worldId, rawThreadBindings]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    window.localStorage.setItem(
      RUNTIME_DETAILS_COLLAPSED_STORAGE_KEY,
      defaultRuntimeDetailsCollapsed ? "collapsed" : "expanded",
    );
  }, [defaultRuntimeDetailsCollapsed]);

  const loadThread = useCallback(async (threadId: string) => {
    const response = await getCreativeHubThreadState(threadId);
    const state = response.data;
    return {
      messages: (state?.messages ?? []) as unknown as LangChainMessage[],
      interrupts: state?.interrupts ?? [],
      checkpointId: state?.currentCheckpointId ?? null,
      latestTurnSummary: state?.metadata?.latestTurnSummary ?? null,
    };
  }, []);

  const resolveCheckpointId = useCallback(async (threadId: string, parentMessages: unknown[]) => {
    const response = await getCreativeHubThreadHistory(threadId);
    const history = response.data ?? [];
    const target = JSON.stringify(parentMessages);
    const matched = history.find((item) => JSON.stringify(item.messages) === target);
    return matched?.checkpointId ?? null;
  }, []);

  const runtimeState = useCreativeHubRuntime({
    threadId: activeThreadId,
    resourceBindings: currentBindings,
    runSettings: {
      provider: llm.provider,
      model: llm.model,
      temperature: llm.temperature,
      maxTokens: llm.maxTokens,
    },
    loadThread,
    getCheckpointId: resolveCheckpointId,
    onRefreshState: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
      void queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.state(activeThreadId || "none") });
      void queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.history(activeThreadId || "none") });
      void queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.assets(activeThreadId || "none") });
      void queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.applyRecords(activeThreadId || "none") });
    },
    diagnostics: stateQuery.data?.data?.diagnostics,
    defaultRuntimeDetailsCollapsed,
  });

  const latestTurnSummary = runtimeState.latestTurnSummary === undefined
    ? persistedLatestTurnSummary
    : runtimeState.latestTurnSummary;
  const currentCheckpointId = runtimeState.checkpointId ?? stateQuery.data?.data?.currentCheckpointId ?? null;

  const archiveThread = async (threadId: string, archived: boolean) => {
    await updateCreativeHubThread(threadId, { archived });
    await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
  };

  const handleBindingsChange = useCallback(async (patch: Partial<CreativeHubResourceBinding>) => {
    if (!activeThreadId) {
      return;
    }
    const nextBindings: CreativeHubResourceBinding = {
      ...currentBindings,
      ...patch,
    };
    if (patch.novelId !== undefined && !patch.novelId) {
      nextBindings.chapterId = null;
    }
    await updateCreativeHubThread(activeThreadId, { resourceBindings: nextBindings });
    setSearchParams((prev) => {
      const next = applyBindingsToSearchParams(prev, nextBindings);
      next.set("threadId", activeThreadId);
      return next;
    }, { replace: true });
    await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
    await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.state(activeThreadId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.history(activeThreadId) });
  }, [activeThreadId, currentBindings, queryClient, setSearchParams]);

  const removeThread = async (threadId: string) => {
    await deleteCreativeHubThread(threadId);
    if (activeThreadId === threadId) {
      setActiveThreadId("");
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
  };

  const handleResolveInterrupt = async (action: "approve" | "reject") => {
    const interrupt = runtimeState.interrupt;
    if (!activeThreadId || !interrupt?.id) return;
    await resolveCreativeHubInterrupt(activeThreadId, interrupt.id, {
      action,
      note: approvalNote.trim() || undefined,
    });
    setApprovalNote("");
    runtimeState.setInterrupt(undefined);
    await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.state(activeThreadId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.history(activeThreadId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
  };

  const handleQuickAction = useCallback(async (prompt: string) => {
    if (runtimeState.isRunning) {
      return;
    }
    await runtimeState.sendPrompt(prompt);
  }, [runtimeState]);

  const handleCreateNovelQuickAction = useCallback(async (title: string) => {
    const normalized = title.trim();
    if (!normalized) {
      return;
    }
    await runtimeState.sendPrompt(`创建一本小说《${normalized}》。`);
  }, [runtimeState]);

  useEffect(() => {
    if (!activeThreadId || !productionStatus?.worldId || rawThreadBindings.worldId === productionStatus.worldId) {
      return;
    }
    void updateCreativeHubThread(activeThreadId, {
      resourceBindings: {
        ...rawThreadBindings,
        worldId: productionStatus.worldId,
      },
    }).then(async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
      await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.state(activeThreadId) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.history(activeThreadId) });
    });
  }, [activeThreadId, productionStatus?.worldId, queryClient, rawThreadBindings]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">创作中枢</Badge>
        {currentThread ? <Badge variant="outline">{currentThread.title}</Badge> : null}
        {currentBindings.novelId ? <Badge variant="outline">小说 {currentBindings.novelId}</Badge> : null}
        {currentBindings.worldId ? <Badge variant="outline">世界观 {currentBindings.worldId}</Badge> : null}
        {currentBindings.taskId ? <Badge variant="outline">任务 {currentBindings.taskId}</Badge> : null}
        {currentBindings.bookAnalysisId ? <Badge variant="outline">拆书 {currentBindings.bookAnalysisId}</Badge> : null}
        {currentBindings.formulaId ? <Badge variant="outline">公式 {currentBindings.formulaId}</Badge> : null}
        {currentBindings.baseCharacterId ? <Badge variant="outline">角色 {currentBindings.baseCharacterId}</Badge> : null}
        {currentBindings.styleProfileId ? <Badge variant="outline">鍐欐硶 {currentBindings.styleProfileId}</Badge> : null}
        {latestTurnSummary?.currentStage ? <Badge variant="outline">{latestTurnSummary.currentStage}</Badge> : null}
        {currentBindings.knowledgeDocumentIds?.length ? (
          <Badge variant="outline">知识文档 {currentBindings.knowledgeDocumentIds.length} 份</Badge>
        ) : null}
        {currentCheckpointId ? (
          <Badge variant="outline">Checkpoint {currentCheckpointId.slice(0, 8)}</Badge>
        ) : null}
      </div>

      <div className="grid min-h-[72vh] gap-4 lg:h-[calc(100vh-11rem)] lg:grid-cols-[240px_minmax(0,1fr)_320px]">
        <div className="min-h-0">
          <CreativeHubThreadList
            threads={threads}
            activeThreadId={activeThreadId}
            onSelect={(threadId) => {
              setActiveThreadId(threadId);
              const selectedThread = threads.find((thread) => thread.id === threadId);
              setSearchParams((prev) => {
                const next = selectedThread
                  ? applyBindingsToSearchParams(prev, selectedThread.resourceBindings)
                  : new URLSearchParams(prev);
                next.set("threadId", threadId);
                return next;
              }, { replace: true });
            }}
            onCreate={() => {
              createThreadMutation.mutate({
                title: DEFAULT_THREAD_TITLE,
                resourceBindings: {},
              });
            }}
            onArchive={(threadId, archived) => void archiveThread(threadId, archived)}
            onDelete={(threadId) => void removeThread(threadId)}
          />
        </div>

        <div className="min-h-0">
          <CreativeHubConversation
            runtime={runtimeState.runtime}
            onQuickAction={(prompt) => void handleQuickAction(prompt)}
            interrupt={runtimeState.interrupt}
            approvalNote={approvalNote}
            onApprovalNoteChange={setApprovalNote}
            onResolveInterrupt={(action) => void handleResolveInterrupt(action)}
            diagnostics={stateQuery.data?.data?.diagnostics}
          />
        </div>

        <div className="min-h-0">
          <div className="flex h-full min-h-0 flex-col gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Incoming Assets</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(assetsQuery.data?.data ?? []).length > 0 ? (
                  (assetsQuery.data?.data ?? []).map((asset) => (
                    <div key={asset.id} className="rounded-lg border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-sm font-medium">{asset.title}</div>
                        <Badge variant="outline">{ASSET_TYPE_LABELS[asset.assetType] ?? asset.assetType}</Badge>
                        <Badge variant="secondary">{ASSET_STATUS_LABELS[asset.status] ?? asset.status}</Badge>
                      </div>
                      {asset.summary ? (
                        <div className="mt-2 text-xs text-muted-foreground">{asset.summary}</div>
                      ) : null}
                      <div className="mt-2 text-xs text-muted-foreground">
                        来源：Run {asset.sourceWorkflowRunId.slice(0, 8)} / Step {asset.sourceStepId.slice(0, 8)}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        目标：小说 {(asset.targetNovelId ?? currentBindings.novelId)?.slice(0, 8) ?? "未绑定"}
                        {(asset.targetWorldId ?? currentBindings.worldId) ? ` / 世界 ${(asset.targetWorldId ?? currentBindings.worldId)?.slice(0, 8)}` : ""}
                        {(asset.targetChapterId ?? currentBindings.chapterId) ? ` / 章节 ${(asset.targetChapterId ?? currentBindings.chapterId)?.slice(0, 8)}` : ""}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={refineAssetMutation.isPending}
                          onClick={() => refineAssetMutation.mutate(asset.id)}
                        >
                          {refineAssetMutation.isPending ? "整理中..." : "AI 整理"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            applyAssetMutation.isPending
                            || !(asset.targetNovelId ?? currentBindings.novelId)
                            || !["refined", "approved_for_apply"].includes(asset.status)
                          }
                          onClick={() => applyAssetMutation.mutate(asset.id)}
                        >
                          {applyAssetMutation.isPending ? "写入中..." : "应用到小说"}
                        </Button>
                      </div>
                      {summarizeAssetPreview(asset.normalizedPayload) ? (
                        <pre className="mt-3 max-h-56 overflow-auto rounded-md bg-slate-950 p-3 text-[11px] text-slate-100">
                          {summarizeAssetPreview(asset.normalizedPayload)}
                        </pre>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-muted-foreground">
                    当前线程还没有收到来自 Writing-Assistant 的资产包。
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Apply History</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(applyRecordsQuery.data?.data ?? []).length > 0 ? (
                  (applyRecordsQuery.data?.data ?? []).map((record: CreativeHubApplyRecord) => (
                    <div key={record.id} className="rounded-lg border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{ASSET_TYPE_LABELS[record.assetType] ?? record.assetType}</Badge>
                        <Badge variant="secondary">
                          {APPLY_TARGET_LABELS[record.targetType] ?? record.targetType}
                        </Badge>
                        <Badge variant="outline">{record.action === "create" ? "创建" : "更新"}</Badge>
                      </div>
                      <div className="mt-2 text-sm">{record.diffSummary}</div>
                      <div className="mt-2 text-xs text-muted-foreground">
                        目标 ID：{record.targetId.slice(0, 8)} · {new Date(record.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-muted-foreground">
                    当前线程还没有正式写库记录。
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="min-h-0 flex-1">
              <CreativeHubSidebar
                thread={currentThread}
                bindings={currentBindings}
                novels={novels}
                interrupt={runtimeState.interrupt}
                diagnostics={stateQuery.data?.data?.diagnostics}
                productionStatus={productionStatus}
                novelSetup={novelSetup}
                latestTurnSummary={latestTurnSummary}
                currentCheckpointId={currentCheckpointId}
                incomingAssetSummary={
                  (stateQuery.data?.data?.metadata?.latestIncomingAsset as CreativeHubIncomingAssetSummary | null | undefined)
                  ?? null
                }
                incomingAssetCount={(stateQuery.data?.data?.metadata?.incomingAssetCount as number | null | undefined) ?? null}
                assetCountsByType={(stateQuery.data?.data?.metadata?.assetCountsByType as Record<string, number> | null | undefined) ?? null}
                modelSummary={{
                  provider: llm.provider,
                  model: llm.model,
                  temperature: llm.temperature,
                  maxTokens: llm.maxTokens,
                }}
                defaultRuntimeDetailsCollapsed={defaultRuntimeDetailsCollapsed}
                onToggleRuntimeDetailsDefault={() => {
                  setDefaultRuntimeDetailsCollapsed((value) => !value);
                }}
                onNovelChange={(novelId) => void handleBindingsChange({ novelId: novelId || null })}
                onQuickAction={(prompt) => void handleQuickAction(prompt)}
                onCreateNovel={(title) => void handleCreateNovelQuickAction(title)}
                onStartProduction={(prompt) => void handleQuickAction(prompt)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
