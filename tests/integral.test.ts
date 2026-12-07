import assert from "node:assert/strict";
import test from "node:test";

import { definiteIntegral, integralText } from "../src/model/integral";
import type { FunctionShape } from "../src/model/types";

const fn = (expr: string, patch: Partial<FunctionShape> = {}): FunctionShape => ({
  id: expr, type: "function", expr, xRange: [-10, 10], color: "#000", ...patch,
});

test("∫₀¹ x² = 1/3", () => {
  const v = definiteIntegral(fn("x^2"), 0, 1)!;
  assert.ok(Math.abs(v - 1 / 3) < 1e-6, String(v));
});

test("∫₀^π sin = 2", () => {
  const v = definiteIntegral(fn("sin(x)"), 0, Math.PI)!;
  assert.ok(Math.abs(v - 2) < 1e-6, String(v));
});

test("奇函数在对称区间积分为 0", () => {
  const v = definiteIntegral(fn("x^3"), -1, 1)!;
  assert.ok(Math.abs(v) < 1e-9, String(v));
});

test("上下限写反了结果不变", () => {
  const a = definiteIntegral(fn("x^2"), 0, 2)!;
  const b = definiteIntegral(fn("x^2"), 2, 0)!;
  assert.ok(Math.abs(a - b) < 1e-9);
});

test("跨过算不出来的点就返回 null，不给错值", () => {
  assert.equal(definiteIntegral(fn("1/x"), -1, 1), null);
});

test("只算定义域里的那一段", () => {
  const v = definiteIntegral(fn("x", { domain: [0, 2] }), 0, 2)!;
  assert.ok(Math.abs(v - 2) < 1e-6);
});

test("面积文本能写精确值", () => {
  assert.equal(integralText(2 * Math.PI / 3), "∫ = 2π/3");
  assert.equal(integralText(1.2345), "∫ = 1.2345");
});
