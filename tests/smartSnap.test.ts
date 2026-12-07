import assert from "node:assert/strict";
import test from "node:test";

import { nearestSnapTarget, snapLineAngle, snapTargets } from "../src/model/smartSnap";
import { applyDefs } from "../src/model/solve";
import type { Shape } from "../src/model/types";

const pt = (id: string, x: number, y: number): Shape => ({ id, type: "point", x, y, color: "#000" });
const seg = (id: string, x1: number, y1: number, x2: number, y2: number): Shape =>
  ({ id, type: "line", x1, y1, x2, y2, color: "#000" });

test("线段中点是一个吸附候选", () => {
  const targets = snapTargets([seg("s", 0, 0, 4, 2)]);
  assert.equal(targets.length, 1);
  assert.deepEqual(targets[0]!.point, { x: 2, y: 1 });
  assert.equal(targets[0]!.def.kind, "midpointOf");
});

test("三个点给出四个心", () => {
  const targets = snapTargets([pt("a", 0, 0), pt("b", 4, 0), pt("c", 0, 4)]);
  const labels = targets.map((t) => t.label).sort();
  assert.deepEqual(labels, ["内心", "垂心", "外心", "重心"].sort());
  const centroid = targets.find((t) => t.label === "重心")!;
  assert.ok(Math.abs(centroid.point.x - 4 / 3) < 1e-9);
  assert.ok(Math.abs(centroid.point.y - 4 / 3) < 1e-9);
  const circum = targets.find((t) => t.label === "外心")!;
  assert.ok(Math.abs(circum.point.x - 2) < 1e-9 && Math.abs(circum.point.y - 2) < 1e-9);
});

test("三点共线时不给心", () => {
  assert.deepEqual(snapTargets([pt("a", 0, 0), pt("b", 1, 1), pt("c", 2, 2)]), []);
});

test("容差内挑最近的候选，超出容差返回 null", () => {
  const shapes = [seg("s", 0, 0, 4, 0)];
  assert.ok(nearestSnapTarget(shapes, { x: 2.1, y: 0.1 }, 0.3));
  assert.equal(nearestSnapTarget(shapes, { x: 2.1, y: 0.9 }, 0.3), null);
});

test("吸到线段中点后落成的点会跟着线段走", () => {
  const s = seg("s", 0, 0, 4, 0);
  const target = nearestSnapTarget([s], { x: 2, y: 0 }, 0.3)!;
  const made: Shape = { id: "m", type: "point", x: target.point.x, y: target.point.y, color: "#000", def: target.def };
  const moved = applyDefs([{ ...s, x1: 2, y1: 2, x2: 6, y2: 2 }, made]);
  const m = moved.find((q) => q.id === "m") as { x: number; y: number };
  assert.equal(m.x, 4);
  assert.equal(m.y, 2);
});

test("画线时靠近平行方向会精确对齐（长度不变）", () => {
  const shapes = [seg("s", 0, 0, 4, 0)];
  // 起点 (0,5)，落点偏 2°：应吸成水平，长度保持
  const len = 3;
  const end = { x: Math.cos(0.035) * len, y: 5 + Math.sin(0.035) * len };
  const snapped = snapLineAngle({ x: 0, y: 5 }, end, shapes);
  assert.ok(Math.abs(snapped.y - 5) < 1e-9);
  assert.ok(Math.abs(Math.hypot(snapped.x, snapped.y - 5) - len) < 1e-9);
});

test("画线时靠近垂直方向也会对齐", () => {
  const shapes = [seg("s", 0, 0, 4, 0)];
  const end = { x: Math.sin(0.03) * 2, y: Math.cos(0.03) * 2 };   // 偏 1.7°
  const snapped = snapLineAngle({ x: 0, y: 0 }, end, shapes);
  assert.ok(Math.abs(snapped.x) < 1e-9);
  assert.ok(Math.abs(snapped.y - 2) < 1e-9);
});

test("垂足也是吸附候选", () => {
  const shapes = [pt("p", 2, 3), seg("s", -4, 0, 4, 0)];
  const foot = snapTargets(shapes).find((t) => t.label === "垂足")!;
  assert.ok(foot);
  assert.ok(Math.abs(foot.point.x - 2) < 1e-9 && Math.abs(foot.point.y) < 1e-9);
  assert.equal(foot.def.kind, "footOnLine");
  assert.deepEqual(foot.def.parents, ["p", "s"]);
});

test("自由点超过 8 个时，手边的三角形仍然能吸到", () => {
  const shapes: Shape[] = [];
  // 先摆 8 个远处的点，把旧版的「前 8 个」名额占满
  for (let i = 0; i < 8; i += 1) shapes.push(pt(`far${i}`, i * 10, -20));
  // 再在 (20,20) 附近放三个点，它们的重心应当是可吸附的
  shapes.push(pt("a", 20, 20), pt("b", 22, 20), pt("c", 20, 22));
  const centroid = { x: (20 + 22 + 20) / 3, y: (20 + 20 + 22) / 3 };
  const hit = nearestSnapTarget(shapes, centroid, 0.4);
  assert.ok(hit, "应该吸到重心");
  assert.equal(hit!.label, "重心");
});

test("候选只取离指针最近的一批点", () => {
  const shapes: Shape[] = [];
  // 摆在抛物线上，任意三点都不共线
  for (let i = 0; i < 20; i += 1) shapes.push(pt(`p${i}`, i * 3, i * i * 0.2));
  const targets = snapTargets(shapes, { x: 0, y: 0 }, 4);
  // 只用了最近 4 个点组三角形：四心候选 = C(4,3) × 4 = 16
  const centers = targets.filter((t) => t.label !== "中点" && t.label !== "垂足");
  assert.equal(centers.length, 16);
});
