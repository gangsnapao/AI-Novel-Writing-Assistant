const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createApp } = require("../dist/app.js");
const { creativeHubAssetRefineService } = require("../dist/creativeHub/assets/CreativeHubAssetRefineService.js");
const { creativeHubService } = require("../dist/creativeHub/CreativeHubService.js");
const { prisma } = require("../dist/db/prisma.js");

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve(address.port);
    });
  });
}

async function safeDeleteCreativeHubThread(threadId) {
  if (!threadId) {
    return;
  }
  try {
    await creativeHubService.deleteThread(threadId);
  } catch {
    // Ignore cleanup failures in shared dev/test environments.
  }
}

async function safeDeleteWorkflowFixture(templateId) {
  if (!templateId) {
    return;
  }
  try {
    await prisma.workflowTemplate.delete({
      where: { id: templateId },
    });
  } catch {
    // Ignore cleanup failures in shared dev/test environments.
  }
}

async function safeDeleteNovelFixture(novelId, worldId) {
  if (novelId) {
    try {
      await prisma.novel.delete({
        where: { id: novelId },
      });
    } catch {
      // Ignore cleanup failures in shared dev/test environments.
    }
  }
  if (worldId) {
    try {
      await prisma.world.delete({
        where: { id: worldId },
      });
    } catch {
      // Ignore cleanup failures in shared dev/test environments.
    }
  }
}

async function ensureAssetTransferTables() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "WritingAssistantAssetPackage" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "workflowRunId" TEXT NOT NULL,
      "workflowRunStepId" TEXT NOT NULL,
      "assetType" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT,
      "payloadJson" TEXT NOT NULL,
      "recommendedBindingsJson" TEXT,
      "status" TEXT NOT NULL DEFAULT 'draft',
      "sentThreadId" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL,
      CONSTRAINT "WritingAssistantAssetPackage_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "WorkflowRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "WritingAssistantAssetPackage_workflowRunStepId_fkey" FOREIGN KEY ("workflowRunStepId") REFERENCES "WorkflowRunStep" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "WritingAssistantAssetPackage_workflowRunStepId_assetType_key"
    ON "WritingAssistantAssetPackage"("workflowRunStepId", "assetType");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "WritingAssistantAssetPackage_workflowRunId_idx"
    ON "WritingAssistantAssetPackage"("workflowRunId");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "WritingAssistantAssetPackage_workflowRunStepId_idx"
    ON "WritingAssistantAssetPackage"("workflowRunStepId");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CreativeHubDraftAsset" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "threadId" TEXT NOT NULL,
      "sourcePackageId" TEXT NOT NULL,
      "assetType" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT,
      "normalizedPayloadJson" TEXT,
      "mergeNotes" TEXT,
      "targetNovelId" TEXT,
      "targetWorldId" TEXT,
      "targetChapterId" TEXT,
      "status" TEXT NOT NULL DEFAULT 'incoming',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL,
      CONSTRAINT "CreativeHubDraftAsset_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "CreativeHubThread" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "CreativeHubDraftAsset_sourcePackageId_fkey" FOREIGN KEY ("sourcePackageId") REFERENCES "WritingAssistantAssetPackage" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "CreativeHubDraftAsset_threadId_sourcePackageId_key"
    ON "CreativeHubDraftAsset"("threadId", "sourcePackageId");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CreativeHubDraftAsset_threadId_createdAt_idx"
    ON "CreativeHubDraftAsset"("threadId", "createdAt");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CreativeHubDraftAsset_sourcePackageId_idx"
    ON "CreativeHubDraftAsset"("sourcePackageId");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CreativeHubApplyRecord" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "threadId" TEXT NOT NULL,
      "draftAssetId" TEXT NOT NULL,
      "assetType" TEXT NOT NULL,
      "targetType" TEXT NOT NULL,
      "targetId" TEXT NOT NULL,
      "action" TEXT NOT NULL,
      "diffSummary" TEXT NOT NULL,
      "beforeSnapshotJson" TEXT,
      "afterSnapshotJson" TEXT,
      "createdBy" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "CreativeHubApplyRecord_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "CreativeHubThread" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "CreativeHubApplyRecord_draftAssetId_fkey" FOREIGN KEY ("draftAssetId") REFERENCES "CreativeHubDraftAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CreativeHubApplyRecord_threadId_createdAt_idx"
    ON "CreativeHubApplyRecord"("threadId", "createdAt");
  `);
}

async function createWorkflowFixture() {
  const template = await prisma.workflowTemplate.create({
    data: {
      key: `asset-transfer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: "Asset Transfer Test Template",
      scope: "user",
      status: "published",
      draftDefinitionJson: JSON.stringify({
        name: "Asset Transfer Test Template",
        entryNodeId: "node_world",
        nodes: [],
        edges: [],
      }),
      publishedDefinitionJson: JSON.stringify({
        name: "Asset Transfer Test Template",
        entryNodeId: "node_world",
        nodes: [],
        edges: [],
      }),
    },
  });

  const run = await prisma.workflowRun.create({
    data: {
      templateId: template.id,
      templateName: template.name,
      status: "completed",
      projectId: "novel_asset_transfer_demo",
      inputJson: JSON.stringify({
        novelId: "novel_asset_transfer_demo",
        chapterId: "chapter_asset_transfer_demo",
      }),
      outputJson: JSON.stringify({ done: true }),
      timelineJson: JSON.stringify([]),
      startedAt: new Date(),
      finishedAt: new Date(),
    },
  });

  const step = await prisma.workflowRunStep.create({
    data: {
      runId: run.id,
      seq: 1,
      nodeId: "node_world",
      nodeName: "世界观整理",
      nodeType: "llm_task",
      status: "completed",
      inputPolicy: "full_project_context",
      reviewPolicy: "none",
      inputSnapshotJson: JSON.stringify({
        novelId: "novel_asset_transfer_demo",
        worldId: "world_asset_transfer_demo",
      }),
      outputSnapshotJson: JSON.stringify({
        novelId: "novel_asset_transfer_demo",
        worldId: "world_asset_transfer_demo",
        name: "雾港",
        description: "一座被雾与旧权力结构笼罩的海港都市。",
        factions: "审判局、航运同盟、下城帮派",
      }),
      composedPrompt: "请整理世界观草稿",
      summary: "生成了一份可供世界资产整理的世界观初稿。",
      startedAt: new Date(),
      finishedAt: new Date(),
    },
  });

  return { template, run, step };
}

async function createNovelFixture() {
  return prisma.novel.create({
    data: {
      title: `资产应用测试小说-${Date.now()}`,
      description: "用于校验 Creative Hub apply 流程的测试小说。",
    },
  });
}

test("workflow asset export, send to creative hub, and thread asset listing form a closed loop", async () => {
  await ensureAssetTransferTables();
  const app = createApp();
  const server = http.createServer(app);
  const port = await listen(server);
  let templateId = null;
  let threadId = null;

  try {
    const fixture = await createWorkflowFixture();
    templateId = fixture.template.id;

    const initialRunDetailResponse = await fetch(`http://127.0.0.1:${port}/api/workflows/runs/${fixture.run.id}`);
    assert.equal(initialRunDetailResponse.status, 200);
    const initialRunDetailPayload = await initialRunDetailResponse.json();
    assert.equal(initialRunDetailPayload.success, true);
    assert.deepEqual(initialRunDetailPayload.data.assetPackages, []);

    const exportResponse = await fetch(
      `http://127.0.0.1:${port}/api/workflows/runs/${fixture.run.id}/steps/${fixture.step.id}/export`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          assetType: "world_package",
        }),
      },
    );
    assert.equal(exportResponse.status, 201);
    const exportPayload = await exportResponse.json();
    assert.equal(exportPayload.success, true);
    assert.equal(exportPayload.data.assetType, "world_package");
    assert.equal(exportPayload.data.stepId, fixture.step.id);
    assert.equal(exportPayload.data.recommendedBindings.novelId, "novel_asset_transfer_demo");
    assert.equal(exportPayload.data.payload.normalizedDraft.name, "雾港");

    const sendResponse = await fetch(
      `http://127.0.0.1:${port}/api/workflows/asset-packages/${exportPayload.data.id}/send-to-hub`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          createThreadTitle: "资产投递测试线程",
        }),
      },
    );
    assert.equal(sendResponse.status, 200);
    const sendPayload = await sendResponse.json();
    assert.equal(sendPayload.success, true);
    assert.equal(sendPayload.data.package.status, "sent_to_hub");
    assert.equal(sendPayload.data.draftAsset.assetType, "world_package");
    assert.equal(sendPayload.data.draftAsset.sourcePackageId, exportPayload.data.id);
    threadId = sendPayload.data.thread.id;

    const assetsResponse = await fetch(`http://127.0.0.1:${port}/api/creative-hub/threads/${threadId}/assets`);
    assert.equal(assetsResponse.status, 200);
    const assetsPayload = await assetsResponse.json();
    assert.equal(assetsPayload.success, true);
    assert.equal(assetsPayload.data.length, 1);
    assert.equal(assetsPayload.data[0].sourceWorkflowRunId, fixture.run.id);
    assert.equal(assetsPayload.data[0].sourceStepId, fixture.step.id);
    assert.equal(assetsPayload.data[0].targetNovelId, "novel_asset_transfer_demo");

    const threadStateResponse = await fetch(`http://127.0.0.1:${port}/api/creative-hub/threads/${threadId}/state`);
    assert.equal(threadStateResponse.status, 200);
    const threadStatePayload = await threadStateResponse.json();
    assert.equal(threadStatePayload.success, true);
    assert.equal(threadStatePayload.data.metadata.latestIncomingAsset.sourcePackageId, exportPayload.data.id);
    assert.equal(threadStatePayload.data.metadata.latestIncomingAsset.assetType, "world_package");
    assert.equal(threadStatePayload.data.metadata.incomingAssetCount, 1);
    assert.equal(threadStatePayload.data.metadata.assetCountsByType.world_package, 1);

    const runDetailResponse = await fetch(`http://127.0.0.1:${port}/api/workflows/runs/${fixture.run.id}`);
    assert.equal(runDetailResponse.status, 200);
    const runDetailPayload = await runDetailResponse.json();
    assert.equal(runDetailPayload.success, true);
    assert.equal(runDetailPayload.data.assetPackages.length, 1);
    assert.equal(runDetailPayload.data.assetPackages[0].sentThreadId, threadId);
  } finally {
    await safeDeleteCreativeHubThread(threadId);
    await safeDeleteWorkflowFixture(templateId);
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("creative hub thread asset list returns 404 for missing thread", async () => {
  await ensureAssetTransferTables();
  const app = createApp();
  const server = http.createServer(app);
  const port = await listen(server);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/creative-hub/threads/thread_missing_assets/assets`);
    assert.equal(response.status, 404);
    const payload = await response.json();
    assert.equal(payload.success, false);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("creative hub draft asset refine route updates the draft payload", async () => {
  await ensureAssetTransferTables();
  const app = createApp();
  const server = http.createServer(app);
  const port = await listen(server);
  let templateId = null;
  let threadId = null;
  const originalRefineDraftAsset = creativeHubAssetRefineService.refineDraftAsset;

  try {
    const fixture = await createWorkflowFixture();
    templateId = fixture.template.id;

    const exportResponse = await fetch(
      `http://127.0.0.1:${port}/api/workflows/runs/${fixture.run.id}/steps/${fixture.step.id}/export`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          assetType: "world_package",
        }),
      },
    );
    assert.equal(exportResponse.status, 201);
    const exportPayload = await exportResponse.json();

    const sendResponse = await fetch(
      `http://127.0.0.1:${port}/api/workflows/asset-packages/${exportPayload.data.id}/send-to-hub`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          createThreadTitle: "资产整理测试线程",
        }),
      },
    );
    assert.equal(sendResponse.status, 200);
    const sendPayload = await sendResponse.json();
    threadId = sendPayload.data.thread.id;
    const assetId = sendPayload.data.draftAsset.id;

    creativeHubAssetRefineService.refineDraftAsset = async (requestedThreadId, requestedAssetId) => {
      assert.equal(requestedThreadId, threadId);
      assert.equal(requestedAssetId, assetId);
      const updated = await prisma.creativeHubDraftAsset.update({
        where: { id: assetId },
        data: {
          status: "refined",
          mergeNotes: "AI 已完成一次整理。",
          normalizedPayloadJson: JSON.stringify({
            refinedText: "这是整理后的世界观草稿。",
          }),
        },
        include: {
          sourcePackage: {
            select: {
              workflowRunId: true,
              workflowRunStepId: true,
            },
          },
        },
      });
      return {
        id: updated.id,
        threadId: updated.threadId,
        sourcePackageId: updated.sourcePackageId,
        sourceWorkflowRunId: updated.sourcePackage.workflowRunId,
        sourceStepId: updated.sourcePackage.workflowRunStepId,
        assetType: updated.assetType,
        title: updated.title,
        summary: updated.summary,
        normalizedPayload: JSON.parse(updated.normalizedPayloadJson),
        mergeNotes: updated.mergeNotes,
        status: updated.status,
        targetNovelId: updated.targetNovelId,
        targetWorldId: updated.targetWorldId,
        targetChapterId: updated.targetChapterId,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    };

    const refineResponse = await fetch(
      `http://127.0.0.1:${port}/api/creative-hub/threads/${threadId}/assets/${assetId}/refine`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(refineResponse.status, 200);
    const refinePayload = await refineResponse.json();
    assert.equal(refinePayload.success, true);
    assert.equal(refinePayload.data.status, "refined");
    assert.equal(refinePayload.data.normalizedPayload.refinedText, "这是整理后的世界观草稿。");
  } finally {
    creativeHubAssetRefineService.refineDraftAsset = originalRefineDraftAsset;
    await safeDeleteCreativeHubThread(threadId);
    await safeDeleteWorkflowFixture(templateId);
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("creative hub draft asset apply route writes world assets into the official novel source", async () => {
  await ensureAssetTransferTables();
  const app = createApp();
  const server = http.createServer(app);
  const port = await listen(server);
  let templateId = null;
  let threadId = null;
  let novelId = null;
  let worldId = null;

  try {
    const [fixture, novel] = await Promise.all([
      createWorkflowFixture(),
      createNovelFixture(),
    ]);
    templateId = fixture.template.id;
    novelId = novel.id;

    const exportResponse = await fetch(
      `http://127.0.0.1:${port}/api/workflows/runs/${fixture.run.id}/steps/${fixture.step.id}/export`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          assetType: "world_package",
        }),
      },
    );
    assert.equal(exportResponse.status, 201);
    const exportPayload = await exportResponse.json();

    const sendResponse = await fetch(
      `http://127.0.0.1:${port}/api/workflows/asset-packages/${exportPayload.data.id}/send-to-hub`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          createThreadTitle: "资产应用测试线程",
        }),
      },
    );
    assert.equal(sendResponse.status, 200);
    const sendPayload = await sendResponse.json();
    threadId = sendPayload.data.thread.id;
    const assetId = sendPayload.data.draftAsset.id;

    await prisma.creativeHubDraftAsset.update({
      where: { id: assetId },
      data: {
        status: "refined",
        normalizedPayloadJson: JSON.stringify({
          name: "雾港",
          description: "一座被雾与旧权力结构笼罩的海港都市。",
          factions: "审判局、航运同盟、下城帮派",
          refinedText: "整理后的世界观已经适配当前小说语境。",
        }),
      },
    });

    const applyResponse = await fetch(
      `http://127.0.0.1:${port}/api/creative-hub/threads/${threadId}/assets/${assetId}/apply`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          targetNovelId: novelId,
        }),
      },
    );
    assert.equal(applyResponse.status, 200);
    const applyPayload = await applyResponse.json();
    assert.equal(applyPayload.success, true);
    assert.equal(applyPayload.data.draftAsset.status, "applied");
    assert.equal(applyPayload.data.applyRecords.length, 1);
    assert.equal(applyPayload.data.applyRecords[0].targetType, "world");
    assert.equal(applyPayload.data.applyRecords[0].action, "create");
    worldId = applyPayload.data.applyRecords[0].targetId;

    const updatedNovel = await prisma.novel.findUnique({
      where: { id: novelId },
      select: {
        worldId: true,
      },
    });
    assert.equal(updatedNovel.worldId, worldId);

    const createdWorld = await prisma.world.findUnique({
      where: { id: worldId },
      select: {
        name: true,
        description: true,
        factions: true,
      },
    });
    assert.equal(createdWorld.name, "雾港");
    assert.equal(createdWorld.description, "一座被雾与旧权力结构笼罩的海港都市。");
    assert.equal(createdWorld.factions, "审判局、航运同盟、下城帮派");

    const applyRecordsResponse = await fetch(`http://127.0.0.1:${port}/api/creative-hub/threads/${threadId}/apply-records`);
    assert.equal(applyRecordsResponse.status, 200);
    const applyRecordsPayload = await applyRecordsResponse.json();
    assert.equal(applyRecordsPayload.success, true);
    assert.equal(applyRecordsPayload.data.length, 1);
    assert.equal(applyRecordsPayload.data[0].targetId, worldId);
  } finally {
    await safeDeleteCreativeHubThread(threadId);
    await safeDeleteNovelFixture(novelId, worldId);
    await safeDeleteWorkflowFixture(templateId);
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
