import assert from "node:assert/strict";
import test from "node:test";

import { embedText, extractText, isPng } from "../src/io/pngMeta";

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** 拼一个结构合法的 PNG：签名 + 若干块 + IEND（CRC 不校验，随便填） */
function pngWith(chunks: { type: string; data: Uint8Array }[]): Uint8Array {
  const parts: number[] = [...SIG];
  for (const c of chunks) {
    const len = c.data.length;
    parts.push((len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255);
    for (const ch of c.type) parts.push(ch.charCodeAt(0));
    parts.push(...c.data);
    parts.push(0, 0, 0, 0);
  }
  return new Uint8Array(parts);
}

const ihdr = { type: "IHDR", data: new Uint8Array(13) };
const iend = { type: "IEND", data: new Uint8Array(0) };

test("不是 PNG 就原样返回", () => {
  const junk = new Uint8Array([1, 2, 3, 4, 5]);
  assert.equal(isPng(junk), false);
  assert.deepEqual(embedText(junk, "k", "v"), junk);
  assert.equal(extractText(junk, "k"), null);
});

test("写入后能原样读回", () => {
  const png = pngWith([ihdr, iend]);
  const out = embedText(png, "EuclidSketch", '{"v":1,"s":[]}');
  assert.equal(extractText(out, "EuclidSketch"), '{"v":1,"s":[]}');
  // 关键字不同读不到
  assert.equal(extractText(out, "Other"), null);
});

test("中文与换行都能存", () => {
  const text = "第一行\n第二行 π √2";
  const out = embedText(pngWith([ihdr, iend]), "k", text);
  assert.equal(extractText(out, "k"), text);
});

test("重复写入同一关键字只留最新一份", () => {
  const once = embedText(pngWith([ihdr, iend]), "k", "old");
  const twice = embedText(once, "k", "new");
  assert.equal(extractText(twice, "k"), "new");
  // 只剩一个 iTXt 块
  const text = new TextDecoder().decode(twice);
  assert.equal(text.split("iTXt").length - 1, 1);
});

test("IEND 仍然在最后", () => {
  const out = embedText(pngWith([ihdr, iend]), "k", "v");
  assert.equal(new TextDecoder().decode(out.subarray(out.length - 8, out.length - 4)), "IEND");
});
