import assert from "node:assert/strict";
import test from "node:test";

import { isAreaShape, outlineOf } from "../src/model/outline";
import { makeHolesRegion, hitRegion } from "../src/model/region";
import type { Shape } from "../src/model/types";

const circle: Shape = { id: "c", type: "circle", cx: 0, cy: 0, r: 2, color: "#000" };
const rect: Shape = { id: "r", type: "rect", x1: -1, y1: -1, x2: 1, y2: 1, color: "#000" };
const line: Shape = { id: "l", type: "line", x1: 0, y1: 0, x2: 1, y2: 0, color: "#000" };

test("封闭图形能取轮廓，线段不能", () => {
  assert.ok((outlineOf(circle) ?? []).length > 20);
  assert.equal(outlineOf(rect)?.length, 4);
  assert.equal(outlineOf(line), null);
  assert.equal(isAreaShape(circle), true);
  assert.equal(isAreaShape(line), false);
});

test("圆挖掉矩形：得到两块轮廓的区域", () => {
  const region = makeHolesRegion([circle, rect], "#000")!;
  assert.ok(region);
  assert.equal(region.mode, "parts");
  assert.equal(region.parts?.length, 2);
  assert.deepEqual(region.xRange.map((v) => Math.round(v * 100) / 100), [-2, 2]);
});

test("重叠处算挖空：奇偶规则命中判定", () => {
  const region = makeHolesRegion([circle, rect], "#000")!;
  // 圆心在矩形里 → 重叠两层 → 挖空
  assert.equal(hitRegion(region, { x: 0, y: 0 }), false);
  // 圆里、矩形外 → 填充
  assert.equal(hitRegion(region, { x: 1.5, y: 0 }), true);
  // 圆外 → 不在区域内
  assert.equal(hitRegion(region, { x: 3, y: 0 }), false);
});

test("少于两个封闭图形就作不出区域", () => {
  assert.equal(makeHolesRegion([circle], "#000"), null);
  assert.equal(makeHolesRegion([circle, line], "#000"), null);
});
