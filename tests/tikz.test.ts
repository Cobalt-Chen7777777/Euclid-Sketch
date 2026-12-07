import assert from "node:assert/strict";
import test from "node:test";

import { toTikz } from "../src/export/tikz";
import type { Viewport } from "../src/canvas/viewport";
import type { Shape } from "../src/model/types";

const view: Viewport = { width: 400, height: 300, xRange: [-5, 5], yRange: [-5, 5] };

test("线段导出成 \\draw … -- …；单位按画布比例算", () => {
  const s: Shape = { id: "l", type: "line", x1: 0, y1: 0, x2: 2, y2: 1, color: "#112233" };
  const { code } = toTikz([s], view);
  assert.ok(code.includes("\\begin{tikzpicture}"));
  assert.ok(code.includes("(0,0) -- (2,1)"));
  // 400px / 10 单位 = 40px；40 × 0.75 = 30bp
  assert.ok(code.includes("x=30bp"));
  assert.ok(code.includes("{rgb,255:red,17;green,34;blue,51}"));
  assert.ok(code.trimEnd().endsWith("\\end{tikzpicture}"));
});

test("圆、点、矩形各自用 TikZ 原语", () => {
  const shapes: Shape[] = [
    { id: "c", type: "circle", cx: 1, cy: 2, r: 1.5, color: "#000000" },
    { id: "p", type: "point", x: 0, y: 0, color: "#000000" },
    { id: "r", type: "rect", x1: -1, y1: -1, x2: 1, y2: 1, color: "#000000" },
  ];
  const { code } = toTikz(shapes, view);
  assert.ok(code.includes("circle [radius=1.5]"));
  assert.ok(code.includes("\\fill") && code.includes("circle [radius=1.6bp]"));
  assert.ok(code.includes("rectangle"));
});

test("虚线带 dashed", () => {
  const s: Shape = { id: "l", type: "line", x1: 0, y1: 0, x2: 1, y2: 0, color: "#000000", dashed: true };
  assert.ok(toTikz([s], view).code.includes("dashed"));
});

test("文字的 LaTeX 特殊字符会转义，公式原样放进 $…$", () => {
  const plain: Shape = { id: "t", type: "text", x: 0, y: 0, text: "50% & a_b", size: 1, color: "#000000" };
  assert.ok(toTikz([plain], view).code.includes("50\\% \\& a\\_b"));
  const formula: Shape = { id: "f", type: "text", x: 0, y: 0, text: "\\frac{1}{2}", size: 1, color: "#000000", latex: true };
  assert.ok(toTikz([formula], view).code.includes("$\\frac{1}{2}$"));
});

test("导出不了的图形记进 skipped", () => {
  const img = { id: "i", type: "image", x: 0, y: 0, w: 1, h: 1, src: "", color: "#000000" } as Shape;
  const { skipped } = toTikz([img], view);
  assert.deepEqual(skipped, ["image"]);
});

test("函数曲线采样成折线", () => {
  const fn: Shape = { id: "f", type: "function", expr: "x^2", xRange: [-2, 2], color: "#000000" };
  const { code } = toTikz([fn], view);
  assert.ok(code.includes("\\draw"));
  assert.ok((code.match(/--/g) ?? []).length > 10);
});

test("区域填充导出成 \\fill（多轮廓用 even odd rule）", () => {
  const between: Shape = { id: "r", type: "region", mode: "between", upper: "2", lower: "0", xRange: [-1, 1], color: "#000000" };
  const code1 = toTikz([between], view).code;
  assert.ok(code1.includes("\\fill[color="), code1);

  const holes: Shape = {
    id: "h", type: "region", mode: "parts", color: "#000000", xRange: [-2, 2],
    parts: [
      [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }],
      [{ x: -0.4, y: -0.4 }, { x: 0.4, y: -0.4 }, { x: 0.4, y: 0.4 }, { x: -0.4, y: 0.4 }],
    ],
  };
  const code2 = toTikz([holes], view).code;
  assert.ok(code2.includes("even odd rule"), code2);
  // 每个轮廓都闭合成一圈
  assert.equal((code2.match(/-- cycle/g) ?? []).length, 2);
});
