import assert from "node:assert/strict";
import test from "node:test";

import { saveDoc } from "../src/io/autosave";
import { DEFAULT_DOCUMENT, type SketchDocument } from "../src/model/types";

const DOC_KEY = "mathsketch.doc.v2";

function fakeStorage(limit: number, fail = false) {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (fail) throw new Error("QuotaExceededError");
      if (v.length > limit) throw new Error("QuotaExceededError");
      map.set(k, v);
    },
    removeItem: (k: string) => { map.delete(k); },
  };
  (globalThis as { localStorage?: unknown }).localStorage = storage;
  return map;
}

test("正常文档写入成功并返回 ok", () => {
  const map = fakeStorage(2_000_000);
  assert.equal(saveDoc(structuredClone(DEFAULT_DOCUMENT)), "ok");
  assert.ok(map.get(DOC_KEY)?.includes("\"shapes\""));
});

test("超过 1.6MB 上限时返回 too-large 且不写盘", () => {
  const map = fakeStorage(2_000_000);
  const doc: SketchDocument = structuredClone(DEFAULT_DOCUMENT);
  doc.shapes.push({ id: "img", type: "image", x: 0, y: 0, w: 1, h: 1, src: "x".repeat(1_700_000), color: "#000" });
  assert.equal(saveDoc(doc), "too-large");
  assert.equal(map.get(DOC_KEY), undefined);
});

test("存储满时返回 storage 而不是静默失败", () => {
  fakeStorage(2_000_000, true);
  assert.equal(saveDoc(structuredClone(DEFAULT_DOCUMENT)), "storage");
});
