const test = require("node:test");
const assert = require("node:assert/strict");

const { RagWorker } = require("../dist/services/rag/RagWorker.js");

function createJob() {
  return {
    id: "job-1",
    jobType: "upsert",
    ownerType: "chapter",
    ownerId: "chapter-1",
    tenantId: "default",
    attempts: 0,
    maxAttempts: 3,
  };
}

test("RagWorker marks running and succeeded updates as best-effort", async () => {
  const statusCalls = [];
  const worker = new RagWorker({
    async listJobs() {
      return [];
    },
    async getNextRunnableJob() {
      return createJob();
    },
    async updateJobStatus(jobId, payload, options) {
      statusCalls.push({ jobId, payload, options });
      return { id: jobId };
    },
    async processJob() {
      return { chunks: 4 };
    },
  });

  await worker.tick();

  assert.deepEqual(
    statusCalls.map((call) => ({
      status: call.payload.status,
      bestEffort: call.options?.bestEffort ?? false,
    })),
    [
      { status: "running", bestEffort: true },
      { status: "succeeded", bestEffort: true },
    ],
  );
});

test("RagWorker marks retry status updates as best-effort after failures", async () => {
  const statusCalls = [];
  const worker = new RagWorker({
    async listJobs() {
      return [];
    },
    async getNextRunnableJob() {
      return createJob();
    },
    async updateJobStatus(jobId, payload, options) {
      statusCalls.push({ jobId, payload, options });
      return { id: jobId };
    },
    async processJob() {
      throw new Error("Operation has timed out");
    },
  });

  await worker.tick();

  assert.deepEqual(
    statusCalls.map((call) => ({
      status: call.payload.status,
      bestEffort: call.options?.bestEffort ?? false,
    })),
    [
      { status: "running", bestEffort: true },
      { status: "queued", bestEffort: true },
    ],
  );
});
