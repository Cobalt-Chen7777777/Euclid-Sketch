import assert from "node:assert/strict";
import test from "node:test";

import {
  hitRegion,
  makeBetweenRegion,
  parseInequality,
  pointInRegion,
  regionPolygon,
  regionShapeBBox,
} from "../src/model/region";
import type { RegionShape } from "../src/model/types";

const view = { xRange: [-5, 5] as [number, number], yRange: [-4, 4] as [number, number] };

test("识别 y < x^2 这类不等式", () => {
  const r = parseInequality("y < x^2", "#000");
  assert.ok(r);
  assert.equal(r.mode, "ineq");
  assert.equal(r.expr, "x^2");
  assert.equal(r.rel, "lt");
  assert.equal(parseInequality("x^2", "#000"), null);
});

test("两条曲线之间：上边界正向、下边界反向，围成闭合折线", () => {
  const region = makeBetweenRegion("x^2", "0", [-2, 2], "#000");
  const { points } = regionPolygon(region, view);
  assert.ok(points.length > 100);
  // 闭合：首尾相接的四边形语义，点集首末不同但区域非空
  // x = 0 处两条曲线相接（都等于 0），取 x = 1 看夹在中间的 (1, 0.5)
  assert.ok(pointInRegion(points, { x: 1, y: 0.5 }));
  assert.ok(!pointInRegion(points, { x: 1, y: 2 }));
  assert.ok(!pointInRegion(points, { x: 1, y: -1 }));
});

test("不等式区域填到可见边界为止", () => {
  const region = parseInequality("y < x", "#000")!;
  region.xRange = [-5, 5];
  const { points } = regionPolygon(region, view);
  assert.ok(pointInRegion(points, { x: -3, y: -3.5 }));
  assert.ok(!pointInRegion(points, { x: 3, y: 3.5 }));
});

test("命中判定不依赖视口", () => {
  const below = parseInequality("y < x^2", "#000")!;
  assert.ok(hitRegion(below, { x: 1, y: 0.5 }));
  assert.ok(!hitRegion(below, { x: 1, y: 2 }));
  const band = makeBetweenRegion("x", "-x", [-2, 2], "#000");
  assert.ok(hitRegion(band, { x: 1, y: 0 }));
  assert.ok(!hitRegion(band, { x: 1, y: 1.5 }));
});

test("包围盒覆盖曲线范围", () => {
  const band = makeBetweenRegion("2", "-2", [-3, 3], "#000");
  const box = regionShapeBBox(band)!;
  assert.equal(box.x1, -3);
  assert.equal(box.x2, 3);
  assert.ok(box.y2 >= 2 && box.y1 <= -2);
});

test("样板区域能算出来：y = x 与 y = x^2 之间交点 0 与 1", () => {
  const region: RegionShape = {
    id: "r", type: "region", mode: "between", upper: "x", lower: "x^2",
    xRange: [0, 1], color: "#000",
  };
  const { points } = regionPolygon(region, { xRange: [0, 1], yRange: [0, 1] });
  assert.ok(pointInRegion(points, { x: 0.5, y: 0.4 }));
  assert.ok(!pointInRegion(points, { x: 0.5, y: 0.9 }));
});
