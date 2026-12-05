import assert from "node:assert/strict";
import test from "node:test";
import { parseDraw } from "../../src/ai/drawGrammar";

test("函数命令", () => {
  const doc = parseDraw('func("sin(x)")');
  assert.equal(doc.errors.length, 0);
  assert.deepEqual(doc.commands[0], { name: "func", args: ["sin(x)"], line: 1 });
});

test("参数方程带区间", () => {
  const doc = parseDraw('param("cos(t)", "sin(t)", 0, 6.283)');
  assert.equal(doc.commands[0]?.name, "param");
  assert.equal(doc.commands[0]?.args.length, 4);
});

test("数字支持负号与小数", () => {
  const doc = parseDraw("point(-1.5, 2)");
  assert.equal(doc.commands[0]?.args[0], -1.5);
});

test("字符串里可以有逗号和括号", () => {
  const doc = parseDraw('text("f(x,y) = x", 1, 2)');
  assert.equal(doc.commands[0]?.args[0], "f(x,y) = x");
});

test("分号与换行都是语句结束", () => {
  assert.equal(parseDraw("point(1,1); point(2,2)\npoint(3,3)").commands.length, 3);
});

test("中文标点按半角处理", () => {
  const doc = parseDraw("point（1，2）；point(3,4)");
  assert.equal(doc.commands.length, 2);
});

test("未知命令记为错误并跳过", () => {
  const doc = parseDraw("blast(1)\npoint(1,2)");
  assert.equal(doc.errors[0]?.message, "不认识的命令：blast");
  assert.equal(doc.commands.length, 1);
});

test("错误带行号", () => {
  assert.equal(parseDraw("point(1)\nblast()").errors.at(-1)?.line, 2);
});

test("注释被忽略", () => {
  assert.equal(parseDraw("/* 不要画 */ point(1,2)").commands.length, 1);
});

test("缺少右括号时报格式错误", () => {
  assert.equal(parseDraw("point(1,2").errors[0]?.message, "命令格式应为 名称(参数)");
});

test("参数不是数字时报错", () => {
  assert.equal(parseDraw("point(abc, 2)").errors[0]?.message, "参数应该是数字");
});
