const test = require("node:test");
const assert = require("node:assert/strict");

const {
  findWorkflowNode,
  resolveNextNodeId,
  statusFromStepStatus,
} = require("../../dist/Writing-Assistant/workflows/runtime/stepStateMachine.js");

function createDefinition() {
  return {
    name: "状态机测试",
    entryNodeId: "idea_refine",
    nodes: [
      { id: "idea_refine", name: "灵感整理", type: "llm_task", inputPolicy: "idea_plus_project_context", reviewPolicy: "none" },
      { id: "review_gate", name: "人工审核", type: "review_gate", inputPolicy: "full_project_context", reviewPolicy: "required" },
      { id: "done", name: "完成", type: "review_gate", inputPolicy: "full_project_context", reviewPolicy: "required" },
    ],
    edges: [
      { id: "e1", source: "idea_refine", target: "review_gate", condition: "success" },
      { id: "e2", source: "review_gate", target: "done", condition: "approved" },
      { id: "e3", source: "review_gate", target: "idea_refine", condition: "rejected" },
    ],
  };
}

test("state machine resolves workflow nodes by id", () => {
  const definition = createDefinition();
  const node = findWorkflowNode(definition, "review_gate");
  assert.equal(node?.name, "人工审核");
});

test("state machine resolves next node by transition condition", () => {
  const definition = createDefinition();
  assert.equal(resolveNextNodeId(definition, "idea_refine", "success"), "review_gate");
  assert.equal(resolveNextNodeId(definition, "review_gate", "approved"), "done");
  assert.equal(resolveNextNodeId(definition, "review_gate", "rejected"), "idea_refine");
  assert.equal(resolveNextNodeId(definition, "done", "approved"), null);
});

test("state machine maps step statuses to run statuses", () => {
  assert.equal(statusFromStepStatus("waiting_review"), "waiting_review");
  assert.equal(statusFromStepStatus("failed"), "failed");
  assert.equal(statusFromStepStatus("cancelled"), "cancelled");
  assert.equal(statusFromStepStatus("completed"), "running");
});
