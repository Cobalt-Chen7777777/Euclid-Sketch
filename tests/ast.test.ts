import assert from "node:assert/strict";
import test from "node:test";

import { differentiate } from "../src/model/ast";
import { compileExpr } from "../src/model/expr";

const d = (s: string): string | null => differentiate(s);

test("多项式", () => {
  assert.equal(d("x^2"), "2 * x");
  assert.equal(d("x^3"), "3 * x ^ 2");
  assert.equal(d("2x + 1"), "2");
  assert.equal(d("x^2 + sin(x)"), "2 * x + cos(x)");
  assert.equal(d("5"), "0");
  assert.equal(d("x"), "1");
});

test("三角函数与指数对数", () => {
  assert.equal(d("sin(x)"), "cos(x)");
  assert.equal(d("cos(x)"), "-sin(x)");
  assert.equal(d("tan(x)"), "1 / cos(x) ^ 2");
  assert.equal(d("ln(x)"), "1 / x");
  assert.equal(d("exp(x)"), "exp(x)");
  assert.equal(d("sqrt(x)"), "1 / (2 * sqrt(x))");
  assert.equal(d("log(x, 2)"), "1 / (x * ln(2))");
});

test("不可导的函数给出 null，不抛错", () => {
  assert.equal(d("floor(x)"), null);
  assert.equal(d("x +"), null);
  assert.equal(d("sin("), null);
});

test("导函数的数值与数值求导一致", () => {
  const cases = ["x^3 - 2x + 1", "sin(x) * x", "exp(2x)", "ln(x^2 + 1)", "tan(x)", "sqrt(x + 2)"];
  for (const expr of cases) {
    const text = d(expr);
    assert.ok(text, `${expr} 应该能求导`);
    const f = compileExpr(expr);
    const df = compileExpr(text!);
    for (const x of [-1.5, -0.4, 0.7, 1.3, 2.2]) {
      if (expr.includes("ln") || expr.includes("sqrt")) {
        // 定义域外跳过
        if (!Number.isFinite(f({ x }))) continue;
      }
      const h = 1e-6;
      const numeric = (f({ x: x + h }) - f({ x: x - h })) / (2 * h);
      const symbolic = df({ x });
      if (!Number.isFinite(numeric) || !Number.isFinite(symbolic)) continue;
      assert.ok(Math.abs(numeric - symbolic) < 1e-3 * Math.max(1, Math.abs(numeric)),
        `${expr} 在 x=${x}：符号 ${symbolic}，数值 ${numeric}`);
    }
  }
});

test("输出的文本能被求值器重新解析", () => {
  const text = d("x * sin(x)")!;
  const f = compileExpr(text);
  assert.ok(Number.isFinite(f({ x: 1 })));
});
