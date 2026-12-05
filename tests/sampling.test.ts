import assert from "node:assert/strict";
import test from "node:test";
import { sampleFunctionInView } from "../src/model/sampling";
import { sampleImplicitInView } from "../src/model/implicit";
import type { FunctionShape, ImplicitShape } from "../src/model/types";

const fn = (patch: Partial<FunctionShape> = {}): FunctionShape => ({
  id: "f1",
  type: "function",
  expr: "sin(x)",
  xRange: [-10, 10],
  color: "#2563eb",
  ...patch,
});

test("按视口采样：曲线延伸到视口之外，不会在 ±10 处断掉", () => {
  const pts = sampleFunctionInView(fn(), { xRange: [-200, 200] });
  const xs = pts.map((p) => p.x);
  assert.ok(Math.min(...xs) < -200);
  assert.ok(Math.max(...xs) > 200);
});

test("视口越大，采样覆盖的范围越大", () => {
  const near = sampleFunctionInView(fn(), { xRange: [-10, 10] });
  const far = sampleFunctionInView(fn(), { xRange: [-500, 500] });
  const span = (list: { x: number }[]) => Math.max(...list.map((p) => p.x)) - Math.min(...list.map((p) => p.x));
  assert.ok(span(far) > span(near) * 10);
});

test("小幅平移命中同一份采样缓存", () => {
  const a = sampleFunctionInView(fn(), { xRange: [-10, 10] });
  const b = sampleFunctionInView(fn(), { xRange: [-9.8, 10.2] });
  assert.equal(a, b);
});

test("跨越缓存窗口后会重新采样", () => {
  const a = sampleFunctionInView(fn(), { xRange: [-10, 10] });
  const b = sampleFunctionInView(fn(), { xRange: [20, 40] });
  assert.notEqual(a, b);
});

const implicit = (patch: Partial<ImplicitShape> = {}): ImplicitShape => ({
  id: "i1",
  type: "implicit",
  expr: "x*y-1",
  xRange: [-10, 10],
  yRange: [-10, 10],
  color: "#2563eb",
  ...patch,
});

test("隐函数按视口采样：曲线延伸到固定方框之外", () => {
  const segs = sampleImplicitInView(implicit(), { xRange: [-100, 100], yRange: [-60, 60] }, 60);
  const xs = segs.flatMap(([a, b]) => [a.x, b.x]);
  assert.ok(xs.some((x) => Math.abs(x) > 10));
});

test("隐函数的小幅平移复用缓存", () => {
  const a = sampleImplicitInView(implicit(), { xRange: [-10, 10], yRange: [-6, 6] }, 60);
  const b = sampleImplicitInView(implicit(), { xRange: [-9.8, 10.2], yRange: [-6, 6] }, 60);
  assert.equal(a, b);
});

test("宽视野按屏幕尺度定容差，点数不会爆炸", () => {
  const pts = sampleFunctionInView(
    fn(),
    { xRange: [-2000, 2000], yRange: [-1200, 1200], height: 760 },
  );
  assert.ok(pts.length > 1000);
  assert.ok(pts.length < 6000, `points=${pts.length}`);
});

test("陡峭函数的屏外段不加密", () => {
  const pts = sampleFunctionInView(
    fn({ expr: "x^3" }),
    { xRange: [-2000, 2000], yRange: [-1200, 1200], height: 760 },
  );
  assert.ok(pts.length < 4000, `points=${pts.length}`);
});
