import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeBaseUrl,
  validateConfig,
  AI_PRESETS,
  defaultAiConfig,
  loadAiConfig,
  saveAiConfig,
  clearAiKey,
} from "../../src/ai/config";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  } as Storage;
}

test("接口地址：去掉末尾斜杠", () => {
  assert.equal(normalizeBaseUrl("https://p.com/v1/"), "https://p.com/v1");
});

test("接口地址：误填完整路径时去掉", () => {
  assert.equal(normalizeBaseUrl("https://p.com/v1/chat/completions"), "https://p.com/v1");
});

test("接口地址：首尾空白被裁掉", () => {
  assert.equal(normalizeBaseUrl("  https://p.com  "), "https://p.com");
});

test("接口地址：非本机的 http 被拒绝", () => {
  assert.equal(
    validateConfig({ baseUrl: "http://p.com/v1", model: "m", apiKey: "k" }),
    "接口地址必须是 https",
  );
});

test("接口地址：本机回环的 http 允许", () => {
  assert.equal(validateConfig({ baseUrl: "http://127.0.0.1:8080/v1", model: "m", apiKey: "k" }), null);
});

test("配置：缺少 Key 时不能启用", () => {
  assert.equal(
    validateConfig({ baseUrl: "https://p.com/v1", model: "m", apiKey: " " }),
    "还没有填写 API Key",
  );
});

test("预设：DeepSeek 与 DashScope 各一条，地址是 https", () => {
  assert.deepEqual(AI_PRESETS.map((p) => p.id), ["deepseek", "dashscope"]);
  for (const p of AI_PRESETS) assert.ok(p.baseUrl.startsWith("https://"));
});

test("配置：完整时没有错误", () => {
  assert.equal(validateConfig({ baseUrl: "https://p.com/v1", model: "m", apiKey: "k" }), null);
});

test("默认配置：关闭、带内置预设、当前是数学", () => {
  const c = loadAiConfig(memoryStorage());
  assert.equal(c.enabled, false);
  assert.ok(c.presets.some((p) => p.id === "math"));
  assert.equal(c.activePresetId, "math");
});

test("默认值与 defaultAiConfig 一致", () => {
  assert.deepEqual(loadAiConfig(memoryStorage()), defaultAiConfig());
});

test("存储损坏时回退默认值且不抛错", () => {
  const storage = memoryStorage();
  storage.setItem("mathsketch.ai.v1", "{不是 JSON");
  assert.equal(loadAiConfig(storage).enabled, false);
});

test("保存后能读回，Key 原样保留", () => {
  const storage = memoryStorage();
  saveAiConfig({ ...defaultAiConfig(), enabled: true, apiKey: "sk-abc" }, storage);
  const c = loadAiConfig(storage);
  assert.equal(c.enabled, true);
  assert.equal(c.apiKey, "sk-abc");
});

test("清除 Key 后 Key 为空、预设保留", () => {
  const storage = memoryStorage();
  saveAiConfig(
    { ...defaultAiConfig(), enabled: true, apiKey: "sk-abc", activePresetId: "socratic" },
    storage,
  );
  clearAiKey(storage);
  const c = loadAiConfig(storage);
  assert.equal(c.apiKey, "");
  assert.equal(c.activePresetId, "socratic");
  assert.ok(c.presets.some((p) => p.id === "socratic"));
});

test("旧版 stage/style 迁移到数学预设", () => {
  const storage = memoryStorage();
  storage.setItem("mathsketch.ai.v1", JSON.stringify({ stage: "初中", style: "严谨" }));
  const c = loadAiConfig(storage);
  const math = c.presets.find((p) => p.id === "math");
  assert.equal(math?.stage, "middle");
  assert.deepEqual(math?.styles, ["rigorous"]);
});

test("预设 id 失效时回退到第一条", () => {
  const storage = memoryStorage();
  saveAiConfig({ ...defaultAiConfig(), activePresetId: "missing" }, storage);
  const c = loadAiConfig(storage);
  assert.equal(c.activePresetId, c.presets[0]?.id);
});

test("上下文字段越界时被钳制", () => {
  const storage = memoryStorage();
  storage.setItem("mathsketch.ai.v1", JSON.stringify({ contextTurns: 999, temperature: -5 }));
  const c = loadAiConfig(storage);
  assert.equal(c.contextTurns, 20);
  assert.equal(c.temperature, 0);
});
