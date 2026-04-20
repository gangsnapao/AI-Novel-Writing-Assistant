const test = require("node:test");
const assert = require("node:assert/strict");

const {
  PromptCompositionService,
} = require("../../dist/Writing-Assistant/prompting/services/PromptCompositionService.js");

test("prompt composition stacks agent, node, project and runtime layers in order", async () => {
  const service = new PromptCompositionService(
    {
      async getEnabledBindings(targetType, targetId) {
        if (targetType === "agent" && targetId === "agent-1") {
          return [
            {
              id: "binding-agent",
              promptTemplateId: "prompt-agent",
              targetType,
              targetId,
              enabled: true,
              priority: 300,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              templateContent: "Agent binding instruction",
              templateName: "Agent Prompt",
              templateKey: "agent.prompt",
            },
          ];
        }
        if (targetType === "workflow_node" && targetId === "node-1") {
          return [
            {
              id: "binding-node",
              promptTemplateId: "prompt-node",
              targetType,
              targetId,
              enabled: true,
              priority: 200,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              templateContent: "Node binding instruction",
              templateName: "Node Prompt",
              templateKey: "node.prompt",
            },
          ];
        }
        if (targetType === "project" && targetId === "project-1") {
          return [
            {
              id: "binding-project",
              promptTemplateId: "prompt-project",
              targetType,
              targetId,
              enabled: true,
              priority: 100,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              templateContent: "Project binding instruction",
              templateName: "Project Prompt",
              templateKey: "project.prompt",
            },
          ];
        }
        return [];
      },
    },
    {
      async getById(id) {
        assert.equal(id, "agent-1");
        return {
          id: "agent-1",
          key: "planner_agent",
          name: "规划代理",
          role: "planner",
          description: "负责规划",
          defaultModelRoute: "planner",
          defaultPromptAssetKey: "workflow.agent.planner@v1",
          allowedNodeTypes: ["llm_task"],
          toolCapabilities: [],
          isSystem: true,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      },
    },
  );

  const result = await service.compose({
    workflowName: "系统流程",
    nodeName: "灵感整理",
    executionPromptAssetKey: "workflow.idea_refine@v1",
    agentId: "agent-1",
    workflowNodeId: "node-1",
    projectId: "project-1",
    runtimeOverride: "Runtime override instruction",
  });

  assert.match(result.content, /系统执行资产：workflow.idea_refine@v1/);
  assert.match(result.content, /流程规划代理|负责把模糊灵感整理成可执行的创作输入/);
  assert.match(result.content, /Agent binding instruction/);
  assert.match(result.content, /Node binding instruction/);
  assert.match(result.content, /Project binding instruction/);
  assert.match(result.content, /Runtime override instruction/);
  assert.deepEqual(
    result.sources.map((item) => item.layer),
    ["system", "agent", "agent", "workflow_node", "project", "runtime_override"],
  );
});
