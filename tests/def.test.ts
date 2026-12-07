import assert from "node:assert/strict";
import test from "node:test";

import { applyDefs } from "../src/model/solve";
import { buildConstruct } from "../src/model/construct";
import { withKeyPoints } from "../src/model/create";
import { cascadeDelete, deleteShapes, remapDefs } from "../src/model/def";
import { lassoSelect } from "../src/model/lasso";
import type { Shape } from "../src/model/types";

const pt = (id: string, x: number, y: number): Shape => ({ id, type: "point", x, y, color: "#000" });
const seg = (id: string, x1: number, y1: number, x2: number, y2: number): Shape =>
  ({ id, type: "line", x1, y1, x2, y2, color: "#000" });
const circle = (id: string, cx: number, cy: number, r: number): Shape =>
  ({ id, type: "circle", cx, cy, r, color: "#000" });

const at = (shapes: Shape[], id: string): { x: number; y: number } => {
  const s = shapes.find((q) => q.id === id) as { x: number; y: number };
  return { x: s.x, y: s.y };
};
const near = (a: number, b: number, tol = 1e-6): boolean => Math.abs(a - b) < tol;

test("中点：拖父点，中点跟着动", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 2);
  const m = buildConstruct("midpoint", [a, b], "#000")!;
  const shapes = applyDefs([a, b, m]);
  assert.ok(near(at(shapes, m.id).x, 2) && near(at(shapes, m.id).y, 1));

  const moved = applyDefs([pt("a", 0, 0), pt("b", 6, 4), shapes.find((s) => s.id === m.id)!]);
  assert.ok(near(at(moved, m.id).x, 3) && near(at(moved, m.id).y, 2));
});

test("等分点：三等分取第一个", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 9, 0);
  const d = buildConstruct("divisionPoint", [a, b], "#000", { n: 3, index: 1 })!;
  const shapes = applyDefs([a, b, d]);
  assert.ok(near(at(shapes, d.id).x, 3));
});

test("垂足：点到直线的投影", () => {
  const p = pt("p", 2, 3);
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const f = buildConstruct("foot", [p, a, b], "#000")!;
  const shapes = applyDefs([p, a, b, f]);
  assert.ok(near(at(shapes, f.id).x, 2) && near(at(shapes, f.id).y, 0));
});

test("垂线与平行线：方向正确且过指定点", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const p = pt("p", 1, 2);
  const perp = buildConstruct("perpendicular", [a, b, p], "#000")!;
  const para = buildConstruct("parallel", [a, b, p], "#000")!;
  const shapes = applyDefs([a, b, p, perp, para]);
  const l1 = shapes.find((s) => s.id === perp.id) as { x1: number; y1: number; x2: number; y2: number };
  const l2 = shapes.find((s) => s.id === para.id) as { x1: number; y1: number; x2: number; y2: number };
  // 垂线竖直：x 不变
  assert.ok(near(l1.x1, l1.x2) && near(l1.x1, 1));
  // 平行线水平：y 不变，且过 p
  assert.ok(near(l2.y1, l2.y2) && near(l2.y1, 2));
});

test("交点：两条直线", () => {
  const s1 = seg("s1", 0, 0, 4, 4);
  const s2 = seg("s2", 0, 4, 4, 0);
  const x = buildConstruct("intersection", [s1, s2], "#000")!;
  const shapes = applyDefs([s1, s2, x]);
  assert.ok(near(at(shapes, x.id).x, 2) && near(at(shapes, x.id).y, 2));
});

test("交点：直线与圆", () => {
  const s = seg("s", -5, 0, 5, 0);
  const c = circle("c", 0, 0, 3);
  const left = buildConstruct("intersection", [s, c], "#000", {})!;
  const shapes = applyDefs([s, c, left]);
  // 第一个交点按 x 从小到大：(-3, 0)
  assert.ok(near(at(shapes, left.id).x, -3) && near(at(shapes, left.id).y, 0));
});

test("过三点的圆", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const c = pt("c", 0, 4);
  const k = buildConstruct("circle3", [a, b, c], "#000")!;
  const shapes = applyDefs([a, b, c, k]);
  const s = shapes.find((q) => q.id === k.id) as { cx: number; cy: number; r: number };
  assert.ok(near(s.cx, 2) && near(s.cy, 2) && near(s.r, Math.sqrt(8)));
});

test("三点共线时画不出圆，保留原坐标不崩", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 1, 1);
  const c = pt("c", 2, 2);
  const k = buildConstruct("circle3", [a, b, c], "#000")!;
  const shapes = applyDefs([a, b, c, k]);
  assert.ok(shapes.find((q) => q.id === k.id));
});

test("三角形的四心", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 3, 0);
  const c = pt("c", 0, 3);
  const make = (center: "centroid" | "circumcenter" | "incenter" | "orthocenter") => {
    const s = buildConstruct("triangleCenter", [a, b, c], "#000", { center })!;
    return at(applyDefs([a, b, c, s]), s.id);
  };
  const g = make("centroid");
  assert.ok(near(g.x, 1) && near(g.y, 1));
  const o = make("circumcenter");
  assert.ok(near(o.x, 1.5) && near(o.y, 1.5));
  const i = make("incenter");
  assert.ok(near(i.x, i.y) && near(i.x, (3 + 3 - 3 * Math.SQRT2) / 2));
  const h = make("orthocenter");
  assert.ok(near(h.x, 0) && near(h.y, 0));
});

test("级联删除：父没了，子一起删", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = buildConstruct("midpoint", [a, b], "#000")!;
  const out = cascadeDelete([a, b, m], new Set(["a"]));
  assert.deepEqual(out.map((s) => s.id), ["b"]);
});

test("复制时 def 的父 id 一起重映射", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = buildConstruct("midpoint", [a, b], "#000")!;
  const map = new Map([["a", "a2"], ["b", "b2"], [m.id, "m2"]]);
  const out = remapDefs([a, b, m], map);
  const copied = out.find((s) => s.id === m.id)!;
  assert.deepEqual(copied.def?.parents, ["a2", "b2"]);
});

test("环不会把求解器卡死：没有自由父图形的环会被清掉", () => {
  const a: Shape = { id: "a", type: "point", x: 1, y: 1, color: "#000", def: { kind: "midpoint", parents: ["b", "b"] } };
  const b: Shape = { id: "b", type: "point", x: 2, y: 2, color: "#000", def: { kind: "midpoint", parents: ["a", "a"] } };
  const out = applyDefs([a, b]);
  assert.equal(out.length, 0);
});

test("父图形没了，依赖它的构造图形一起清掉", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = buildConstruct("midpoint", [a, b], "#000")!;
  const out = applyDefs([b, m]);
  assert.deepEqual(out.map((s) => s.id), ["b"]);
});

test("没有 def 的画布直接返回原数组", () => {
  const list = [pt("a", 0, 0), seg("s", 0, 0, 1, 1)];
  assert.equal(applyDefs(list), list);
});

test("画圆时带上圆心点与半径标签，圆心跟着圆走", () => {
  const c = circle("c", 2, 1, 3);
  const parts = withKeyPoints(c);
  const center = parts.find((s) => s.type === "point")!;
  const label = parts.find((s) => s.type === "text")!;
  assert.ok(center && label);
  assert.equal(center.def?.kind, "center");
  assert.deepEqual(center.def?.parents, ["c"]);
  // 圆心点不自带字母：那个位置的字母由圆本身标
  assert.equal((center as { labeled?: boolean }).labeled, true);
  assert.equal((label as { anchor?: { role: string } }).anchor?.role, "value:radius");

  // 圆移动后，圆心重算到新位置
  const moved = applyDefs([{ ...c, cx: 5, cy: -2 }, center, label]);
  const movedCenter = moved.find((s) => s.id === center.id) as { x: number; y: number };
  assert.equal(movedCenter.x, 5);
  assert.equal(movedCenter.y, -2);
});

test("框选圆时不把它的圆心点重复算一份", () => {
  const c = circle("c", 0, 0, 2);
  const parts = withKeyPoints(c);
  const outside = pt("out", 20, 20);
  const poly = [{ x: -6, y: -6 }, { x: 6, y: -6 }, { x: 6, y: 6 }, { x: -6, y: 6 }];
  const ids = lassoSelect([...parts, outside], poly);
  assert.deepEqual(ids, ["c"]);
});

test("线段两端各落一个点，线段移动后跟着走", () => {
  const s = seg("s", 0, 0, 4, 0);
  const parts = withKeyPoints(s);
  const pts = parts.filter((q) => q.type === "point") as { id: string; x: number; y: number; def?: { kind: string; params?: { index?: number } } }[];
  assert.equal(pts.length, 2);
  assert.deepEqual(pts.map((p) => p.x), [0, 4]);
  assert.ok(pts.every((p) => p.def?.kind === "shapeVertex"));

  const moved = applyDefs([{ ...s, y1: 2, y2: 2 }, ...parts.filter((q) => q.type === "point")]);
  const ys = (moved.filter((q) => q.type === "point") as { y: number }[]).map((p) => p.y);
  assert.deepEqual(ys, [2, 2]);
});

test("矩形四角、圆弧圆心与两端都落点", () => {
  const rect = { id: "r", type: "rect", x1: 0, y1: 0, x2: 4, y2: 2, color: "#000" } as Shape;
  const rectPts = withKeyPoints(rect).filter((q) => q.type === "point");
  assert.equal(rectPts.length, 4);

  const arc = { id: "a", type: "arc", cx: 0, cy: 0, r: 2, startAngle: 0, endAngle: Math.PI, color: "#000" } as Shape;
  const arcPts = withKeyPoints(arc).filter((q) => q.type === "point") as { x: number; y: number }[];
  assert.equal(arcPts.length, 3);
  // 圆心 + 起点 (2,0) + 终点 (-2,0)
  assert.deepEqual(arcPts.map((p) => [Math.round(p.x), Math.round(p.y)]), [[0, 0], [2, 0], [-2, 0]]);
});

test("顶点多（正 24 边形）也会逐个落点", () => {
  const poly = { id: "p", type: "polygon", cx: 0, cy: 0, r: 2, sides: 24, rotation: 0, color: "#000" } as Shape;
  assert.equal(withKeyPoints(poly).filter((q) => q.type === "point").length, 24);
});

test("框选矩形时不把它的四个顶点重复算进去", () => {
  const rect = { id: "r", type: "rect", x1: -2, y1: -1, x2: 2, y2: 1, color: "#000" } as Shape;
  const poly = [{ x: -10, y: -10 }, { x: 10, y: -10 }, { x: 10, y: 10 }, { x: -10, y: 10 }];
  const ids = lassoSelect(withKeyPoints(rect), poly);
  assert.deepEqual(ids, ["r"]);
});

test("删父保子：子图形原地降级成自由图形", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = buildConstruct("midpoint", [a, b], "#000")!;
  const solved = applyDefs([a, b, m]);
  const kept = deleteShapes(solved, new Set(["a"]), true);
  const m2 = kept.find((s) => s.id === m.id) as { x: number; y: number; def?: unknown };
  assert.ok(m2, "中点应该还在");
  assert.equal(m2.def, undefined, "应该不再带构造定义");
  assert.ok(Math.abs(m2.x - 2) < 1e-9, String(m2.x));
  // 再解算一遍也不会被清掉
  assert.ok(applyDefs(kept).find((s) => s.id === m.id));
});

test("不保子时子图形被清掉", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = buildConstruct("midpoint", [a, b], "#000")!;
  const kept = deleteShapes([a, b, m], new Set(["a"]), false);
  assert.equal(applyDefs(kept).find((s) => s.id === m.id), undefined);
});

test("保子时孙图形也能继续算", () => {
  const a = pt("a", 0, 0);
  const b = pt("b", 4, 0);
  const m = buildConstruct("midpoint", [a, b], "#000")!;
  const n = buildConstruct("midpoint", [b, m], "#000")!;
  const kept = deleteShapes(applyDefs([a, b, m, n]), new Set(["a"]), true);
  const solved = applyDefs(kept);
  const n2 = solved.find((s) => s.id === n.id) as { x: number; y: number };
  // m 保下来后仍在 (2,0)，n = b 与 m 的中点 = (3,0)
  assert.ok(Math.abs(n2.x - 3) < 1e-9, String(n2.x));
});
