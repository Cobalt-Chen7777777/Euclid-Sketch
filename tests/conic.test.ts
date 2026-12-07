import assert from "node:assert/strict";
import test from "node:test";

import { ellipseThrough, hyperbolaThrough, parabolaFrom } from "../src/model/conic";
import { compileExpr } from "../src/model/expr";

/** 把隐函数表达式在某点求值，接近 0 说明点在曲线上 */
function residual(expr: string, x: number, y: number): number {
  return compileExpr(expr)({ x, y });
}

test("椭圆：焦点 (±2,0)、过 (0,3) 就是 x²/13 + y²/9 = 1", () => {
  const c = ellipseThrough({ x: -2, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 3 })!;
  assert.ok(c);
  assert.ok(Math.abs(residual(c.expr, 0, 3)) < 1e-9);
  // 长轴端点 (√13, 0) 也在椭圆上
  assert.ok(Math.abs(residual(c.expr, Math.sqrt(13), 0)) < 1e-9);
  // 中心不在曲线上
  assert.ok(Math.abs(residual(c.expr, 0, 0)) > 1);
});

test("椭圆：2a 不大于焦距时退化，返回 null", () => {
  assert.equal(ellipseThrough({ x: -2, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 0 }), null);
});

test("双曲线：焦点 (±2,0)、过 (2,3)", () => {
  const c = hyperbolaThrough({ x: -2, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 3 })!;
  assert.ok(c);
  assert.ok(Math.abs(residual(c.expr, 2, 3)) < 1e-9);
  // 另一支上的对称点 (2,-3) 也在曲线上
  assert.ok(Math.abs(residual(c.expr, 2, -3)) < 1e-9);
});

test("双曲线：过点在中垂线上时退化，返回 null", () => {
  assert.equal(hyperbolaThrough({ x: -2, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 3 }), null);
});

test("抛物线：焦点 (0,1)、准线 y=-1 就是 x² = 4y", () => {
  const c = parabolaFrom({ x: 0, y: 1 }, { x: -1, y: -1 }, { x: 1, y: -1 })!;
  assert.ok(c);
  assert.ok(Math.abs(residual(c.expr, 0, 0)) < 1e-9);
  assert.ok(Math.abs(residual(c.expr, 2, 1)) < 1e-9);
  assert.ok(Math.abs(residual(c.expr, -2, 1)) < 1e-9);
});

test("抛物线：焦点在准线上时返回 null", () => {
  assert.equal(parabolaFrom({ x: 0, y: -1 }, { x: -1, y: -1 }, { x: 1, y: -1 }), null);
});
