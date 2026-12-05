import assert from "node:assert/strict";
import test from "node:test";

import { sectionArea, sectionPoints, supportsSection } from "../src/solid/section";
import type { SolidShape } from "../src/model/types";

const solid = (kind: SolidShape["kind"], params: Record<string, number>): SolidShape => ({
  id: "s", type: "solid", kind, params, color: "#000",
});

const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
/** 圆用 72 边形近似，面积比真圆小约 0.13%，比相对误差更实在 */
const roundish = (a: number, b: number) => Math.abs(a - b) / b < 0.005;

test("正方体水平截面是正方形，面积 a²", () => {
  const pts = sectionPoints(solid("cube", { a: 2 }), { axis: "y", at: 0 });
  assert.equal(pts.length, 4);
  assert.ok(near(sectionArea(pts, "y"), 4));
});

test("长方体过轴截面是 w×h 的矩形", () => {
  const pts = sectionPoints(solid("box", { w: 3, h: 2, d: 1.6 }), { axis: "z", at: 0 });
  assert.ok(near(sectionArea(pts, "z"), 6));
});

test("圆柱水平截面是圆，面积 πr²", () => {
  const pts = sectionPoints(solid("cylinder", { r: 1.5, h: 3 }), { axis: "y", at: 0 });
  assert.ok(roundish(sectionArea(pts, "y"), Math.PI * 2.25), String(sectionArea(pts, "y")));
});

test("圆锥在高度 0 处截出半径为半个底面半径的圆", () => {
  const solid0 = solid("cone", { r: 2, h: 3 });
  const pts = sectionPoints(solid0, { axis: "y", at: 0 });
  // y=0 恰在中间高度：半径 = r * (h/2 - 0) / h = 1
  assert.ok(roundish(sectionArea(pts, "y"), Math.PI), String(sectionArea(pts, "y")));
});

test("球在 y = r/2 处截面半径 = √3/2 r", () => {
  const pts = sectionPoints(solid("sphere", { r: 2 }), { axis: "y", at: 1 });
  assert.ok(roundish(sectionArea(pts, "y"), Math.PI * 3), String(sectionArea(pts, "y")));
});

test("平面切在模型外面时没有截面", () => {
  assert.deepEqual(sectionPoints(solid("cube", { a: 2 }), { axis: "y", at: 3 }), []);
  assert.deepEqual(sectionPoints(solid("sphere", { r: 2 }), { axis: "y", at: 2 }), []);
});

test("圆锥过轴截面是三角形，面积 = r·h", () => {
  const pts = sectionPoints(solid("cone", { r: 2, h: 3 }), { axis: "z", at: 0 });
  assert.equal(pts.length, 3);
  assert.ok(near(sectionArea(pts, "z"), 6));
});

test("圆台竖直截面是梯形", () => {
  const pts = sectionPoints(solid("frustum", { r: 2, rTop: 1, h: 3 }), { axis: "z", at: 0 });
  assert.equal(pts.length, 4);
  // 上底 2、下底 4、高 3
  assert.ok(near(sectionArea(pts, "z"), 9));
});

test("圆环不支持截面", () => {
  assert.equal(supportsSection("torus"), false);
  assert.equal(supportsSection("cube"), true);
});
