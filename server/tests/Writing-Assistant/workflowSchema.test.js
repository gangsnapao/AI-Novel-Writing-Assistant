const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateWorkflowDefinition,
} = require("../../dist/Writing-Assistant/workflows/schemas/workflowSchema.js");

function createValidDefinition() {
  return {
    name: "测试流程",
    entryNodeId: "idea_refine",
    nodes: [
      {
        id: "idea_refine",
        name: "灵感整理",
        type: "llm_task",
        agentId: "planner_agent",
        promptAssetKey: "workflow.idea_refine@v1",
        inputPolicy: "idea_plus_project_context",
        reviewPolicy: "none",
      },
      {
        id: "review_gate",
        name: "人工审核",
        type: "review_gate",
        inputPolicy: "full_project_context",
        reviewPolicy: "required",
      },
    ],
    edges: [
      {
        id: "edge_1",
        source: "idea_refine",
        target: "review_gate",
        condition: "success",
      },
    ],
  };
}

test("workflow schema rejects duplicate node ids", () => {
  const definition = createValidDefinition();
  definition.nodes.push({
    id: "idea_refine",
    name: "重复节点",
    type: "llm_task",
    agentId: "planner_agent",
    promptAssetKey: "workflow.idea_refine@v1",
    inputPolicy: "idea_plus_project_context",
    reviewPolicy: "none",
  });

  assert.throws(
    () => validateWorkflowDefinition(definition),
    /节点 ID 重复/,
  );
});

test("workflow schema rejects edges pointing to missing nodes", () => {
  const definition = createValidDefinition();
  definition.edges[0].target = "missing_node";

  assert.throws(
    () => validateWorkflowDefinition(definition),
    /target 节点/,
  );
});

test("workflow schema rejects empty nodes", () => {
  const definition = createValidDefinition();
  definition.nodes = [];
  definition.edges = [];

  assert.throws(
    () => validateWorkflowDefinition(definition),
    /至少需要一个节点/,
  );
});

test("workflow schema rejects invalid review policy", () => {
  const definition = createValidDefinition();
  definition.nodes[0].reviewPolicy = "bad_policy";

  assert.throws(
    () => validateWorkflowDefinition(definition),
    /审核策略不合法|Invalid option/,
  );
});

test("workflow schema rejects multi_agent_task without config", () => {
  const definition = createValidDefinition();
  definition.nodes[0] = {
    id: "multi_review",
    name: "多 Agent 审阅",
    type: "multi_agent_task",
    inputPolicy: "full_project_context",
    reviewPolicy: "optional",
  };
  definition.entryNodeId = "multi_review";
  definition.edges[0].source = "multi_review";

  assert.throws(
    () => validateWorkflowDefinition(definition),
    /multiAgentConfig/,
  );
});

test("workflow schema accepts valid parallel_review multi_agent_task", () => {
  const definition = createValidDefinition();
  definition.nodes[0] = {
    id: "multi_review",
    name: "多 Agent 审阅",
    type: "multi_agent_task",
    inputPolicy: "full_project_context",
    reviewPolicy: "optional",
    metadata: {
      multiAgentConfig: {
        mode: "parallel_review",
        primaryAgentId: "writer_agent",
        reviewerAgentIds: ["critic_agent", "continuity_agent", "style_agent"],
        aggregatorAgentId: "critic_agent",
      },
    },
  };
  definition.entryNodeId = "multi_review";
  definition.edges[0].source = "multi_review";

  assert.doesNotThrow(
    () => validateWorkflowDefinition(definition),
  );
});
