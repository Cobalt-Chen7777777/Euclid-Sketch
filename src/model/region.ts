/**
 * 区域填充：
 *   - between：两条显函数曲线之间（先框选两条曲线，再点「填充之间」）
 *   - ineq：不等式（y < x^2、y >= sin(x)），填到可见边界为止
 *
 * 渲染只关心「一条闭合的世界坐标折线」，由 ShapeLayer 转成屏幕路径。
 * 采样按当前视口走：缩放/平移后填充跟着看见的范围走，不会在 ±10 处断掉。
 */
import type { Point2, Range, RegionShape, Shape } from "./types";
import { newId } from "./types";
import { safeCompile } from "./formula";
import { outlineOf, outlinesBox } from "./outline";

/** 一条横线采样多少个点：填充边界不需要像曲线那样加密 */
const SAMPLES = 220;

export type Rel = "lt" | "lte" | "gt" | "gte";

const REL_MAP: Record<string, Rel> = {
  "<": "lt", "<=": "lte", "≤": "lte", ">": "gt", ">=": "gte", "≥": "gte",
};

/** 解析「y < x^2」这类不等式；不是不等式返回 null */
export function parseInequality(input: string, color: string): RegionShape | null {
  const m = input.trim().match(/^y\s*(<=|>=|≤|≥|<|>)\s*(.+)$/i);
  if (!m) return null;
  const rel = REL_MAP[m[1]!];
  const expr = m[2]!.trim().replace(/^f\(x\)\s*=\s*/i, "");
  if (!rel || !expr) return null;
  try {
    safeCompile(expr);
  } catch {
    return null;
  }
  return { id: newId("region"), type: "region", mode: "ineq", expr, rel, xRange: [-10, 10], color };
}

/** 两条曲线之间的填充 */
export function makeBetweenRegion(upper: string, lower: string, xRange: Range, color: string): RegionShape {
  return { id: newId("region"), type: "region", mode: "between", upper, lower, xRange, color };
}

/** 在 [x0, x1] 上等距取一条函数的点；越界或求值失败的点跳过 */
function sampleLine(expr: string, x0: number, x1: number, deg: boolean): Point2[] {
  const fn = safeCompile(expr, deg);
  const out: Point2[] = [];
  for (let i = 0; i <= SAMPLES; i += 1) {
    const x = x0 + ((x1 - x0) * i) / SAMPLES;
    let y: number;
    try {
      y = fn({ x, pi: Math.PI, e: Math.E });
    } catch {
      continue;
    }
    if (Number.isFinite(y)) out.push({ x, y });
  }
  return out;
}

export interface RegionDraw {
  /** 闭合折线（世界坐标）：先上边界正向，再下边界反向 */
  points: Point2[];
}

/**
 * 算出要填的闭合区域。
 * view 是可见范围：不等式区域一直填到可见边界，所以画面边缘总有填充，不会露出缝。
 */
export function regionPolygon(shape: RegionShape, view: { xRange: Range; yRange: Range }): RegionDraw {
  if (shape.mode === "parts") return { points: shape.parts?.[0] ?? [] };
  const [vx0, vx1] = view.xRange;
  const [vy0, vy1] = view.yRange;
  // 定义域与视口取交集
  const x0 = Math.max(vx0, Math.min(shape.xRange[0], shape.xRange[1]));
  const x1 = Math.min(vx1, Math.max(shape.xRange[0], shape.xRange[1]));
  if (!(x1 > x0)) return { points: [] };

  if (shape.mode === "between") {
    const upper = sampleLine(shape.upper ?? "0", x0, x1, Boolean(shape.deg));
    const lower = sampleLine(shape.lower ?? "0", x0, x1, Boolean(shape.deg));
    if (upper.length < 2 || lower.length < 2) return { points: [] };
    return { points: [...upper, ...[...lower].reverse()] };
  }

  const line = sampleLine(shape.expr ?? "0", x0, x1, Boolean(shape.deg));
  if (line.length < 2) return { points: [] };
  const edge = shape.rel === "lt" || shape.rel === "lte" ? vy0 : vy1;
  // 先沿曲线走，再沿可见边界回到起点：填到视野边缘，不留缝
  return { points: [...line, { x: x1, y: edge }, { x: x0, y: edge }] };
}

/** 点是否落在填充区域内（射线法） */
export function pointInRegion(polygon: Point2[], p: Point2): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** 区域的包围盒（选中框、套索、导出用） */
export function regionBBox(polygon: Point2[]): { x1: number; y1: number; x2: number; y2: number } | null {
  if (polygon.length === 0) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of polygon) {
    x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y);
    x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y);
  }
  return { x1, y1, x2, y2 };
}

/** 一段不等式的读法（列表里显示用） */
export function describeRegion(shape: RegionShape): string {
  if (shape.mode === "parts") return `${shape.parts?.length ?? 0} 块轮廓组合`;
  if (shape.mode === "between") return `${shape.upper ?? "?"} 与 ${shape.lower ?? "?"} 之间`;
  const sign = shape.rel === "lt" ? "<" : shape.rel === "lte" ? "≤" : shape.rel === "gt" ? ">" : "≥";
  return `y ${sign} ${shape.expr}`;
}

/** 把几个封闭图形合成一块「挖空填充」区域（重叠部分挖空） */
export function makeHolesRegion(shapes: Shape[], color: string): RegionShape | null {
  const parts = shapes.map(outlineOf).filter((p): p is Point2[] => Boolean(p && p.length >= 3));
  if (parts.length < 2) return null;
  const box = outlinesBox(parts);
  if (!box) return null;
  return {
    id: `region-holes-${Math.random().toString(36).slice(2, 8)}`,
    type: "region",
    mode: "parts",
    parts,
    xRange: [box.x1, box.x2],
    color,
    opacity: 0.18,
  };
}

/** 单个 x 上的函数值 */
function valueAt(expr: string, x: number, deg: boolean): number | null {
  try {
    const y = safeCompile(expr, deg)({ x, pi: Math.PI, e: Math.E });
    return Number.isFinite(y) ? y : null;
  } catch {
    return null;
  }
}

/** 命中判定：不依赖视口——不等式按点的 y 与曲线比较，两曲线间看是否夹在上下之间 */
export function hitRegion(shape: RegionShape, p: Point2): boolean {
  if (shape.mode === "parts") {
    // 奇偶规则：落在奇数个轮廓内算填充（挖空处是偶数层）
    let inside = false;
    for (const part of shape.parts ?? []) {
      if (pointInRegion(part, p)) inside = !inside;
    }
    return inside;
  }
  const [x0, x1] = shape.xRange;
  if (p.x < Math.min(x0, x1) || p.x > Math.max(x0, x1)) return false;
  const deg = Boolean(shape.deg);
  if (shape.mode === "ineq") {
    const y = valueAt(shape.expr ?? "0", p.x, deg);
    if (y === null) return false;
    return shape.rel === "lt" || shape.rel === "lte" ? p.y < y : p.y > y;
  }
  const up = valueAt(shape.upper ?? "0", p.x, deg);
  const lo = valueAt(shape.lower ?? "0", p.x, deg);
  if (up === null || lo === null) return false;
  return p.y <= Math.max(up, lo) && p.y >= Math.min(up, lo);
}

/** 包围盒：不等式区域没有上/下界，取一个足够大的框（选中框与套索用） */
export function regionShapeBBox(shape: RegionShape): { x1: number; y1: number; x2: number; y2: number } | null {
  if (shape.mode === "parts") {
    const all = (shape.parts ?? []).flat();
    return regionBBox(all);
  }
  const [a, b] = shape.xRange;
  const x0 = Math.min(a, b);
  const x1 = Math.max(a, b);
  const deg = Boolean(shape.deg);
  const ys: number[] = [];
  for (const expr of [shape.upper, shape.lower, shape.expr]) {
    if (!expr) continue;
    for (let i = 0; i <= 40; i += 1) {
      const y = valueAt(expr, x0 + ((x1 - x0) * i) / 40, deg);
      if (y !== null) ys.push(y);
    }
  }
  if (ys.length === 0) return null;
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  if (shape.mode === "ineq") {
    const edge = shape.rel === "lt" || shape.rel === "lte" ? Math.min(lo, 0) - 20 : Math.max(hi, 0) + 20;
    return { x1: x0, y1: Math.min(lo, edge), x2: x1, y2: Math.max(hi, edge) };
  }
  return { x1: x0, y1: lo, x2: x1, y2: hi };
}
