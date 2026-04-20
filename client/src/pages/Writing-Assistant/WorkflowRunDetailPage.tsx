import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { queryKeys } from "@/api/queryKeys";
import { getWritingAssistantRun } from "@/api/writingAssistant";
import WorkflowRunPanel from "./components/WorkflowRunPanel";

export default function WorkflowRunDetailPage() {
  const navigate = useNavigate();
  const params = useParams<{ runId: string }>();
  const runId = params.runId ?? "";

  const runDetailQuery = useQuery({
    queryKey: queryKeys.writingAssistant.runDetail(runId || "idle"),
    queryFn: () => getWritingAssistantRun(runId),
    enabled: Boolean(runId),
    refetchInterval: (query) => {
      const status = query.state.data?.data?.run.status;
      return status === "running" || status === "waiting_review" ? 3000 : false;
    },
  });

  useEffect(() => {
    if (!runId) {
      navigate("/writing-assistant/workflows", { replace: true });
    }
  }, [navigate, runId]);

  return (
    <WorkflowRunPanel
      runId={runId}
      onRunIdChange={(nextRunId) => navigate(`/writing-assistant/runs/${nextRunId}`)}
      runDetail={runDetailQuery.data?.data ?? null}
      isLoading={runDetailQuery.isLoading || runDetailQuery.isFetching}
    />
  );
}
