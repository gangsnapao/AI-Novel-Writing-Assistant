import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/api/queryKeys";
import {
  listWritingAssistantAgents,
  listWritingAssistantPrompts,
  listWritingAssistantWorkflows,
} from "@/api/writingAssistant";
import PromptsPanel from "./components/PromptsPanel";

export default function PromptsPage() {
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
    <PromptsPanel
      prompts={promptsQuery.data?.data ?? []}
      agents={agentsQuery.data?.data ?? []}
      workflows={workflowsQuery.data?.data ?? []}
    />
  );
}
