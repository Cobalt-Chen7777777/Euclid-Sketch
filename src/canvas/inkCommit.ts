/**
 * 抬笔时把一次手写落成笔迹：补上抬手位置、按屏幕像素去重、再决定要不要平滑。
 * 抽出来是因为 Canvas2D 已经很长，而且这段逻辑要能单测。
 */
import { isStrayInk } from "./palmGuard";
import { logEvent } from "../debug/log";
import { smoothPoints } from "../model/ink";
import type { Viewport } from "./viewport";
import type { InkShape, Point2 } from "../model/types";
import { newId } from "../model/types";

interface Drag {
  points: Point2[];
  startedAt: number;
  pointerType: string;
}

interface Options {
  color: string;
  width: number;
  smoothing: boolean;
  palmReject: boolean;
  /** 采样时收集的每点压感（与 points 对齐） */
  pressures?: number[];
  /** 调试模式：把这次笔画的压感范围记进诊断日志，方便在真机上确认设备给不给压感 */
  debug?: boolean | undefined;
}

/** 1 世界单位等于多少屏幕像素 */
const pxToWorldOf = (v: Viewport): number => (v.xRange[1] - v.xRange[0]) / Math.max(1, v.width);

/** 抬手位置可信吗：真机 pointerup 偶尔给 (0,0) */
export const trustedUp = (p: Point2): boolean =>
  Number.isFinite(p.x) && Number.isFinite(p.y) && (p.x !== 0 || p.y !== 0);

export function commitInk(
  drag: Drag,
  up: Point2,
  upPressure: number,
  v: Viewport,
  opts: Options,
  toWorld: (sp: Point2) => Point2,
  now = Date.now(),
): InkShape | null {
  const pxToWorld = pxToWorldOf(v);
  const upWorld = trustedUp(up) ? toWorld(up) : null;
  // 抬手点补在末尾：与上一次采样差不到 0.6px 就不加（重复点会让笔尖发毛）
  const last = drag.points[drag.points.length - 1];
  const farEnough = upWorld && (!last || Math.hypot(upWorld.x - last.x, upWorld.y - last.y) >= 0.6 * pxToWorld);
  const points = farEnough ? [...drag.points, upWorld] : drag.points;
  const rawPressure = [...(opts.pressures ?? [])];
  if (farEnough) rawPressure.push(upPressure > 0 ? upPressure : 0.5);
  if (points.length === 0) return null;
  if (opts.palmReject && isStrayInk({ ...drag, points }, v, now)) return null;
  const finalPoints = opts.smoothing ? smoothPoints(points) : points;
  // 压感与点一一对应：平滑时用同一套权重，否则宽度和拐点会错位
  const finalPressures = opts.smoothing && rawPressure.length === points.length
    ? smoothPoints(rawPressure.map((p, i) => ({ x: p, y: i }))).map((q) => q.x)
    : rawPressure;
  if (opts.debug) {
    const ps = finalPressures.filter((p) => p > 0);
    const lo = ps.length ? Math.min(...ps) : 0;
    const hi = ps.length ? Math.max(...ps) : 0;
    logEvent("ink", `points=${finalPoints.length} type=${drag.pointerType} p=${lo.toFixed(2)}..${hi.toFixed(2)} ${hi - lo > 0.05 ? "有压感" : "无压感"}`);
  }
  const ink: InkShape = { id: newId("ink"), type: "ink", points: finalPoints, color: opts.color, width: opts.width };
  // 只有压感真的在变才存：设备不给压感时全是 0.5，存进去只会让草稿白白变大
  const spread = finalPressures.length > 0 ? Math.max(...finalPressures) - Math.min(...finalPressures) : 0;
  if (spread > 0.05 && finalPressures.length === finalPoints.length) ink.pressures = finalPressures;
  return ink;
}
