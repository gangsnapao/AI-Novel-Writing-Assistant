import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, Outlet } from "react-router-dom";
import { queryKeys } from "@/api/queryKeys";
import {
  listWritingAssistantAgents,
  listWritingAssistantPrompts,
  listWritingAssistantWorkflows,
} from "@/api/writingAssistant";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import WritingAssistantGuideCard from "./components/WritingAssistantGuideCard";

const NAV_ITEMS = [
  { to: "/writing-assistant/builder", label: "流程搭建", description: "围绕输入、角色顺序、提示词和输出搭建你的专属协作流程" },
  { to: "/writing-assistant/ready", label: "直接使用流程", description: "打开已搭建好的流程，输入内容后即可直接运行" },
];

export default function WritingAssistantPage() {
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

  const summary = useMemo(() => {
    const workflows = workflowsQuery.data?.data ?? [];
    const agents = agentsQuery.data?.data ?? [];
    const prompts = promptsQuery.data?.data ?? [];
    return {
      workflows: workflows.length,
      publishedWorkflows: workflows.filter((item) => item.status === "published").length,
      agents: agents.length,
      prompts: prompts.length,
    };
  }, [agentsQuery.data?.data, promptsQuery.data?.data, workflowsQuery.data?.data]);

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 bg-[linear-gradient(135deg,rgba(255,248,236,0.96),rgba(239,246,255,0.96))]">
        <CardHeader>
          <CardTitle>创作助手</CardTitle>
          <CardDescription>
            面向创作者的流程编排入口。当前页面只保留用户可直接理解、可直接操作的核心能力。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border bg-white/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">已保存流程</div>
            <div className="mt-2 text-2xl font-semibold">{summary.workflows}</div>
          </div>
          <div className="rounded-lg border bg-white/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">可直接使用</div>
            <div className="mt-2 text-2xl font-semibold">{summary.publishedWorkflows}</div>
          </div>
          <div className="rounded-lg border bg-white/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">角色与提示词</div>
            <div className="mt-2 text-2xl font-semibold">{summary.agents + summary.prompts}</div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-3">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to}>
            {({ isActive }) => (
              <div className={`rounded-xl border p-4 transition-colors ${
                isActive ? "border-primary bg-primary/5" : "bg-background hover:bg-muted/40"
              }`}
              >
                <div className="text-base font-semibold">{item.label}</div>
                <div className="mt-2 text-sm text-muted-foreground">{item.description}</div>
              </div>
            )}
          </NavLink>
        ))}
      </div>

      <WritingAssistantGuideCard
        title="三步上手"
        description="如果你是第一次使用创作助手，建议按这条主线推进。"
        items={[
          {
            title: "先进入流程搭建页",
            description: "把故事概括、大纲或灵感输进去，然后安排角色数量、顺序和职责。",
          },
          {
            title: "再补角色提示词和身份",
            description: "在同一页里调整角色说明、默认行为和自定义提示词，不需要再切换到独立管理页。",
          },
          {
            title: "最后去直接使用流程页",
            description: "发布后就能把这条流程当成现成工具来用，输入内容后直接运行并查看结果。",
          },
        ]}
      />

      <Outlet />
    </div>
  );
}
