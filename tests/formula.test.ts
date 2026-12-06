import assert from "node:assert/strict";
import test from "node:test";

import { parseFormula } from "../src/model/formula";

const kindOf = (src: string): string => parseFormula(src, "#000").kind;

test("基础函数都能解析成曲线", () => {
  for (const e of ["sin(x)", "cos(x)", "tan(x)", "sqrt(x)", "ln(x)", "log(x)", "abs(x)", "exp(x)", "asin(x)", "atan(x)"]) {
    assert.equal(kindOf(e), "function", e);
  }
});

test("省略括号的函数写法会被补上括号，而不是变成未知变量", () => {
  const r = parseFormula("sin x", "#000");
  assert.equal(r.kind, "function");
  assert.equal((r as { shape: { expr: string } }).shape.expr, "sin(x)");
  const t = parseFormula("tan 45°", "#000");
  assert.equal(t.kind, "function");
});

test("写成未知变量时给提示，而不是一条看不见的空曲线", () => {
  const r = parseFormula("sinx", "#000");
  assert.equal(r.kind, "error");
  assert.ok((r as { message: string }).message.includes("sin(x)"), (r as { message: string }).message);
});
