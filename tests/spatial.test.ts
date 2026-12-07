import assert from "node:assert/strict";
import test from "node:test";

import { angle3, distance3, edgeLabel, edgePoint, facePoint, footOnEdge, makeSpatialPoint, nextSpatialLabel, solidEdges, solidFaces, spatialLabel, spatialPositions, surfaceParam, surfacePoint } from "../src/solid/spatial";
import type { SolidShape } from "../src/model/types";

const cube: SolidShape = { id: "c", type: "solid", kind: "cube", params: { a: 2 }, color: "#000" };
const pyramid: SolidShape = { id: "p", type: "solid", kind: "pyramid", params: { sides: 4, r: 2, h: 3 }, color: "#000" };

test("正方体 12 条棱，棱锥 2n 条棱", () => {
  assert.equal(solidEdges(cube).length, 12);
  assert.equal(solidEdges(pyramid).length, 8);
});

test("棱上的点按比例插值", () => {
  const edge = solidEdges(cube)[0]!;            // 底面第一条：A(-1,-1,-1) → B(1,-1,-1)
  const a = edgePoint(cube, 0, 0)!;
  const b = edgePoint(cube, 0, 1)!;
  const mid = edgePoint(cube, 0, 0.5)!;
  assert.deepEqual([a.x, a.y, a.z], [-1, -1, -1]);
  assert.ok(Math.abs(b.x - 1) < 1e-9);
  assert.ok(Math.abs(mid.x) < 1e-9 && Math.abs(mid.y + 1) < 1e-9);
  assert.ok(edge.length === 2);
});

test("空间距离与夹角", () => {
  const A = { x: 0, y: 0, z: 0 };
  const B = { x: 3, y: 0, z: 0 };
  const C = { x: 0, y: 0, z: 3 };
  assert.equal(distance3(A, B), 3);
  const ang = angle3(B, A, C)!;
  assert.ok(Math.abs((ang * 180) / Math.PI - 90) < 1e-9);
  assert.equal(angle3(A, A, C), null);
});

test("空间点跟着棱走：改比例坐标就变", () => {
  const solid: SolidShape = { ...cube, spatial: [{ id: "s1", edge: 0, t: 0.5 }, { id: "s2", edge: 3, t: 0 }] };
  const [a, b] = spatialPositions(solid);
  assert.ok(Math.abs(a!.x) < 1e-9);
  const moved: SolidShape = { ...solid, spatial: [{ id: "s1", edge: 0, t: 0.25 }, { id: "s2", edge: 3, t: 0 }] };
  const [a2] = spatialPositions(moved);
  assert.ok(Math.abs(a2!.x + 0.5) < 1e-9);
  assert.ok(b);
});

test("棱有名字：A–B 这种", () => {
  assert.equal(edgeLabel(cube, 0), "A–B");
});

test("面：正方体 6 个面，棱锥 1 底 + n 个侧面", () => {
  assert.equal(solidFaces(cube).length, 6);
  assert.equal(solidFaces(pyramid).length, 5);
});

test("面内参数 (0.5, 0.5) 是面中心", () => {
  const p = facePoint(cube, 0, 0.5, 0.5)!;   // 底面
  assert.ok(Math.abs(p.x) < 1e-9 && Math.abs(p.y + 1) < 1e-9 && Math.abs(p.z) < 1e-9, JSON.stringify(p));
});

test("点到棱的垂足夹在棱上", () => {
  const f = footOnEdge(cube, 0, { x: 0, y: 0, z: 0 })!;
  assert.ok(Math.abs(f.x) < 1e-9 && Math.abs(f.y + 1) < 1e-9 && Math.abs(f.z + 1) < 1e-9, JSON.stringify(f));
  // 远离的一端也夹在端点里
  const far = footOnEdge(cube, 0, { x: 9, y: 0, z: 0 })!;
  assert.ok(Math.abs(far.x - 1) < 1e-9);
});

test("垂足点跟着来源点走", () => {
  const solid: SolidShape = {
    ...cube,
    spatial: [
      { id: "a", edge: 0, t: 0.5 },
      { id: "f", kind: "foot", from: "a", edge: 2 },
    ],
  };
  const [a, f] = spatialPositions(solid);
  assert.ok(Math.abs(a!.y + 1) < 1e-9);
  // 垂足落在竖直棱 A–E（x = z = -1）上
  assert.ok(Math.abs(f!.x + 1) < 1e-9, JSON.stringify(f));
  assert.ok(Math.abs(f!.z + 1) < 1e-9, JSON.stringify(f));
});

test("空间点字母接在顶点后面，且删点不重排", () => {
  const empty: SolidShape = { ...cube };
  assert.equal(nextSpatialLabel(empty), "I");

  const one: SolidShape = { ...cube, spatial: [{ id: "a", edge: 0, t: 0.5, label: "I" }] };
  assert.equal(nextSpatialLabel(one), "J");
  assert.equal(spatialLabel(one, 0), "I");

  // 删掉第一个，剩下的仍叫 J
  const afterDelete: SolidShape = { ...cube, spatial: [{ id: "b", edge: 1, t: 0.5, label: "J" }] };
  assert.equal(spatialLabel(afterDelete, 0), "J");
  // 空出来的 I 可以再给新点用
  assert.equal(nextSpatialLabel(afterDelete), "I");
});

test("旧数据没有字母时按位置补", () => {
  const legacy: SolidShape = { ...cube, spatial: [{ id: "a", edge: 0, t: 0.5 }] };
  assert.equal(spatialLabel(legacy, 0), "I");
});

test("makeSpatialPoint 自动带上字母", () => {
  const made = makeSpatialPoint({ ...cube }, { edge: 0, t: 0.5 });
  assert.equal(made.label, "I");
  const second = makeSpatialPoint({ ...cube, spatial: [made] }, { kind: "face", face: 0, u: 0.5, v: 0.5 });
  assert.equal(second.label, "J");
});

const cyl: SolidShape = { id: "y", type: "solid", kind: "cylinder", params: { r: 2, h: 4 }, color: "#000" };
const cone: SolidShape = { id: "k", type: "solid", kind: "cone", params: { r: 2, h: 4 }, color: "#000" };
const fr: SolidShape = { id: "f", type: "solid", kind: "frustum", params: { r: 2, rTop: 1, h: 4 }, color: "#000" };

test("曲面上的点：圆柱、圆锥、圆台", () => {
  const c0 = surfacePoint(cyl, 0, 0)!;
  assert.ok(Math.abs(c0.x) < 1e-9 && Math.abs(c0.z - 2) < 1e-9 && Math.abs(c0.y + 2) < 1e-9, JSON.stringify(c0));
  const c1 = surfacePoint(cyl, Math.PI / 2, 1)!;
  assert.ok(Math.abs(c1.x - 2) < 1e-9 && Math.abs(c1.y - 2) < 1e-9, JSON.stringify(c1));

  const apex = surfacePoint(cone, 1, 1)!;
  assert.ok(Math.abs(apex.x) < 1e-9 && Math.abs(apex.y - 2) < 1e-9, JSON.stringify(apex));

  const top = surfacePoint(fr, 0, 1)!;
  assert.ok(Math.abs(top.z - 1) < 1e-9, JSON.stringify(top));
});

test("从曲面上的点能反推 (角度, 位置)", () => {
  const p = surfacePoint(cyl, 1.1, 0.3)!;
  const back = surfaceParam(cyl, p)!;
  const p2 = surfacePoint(cyl, back.angle, back.t)!;
  assert.ok(Math.abs(p2.x - p.x) < 1e-9 && Math.abs(p2.y - p.y) < 1e-9 && Math.abs(p2.z - p.z) < 1e-9);
});
