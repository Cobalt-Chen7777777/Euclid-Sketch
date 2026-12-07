import assert from "node:assert/strict";
import test from "node:test";

import { planeThrough, sectionPickPoints, sectionThroughPoints } from "../src/solid/planeSection";
import type { SolidShape } from "../src/model/types";

const cube: SolidShape = { id: "c", type: "solid", kind: "cube", params: { a: 2 }, color: "#000" };
const cylinder: SolidShape = { id: "y", type: "solid", kind: "cylinder", params: { r: 1, h: 2, seg: 32 }, color: "#000" };

test("三点定平面；共线返回 null", () => {
  const p = planeThrough({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })!;
  assert.ok(Math.abs(p.n.z + 1) < 1e-9 || Math.abs(p.n.z - 1) < 1e-9);
  assert.equal(planeThrough({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }, { x: 2, y: 2, z: 2 }), null);
});

test("过正方体三个顶点：截面是三角形", () => {
  const loops = sectionThroughPoints(cube, { x: 1, y: -1, z: -1 }, { x: -1, y: 1, z: -1 }, { x: -1, y: -1, z: 1 })!;
  assert.equal(loops.length, 1);
  const loop = loops[0]!;
  assert.equal(loop.length, 3);
  for (const p of loop) {
    assert.ok(Math.abs(p.x + p.y + p.z + 1) < 1e-6, JSON.stringify(p));
  }
});

test("水平面切圆柱：一圈闭合曲线，半径等于底面半径", () => {
  const loops = sectionThroughPoints(cylinder, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })!;
  assert.equal(loops.length, 1);
  const loop = loops[0]!;
  assert.ok(loop.length >= 16, `采样点太少：${loop.length}`);
  for (const p of loop) {
    assert.ok(Math.abs(p.y) < 1e-6);
    assert.ok(Math.abs(Math.hypot(p.x, p.z) - 1) < 1e-6);
  }
});

test("截面切不到实体时返回 null", () => {
  assert.equal(sectionThroughPoints(cube, { x: 5, y: 5, z: 5 }, { x: 6, y: 5, z: 5 }, { x: 5, y: 6, z: 5 }), null);
});

test("可选的三点：多面体给顶点，曲面给上下底采样点", () => {
  const cubePicks = sectionPickPoints(cube);
  assert.equal(cubePicks.length, 8);
  const cylPicks = sectionPickPoints(cylinder);
  assert.equal(cylPicks.length, 16);
  const cone: SolidShape = { id: "k", type: "solid", kind: "cone", params: { r: 2, h: 3 }, color: "#000" };
  const conePicks = sectionPickPoints(cone);
  assert.equal(conePicks.length, 9);
  // 圆锥顶点在顶上
  const apex = conePicks[conePicks.length - 1]!;
  assert.ok(Math.abs(apex.p.y - 1.5) < 1e-9 && Math.abs(apex.p.x) < 1e-9);
});

test("用圆柱底面的三个采样点也能作出截面", () => {
  const picks = sectionPickPoints(cylinder);
  const loops = sectionThroughPoints(cylinder, picks[0]!.p, picks[2]!.p, picks[4]!.p)!;
  assert.ok(loops && loops.length >= 1);
  // 底面采样点都在 y = -1 上，截面就是底面本身
  for (const p of loops[0]!) assert.ok(Math.abs(p.y + 1) < 1e-6);
});

test("半球也能选三点、能切出截面", () => {
  const hemi: SolidShape = { id: "h", type: "solid", kind: "hemisphere", params: { r: 2, seg: 24 }, color: "#000" };
  const picks = sectionPickPoints(hemi);
  assert.equal(picks.length, 9);
  const rim0 = picks[0]!.p;
  const rim4 = picks[4]!.p;
  const apex = picks[picks.length - 1]!.p;
  const loops = sectionThroughPoints(hemi, rim0, rim4, apex);
  assert.ok(loops && loops.length >= 1, "半球应该能被切到");
  // 这三点都在 x = 0 平面上，截面也应落在该平面
  for (const p of loops![0]!) assert.ok(Math.abs(p.x) < 1e-6, String(p.x));
});
