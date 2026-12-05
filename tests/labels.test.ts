import assert from "node:assert/strict";
import test from "node:test";

import {
  addValueLabel,
  addVertexLabels,
  anchorPoint,
  hasLabel,
  letterAt,
  polygonArea,
  removeLabels,
  syncLabels,
  valueText,
  verticesOf,
} from "../src/model/labels";
import { translateShape } from "../src/model/lasso";
import type { PolygonShape, Shape, TextShape } from "../src/model/types";

const polygon = (id = "p1"): PolygonShape => ({
  id, type: "polygon", cx: 0, cy: 0, r: 5, sides: 3, rotation: Math.PI / 2, color: "#000",
});

const labelsOf = (shapes: Shape[]): TextShape[] =>
  shapes.filter((s): s is TextShape => s.type === "text" && Boolean(s.anchor));

test("新图形补顶点字母，并记住标过了", () => {
  const out = addVertexLabels([polygon()]);
  const labels = labelsOf(out);
  assert.equal(labels.length, 3);
  assert.deepEqual(labels.map((l) => l.text), ["A", "B", "C"]);
  assert.equal(labels[0]!.anchor?.shapeId, "p1");
  assert.equal(labels[0]!.anchor?.role, "vertex:0");
  assert.equal((out[0] as PolygonShape).labeled, true);
});

test("再跑一次不会重复补", () => {
  const once = addVertexLabels([polygon()]);
  const twice = addVertexLabels(once);
  assert.equal(twice, once);
});

test("新字母接着已有的往后排，不重排老字母", () => {
  const first = addVertexLabels([polygon("p1")]);
  const out = addVertexLabels([...first, polygon("p2")]);
  const texts = labelsOf(out).map((l) => `${l.anchor?.shapeId}:${l.text}`);
  assert.deepEqual(texts, ["p1:A", "p1:B", "p1:C", "p2:D", "p2:E", "p2:F"]);
});

test("字母用完一轮带下标", () => {
  assert.equal(letterAt(0), "A");
  assert.equal(letterAt(25), "Z");
  assert.equal(letterAt(26), "A1");
});

test("图形移动后字母跟着走", () => {
  const shapes = addVertexLabels([polygon()]);
  const moved = shapes.map((s) => (s.id === "p1" ? translateShape(s, 10, 0, false) : s));
  const synced = syncLabels(moved);
  const a = labelsOf(synced).find((l) => l.text === "A")!;
  const vertex = anchorPoint(moved[0]!, "vertex:0")!;
  assert.ok(Math.abs(a.x - (vertex.x + a.anchor!.dx)) < 1e-9);
  assert.ok(Math.abs(a.y - (vertex.y + a.anchor!.dy)) < 1e-9);
});

test("锚点隐藏时字母一起隐藏，锚点没了字母也收走", () => {
  const shapes = addVertexLabels([polygon()]);
  const hidden = syncLabels(shapes.map((s) => (s.id === "p1" ? { ...s, hidden: true } : s)));
  assert.ok(labelsOf(hidden).every((l) => l.hidden));
  const gone = syncLabels(shapes.filter((s) => s.id !== "p1"));
  assert.equal(labelsOf(gone).length, 0);
});

test("单独拖字母只改偏移量", () => {
  const shapes = addVertexLabels([polygon()]);
  const label = labelsOf(shapes)[0]!;
  const moved = translateShape(label, 2, 1) as TextShape;
  assert.equal(moved.anchor!.dx, label.anchor!.dx + 2);
  assert.equal(moved.anchor!.dy, label.anchor!.dy + 1);
});

test("数值标签：长度、半径、面积、坐标", () => {
  const line: Shape = { id: "l", type: "line", x1: 0, y1: 0, x2: 3, y2: 4, color: "#000" };
  assert.equal(valueText(line, "value:length"), "|AB| = 5");
  const circle: Shape = { id: "c", type: "circle", cx: 0, cy: 0, r: 2, color: "#000" };
  assert.equal(valueText(circle, "value:radius"), "r = 2");
  const point: Shape = { id: "pt", type: "point", x: 1.234, y: -2, color: "#000" };
  assert.equal(valueText(point, "value:coord"), "(1.23, -2)");
  const rect: Shape = { id: "r", type: "rect", x1: 0, y1: 0, x2: 2, y2: 3, color: "#000" };
  assert.equal(valueText(rect, "value:area"), "S = 6");
  assert.equal(polygonArea(verticesOf(rect)), 6);
});

test("挂数值标签只挂一次，可以去掉了", () => {
  const rect: Shape = { id: "r", type: "rect", x1: 0, y1: 0, x2: 2, y2: 3, color: "#000" };
  const once = addValueLabel([rect], rect, "value:area");
  assert.equal(once.length, 2);
  assert.ok(hasLabel(once, "r", "value:area"));
  const again = addValueLabel(once, rect, "value:area");
  assert.equal(again, once);
  const removed = removeLabels(once, "r", "value:area");
  assert.equal(removed.length, 1);
});

test("矩形转过以后，顶点字母跟着转到角上", () => {
  const rect: Shape = { id: "r", type: "rect", x1: -2, y1: -1, x2: 2, y2: 1, rot: Math.PI / 2, color: "#000" };
  const pts = verticesOf(rect);
  // 转 90°（屏幕顺时针）后，原来的右下角 (2,-1) 落到左下 (-1,-2)
  assert.ok(Math.abs(pts[1]!.x + 1) < 1e-9, String(pts[1]!.x));
  assert.ok(Math.abs(pts[1]!.y + 2) < 1e-9, String(pts[1]!.y));
});

test("圆心、椭圆中心、圆弧三点、线段端点都自动标字母", () => {
  const circle: Shape = { id: "c", type: "circle", cx: 1, cy: 2, r: 3, color: "#000" };
  assert.deepEqual(verticesOf(circle), [{ x: 1, y: 2 }]);
  const ellipse: Shape = { id: "e", type: "ellipse", cx: 0, cy: 0, rx: 2, ry: 1, color: "#000" };
  assert.equal(verticesOf(ellipse).length, 1);
  const arc: Shape = { id: "a", type: "arc", cx: 0, cy: 0, r: 2, startAngle: 0, endAngle: Math.PI / 2, color: "#000" };
  const arcPts = verticesOf(arc);
  assert.equal(arcPts.length, 3);
  assert.ok(Math.abs(arcPts[1]!.x - 2) < 1e-9);
  assert.ok(Math.abs(arcPts[2]!.y - 2) < 1e-9);
  const line: Shape = { id: "l", type: "line", x1: 0, y1: 0, x2: 3, y2: 4, color: "#000" };
  assert.equal(verticesOf(line).length, 2);
});

test("圆会自动标上圆心字母", () => {
  const shapes = addVertexLabels([{ id: "c", type: "circle", cx: 0, cy: 0, r: 2, color: "#000" }]);
  const labels = labelsOf(shapes);
  assert.equal(labels.length, 1);
  assert.equal(labels[0]!.text, "A");
  assert.equal(labels[0]!.anchor?.role, "vertex:0");
});
