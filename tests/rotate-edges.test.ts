import assert from "node:assert/strict";
import test from "node:test";

import { orientDeg, orientPatch, rotateShapeBy } from "../src/model/rotate";
import { getHandles } from "../src/model/geometry";
import type { LineShape, PolygonShape, Shape } from "../src/model/types";

const line = (): LineShape => ({ id: "l", type: "line", x1: 0, y1: 0, x2: 2, y2: 0, color: "#000" });

test("屏幕顺时针 90°：水平线段转成竖直向下", () => {
  const r = rotateShapeBy(line(), Math.PI / 2) as LineShape;
  // 屏幕顺时针 = 世界逆时针的负方向：右端绕中点转到下方
  assert.ok(Math.abs(r.x2 - 1) < 1e-9, `${r.x2}`);
  assert.ok(Math.abs(r.y2 + 1) < 1e-9, `${r.y2}`);
});

test("orientDeg 与 rotateShapeBy 同一套符号（线段）", () => {
  const turned = rotateShapeBy(line(), Math.PI / 2);
  assert.equal(orientDeg(turned), 90);
  const back = orientPatch(turned, 0) as LineShape;
  assert.ok(Math.abs(back.y2) < 1e-9);
});

test("圆弧也跟着屏幕顺时针走", () => {
  const arc: Shape = { id: "a", type: "arc", cx: 0, cy: 0, r: 2, startAngle: 0, endAngle: Math.PI / 2, color: "#000" };
  const turned = rotateShapeBy(arc, Math.PI / 2);
  assert.equal(orientDeg(turned), 90);
});

test("矩形：顺时针 30° 时朝向就是 30", () => {
  const rect: Shape = { id: "r", type: "rect", x1: -1, y1: -1, x2: 1, y2: 1, color: "#000" };
  const turned = rotateShapeBy(rect, Math.PI / 6);
  assert.equal(orientDeg(turned), 30);
});

test("多边形每条边都有可拖的手柄", () => {
  const polygon: PolygonShape = { id: "p", type: "polygon", cx: 0, cy: 0, r: 2, sides: 5, rotation: 0, color: "#000" };
  const edges = getHandles(polygon).filter((h) => h.id.startsWith("e"));
  assert.equal(edges.length, 5);
});

test("拖边手柄改的是这条边的长度，且转成自由多边形", () => {
  const polygon: PolygonShape = { id: "p", type: "polygon", cx: 0, cy: 0, r: 2, sides: 4, rotation: 0, color: "#000" };
  const h = getHandles(polygon).find((x) => x.id === "e0")!;
  // 第 0、1 个顶点是 (2,0) 与 (0,2)；把光标沿这条边的方向从起点推出去 4 格
  const from = { x: 2, y: 0 };
  const u = { x: (0 - 2) / Math.hypot(2, 2), y: (2 - 0) / Math.hypot(2, 2) };
  const far = { x: from.x + u.x * 4, y: from.y + u.y * 4 };
  const next = h.apply(polygon, far) as { type: string; points: { x: number; y: number }[] };
  assert.equal(next.type, "poly");
  const len = Math.hypot(next.points[1]!.x - next.points[0]!.x, next.points[1]!.y - next.points[0]!.y);
  assert.ok(Math.abs(len - 4) < 0.01, String(len));
});
