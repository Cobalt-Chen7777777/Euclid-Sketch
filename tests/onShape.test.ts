import assert from "node:assert/strict";
import test from "node:test";

import { applyDefs } from "../src/model/solve";
import { onShapeParam, onShapePoint } from "../src/model/onShape";
import { getHandles } from "../src/model/geometry";
import type { Shape } from "../src/model/types";

const seg: Shape = { id: "s", type: "line", x1: 0, y1: 0, x2: 4, y2: 0, color: "#000" };
const circle: Shape = { id: "c", type: "circle", cx: 0, cy: 0, r: 2, color: "#000" };

test("线段上的参数：按投影比例，两端夹住", () => {
  assert.ok(Math.abs((onShapeParam(seg, { x: 2, y: 1 }) ?? -1) - 0.5) < 1e-9);
  assert.equal(onShapeParam(seg, { x: -3, y: 0 }), 0);
  assert.equal(onShapeParam(seg, { x: 9, y: 0 }), 1);
  assert.deepEqual(onShapePoint(seg, 0.5), { x: 2, y: 0 });
});

test("圆上的参数是方位角", () => {
  const t = onShapeParam(circle, { x: 0, y: 2 })!;
  assert.ok(Math.abs(t - Math.PI / 2) < 1e-9);
  const p = onShapePoint(circle, Math.PI)!;
  assert.ok(Math.abs(p.x + 2) < 1e-9 && Math.abs(p.y) < 1e-9);
});

test("线上点跟着宿主走", () => {
  const point: Shape = {
    id: "p", type: "point", x: 2, y: 0, color: "#000",
    def: { kind: "pointOnShape", parents: ["s"], params: { t: 0.5 } },
  };
  const moved = applyDefs([{ ...seg, y1: 3, y2: 3 }, point]);
  const p = moved.find((s) => s.id === "p") as { x: number; y: number };
  assert.equal(p.x, 2);
  assert.equal(p.y, 3);
});

test("线上点只给一个沿宿主滑动的控制点，拖动会改参数", () => {
  const point: Shape = {
    id: "p", type: "point", x: 2, y: 0, color: "#000",
    def: { kind: "pointOnShape", parents: ["s"], params: { t: 0.5 } },
  };
  const handles = getHandles(point, [seg, point]);
  assert.equal(handles.length, 1);
  const next = handles[0]!.apply(point, { x: 3, y: 1 }) as Shape & { def?: { params?: { t: number } } };
  assert.ok(Math.abs((next.def?.params?.t ?? 0) - 0.75) < 1e-9);
});

test("其它构造图形仍然不给控制点", () => {
  const mid: Shape = {
    id: "m", type: "point", x: 2, y: 0, color: "#000",
    def: { kind: "midpoint", parents: ["a", "b"] },
  };
  assert.deepEqual(getHandles(mid, [mid]), []);
});
