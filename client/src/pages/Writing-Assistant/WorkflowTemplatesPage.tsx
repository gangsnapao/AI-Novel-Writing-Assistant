import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/api/queryKeys";
import {
  listWritingAssistantAgents,
  listWritingAssistantPrompts,
  listWritingAssistantWorkflows,
} from "@/api/writingAssistant";
import WorkflowBuilderWorkbench from "./components/WorkflowBuilderWorkbench";

export default function WorkflowTemplatesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const workflowsQuery = useQuery({
    queryKey: queryKeys.writingAssistant.workflows,
    queryFn: () => listWritingAssistantWorkflows(),
  });
  const agentsQuery = useQuery({
    queryKey: queryKeys.writingAssistant.agents,
    queryFn: () => listWritingAssistantAgents(),
  });
  const promptsQuery = useQuery({
    queryKey: queryKeys.writingAssistant.prompts,
    queryFn: () => listWritingAssistantPrompts(),
  });

  return (
    <WorkflowBuilderWorkbench
      templates={workflowsQuery.data?.data ?? []}
      agents={agentsQuery.data?.data ?? []}
      prompts={promptsQuery.data?.data ?? []}
      initialTemplateId={searchParams.get("template") ?? undefined}
      onOpenRun={(runId) => navigate(`/writing-assistant/runs/${runId}`)}
    />
  );
}
