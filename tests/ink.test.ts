import assert from "node:assert/strict";
import test from "node:test";

import { appendInkSamples } from "../src/canvas/inkSample";
import { commitInk, trustedUp } from "../src/canvas/inkCommit";
import { pathSmoothThrough } from "../src/canvas/paths";
import { smoothPoints } from "../src/model/ink";
import type { Viewport } from "../src/canvas/viewport";

const vp: Viewport = { width: 400, height: 300, xRange: [-10, 10], yRange: [-7.5, 7.5] };

/** 造一个假的 PointerEvent：只用到 clientX/clientY */
const ev = (x: number, y: number, pressure = 0.5) => ({ clientX: x, clientY: y, pressure }) as unknown as PointerEvent;

test("采样阈值按屏幕像素：缩放不改变「多少像素算一个点」", () => {
  const rect = { left: 0, top: 0 };
  // pxToWorld：1 像素等于多少世界单位；两个视野下同一个像素位移，结论必须一致
  const run = (pxToWorld: number, dx: number) =>
    appendInkSamples([], [], [ev(100, 100), ev(100 + dx, 100)], rect, { x: 0, y: 0 },
      (p) => ({ x: p.x * pxToWorld, y: p.y * pxToWorld }), pxToWorld).points.length;
  for (const pxToWorld of [0.05, 0.0125]) {
    assert.equal(run(pxToWorld, 0.2), 1, `0.2px 的抖动在 ${pxToWorld} 下应丢掉`);
    assert.equal(run(pxToWorld, 3), 2, `3px 的位移在 ${pxToWorld} 下应留下`);
  }
});

test("笔迹路径经过每个采样点，且控制点不过冲", () => {
  const pts = [{ x: 0, y: 0 }, { x: 2, y: 1 }, { x: 4, y: 0 }, { x: 6, y: 1 }];
  const d = pathSmoothThrough(pts, vp);
  // 每个采样点的屏幕坐标都要作为 C 的终点出现
  const screen = pts.map((p) => ({
    x: ((p.x + 10) / 20) * 400,
    y: 300 - ((p.y + 7.5) / 15) * 300,
  }));
  for (const s of screen.slice(1)) {
    assert.ok(d.includes(`${s.x.toFixed(1)},${s.y.toFixed(1)}`), `缺少点 ${s.x},${s.y}：${d}`);
  }
  assert.ok(d.startsWith("M"));
  assert.ok(d.includes("C"));
});

test("急转弯时控制点被钳住，不会甩出去", () => {
  const pts = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.05 }, { x: 2, y: 0.05 }];
  const d = pathSmoothThrough(pts, vp);
  const nums = [...d.matchAll(/-?\d+\.\d+/g)].map((m) => Number(m[0]));
  // 所有坐标都在画布范围内（没有 NaN、没有离谱的过冲）
  assert.ok(nums.every((n) => Number.isFinite(n) && n > -2000 && n < 2000));
});

test("抬笔位置会被补进笔迹", () => {
  const ink = commitInk(
    { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], startedAt: Date.now() - 1000, pointerType: "pen" },
    { x: 300, y: 150 }, 0.5,
    vp,
    { color: "#000", width: 3, smoothing: false, palmReject: false },
    (sp) => ({ x: sp.x / 10, y: sp.y / 10 }),
  );
  assert.ok(ink);
  assert.equal(ink.points.length, 3);
  assert.deepEqual(ink.points[2], { x: 30, y: 15 });
});

test("抬手坐标不可信时不补点", () => {
  assert.equal(trustedUp({ x: 0, y: 0 }), false);
  assert.equal(trustedUp({ x: 5, y: 0 }), true);
  const ink = commitInk(
    { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], startedAt: Date.now() - 1000, pointerType: "pen" },
    { x: 0, y: 0 }, 0.5,
    vp,
    { color: "#000", width: 3, smoothing: false, palmReject: false },
    (sp) => sp,
  );
  assert.equal(ink?.points.length, 2);
});

test("手指点一下就抬：不当笔迹落下", () => {
  const ink = commitInk(
    { points: [{ x: 0, y: 0 }], startedAt: Date.now(), pointerType: "touch" },
    { x: 2, y: 2 }, 0.5,
    vp,
    { color: "#000", width: 3, smoothing: true, palmReject: true },
    (sp) => ({ x: sp.x / 100, y: sp.y / 100 }),
  );
  assert.equal(ink, null);
});

test("平滑只压抖动、端点不动", () => {
  const pts = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }];
  const out = smoothPoints(pts);
  assert.deepEqual(out[0], pts[0]);
  assert.deepEqual(out[2], pts[2]);
  assert.equal(out[1]!.y, 0.5);
});

test("采样时记录压感，与点一一对齐", () => {
  const rect = { left: 0, top: 0 };
  const { points, pressures } = appendInkSamples([], [], [ev(100, 100, 0.2), ev(120, 100, 0.8)], rect,
    { x: 0, y: 0 }, (p) => p, 0.05);
  assert.equal(points.length, 2);
  assert.deepEqual(pressures, [0.2, 0.8]);
  // 设备不给压感时（0）退回 0.5，不会画出 0 宽的笔
  const fallback = appendInkSamples([], [], [ev(0, 0, 0)], rect, { x: 0, y: 0 }, (p) => p, 0.05);
  assert.deepEqual(fallback.pressures, [0.5]);
});

test("压感存进笔迹，长度与点一致", () => {
  const ink = commitInk(
    { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], startedAt: Date.now() - 1000, pointerType: "pen" },
    { x: 20, y: 0 }, 0.6,
    vp,
    { color: "#000", width: 3, smoothing: true, palmReject: false, pressures: [0.2, 0.4] },
    (sp) => sp,
  );
  assert.ok(ink);
  assert.equal(ink.points.length, ink.pressures?.length);
  assert.equal(ink.pressures?.length, 3);
});
