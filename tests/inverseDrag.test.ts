import assert from "node:assert/strict";
import test from "node:test";

import { applyInverseDrag, freeAncestors, inverseDrag } from "../src/model/inverseDrag";
import { applyDefs } from "../src/model/solve";
import type { Shape } from "../src/model/types";

const pt = (id: string, x: number, y: number): Shape => ({ id, type: "point", x, y, color: "#000" });
const mid = (id: string, a: string, b: string): Shape =>
  ({ id, type: "point", x: 0, y: 0, color: "#000", def: { kind: "midpoint", parents: [a, b] } });

test("拖中点：父点按一倍半联动", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = mid("m", "a", "b");
  const shapes = [a, b, m];
  assert.equal(freeAncestors(shapes, "m").length, 2);

  const drag = inverseDrag(shapes, "m", { x: 5, y: 5 })!;
  assert.ok(drag);
  const next = applyDefs(applyInverseDrag(shapes, drag));
  const moved = next.find((s) => s.id === "m") as { x: number; y: number };
  assert.ok(Math.abs(moved.x - 5) < 1e-3, String(moved.x));
  assert.ok(Math.abs(moved.y - 5) < 1e-3, String(moved.y));
});

test("拖垂足：非线性构造也收敛", () => {
  const p = pt("p", 0, 3);
  const a = pt("a", -4, 0);
  const b = pt("b", 4, 0);
  const f: Shape = { id: "f", type: "point", x: 0, y: 0, color: "#000", def: { kind: "foot", parents: ["p", "a", "b"] } };
  const shapes = [p, a, b, f];
  const drag = inverseDrag(shapes, "f", { x: 1, y: 0 })!;
  const next = applyDefs(applyInverseDrag(shapes, drag));
  const foot = next.find((s) => s.id === "f") as { x: number; y: number };
  assert.ok(Math.abs(foot.x - 1) < 1e-2, String(foot.x));
  assert.ok(Math.abs(foot.y) < 1e-2, String(foot.y));
});

test("没有自由祖先时不给结果", () => {
  const g: Shape = { id: "g", type: "point", x: 0, y: 0, color: "#000", def: { kind: "midpoint", parents: ["x", "y"] } };
  assert.equal(inverseDrag([g], "g", { x: 1, y: 1 }), null);
});

test("可以指定拖哪一个父点", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = mid("m", "a", "b");
  const shapes = [a, b, m];
  const drag = inverseDrag(shapes, "m", { x: 5, y: 5 }, 6, "b")!;
  assert.equal(drag.parentId, "b");
});

test("不指定时挑离目标最近的父点", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = mid("m", "a", "b");
  const shapes = [a, b, m];
  const drag = inverseDrag(shapes, "m", { x: 3.9, y: 0.1 })!;
  assert.equal(drag.parentId, "b");
});
