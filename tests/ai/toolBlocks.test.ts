import assert from "node:assert/strict";
import test from "node:test";
import { findToolBlocks } from "../../src/ai/toolBlocks";

test("找出闭合的块", () => {
  const blocks = findToolBlocks("先算\n[[calc]]\n3*4\n[[/calc]]\n完成");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0]?.kind, "calc");
  assert.equal(blocks[0]?.body, "3*4");
});

test("未闭合的块不返回", () => {
  assert.equal(findToolBlocks("[[calc]] 1+1").length, 0);
});

test("开闭标记不配对的块不返回", () => {
  assert.equal(findToolBlocks("[[calc]] 1+1 [[/draw]]").length, 0);
});

test("空块跳过但后面的块照常返回", () => {
  const blocks = findToolBlocks("[[calc]][[/calc]]\n[[calc]] 2\n[[/calc]]");
  assert.deepEqual(blocks.map((b) => b.body), ["2"]);
});

test("多个块按出现顺序返回", () => {
  const blocks = findToolBlocks("[[calc]] a [[/calc]] 文字 [[draw]] b [[/draw]]");
  assert.deepEqual(blocks.map((b) => b.kind), ["calc", "draw"]);
});

test("从指定位置之后开始找", () => {
  const text = "[[calc]] 1 [[/calc]] [[calc]] 2 [[/calc]]";
  const blocks = findToolBlocks(text, text.indexOf("[[calc]] 2"));
  assert.deepEqual(blocks.map((b) => b.body), ["2"]);
});

test("块的下标指向原文", () => {
  const text = "开头 [[calc]] 7 [[/calc]] 结尾";
  const block = findToolBlocks(text)[0];
  assert.equal(text.slice(block?.start, block?.end), "[[calc]] 7 [[/calc]]");
});

test("代码块里的示例不执行", () => {
  const text = "示例：\n```\n[[calc]] 1+1 [[/calc]]\n```\n[[calc]] 2+2 [[/calc]]";
  assert.deepEqual(findToolBlocks(text).map((b) => b.body), ["2+2"]);
});
