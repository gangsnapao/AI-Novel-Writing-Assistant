import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/api/queryKeys";
import { listWritingAssistantAgents } from "@/api/writingAssistant";
import AgentsPanel from "./components/AgentsPanel";

export default function AgentsPage() {
  const agentsQuery = useQuery({
    queryKey: queryKeys.writingAssistant.agents,
    queryFn: () => listWritingAssistantAgents(),
  });

  return <AgentsPanel agents={agentsQuery.data?.data ?? []} />;
}
