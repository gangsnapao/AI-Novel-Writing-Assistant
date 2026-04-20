const test = require("node:test");
const assert = require("node:assert/strict");

const {
  normalizeToSimplifiedChinese,
} = require("../dist/services/novel/runtime/chineseScriptNormalization.js");

test("normalizeToSimplifiedChinese converts traditional chapter prose to simplified Chinese", () => {
  const result = normalizeToSimplifiedChinese(
    "大地在顫抖。並非地震，而是一種沉重、規律、且充滿壓迫感的律動。",
  );

  assert.equal(result.converted, true);
  assert.equal(result.content, "大地在颤抖。并非地震，而是一种沉重、规律、且充满压迫感的律动。");
});

test("normalizeToSimplifiedChinese keeps simplified text unchanged", () => {
  const result = normalizeToSimplifiedChinese("主角保持冷静分析，继续推进战术解题。");

  assert.equal(result.converted, false);
  assert.equal(result.content, "主角保持冷静分析，继续推进战术解题。");
});
