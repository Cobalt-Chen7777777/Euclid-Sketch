import assert from "node:assert/strict";
import test from "node:test";
import { charWidth, textBox, textHeight, textWidth } from "../../src/model/textMetrics";
import type { TextShape } from "../../src/model/types";

const text = (patch: Partial<TextShape> = {}): TextShape => ({
  id: "t1",
  type: "text",
  x: 0,
  y: 0,
  text: "AB",
  size: 1,
  color: "#000",
  ...patch,
});

test("中文按一个字宽，拉丁按窄字宽", () => {
  assert.equal(charWidth("题"), 1);
  assert.equal(charWidth("A"), 0.55);
});

test("宽度取最长的一行", () => {
  assert.equal(textWidth("A\nAB", 1), 1.1);
});

test("多行的行高按倍数累加", () => {
  assert.equal(textHeight("A\nB", 2), 5);
});

test("左对齐：包围盒从锚点向右", () => {
  const b = textBox(text());
  assert.equal(b.x1, 0);
  assert.ok(b.x2 > 0);
  assert.ok(b.y1 < 0 && b.y2 > 0);
});

test("居中对齐：左右各一半", () => {
  const b = textBox(text({ align: "center" }));
  assert.ok(Math.abs(b.x1 + b.x2) < 1e-9);
});

test("公式用排版尺寸估算", () => {
  const b = textBox(text({ latex: true, svgW: 2000, svgH: 1000, size: 2 }));
  assert.equal(b.x2 - b.x1, 4);
});
