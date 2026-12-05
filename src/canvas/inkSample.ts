/**
 * 手写采样：把一次 pointermove 里合成事件攒下的所有点都收进来。
 * 一帧通常只派发一个 pointermove，快速连笔时点很稀，只取最后一个就会画成折线。
 */
import type { Point2 } from "../model/types";

/**
 * 采样阈值（屏幕像素）：约 0.6px 以内的点算重复，丢掉也不影响观感。
 * 以前写的是世界单位（0.02 格），放大到 5 格视野时相当于 4px 才留一个点，
 * 笔迹就变成一段段折线——这才是「手写连贯性差」的主要原因之一。
 */
const MIN_STEP_PX = 0.6;

export interface InkSamples {
  points: Point2[];
  /** 与 points 一一对应的压感（0–1）；设备不给压感时是常数 0.5 */
  pressures: number[];
}

export function appendInkSamples(
  points: Point2[],
  pressures: number[],
  samples: PointerEvent[],
  rect: { left: number; top: number } | null,
  fallback: Point2,
  toWorld: (sp: Point2) => Point2,
  /** 1 世界单位等于多少屏幕像素（由视口算），用来把阈值换算成世界距离 */
  pxToWorld = 1 / 60,
): InkSamples {
  const out = [...points];
  const outP = [...pressures];
  const minStep = Math.max(1e-4, MIN_STEP_PX * pxToWorld);
  for (const ev of samples) {
    const local = rect ? { x: ev.clientX - rect.left, y: ev.clientY - rect.top } : fallback;
    const world = toWorld(local);
    const last = out[out.length - 1];
    if (last && Math.hypot(world.x - last.x, world.y - last.y) < minStep) continue;
    out.push(world);
    outP.push(typeof ev.pressure === "number" && ev.pressure > 0 ? ev.pressure : 0.5);
  }
  return { points: out, pressures: outP };
}
