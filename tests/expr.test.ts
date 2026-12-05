import assert from "node:assert/strict";
import test from "node:test";

import { compileExpr } from "../src/model/expr";

const at = (src: string, scope: Record<string, number> = {}): number => compileExpr(src)(scope);

test("四则与乘方", () => {
  assert.equal(at("2+3*4"), 14);
  assert.equal(at("2^3^2"), 512);
  assert.equal(at("-2^2"), -4);
});

test("隐式乘法与省略括号", () => {
  assert.equal(at("2x", { x: 3 }), 6);
  assert.equal(at("sqrt2"), Math.SQRT2);
  assert.equal(at("2|x|", { x: -3 }), 6);
});

test("log 默认以 10 为底，ln 是自然对数", () => {
  assert.equal(at("log(100)"), 2);
  assert.equal(at("ln(e)"), 1);
});

test("log 可以指定底数", () => {
  assert.equal(at("log(8, 2)"), 3);
  assert.ok(Math.abs(at("log(9, 3)") - 2) < 1e-12);
});

test("n 次根：偶数次负数无实解，奇数次给负根", () => {
  assert.equal(at("nroot(2, 9)"), 3);
  assert.ok(Number.isNaN(at("nroot(2, -9)")));
  assert.ok(Math.abs(at("nroot(3, -8)") + 2) < 1e-12);
});

test("分段写法里常见的 abs 与 sign", () => {
  assert.equal(at("abs(-2)+sign(-3)"), 1);
});
