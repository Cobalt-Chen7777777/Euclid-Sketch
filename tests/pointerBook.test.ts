import assert from "node:assert/strict";
import test from "node:test";

import { registerPointer } from "../src/canvas/pointerBook";
import type { Point2 } from "../src/model/types";

const pen = (id = 1, primary = true) => ({ pointerId: id, pointerType: "pen", isPrimary: primary });
const touch = (id = 2, primary = false) => ({ pointerId: id, pointerType: "touch", isPrimary: primary });
const at = (x: number, y: number): Point2 => ({ x, y });

test("笔正在写时，手掌按下不会打断这一笔", () => {
  const points = new Map<number, Point2>([[1, at(0, 0)]]);
  const r = registerPointer(points, touch(), at(5, 5), { kind: "ink", pointerType: "pen" });
  assert.equal(r.decision, "ignore");
  assert.equal(points.size, 1, "手掌不该被登记进来");
});

test("笔落下来时踢掉手掌，从这一笔重新开始", () => {
  const points = new Map<number, Point2>([[2, at(3, 3)]]);
  const r = registerPointer(points, pen(), at(0, 0), { kind: "ink", pointerType: "touch" });
  assert.equal(r.decision, "draw");
  assert.equal(r.resetPinch, true);
  assert.deepEqual([...points.keys()], [1]);
});

test("两根手指才是捏合", () => {
  const points = new Map<number, Point2>([[1, at(0, 0)]]);
  const r = registerPointer(points, touch(2), at(10, 0), { kind: "none" });
  assert.equal(r.decision, "pinch");
  assert.ok(r.pinch);
  assert.equal(Math.round(r.pinch!.dist), 10);
});

test("笔 + 手指不算捏合，笔照常画", () => {
  const points = new Map<number, Point2>([[2, at(0, 0)]]);
  const r = registerPointer(points, pen(1), at(5, 5), { kind: "none" });
  assert.equal(r.decision, "draw");
  assert.equal(points.size, 1);
  assert.deepEqual([...points.keys()], [1]);
});

test("正常落笔就是画", () => {
  const points = new Map<number, Point2>();
  const r = registerPointer(points, pen(), at(1, 2), { kind: "none" });
  assert.equal(r.decision, "draw");
  assert.equal(points.size, 1);
});
