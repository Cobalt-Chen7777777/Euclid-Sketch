import assert from "node:assert/strict";
import test from "node:test";
import { loadFolders, saveFolders } from "../../src/ai/folders";

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
};

test("保存后读回文件夹", () => {
  const s = memory();
  saveFolders([{ id: "f1", name: "函数" }], s);
  assert.deepEqual(loadFolders(s), [{ id: "f1", name: "函数" }]);
});

test("损坏数据回退为空", () => {
  const s = memory();
  s.setItem("mathsketch.ai.folders.v1", "{坏");
  assert.deepEqual(loadFolders(s), []);
});
