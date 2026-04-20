const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..", "..");
const serverRoot = path.resolve(repoRoot, "server");
const seedDatabasePath = path.resolve(serverRoot, "dev.db");

function setupTempSqliteDatabase() {
  if (!fs.existsSync(seedDatabasePath)) {
    throw new Error(`seed database not found: ${seedDatabasePath}`);
  }
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "character-dynamics-"));
  const databasePath = path.join(tempDir, "character-dynamics.db");
  fs.copyFileSync(seedDatabasePath, databasePath);
  return {
    tempDir,
    databaseUrl: `file:${databasePath.replace(/\\/g, "/")}`,
  };
}

test("rebuildDynamics dedupes duplicate character-volume assignments from projection output", async () => {
  const { tempDir, databaseUrl } = setupTempSqliteDatabase();
  const originalDatabaseUrl = process.env.DATABASE_URL;

  process.env.DATABASE_URL = databaseUrl;
  global.prisma = undefined;

  const prismaModulePath = path.join(serverRoot, "dist", "db", "prisma.js");
  const llmModulePath = path.join(serverRoot, "dist", "services", "novel", "dynamics", "characterDynamicsLlm.js");
  const serviceModulePath = path.join(serverRoot, "dist", "services", "novel", "dynamics", "CharacterDynamicsMutationService.js");

  delete require.cache[prismaModulePath];
  delete require.cache[llmModulePath];
  delete require.cache[serviceModulePath];

  const { prisma } = require(prismaModulePath);
  const characterDynamicsLlm = require(llmModulePath);
  const { CharacterDynamicsMutationService } = require(serviceModulePath);

  const originalGenerateVolumeProjection = characterDynamicsLlm.generateVolumeProjection;

  characterDynamicsLlm.generateVolumeProjection = async () => ({
    assignments: [
      {
        characterName: "沈砚",
        volumeSortOrder: 1,
        roleLabel: "表线执棋者",
        responsibility: "负责拉开第一卷冲突",
        appearanceExpectation: "前三章必须出场",
        plannedChapterOrders: [1, 2],
        isCore: true,
        absenceWarningThreshold: 2,
        absenceHighRiskThreshold: 4,
      },
      {
        characterName: "沈砚",
        volumeSortOrder: 1,
        roleLabel: "暗线执棋者",
        responsibility: "负责接管第一卷暗线推进",
        appearanceExpectation: "前四章持续露面",
        plannedChapterOrders: [1, 3, 4],
        isCore: false,
        absenceWarningThreshold: 3,
        absenceHighRiskThreshold: 5,
      },
    ],
    factionTracks: [],
    relationStages: [],
  });

  try {
    const novel = await prisma.novel.create({
      data: {
        title: "角色动态去重测试",
        description: "验证角色卷职责重复写入不会触发唯一约束",
      },
    });

    await prisma.character.create({
      data: {
        novelId: novel.id,
        name: "沈砚",
        role: "主角",
      },
    });

    const volume = await prisma.volumePlan.create({
      data: {
        novelId: novel.id,
        sortOrder: 1,
        title: "第一卷",
      },
    });

    await prisma.volumeChapterPlan.createMany({
      data: [
        {
          volumeId: volume.id,
          chapterOrder: 1,
          title: "第1章",
          summary: "开场",
        },
        {
          volumeId: volume.id,
          chapterOrder: 2,
          title: "第2章",
          summary: "推进",
        },
        {
          volumeId: volume.id,
          chapterOrder: 3,
          title: "第3章",
          summary: "反压",
        },
        {
          volumeId: volume.id,
          chapterOrder: 4,
          title: "第4章",
          summary: "转折",
        },
      ],
    });

    const service = new CharacterDynamicsMutationService({
      getOverview: async () => ({ novelId: novel.id }),
    });

    await service.rebuildDynamics(novel.id);

    const assignments = await prisma.characterVolumeAssignment.findMany({
      where: { novelId: novel.id },
    });

    assert.equal(assignments.length, 1);
    assert.equal(assignments[0].roleLabel, "暗线执棋者");
    assert.equal(assignments[0].responsibility, "负责接管第一卷暗线推进");
    assert.equal(assignments[0].appearanceExpectation, "前四章持续露面");
    assert.equal(assignments[0].plannedChapterOrdersJson, JSON.stringify([1, 3, 4]));
    assert.equal(assignments[0].isCore, false);
    assert.equal(assignments[0].absenceWarningThreshold, 3);
    assert.equal(assignments[0].absenceHighRiskThreshold, 5);
  } finally {
    characterDynamicsLlm.generateVolumeProjection = originalGenerateVolumeProjection;
    await prisma.$disconnect();
    process.env.DATABASE_URL = originalDatabaseUrl;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
