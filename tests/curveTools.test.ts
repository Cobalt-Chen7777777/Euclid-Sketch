import assert from "node:assert/strict";
import test from "node:test";

import {
  findExtrema,
  findZeros,
  functionValue,
  inDomain,
  intersections,
  pickOnCurve,
  slopeAt,
  slopeText,
  tangentLine,
} from "../src/model/curveTools";
import type { FunctionShape } from "../src/model/types";

const fn = (expr: string, patch: Partial<FunctionShape> = {}): FunctionShape => ({
  id: expr, type: "function", expr, xRange: [-10, 10], color: "#000", ...patch,
});

test("求值与定义域", () => {
  assert.equal(functionValue(fn("x^2"), 3), 9);
  assert.equal(inDomain(fn("x", { domain: [-2, 2] }), 3), false);
  assert.equal(inDomain(fn("x", { domain: [-2, 2] }), 1), true);
  // 没设定义域就是「哪里能算就画到哪里」
  assert.equal(inDomain(fn("x"), 99), true);
});

test("数值求导：x^2 在 1 处斜率 2", () => {
  const m = slopeAt(fn("x^2"), 1)!;
  assert.ok(Math.abs(m - 2) < 1e-3, String(m));
  const m2 = slopeAt(fn("sin(x)"), 0)!;
  assert.ok(Math.abs(m2 - 1) < 1e-3, String(m2));
});

test("取点：点在曲线附近才算命中", () => {
  const shapes = [fn("x^2")];
  const hit = pickOnCurve(shapes, { x: 2, y: 4.2 }, 0.5);
  assert.ok(hit);
  assert.equal(hit.point.y, 4);
  assert.equal(pickOnCurve(shapes, { x: 2, y: 8 }, 0.5), null);
});

test("切线过点且方向等于斜率", () => {
  const line = tangentLine(fn("x^2"), { x: 1, y: 1 }, 2, "#000")!;
  const m = (line.y2 - line.y1) / (line.x2 - line.x1);
  assert.ok(Math.abs(m - 2) < 1e-3, String(m));
  assert.ok(Math.abs((line.y1 - 1) - 2 * (line.x1 - 1)) < 1e-3);
  assert.equal(slopeText(2), "k = 2");
});

test("交点：y = x 与 y = x^2 在 0 和 1", () => {
  const pts = intersections(fn("x"), fn("x^2", { id: "b" }));
  // -0 与 0 在严格比较里不相等，先归零
  const xs = pts.map((p) => { const v = Math.round(p.x * 1000) / 1000; return v === 0 ? 0 : v; }).sort((a, b) => a - b);
  assert.deepEqual(xs, [0, 1]);
});

test("交点：平行线没有交点", () => {
  assert.deepEqual(intersections(fn("x"), fn("x+1", { id: "b" })), []);
});

test("交点只找共同定义域里的", () => {
  const pts = intersections(fn("x", { domain: [0, 2] }), fn("x-1", { id: "b", domain: [0, 2] }));
  assert.ok(pts.length === 0);
  const pts2 = intersections(fn("x", { domain: [-2, 2] }), fn("-x+2", { id: "c", domain: [-2, 2] }));
  assert.equal(Math.round(pts2[0]!.x), 1);
});

test("分段函数：按所在段求值与求导", () => {
  const piecewise: FunctionShape = {
    id: "pw", type: "function", expr: "x^2, x<0; x, x>=0", xRange: [-5, 5], color: "#000",
    pieces: [
      { expr: "x^2", from: -Infinity, to: 0, toOpen: true },
      { expr: "x", from: 0, to: Infinity },
    ],
  };
  assert.equal(functionValue(piecewise, -2), 4);
  assert.equal(functionValue(piecewise, 3), 3);
  assert.ok(inDomain(piecewise, -2));
  const m = slopeAt(piecewise, 2)!;
  assert.ok(Math.abs(m - 1) < 1e-3, String(m));
});

test("零点：x^2-4 在 ±2", () => {
  const xs = findZeros(fn("x^2-4", { xRange: [-5, 5] })).sort((a, b) => a - b);
  assert.equal(xs.length, 2);
  assert.ok(Math.abs(xs[0]! + 2) < 1e-6, String(xs[0]));
  assert.ok(Math.abs(xs[1]! - 2) < 1e-6, String(xs[1]));
});

test("零点：sin(x) 在一个周期里只有 0 和 π", () => {
  const xs = findZeros(fn("sin(x)", { xRange: [0.1, 3.5] }));
  assert.equal(xs.length, 1);
  assert.ok(Math.abs(xs[0]! - Math.PI) < 1e-6, String(xs[0]));
});

test("零点：垂直渐近线不会被当成零点", () => {
  assert.deepEqual(findZeros(fn("1/x", { xRange: [-2, 2] })), []);
});

test("零点：只在自己的定义域里找", () => {
  const xs = findZeros(fn("x^2-4", { xRange: [-5, 5], domain: [0, 5] }));
  assert.equal(xs.length, 1);
  assert.ok(Math.abs(xs[0]! - 2) < 1e-6);
});

test("极值：x^2-4 在 0 处取极小 -4", () => {
  const list = findExtrema(fn("x^2-4", { xRange: [-5, 5] }));
  assert.equal(list.length, 1);
  assert.equal(list[0]!.kind, "min");
  assert.ok(Math.abs(list[0]!.x) < 1e-3, String(list[0]!.x));
  assert.ok(Math.abs(list[0]!.y + 4) < 1e-3, String(list[0]!.y));
});

test("极值：-x^2 在 0 处取极大 0", () => {
  const list = findExtrema(fn("-x^2", { xRange: [-3, 3] }));
  assert.equal(list.length, 1);
  assert.equal(list[0]!.kind, "max");
  assert.ok(Math.abs(list[0]!.x) < 1e-3);
});

test("极值：一次函数没有极值", () => {
  assert.deepEqual(findExtrema(fn("2x+1")), []);
});
