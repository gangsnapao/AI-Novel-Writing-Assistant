import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/api/queryKeys";
import { listWritingAssistantWorkflows } from "@/api/writingAssistant";
import ReadyWorkflowsPanel from "./components/ReadyWorkflowsPanel";

export default function ReadyWorkflowsPage() {
  const navigate = useNavigate();
  const workflowsQuery = useQuery({
    queryKey: queryKeys.writingAssistant.workflows,
    queryFn: () => listWritingAssistantWorkflows(),
  });

  return (
    <ReadyWorkflowsPanel
      templates={workflowsQuery.data?.data ?? []}
      onOpenBuilder={(templateId) => navigate(`/writing-assistant/builder?template=${templateId}`)}
      onOpenRun={(runId) => navigate(`/writing-assistant/runs/${runId}`)}
    />
  );
}
