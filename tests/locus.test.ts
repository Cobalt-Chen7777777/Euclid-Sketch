import assert from "node:assert/strict";
import test from "node:test";

import { applyDefs } from "../src/model/solve";
import { locusSignature } from "../src/model/locus";
import type { Shape } from "../src/model/types";

const A: Shape = { id: "A", type: "point", x: 0, y: 4, color: "#000" };

test("驱动点走遍线段，追踪点画出对应曲线", () => {
  const s: Shape = { id: "s", type: "line", x1: 0, y1: 0, x2: 4, y2: 0, color: "#000" };
  const p: Shape = {
    id: "p", type: "point", x: 0, y: 0, color: "#000",
    def: { kind: "pointOnShape", parents: ["s"], params: { t: 0 } },
  };
  const m: Shape = { id: "m", type: "point", x: 0, y: 2, color: "#000", def: { kind: "midpoint", parents: ["p", "A"] } };
  const locus: Shape = {
    id: "k", type: "ink", points: [], color: "#000", width: 2,
    def: { kind: "locus", parents: ["m", "p"] },
  };
  const out = applyDefs([s, A, p, m, locus]);
  const ink = out.find((q) => q.id === "k") as { points: { x: number; y: number }[] };
  assert.ok(ink.points.length > 10, `采样点太少：${ink.points.length}`);
  const first = ink.points[0]!;
  const last = ink.points[ink.points.length - 1]!;
  assert.ok(Math.abs(first.x) < 1e-6 && Math.abs(first.y - 2) < 1e-6, JSON.stringify(first));
  assert.ok(Math.abs(last.x - 2) < 1e-6 && Math.abs(last.y - 2) < 1e-6, JSON.stringify(last));
});

test("驱动点在圆上时轨迹是闭合曲线", () => {
  const c: Shape = { id: "c", type: "circle", cx: 0, cy: 0, r: 2, color: "#000" };
  const p: Shape = {
    id: "p", type: "point", x: 2, y: 0, color: "#000",
    def: { kind: "pointOnShape", parents: ["c"], params: { t: 0 } },
  };
  const mid: Shape = { id: "m", type: "point", x: 1, y: 2, color: "#000", def: { kind: "midpoint", parents: ["p", "A"] } };
  const locus: Shape = {
    id: "k", type: "ink", points: [], color: "#000", width: 2,
    def: { kind: "locus", parents: ["m", "p"] },
  };
  const out = applyDefs([c, A, p, mid, locus]);
  const ink = out.find((q) => q.id === "k") as { points: { x: number; y: number }[] };
  const first = ink.points[0]!;
  const last = ink.points[ink.points.length - 1]!;
  assert.ok(Math.hypot(first.x - last.x, first.y - last.y) < 1e-6, "绕一圈应该回到起点");
});

test("没有驱动点时不画轨迹，也不崩", () => {
  const locus: Shape = {
    id: "k", type: "ink", points: [], color: "#000", width: 2,
    def: { kind: "locus", parents: ["x", "y"] },
  };
  // 父图形不存在：按"父没了就清掉"的规则整条轨迹被收走，不崩
  const out = applyDefs([locus]);
  assert.equal(out.length, 0);
});

test("轨迹签名只跟它依赖的图形有关", () => {
  const s: Shape = { id: "s", type: "line", x1: 0, y1: 0, x2: 4, y2: 0, color: "#000" };
  const p: Shape = { id: "p", type: "point", x: 0, y: 0, color: "#000", def: { kind: "pointOnShape", parents: ["s"], params: { t: 0 } } };
  const m: Shape = { id: "m", type: "point", x: 0, y: 2, color: "#000", def: { kind: "midpoint", parents: ["p", "A"] } };
  const other: Shape = { id: "z", type: "point", x: 9, y: 9, color: "#000" };
  const base = [s, A, p, m, other];
  const sig = locusSignature(base, "m", "p");

  // 无关的点动了：签名不变，轨迹不用重算
  const unrelated = base.map((q) => (q.id === "z" ? { ...q, x: q.x + 1 } : q));
  assert.equal(locusSignature(unrelated, "m", "p"), sig);

  // 宿主线段动了：签名要变
  const moved = base.map((q) => (q.id === "s" ? { ...q, x2: 5 } : q));
  assert.notEqual(locusSignature(moved, "m", "p"), sig);
});
