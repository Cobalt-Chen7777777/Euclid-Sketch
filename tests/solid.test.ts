import assert from "node:assert/strict";
import test from "node:test";

import { metricsText, solidMetrics } from "../src/solid/metrics";
import { hasNet, netShapes } from "../src/solid/net";
import type { SolidShape } from "../src/model/types";

const solid = (kind: SolidShape["kind"], params: Record<string, number>): SolidShape => ({
  id: "s", type: "solid", kind, params, color: "#000",
});

test("正方体：棱长 2 的体积 8、表面积 24", () => {
  const m = solidMetrics(solid("cube", { a: 2 }));
  assert.equal(m.volume, 8);
  assert.equal(m.area, 24);
});

test("长方体：3×2×1.6", () => {
  const m = solidMetrics(solid("box", { w: 3, h: 2, d: 1.6 }));
  assert.ok(Math.abs(m.volume - 9.6) < 1e-9);
  assert.ok(Math.abs(m.area - 2 * (6 + 4.8 + 3.2)) < 1e-9);
});

test("圆柱：r=1.5 h=3", () => {
  const m = solidMetrics(solid("cylinder", { r: 1.5, h: 3 }));
  assert.ok(Math.abs(m.volume - Math.PI * 2.25 * 3) < 1e-9);
  assert.ok(Math.abs(m.area - 2 * Math.PI * 1.5 * 4.5) < 1e-9);
});

test("球的体积与表面积", () => {
  const m = solidMetrics(solid("sphere", { r: 2 }));
  assert.ok(Math.abs(m.volume - (4 / 3) * Math.PI * 8) < 1e-9);
  assert.ok(Math.abs(m.area - 16 * Math.PI) < 1e-9);
});

test("棱锥：底面是正方形、高 3", () => {
  const m = solidMetrics(solid("pyramid", { sides: 4, r: 2, h: 3 }));
  // 底面正方形（对角线半径 2）面积 8，体积 8
  assert.ok(Math.abs(m.volume - 8) < 1e-9, String(m.volume));
  assert.ok(m.area > 8);
});

test("圆台与棱台用标准公式", () => {
  const frustum = solidMetrics(solid("frustum", { r: 2, rTop: 1, h: 3 }));
  assert.ok(Math.abs(frustum.volume - (Math.PI * 3 * (4 + 2 + 1)) / 3) < 1e-9);
});

test("体积表面积写成一行字", () => {
  assert.equal(metricsText(solid("cube", { a: 2 })), "V = 8.00 · S = 24.00");
});

test("展开图：正方体 6 个面、圆柱 1 矩形 + 2 圆", () => {
  const cube = netShapes(solid("cube", { a: 2 }), { cx: 0, cy: 0, scale: 1, color: "#000" });
  assert.equal(cube.length, 6);
  const cylinder = netShapes(solid("cylinder", { r: 1.5, h: 3 }), { cx: 0, cy: 0, scale: 1, color: "#000" });
  assert.equal(cylinder.length, 3);
  assert.equal(cylinder.filter((s) => s.type === "circle").length, 2);
});

test("球和圆环没有展开图", () => {
  assert.equal(hasNet("sphere"), false);
  assert.equal(netShapes(solid("sphere", { r: 2 }), { cx: 0, cy: 0, scale: 1, color: "#000" }).length, 0);
  assert.equal(hasNet("cube"), true);
});
