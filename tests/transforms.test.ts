import assert from "node:assert/strict";
import test from "node:test";

import { applyPoint, makeTransformed, transformPatch } from "../src/model/transforms";
import { applyDefs } from "../src/model/solve";
import type { Shape } from "../src/model/types";

test("点的四种变换与位似", () => {
  const p = { x: 2, y: 3 };
  assert.deepEqual(applyPoint(p, "reflectX"), { x: 2, y: -3 });
  assert.deepEqual(applyPoint(p, "reflectY"), { x: -2, y: 3 });
  assert.deepEqual(applyPoint(p, "central"), { x: -2, y: -3 });
  assert.deepEqual(applyPoint(p, "rotate90"), { x: -3, y: 2 });
  assert.deepEqual(applyPoint(p, "rotate270"), { x: 3, y: -2 });
  assert.deepEqual(applyPoint(p, "scale", 2), { x: 4, y: 6 });
});

test("矩形变换后仍是轴对齐矩形", () => {
  const rect = { id: "r", type: "rect", x1: 1, y1: 1, x2: 3, y2: 2, color: "#000" } as Shape;
  const patch = transformPatch(rect, "rotate90") as { x1: number; y1: number; x2: number; y2: number };
  assert.deepEqual([patch.x1, patch.y1, patch.x2, patch.y2], [-2, 1, -1, 3]);
});

test("圆位似后半径跟着变，轴对称不变", () => {
  const c = { id: "c", type: "circle", cx: 2, cy: 0, r: 1, color: "#000" } as Shape;
  assert.equal((transformPatch(c, "scale", 2) as { r: number }).r, 2);
  assert.equal((transformPatch(c, "reflectX") as { r: number }).r, 1);
});

test("文字不支持变换", () => {
  const t = { id: "t", type: "text", x: 0, y: 0, text: "A", size: 1, color: "#000" } as Shape;
  assert.equal(transformPatch(t, "reflectX"), null);
  assert.equal(makeTransformed(t, "reflectX"), null);
});

test("变换像是活的：源图形动了，像跟着动", () => {
  const src: Shape = { id: "p", type: "point", x: 1, y: 2, color: "#000" };
  const made = makeTransformed(src, "reflectX")!;
  assert.equal(made.def?.kind, "transformed");
  assert.deepEqual(made.def?.parents, ["p"]);
  assert.notEqual(made.id, "p");

  const moved = applyDefs([{ ...src, x: 5, y: 6 }, made]);
  const image = moved.find((s) => s.id === made.id) as { x: number; y: number };
  assert.equal(image.x, 5);
  assert.equal(image.y, -6);
});

test("多边形旋转 90° 后自身角度也转", () => {
  const poly = { id: "g", type: "polygon", cx: 2, cy: 0, r: 2, sides: 5, rotation: 0, color: "#000" } as Shape;
  const patch = transformPatch(poly, "rotate90") as { cx: number; cy: number; rotation: number };
  assert.ok(Math.abs(patch.cx) < 1e-9);
  assert.ok(Math.abs(patch.cy - 2) < 1e-9);
  assert.ok(Math.abs(patch.rotation - Math.PI / 2) < 1e-9);
});
