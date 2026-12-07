/**
 * 依附在图形上的点：线段 / 射线按比例、圆按角度，以及它们和"点"之间的换算。
 * solve.ts 与 geometry.ts 共用，放在这里避免互相 import。
 */
import type { Shape } from "./types";

export interface Pt {
  x: number;
  y: number;
}

export const pointOf = (s: Shape | undefined): Pt | null =>
  s && s.type === "point" ? { x: s.x, y: s.y } : null;

export const lineEnds = (s: Shape | undefined): [Pt, Pt] | null =>
  s && (s.type === "line" || s.type === "ray")
    ? [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }]
    : null;

export const circleOf = (s: Shape | undefined): { c: Pt; r: number } | null =>
  s && s.type === "circle" ? { c: { x: s.cx, y: s.cy }, r: s.r } : null;

/** 图形上参数 t 对应的位置（线段 / 射线按比例，圆按角度） */
export function onShapePoint(host: Shape | undefined, t: number): Pt | null {
  const ends = lineEnds(host);
  if (ends) {
    const [a, b] = ends;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  const c = circleOf(host);
  if (c) return { x: c.c.x + c.r * Math.cos(t), y: c.c.y + c.r * Math.sin(t) };
  return null;
}

/** 把屏/世界点换算成宿主上的参数 t：线段取投影比例（夹在 0…1），圆取方位角 */
export function onShapeParam(host: Shape, world: Pt): number | null {
  const ends = lineEnds(host);
  if (ends) {
    const [a, b] = ends;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-12) return null;
    const t = ((world.x - a.x) * dx + (world.y - a.y) * dy) / len2;
    return Math.min(1, Math.max(0, t));
  }
  const c = circleOf(host);
  if (c) return Math.atan2(world.y - c.c.y, world.x - c.c.x);
  return null;
}

export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const len = (a: Pt): number => Math.hypot(a.x, a.y);

/** 过点 p、方向 dir 的线段，半长按父线段长度取（有上下限，免得看不见或太长） */
export function segmentThrough(p: Pt, dir: Pt, span: number): { x1: number; y1: number; x2: number; y2: number } | null {
  const l = len(dir);
  if (l < 1e-9) return null;
  const half = Math.min(6, Math.max(1.5, span / 2));
  const ux = (dir.x / l) * half;
  const uy = (dir.y / l) * half;
  return { x1: p.x - ux, y1: p.y - uy, x2: p.x + ux, y2: p.y + uy };
}
