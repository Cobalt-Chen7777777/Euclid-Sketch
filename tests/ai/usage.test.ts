import assert from "node:assert/strict";
import test from "node:test";
import { addUsage, clearUsage, loadUsage, saveUsage } from "../../src/ai/usage";

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
};

test("按模型累计 token 与次数", () => {
  let table = addUsage({}, "deepseek/deepseek-chat", { prompt: 10, completion: 4, cached: 2 });
  table = addUsage(table, "deepseek/deepseek-chat", { prompt: 5, completion: 1, cached: 0 });
  assert.deepEqual(table["deepseek/deepseek-chat"], { prompt: 15, completion: 5, cached: 2, calls: 2 });
});

test("保存后能读回", () => {
  const storage = memory();
  saveUsage(addUsage({}, "m", { prompt: 1, completion: 2, cached: 0 }), storage);
  assert.equal(loadUsage(storage).m?.completion, 2);
});

test("损坏的数据被忽略", () => {
  const storage = memory();
  storage.setItem("mathsketch.ai.usage.v1", "{不是 JSON");
  assert.deepEqual(loadUsage(storage), {});
});

test("清除后为空", () => {
  const storage = memory();
  saveUsage(addUsage({}, "m", { prompt: 1, completion: 2, cached: 0 }), storage);
  clearUsage(storage);
  assert.deepEqual(loadUsage(storage), {});
});
