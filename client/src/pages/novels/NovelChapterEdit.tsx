import { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  auditNovelChapter,
  generateChapterPlan,
  getChapterAuditReports,
  getChapterEditorWorkspace,
  getNovelDetail,
  replanNovel,
} from "@/api/novel";
import { queryKeys } from "@/api/queryKeys";
import { toast } from "@/components/ui/toast";
import { useLLMStore } from "@/store/llmStore";
import ChapterEditorShell from "./components/chapterEditor/ChapterEditorShell";

function PageStateCard(props: { message: string }) {
  return (
    <div className="rounded-3xl border border-border/70 bg-background p-10 text-center text-sm text-muted-foreground shadow-sm">
      {props.message}
    </div>
  );
}

export default function NovelChapterEdit() {
  const { id = "", chapterId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const llm = useLLMStore();

  const novelDetailQuery = useQuery({
    queryKey: queryKeys.novels.detail(id),
    queryFn: () => getNovelDetail(id),
    enabled: Boolean(id),
  });
  const chapterEditorWorkspaceQuery = useQuery({
    queryKey: queryKeys.novels.chapterEditorWorkspace(id, chapterId || "none"),
    queryFn: () => getChapterEditorWorkspace(id, chapterId),
    enabled: Boolean(id && chapterId),
  });
  const chapterAuditReportsQuery = useQuery({
    queryKey: queryKeys.novels.chapterAuditReports(id, chapterId || "none"),
    queryFn: () => getChapterAuditReports(id, chapterId),
    enabled: Boolean(id && chapterId),
  });

  const detail = novelDetailQuery.data?.data;
  const chapter = useMemo(
    () => detail?.chapters.find((item) => item.id === chapterId),
    [chapterId, detail?.chapters],
  );
  const openAuditIssueIds = useMemo(
    () => (chapterAuditReportsQuery.data?.data ?? [])
      .flatMap((report) => report.issues.filter((issue) => issue.status === "open").map((issue) => issue.id)),
    [chapterAuditReportsQuery.data?.data],
  );

  const invalidateEditorQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.novels.detail(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.novels.chapterEditorWorkspace(id, chapterId || "none") }),
      queryClient.invalidateQueries({ queryKey: queryKeys.novels.chapterPlan(id, chapterId || "none") }),
      queryClient.invalidateQueries({ queryKey: queryKeys.novels.chapterAuditReports(id, chapterId || "none") }),
      queryClient.invalidateQueries({ queryKey: queryKeys.novels.qualityReport(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.novels.latestStateSnapshot(id) }),
    ]);
  };

  const runFullAuditMutation = useMutation({
    mutationFn: () => auditNovelChapter(id, chapterId, "full", {
      provider: llm.provider,
      model: llm.model,
      temperature: 0.1,
    }),
    onSuccess: async () => {
      await invalidateEditorQueries();
      toast.success("章节审校已完成，问题面板已刷新。");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "章节审校失败。");
    },
  });

  const generateChapterPlanMutation = useMutation({
    mutationFn: () => generateChapterPlan(id, chapterId, {
      provider: llm.provider,
      model: llm.model,
      temperature: llm.temperature,
    }),
    onSuccess: async () => {
      await invalidateEditorQueries();
      toast.success("章节计划已刷新。");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "章节计划生成失败。");
    },
  });

  const replanChapterMutation = useMutation({
    mutationFn: () => replanNovel(id, {
      chapterId,
      reason: "manual_replan_from_chapter_editor",
      triggerType: "manual",
      sourceIssueIds: openAuditIssueIds,
      windowSize: 3,
      provider: llm.provider,
      model: llm.model,
      temperature: llm.temperature,
    }),
    onSuccess: async () => {
      await invalidateEditorQueries();
      toast.success("章节后续规划已刷新。");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "章节重规划失败。");
    },
  });

  if (novelDetailQuery.isLoading && !detail) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4">
        <PageStateCard message="正在加载章节编辑器..." />
      </div>
    );
  }

  if (novelDetailQuery.isError) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4">
        <PageStateCard message="章节数据加载失败，请刷新后重试。" />
      </div>
    );
  }

  if (!chapter) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4">
        <PageStateCard message="没有找到对应章节，可能已被删除或当前链接不完整。" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <ChapterEditorShell
        key={`${chapter.id}:${chapter.updatedAt}`}
        novelId={id}
        chapter={chapter}
        workspace={chapterEditorWorkspaceQuery.data?.data ?? null}
        workspaceStatus={chapterEditorWorkspaceQuery.isLoading
          ? "loading"
          : chapterEditorWorkspaceQuery.isError
            ? "error"
            : "ready"}
        onBack={() => navigate(`/novels/${id}/edit`)}
        onOpenVersionHistory={() => navigate(`/novels/${id}/edit`)}
        onRunFullAudit={() => runFullAuditMutation.mutate()}
        onGenerateChapterPlan={() => generateChapterPlanMutation.mutate()}
        onReplanChapter={() => replanChapterMutation.mutate()}
        isRunningFullAudit={runFullAuditMutation.isPending}
        isGeneratingChapterPlan={generateChapterPlanMutation.isPending}
        isReplanningChapter={replanChapterMutation.isPending}
      />
    </div>
  );
}
