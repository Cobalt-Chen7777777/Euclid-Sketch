import assert from "node:assert/strict";
import test from "node:test";
import { runDraw } from "../../src/ai/drawRun";
import { isAiLayer, AI_LAYER } from "../../src/model/layers";

test("func 生成带 ai 标记的函数图形", () => {
  const r = runDraw('func("sin(x)")', 0);
  assert.equal(r.errors.length, 0);
  assert.equal(r.shapes.length, 1);
  assert.equal(r.shapes[0]?.type, "function");
  assert.equal(r.shapes[0]?.ai, true);
  assert.equal(r.shapes[0]?.layer, AI_LAYER);
});

test("param 生成参数方程并采用给定区间", () => {
  const r = runDraw('param("cos(t)", "sin(t)", 0, 6.283)', 0);
  assert.equal(r.shapes[0]?.type, "parametric");
  const p = r.shapes[0] as { tRange: [number, number] };
  assert.deepEqual(p.tRange, [0, 6.283]);
});

test("polar 生成极坐标曲线", () => {
  const r = runDraw('polar("1+cos(t)", 0, 6.283)', 0);
  assert.equal(r.shapes[0]?.type, "polar");
});

test("point 与 line 生成对应图形", () => {
  const r = runDraw("point(1, 2); line(0, 0, 3, 4)", 0);
  assert.deepEqual(r.shapes.map((s) => s.type), ["point", "line"]);
});

test("func 也能画圆方程与隐函数", () => {
  assert.equal(runDraw('func("x^2+y^2=4")', 0).shapes[0]?.type, "circle");
  assert.equal(runDraw('func("xy=1")', 0).shapes[0]?.type, "implicit");
});

test("公式无法识别时整块拒绝", () => {
  const r = runDraw('func("sin(")', 0);
  assert.equal(r.shapes.length, 0);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0] ?? "", /无法识别的公式/);
});

test("区间起点不小于终点时整块拒绝", () => {
  const r = runDraw('param("cos(t)", "sin(t)", 5, 1)', 0);
  assert.equal(r.shapes.length, 0);
  assert.match(r.errors[0] ?? "", /区间起点必须小于终点/);
});

test("坐标不是有限数时整块拒绝", () => {
  for (const src of ["point(1e9, 0)", "line(0, 0, 1e9, 0)"]) {
    const r = runDraw(src, 0);
    assert.equal(r.shapes.length, 0);
    assert.equal(r.errors.length, 1);
  }
});

test("每块最多 12 个图形", () => {
  const src = Array.from({ length: 13 }, (_, i) => `point(${i}, 0)`).join("; ");
  const r = runDraw(src, 0);
  assert.equal(r.shapes.length, 0);
  assert.match(r.errors[0] ?? "", /12/);
});

test("AI 图层总数不超过 200", () => {
  const r = runDraw("point(1, 2)", 200);
  assert.equal(r.shapes.length, 0);
  assert.match(r.errors[0] ?? "", /200/);
});

test("clear_ai 单独成块时清空，混在别的命令里被拒", () => {
  assert.equal(runDraw("clear_ai()", 0).clearAi, true);
  const mixed = runDraw("clear_ai()\npoint(1,2)", 0);
  assert.equal(mixed.clearAi, false);
  assert.match(mixed.errors[0] ?? "", /必须单独一个块/);
});

test("view 改变视口且不生成图形", () => {
  const r = runDraw("view(-5, 5, -3, 3)", 0);
  assert.equal(r.shapes.length, 0);
  assert.deepEqual(r.view, [-5, 5, -3, 3]);
});

test("text 生成文字图元", () => {
  const r = runDraw('text("A", 1, 2)', 0);
  assert.equal(r.errors.length, 0);
  assert.equal(r.shapes[0]?.type, "text");
  assert.equal((r.shapes[0] as { text: string }).text, "A");
});

test("AI 图层判定", () => {
  assert.equal(isAiLayer(AI_LAYER), true);
  assert.equal(isAiLayer(0), false);
});
