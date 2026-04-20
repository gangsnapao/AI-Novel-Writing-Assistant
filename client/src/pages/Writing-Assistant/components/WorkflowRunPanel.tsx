import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReviewRetryStrategy } from "@ai-novel/shared/types/Writing-Assistant/review";
import type { WorkflowRunDetail, WorkflowRunStep } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import type { WritingAssistantAssetType } from "@ai-novel/shared/types/Writing-Assistant/assetTransfer";
import { listCreativeHubThreads } from "@/api/creativeHub";
import {
  approveWritingAssistantStep,
  cancelWritingAssistantRun,
  deleteWritingAssistantSavedResult,
  exportWritingAssistantStepAsset,
  getWritingAssistantRun,
  rejectWritingAssistantStep,
  resumeWritingAssistantRun,
  retryWritingAssistantStep,
  saveWritingAssistantStepResult,
  sendWritingAssistantAssetPackageToHub,
} from "@/api/writingAssistant";
import { queryKeys } from "@/api/queryKeys";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import WritingAssistantGuideCard from "./WritingAssistantGuideCard";
import WorkflowRunArtifacts from "./WorkflowRunArtifacts";
import WorkflowRunSidebar from "./WorkflowRunSidebar";
import WorkflowSavedResultsPanel from "./WorkflowSavedResultsPanel";
import WorkflowRunStepDetail from "./WorkflowRunStepDetail";
import WorkflowRunSummary from "./WorkflowRunSummary";
import {
  getStepActionValue,
  type StepActionState,
} from "./workflowRunPanel.shared";

interface WorkflowRunPanelProps {
  runId: string;
  onRunIdChange: (value: string) => void;
  runDetail: WorkflowRunDetail | null;
  isLoading: boolean;
}

interface StepTransferState {
  targetThreadId: string;
  createThreadTitle: string;
}

export default function WorkflowRunPanel({
  runId,
  onRunIdChange,
  runDetail,
  isLoading,
}: WorkflowRunPanelProps) {
  const queryClient = useQueryClient();
  const [runLookupId, setRunLookupId] = useState(runId);
  const [stepActions, setStepActions] = useState<Record<string, StepActionState>>({});
  const [stepTransfers, setStepTransfers] = useState<Record<string, StepTransferState>>({});
  const [runNote, setRunNote] = useState("");
  const [selectedStepId, setSelectedStepId] = useState("");
  const [deletingSavedResultId, setDeletingSavedResultId] = useState<string | null>(null);

  const threadsQuery = useQuery({
    queryKey: queryKeys.creativeHub.threads,
    queryFn: listCreativeHubThreads,
    staleTime: 30_000,
  });

  useEffect(() => {
    setRunLookupId(runId);
  }, [runId]);

  useEffect(() => {
    const preferredStep = runDetail?.steps.find((step) => step.status === "waiting_review" || step.status === "failed")
      ?? runDetail?.steps.at(-1)
      ?? null;
    if (preferredStep && !runDetail?.steps.some((step) => step.id === selectedStepId)) {
      setSelectedStepId(preferredStep.id);
    }
  }, [runDetail?.steps, selectedStepId]);

  const invalidateRun = async (nextRunId?: string) => {
    const targetRunId = nextRunId ?? runId;
    if (!targetRunId) {
      return;
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.runDetail(targetRunId) });
    await queryClient.refetchQueries({ queryKey: queryKeys.writingAssistant.runDetail(targetRunId) });
  };

  const resumeMutation = useMutation({
    mutationFn: async () => {
      if (!runId) {
        throw new Error("请先输入一个运行编号。");
      }
      return resumeWritingAssistantRun(runId, runNote || undefined);
    },
    onSuccess: async () => {
      toast.success("运行已继续。");
      await invalidateRun();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!runId) {
        throw new Error("请先输入一个运行编号。");
      }
      return cancelWritingAssistantRun(runId, runNote || undefined);
    },
    onSuccess: async () => {
      toast.success("运行已取消。");
      await invalidateRun();
    },
  });

  const retryMutation = useMutation({
    mutationFn: async ({ stepId }: { stepId: string }) => {
      if (!runId) {
        throw new Error("请先输入一个运行编号。");
      }
      return retryWritingAssistantStep(runId, stepId, { note: runNote || undefined });
    },
    onSuccess: async () => {
      toast.success("步骤已发起重跑。");
      await invalidateRun();
    },
  });

  const approveMutation = useMutation({
    mutationFn: async ({ stepId, payload }: { stepId: string; payload: { reviewer?: string; note?: string } }) => {
      if (!runId) {
        throw new Error("请先输入一个运行编号。");
      }
      return approveWritingAssistantStep(runId, stepId, payload);
    },
    onSuccess: async () => {
      toast.success("审核已通过。");
      await invalidateRun();
    },
  });

  const saveResultMutation = useMutation({
    mutationFn: async ({ stepId, payload }: { stepId: string; payload: { title?: string; note?: string } }) => {
      if (!runId) {
        throw new Error("请先输入一个运行编号。");
      }
      return saveWritingAssistantStepResult(runId, stepId, payload);
    },
    onSuccess: async () => {
      toast.success("结果已保存到备选库。");
      await invalidateRun();
    },
  });

  const deleteSavedResultMutation = useMutation({
    mutationFn: async (savedResultId: string) => {
      setDeletingSavedResultId(savedResultId);
      return deleteWritingAssistantSavedResult(savedResultId);
    },
    onSuccess: async () => {
      toast.success("备选结果已删除。");
      await invalidateRun();
    },
    onSettled: () => {
      setDeletingSavedResultId(null);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({
      stepId,
      payload,
    }: {
      stepId: string;
      payload: { reviewer?: string; note?: string; retryStrategy?: ReviewRetryStrategy };
    }) => {
      if (!runId) {
        throw new Error("请先输入一个运行编号。");
      }
      return rejectWritingAssistantStep(runId, stepId, payload);
    },
    onSuccess: async () => {
      toast.success("审核已驳回。");
      await invalidateRun();
    },
  });

  const exportAssetMutation = useMutation({
    mutationFn: async ({ stepId, assetType }: { stepId: string; assetType: WritingAssistantAssetType }) => {
      if (!runId) {
        throw new Error("请先输入一个运行编号。");
      }
      return exportWritingAssistantStepAsset(runId, stepId, { assetType });
    },
    onSuccess: async (_, variables) => {
      const labelByType: Record<WritingAssistantAssetType, string> = {
        world_package: "世界观包",
        character_package: "角色包",
        chapter_package: "章节包",
      };
      toast.success(`已导出为${labelByType[variables.assetType]}。`);
      await invalidateRun();
    },
  });

  const sendAssetMutation = useMutation({
    mutationFn: async ({
      packageId,
      payload,
    }: {
      packageId: string;
      payload: { threadId?: string; createThreadTitle?: string };
    }) => {
      return sendWritingAssistantAssetPackageToHub(packageId, payload);
    },
    onSuccess: async (response) => {
      const threadId = response.data?.thread.id;
      toast.success(threadId ? `资产已发送到线程 ${threadId.slice(0, 8)}。` : "资产已发送到 Creative Hub。");
      await invalidateRun();
      await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.threads });
      if (threadId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.assets(threadId) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.creativeHub.state(threadId) });
      }
    },
  });

  const sortedTimeline = useMemo(() => {
    return [...(runDetail?.run.timeline ?? [])].reverse();
  }, [runDetail?.run.timeline]);

  const selectedStep = useMemo(() => {
    return runDetail?.steps.find((step) => step.id === selectedStepId) ?? runDetail?.steps.at(-1) ?? null;
  }, [runDetail?.steps, selectedStepId]);

  const selectedStepAssetPackages = useMemo(() => {
    if (!selectedStep) {
      return [];
    }
    return (runDetail?.assetPackages ?? []).filter((item) => item.stepId === selectedStep.id);
  }, [runDetail?.assetPackages, selectedStep]);

  const stepStats = useMemo(() => {
    const steps = runDetail?.steps ?? [];
    return {
      total: steps.length,
      completed: steps.filter((step) => step.status === "completed").length,
      waitingReview: steps.filter((step) => step.status === "waiting_review").length,
      failed: steps.filter((step) => step.status === "failed").length,
    };
  }, [runDetail?.steps]);

  const focusStepByStatus = (status: WorkflowRunStep["status"]) => {
    const target = runDetail?.steps.find((step) => step.status === status);
    if (target) {
      setSelectedStepId(target.id);
    }
  };

  const currentTransferState: StepTransferState = selectedStep
    ? (stepTransfers[selectedStep.id] ?? { targetThreadId: "", createThreadTitle: "" })
    : { targetThreadId: "", createThreadTitle: "" };

  return (
    <Card>
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">运行详情</CardTitle>
            <CardDescription>支持按运行编号查看状态、局部重跑、人工审核与继续执行。</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                if (!runLookupId.trim()) {
                  return;
                }
                onRunIdChange(runLookupId.trim());
                await queryClient.fetchQuery({
                  queryKey: queryKeys.writingAssistant.runDetail(runLookupId.trim()),
                  queryFn: () => getWritingAssistantRun(runLookupId.trim()),
                });
              }}
              disabled={!runLookupId.trim()}
            >
              查看运行
            </Button>
            <Button type="button" variant="outline" onClick={() => void invalidateRun()} disabled={!runId || isLoading}>
              刷新
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
          <Input
            value={runLookupId}
            onChange={(event) => setRunLookupId(event.target.value)}
            placeholder="输入运行编号，或由上方发起运行后自动带入"
          />
          <Input
            value={runNote}
            onChange={(event) => setRunNote(event.target.value)}
            placeholder="运行备注 / 驳回原因 / 取消原因"
          />
        </div>
      </CardHeader>

      {!runId ? (
        <CardContent className="text-sm text-muted-foreground">
          发起一次模板运行后，这里会显示步骤时间线、状态、输入输出快照和审核动作。
        </CardContent>
      ) : null}

      {runDetail ? (
        <CardContent className="space-y-6">
          <WritingAssistantGuideCard
            title="运行页使用说明"
            description="这页主要负责观察执行过程、处理异常节点和完成人工审核。"
            items={[
              {
                title: "先看左侧步骤时间线",
                description: "优先点击待审核或失败的节点，通常它们就是当前需要处理的步骤。",
              },
              {
                title: "再看右侧结果摘要与问题",
                description: "先判断这一步是否可接受，只有需要排查时再展开技术详情查看快照和提示词。",
              },
              {
                title: "最后执行继续、重跑或审核动作",
                description: "继续运行适合从挂起状态往后推进，重跑和审核处理适合解决局部问题。",
              },
            ]}
          />

          <WorkflowRunSummary
            run={runDetail.run}
            stepStats={stepStats}
            onResume={() => resumeMutation.mutate()}
            onCancel={() => cancelMutation.mutate()}
            onFocusStep={focusStepByStatus}
            isResuming={resumeMutation.isPending}
            isCancelling={cancelMutation.isPending}
          />

          <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
            <WorkflowRunSidebar
              steps={runDetail.steps}
              reviews={runDetail.reviews}
              selectedStepId={selectedStep?.id ?? ""}
              onSelectStep={setSelectedStepId}
            />

            <div className="space-y-4">
              <WorkflowRunStepDetail
                step={selectedStep}
                assetPackages={selectedStepAssetPackages}
                availableThreads={threadsQuery.data?.data ?? []}
                transferState={currentTransferState}
                onTransferStateChange={(nextState) => {
                  if (!selectedStep) {
                    return;
                  }
                  setStepTransfers((current) => ({
                    ...current,
                    [selectedStep.id]: nextState,
                  }));
                }}
                actionState={selectedStep ? getStepActionValue(stepActions, selectedStep.id) : {
                  reviewer: "",
                  note: "",
                  retryStrategy: "retry_current_step",
                  resultTitle: "",
                }}
                onExportAsset={(stepId, assetType) => exportAssetMutation.mutate({ stepId, assetType })}
                onSendAsset={(packageId) => sendAssetMutation.mutate({
                  packageId,
                  payload: {
                    threadId: currentTransferState.targetThreadId || undefined,
                    createThreadTitle: currentTransferState.createThreadTitle || undefined,
                  },
                })}
                onActionChange={(nextState) => {
                  if (!selectedStep) {
                    return;
                  }
                  setStepActions((current) => ({
                    ...current,
                    [selectedStep.id]: nextState,
                  }));
                }}
                onRetry={(stepId) => retryMutation.mutate({ stepId })}
                onSaveResult={(stepId, payload) => saveResultMutation.mutate({ stepId, payload })}
                onApprove={(stepId, payload) => approveMutation.mutate({ stepId, payload })}
                onReject={(stepId, payload) => rejectMutation.mutate({ stepId, payload })}
                isRetrying={retryMutation.isPending}
                isSavingResult={saveResultMutation.isPending}
                isApproving={approveMutation.isPending}
                isRejecting={rejectMutation.isPending}
                isExportingAsset={exportAssetMutation.isPending}
                isSendingAsset={sendAssetMutation.isPending}
              />

              <WorkflowSavedResultsPanel
                results={runDetail.savedResults}
                deletingResultId={deletingSavedResultId}
                onDelete={(savedResultId) => deleteSavedResultMutation.mutate(savedResultId)}
              />

              <WorkflowRunArtifacts run={runDetail.run} sortedTimeline={sortedTimeline} />
            </div>
          </div>
        </CardContent>
      ) : null}
    </Card>
  );
}
