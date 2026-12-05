import assert from "node:assert/strict";
import test from "node:test";
import { runTools } from "../../src/ai/toolRun";

test("calc 块返回数值结果", async () => {
  const r = await runTools("先算\n[[calc]]\n3*4\n[[/calc]]", 0);
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0]?.kind, "calc");
  assert.equal(r.events[0]?.ok, true);
  assert.equal(r.events[0]?.summary, "12");
});

test("calc 块里无法求值的表达式记为失败", async () => {
  const r = await runTools("[[calc]]\nsin(\n[[/calc]]", 0);
  assert.equal(r.events[0]?.ok, false);
  assert.match(r.events[0]?.summary ?? "", /无法计算/);
});

test("calc 块里结果不是有限数时记为失败", async () => {
  const r = await runTools("[[calc]] 1/0 [[/calc]]", 0);
  assert.equal(r.events[0]?.ok, false);
});

test("calc 块里含变量的表达式记为失败", async () => {
  const r = await runTools("[[calc]] sin(x) [[/calc]]", 0);
  assert.equal(r.events[0]?.ok, false);
});

test("draw 块的图形进入结果", async () => {
  const r = await runTools("[[draw]]\npoint(1, 2)\n[[/draw]]", 0);
  assert.equal(r.shapes.length, 1);
  assert.equal(r.events[0]?.kind, "draw");
  assert.equal(r.events[0]?.ok, true);
});

test("回灌消息列出每个块的结果", async () => {
  const r = await runTools("[[calc]] 2+2 [[/calc]]\n[[draw]] blast(1) [[/draw]]", 0);
  assert.match(r.feedback, /第 1 块（calc）：4/);
  assert.match(r.feedback, /不认识的命令：blast/);
});

test("没有工具块时没有事件也没有回灌", async () => {
  const r = await runTools("直接回答，不调用工具", 0);
  assert.deepEqual(r.events, []);
  assert.equal(r.feedback, "");
});

test("未闭合的块不执行", async () => {
  const r = await runTools("[[calc]] 2+2", 0);
  assert.deepEqual(r.events, []);
  assert.equal(r.feedback, "");
});

test("多个 draw 块累计图形与视口", async () => {
  const r = await runTools("[[draw]] point(1,2) [[/draw]]\n[[draw]] view(-1,1,-1,1) [[/draw]]", 0);
  assert.equal(r.shapes.length, 1);
  assert.deepEqual(r.view, [-1, 1, -1, 1]);
});
