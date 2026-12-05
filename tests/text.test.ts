import assert from "node:assert/strict";
import test from "node:test";
import { describeShape } from "../src/model/describe";
import { hitTest } from "../src/model/geometry";
import { shapeBBox, translateShape } from "../src/model/lasso";
import type { TextShape } from "../src/model/types";

const shape = (patch: Partial<TextShape> = {}): TextShape => ({
  id: "t1",
  type: "text",
  x: 0,
  y: 0,
  text: "AB",
  size: 1,
  color: "#000",
  ...patch,
});

test("文字的描述带上内容", () => {
  assert.equal(describeShape(shape()), "文字「AB」");
});

test("公式的描述标明是公式", () => {
  assert.equal(describeShape(shape({ latex: true, text: "x^2" })), "公式 x^2");
});

test("命中文字包围盒内部", () => {
  assert.equal(hitTest(shape(), { x: 0.5, y: 0 }, 0.01), true);
});

test("远离文字时不命中", () => {
  assert.equal(hitTest(shape(), { x: 5, y: 5 }, 0.01), false);
});

test("套索包围盒覆盖文字", () => {
  const b = shapeBBox(shape());
  assert.ok(b.x2 > b.x1);
  assert.ok(b.y2 > b.y1);
});

test("平移文字同时移动锚点", () => {
  const moved = translateShape(shape(), 1, 2) as TextShape;
  assert.equal(moved.x, 1);
  assert.equal(moved.y, 2);
});

test("居中的文字包围盒以锚点为中心", () => {
  const b = shapeBBox(shape({ align: "center" }));
  assert.ok(Math.abs(b.x1 + b.x2) < 1e-9);
});
