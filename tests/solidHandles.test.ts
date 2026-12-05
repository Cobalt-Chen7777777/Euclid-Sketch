import assert from "node:assert/strict";
import test from "node:test";

import { buildHandles, resolveValue } from "../src/solid/handles";
import type { SolidShape } from "../src/model/types";

const solid = (kind: SolidShape["kind"], params: Record<string, number>): SolidShape => ({
  id: "s", type: "solid", kind, params, color: "#000",
});

const KINDS: SolidShape["kind"][] = [
  "cone", "cylinder", "sphere", "pyramid", "torus",
  "cube", "box", "frustum", "prismFrustum", "hemisphere",
];

test("每种立体都有可拖的尺寸手柄", () => {
  for (const kind of KINDS) {
    const handles = buildHandles(solid(kind, {}));
    assert.ok(handles.length >= 1, `${kind} 没有手柄`);
    assert.ok(handles.every((h) => h.key && h.label), `${kind} 的手柄缺参数名`);
  }
});

test("长方体三个方向各一个手柄", () => {
  const keys = buildHandles(solid("box", { w: 3, h: 2, d: 1.6 })).map((h) => h.key);
  for (const k of ["w", "h", "d"]) assert.ok(keys.includes(k), `缺少 ${k}`);
});

test("每种立体都有旋转手柄", () => {
  for (const kind of KINDS) {
    const rot = buildHandles(solid(kind, {})).find((h) => h.key === "rotY");
    assert.ok(rot, `${kind} 没有旋转手柄`);
    assert.equal(rot!.axis, "yaw");
  }
});

test("整数档位手柄：边数与分段数", () => {
  const pyramid = buildHandles(solid("pyramid", { sides: 4, r: 2, h: 3 })).find((h) => h.key === "sides")!;
  assert.ok(pyramid);
  assert.equal(pyramid.min, 3);
  assert.equal(pyramid.max, 12);
  const cyl = buildHandles(solid("cylinder", { r: 1.5, h: 3, seg: 32 })).find((h) => h.key === "seg")!;
  assert.ok(cyl);
  // 往上拖 3 档（每档 0.22 世界单位）
  const v = resolveValue(cyl, { x: 0, y: cyl.pos[1] + 0.66, z: 0 }, { world: { x: 0, y: cyl.pos[1], z: 0 }, value: 32 });
  assert.equal(v, 35);
});

test("旋转手柄按方位角变化，模型转过之后数值也对得上", () => {
  const spec = buildHandles(solid("cube", { a: 2, rotY: 0 }))[0]!;
  const rot = buildHandles(solid("cube", { a: 2, rotY: 0 })).find((h) => h.key === "rotY")!;
  void spec;
  const origin = { world: { x: 2.4, y: -2, z: 0 }, value: 0 };
  const v = resolveValue(rot, { x: 0, y: -2, z: 2.4 }, origin);
  assert.ok(Math.abs(v - 90) < 1, String(v));
});

test("旋转过 90° 后，手柄位置跟着模型转", () => {
  const a = buildHandles(solid("cube", { a: 2, rotY: 0 })).find((h) => h.key === "rotY")!;
  const b = buildHandles(solid("cube", { a: 2, rotY: 90 })).find((h) => h.key === "rotY")!;
  assert.ok(Math.abs(a.pos[0] - 2.4) < 1e-6);
  assert.ok(Math.abs(b.pos[2] - 2.4) < 1e-6, JSON.stringify(b.pos));
});

test("半球半径手柄落在赤道上（几何体下移了 r/2）", () => {
  const h = buildHandles(solid("hemisphere", { r: 2 }))[0]!;
  assert.equal(h.pos[1], -1);
  assert.equal(h.pos[0], 2);
});

test("半径手柄：水平距离就是半径", () => {
  const spec = buildHandles(solid("cylinder", { r: 1.5, h: 3 })).find((h) => h.key === "r")!;
  assert.equal(resolveValue(spec, { x: 2.4, y: 0, z: 0 }), 2.4);
  // 超过上限被钳住
  assert.equal(resolveValue(spec, { x: 99, y: 0, z: 0 }), spec.max);
});

test("高度手柄：从底面往上量", () => {
  const spec = buildHandles(solid("cone", { r: 2, h: 3 })).find((h) => h.key === "h")!;
  // 底面在 -h/2 = -1.5，拖到 y = 1 时高 = 2.5
  assert.equal(resolveValue(spec, { x: 0, y: 1, z: 0 }), 2.5);
});

test("长方体的长宽按对角算", () => {
  const specs = buildHandles(solid("box", { w: 3, h: 2, d: 1.6 }));
  const w = specs.find((s) => s.key === "w")!;
  assert.equal(resolveValue(w, { x: 2, y: 0, z: 0 }), 4);
  const d = specs.find((s) => s.key === "d")!;
  assert.equal(resolveValue(d, { x: 0, y: 0, z: 1.2 }), 2.4);
});

test("棱长按体对角线换算", () => {
  const a = buildHandles(solid("cube", { a: 2 }))[0]!;
  // 角点 (1,1,1) 的对角距离 √3，对应棱长 2
  assert.equal(resolveValue(a, { x: 1, y: 1, z: 1 }), 2);
});
