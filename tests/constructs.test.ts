import assert from "node:assert/strict";
import test from "node:test";

import { buildConstruct } from "../src/model/construct";
import { applyDefs, intersectionCandidates } from "../src/model/solve";
import type { Shape } from "../src/model/types";

const pt = (id: string, x: number, y: number): Shape => ({ id, type: "point", x, y, color: "#000" });
const circle = (id: string, cx: number, cy: number, r: number): Shape => ({ id, type: "circle", cx, cy, r, color: "#000" });

const built = (kind: Parameters<typeof buildConstruct>[0], parents: Shape[], params = {}) => {
  const made = buildConstruct(kind, parents, "#000", params);
  assert.ok(made, `${kind} 应该能造出来`);
  return applyDefs([...parents, made!]).find((s) => s.id === made!.id)!;
};

test("角平分线：过顶点、沿两边的角平分方向", () => {
  const A = pt("A", 4, 0);
  const V = pt("V", 0, 0);
  const C = pt("C", 0, 4);
  const line = built("angleBisector", [A, V, C]) as unknown as { x1: number; y1: number; x2: number; y2: number };
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  assert.ok(Math.abs(Math.abs(dx) - Math.abs(dy)) < 1e-6, `方向应 45°：${dx},${dy}`);
});

test("内切圆：直角三角形内切圆半径 (a+b-c)/2", () => {
  const A = pt("A", 0, 0);
  const B = pt("B", 3, 0);
  const C = pt("C", 0, 3);
  const c = built("incircle", [A, B, C]) as unknown as { cx: number; cy: number; r: number };
  const r = (3 + 3 - Math.hypot(3, 3)) / 2;
  assert.ok(Math.abs(c.r - r) < 1e-6, String(c.r));
  assert.ok(Math.abs(c.cx - r) < 1e-6 && Math.abs(c.cy - r) < 1e-6);
});

test("正多边形顶点：以 AB 为边作正方形", () => {
  const A = pt("A", 0, 0);
  const B = pt("B", 1, 0);
  // 正方形 A(0,0)、B(1,0)：C = (1,1)、D = (0,1)
  const v2 = built("regularVertex", [A, B], { n: 4, index: 2 }) as unknown as { x: number; y: number };
  assert.ok(Math.abs(v2.x - 1) < 1e-6 && Math.abs(v2.y - 1) < 1e-6, JSON.stringify(v2));
  const v3 = built("regularVertex", [A, B], { n: 4, index: 3 }) as unknown as { x: number; y: number };
  assert.ok(Math.abs(v3.x) < 1e-6 && Math.abs(v3.y - 1) < 1e-6, JSON.stringify(v3));
});

test("圆规：以 O 为圆心、|AB| 为半径", () => {
  const O = pt("O", 1, 1);
  const A = pt("A", 0, 0);
  const B = pt("B", 3, 4);
  const c = built("compass", [O, A, B]) as unknown as { cx: number; cy: number; r: number };
  assert.equal(c.r, 5);
  assert.equal(c.cx, 1);
});

test("切线：过圆上一点且垂直于半径", () => {
  const k = circle("k", 0, 0, 2);
  const P = pt("P", 0, 2);
  const line = built("tangentAt", [k, P]) as unknown as { x1: number; y1: number; x2: number; y2: number };
  // 方向水平、且过 P
  assert.ok(Math.abs(line.y1 - line.y2) < 1e-9, `${line.y1},${line.y2}`);
  assert.ok(Math.abs(line.y1 - 2) < 1e-9);
});

test("两圆的两个交点可以分别取到", () => {
  const c1 = circle("c1", 0, 0, 2);
  const c2 = circle("c2", 3, 0, 2);
  const list = intersectionCandidates(c1, c2);
  assert.equal(list.length, 2);
  // 排序：先按 x（这里相同），再按 y 从下到上
  assert.ok(list[0]!.y < list[1]!.y);

  const first = built("intersection", [c1, c2], { branch: 0 }) as unknown as { x: number; y: number };
  const second = built("intersection", [c1, c2], { branch: 1 }) as unknown as { x: number; y: number };
  assert.ok(Math.abs(first.x - 1.5) < 1e-6 && Math.abs(first.y + Math.sqrt(4 - 2.25)) < 1e-6, JSON.stringify(first));
  assert.ok(Math.abs(second.y - Math.sqrt(4 - 2.25)) < 1e-6, JSON.stringify(second));
});
