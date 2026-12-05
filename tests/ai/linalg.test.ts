import assert from "node:assert/strict";
import test from "node:test";
import { runLinalg, runLinalgAsync } from "../../src/ai/linalg";

test("行列式", () => {
  const r = runLinalg("det: 1,2;3,4");
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.lines, ["det = -2"]);
});

test("分数运算保持精确", () => {
  assert.deepEqual(runLinalg("det: 1,1/2;1/3,1").lines, ["det = 5/6"]);
});

test("秩与行最简形", () => {
  const r = runLinalg("rank: 1,2;2,4\nrref: 1,2;2,4");
  assert.equal(r.lines[0], "rank = 1");
  assert.equal(r.lines[1], "rref = [1,2;0,0]");
});

test("逆矩阵", () => {
  assert.deepEqual(runLinalg("inv: 1,2;3,4").lines, ["inv = [-2,1;3/2,-1/2]"]);
});

test("转置与迹", () => {
  const r = runLinalg("transpose: 1,2,3;4,5,6\ntrace: 1,2;3,4");
  assert.equal(r.lines[0], "transpose = [1,4;2,5;3,6]");
  assert.equal(r.lines[1], "trace = 5");
});

test("矩阵相乘", () => {
  const r = runLinalg("mul: A=1,2;3,4 | B=5,6;7,8");
  assert.deepEqual(r.lines, ["mul = [19,22;43,50]"]);
});

test("解线性方程组", () => {
  const r = runLinalg("solve: A=2,1;1,3 | b=1;2");
  assert.deepEqual(r.lines, ["solve = [1/5;3/5]"]);
});

test("特征多项式", () => {
  assert.deepEqual(runLinalg("charpoly: 1,2;3,4").lines, ["charpoly = λ^2 - 5λ - 2"]);
});

test("不可逆时报错", () => {
  const r = runLinalg("inv: 1,2;2,4");
  assert.equal(r.lines.length, 0);
  assert.match(r.errors[0] ?? "", /不可逆/);
});

test("字母元素会被拒绝", () => {
  const r = runLinalg("det: x,1;1,x");
  assert.equal(r.lines.length, 0);
  assert.match(r.errors[0] ?? "", /不是数值/);
});

test("未知命令只跳过这一条", () => {
  const r = runLinalg("foo: 1\nrank: 1,2;2,4");
  assert.equal(r.errors.length, 1);
  assert.deepEqual(r.lines, ["rank = 1"]);
});

test("符号：因式分解 / 展开 / 化简 / 代入", async () => {
  const factor = await runLinalgAsync("factor: x^2-1");
  assert.deepEqual(factor.lines, ["factor = (x-1)*(x+1)"]);
  const expand = await runLinalgAsync("expand: (x+1)^2");
  assert.deepEqual(expand.lines, ["expand = x^2 + 2*x + 1"]);
  const simplify = await runLinalgAsync("simplify: x+x");
  assert.deepEqual(simplify.lines, ["simplify = 2*x"]);
  const subst = await runLinalgAsync("subst: x^2+y | x=3");
  assert.deepEqual(subst.lines, ["subst = y + 9"]);
  const square = await runLinalgAsync("factor: x^2+2*x+1");
  assert.deepEqual(square.lines, ["factor = (x+1)^2"]);
});
