/**
 * 曲线上的取点、切线与两条曲线的交点。
 * 只处理显函数（y = f(x)）——这是做题里最常用的一类；
 * 参数方程/极坐标曲线的取点先不做，避免半成品。
 */
import { newId } from "./types";
import type { FunctionShape, LineShape, Point2, Shape } from "./types";
import { safeCompile } from "./formula";

/** 求 f(x)，失败返回 null */
export function functionValue(shape: FunctionShape, x: number): number | null {
  // 分段函数：先找到 x 落在哪一段，再用那一段的表达式
  let expr = shape.expr;
  if (shape.pieces && shape.pieces.length > 0) {
    const piece = shape.pieces.find((p) => x >= p.from && (p.toOpen ? x < p.to : x <= p.to))
      ?? shape.pieces.find((p) => x >= p.from && x <= p.to);
    if (!piece) return null;
    expr = piece.expr;
  }
  try {
    const v = safeCompile(expr, shape.deg)({ x, pi: Math.PI, e: Math.E });
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** 曲线在 x 处的点数（没有定义域就不限） */
export function inDomain(shape: FunctionShape, x: number): boolean {
  // 分段函数与没设定义域的曲线：按能算出来的范围算
  if (shape.pieces && shape.pieces.length > 0) return functionValue(shape, x) !== null;
  if (!shape.domain) return true;
  const [a, b] = shape.domain;
  return x >= Math.min(a, b) && x <= Math.max(a, b);
}

export interface Picked {
  shape: FunctionShape;
  point: Point2;
}

/** 找离点最近的一条显函数曲线；超出 tol 视为没点到 */
export function pickOnCurve(shapes: Shape[], world: Point2, tol: number): Picked | null {
  let best: Picked | null = null;
  let bestDist = tol;
  for (const s of shapes) {
    if (s.type !== "function" || s.hidden) continue;
    const curve = s;
    if (!inDomain(curve, world.x)) continue;
    const y = functionValue(curve, world.x);
    if (y === null) continue;
    const d = Math.hypot(world.x - world.x, world.y - y);
    if (d <= bestDist) {
      bestDist = d;
      best = { shape: curve, point: { x: world.x, y } };
    }
  }
  return best;
}

/** 数值求导：中心差分，步长按定义域宽度取，太小会被浮点误差吃掉 */
export function slopeAt(shape: FunctionShape, x: number): number | null {
  const [a, b] = shape.domain ?? shape.xRange;
  const h = Math.max(1e-5, Math.abs(b - a) * 1e-4);
  const y1 = functionValue(shape, x - h);
  const y2 = functionValue(shape, x + h);
  if (y1 === null || y2 === null) return null;
  const m = (y2 - y1) / (2 * h);
  return Number.isFinite(m) ? m : null;
}

/** 过点的切线（长度取半长，够画到视野里就行） */
export function tangentLine(shape: FunctionShape, point: Point2, halfLen: number, color: string): LineShape | null {
  const m = slopeAt(shape, point.x);
  if (m === null) return null;
  const dx = halfLen / Math.hypot(1, m);
  const dy = m * dx;
  return {
    id: newId("tangent"),
    type: "line",
    x1: point.x - dx,
    y1: point.y - dy,
    x2: point.x + dx,
    y2: point.y + dy,
    color,
  };
}

/** 切线斜率写成 k = 1.41 这种 */
export function slopeText(m: number): string {
  return `k = ${Math.round(m * 100) / 100}`;
}

/**
 * 两条曲线的交点：在共同定义域上扫一遍找符号变化，再二分细化。
 * 最多返回 max 个，避免周期函数一次吐出几百个点。
 */
export function intersections(a: FunctionShape, b: FunctionShape, max = 6): Point2[] {
  const [a0, a1] = a.domain ?? a.xRange;
  const [b0, b1] = b.domain ?? b.xRange;
  const x0 = Math.max(Math.min(a0, a1), Math.min(b0, b1));
  const x1 = Math.min(Math.max(a0, a1), Math.max(b0, b1));
  if (!(x1 > x0)) return [];
  const g = (x: number): number | null => {
    const ya = functionValue(a, x);
    const yb = functionValue(b, x);
    return ya === null || yb === null ? null : ya - yb;
  };
  const steps = 600;
  const out: Point2[] = [];
  // 同一个交点可能被相邻两格各报一次，去重时按这个容差比
  const push = (x: number) => {
    const y = functionValue(a, x) ?? 0;
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - x) < 1e-6) return;
    out.push({ x, y });
  };
  let prevX = x0;
  let prev = g(x0);
  for (let i = 1; i <= steps && out.length < max; i += 1) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const cur = g(x);
    if (prev !== null && cur !== null) {
      if (prev === 0) {
        push(prevX);
      } else if (cur === 0 || prev * cur < 0) {
        // 二分细化到 1e-7
        let lo = prevX;
        let hi = x;
        let flo = prev;
        for (let k = 0; k < 60; k += 1) {
          const mid = (lo + hi) / 2;
          const fm = g(mid);
          if (fm === null) break;
          if (flo * fm <= 0) { hi = mid; } else { lo = mid; flo = fm; }
        }
        const xr = (lo + hi) / 2;
        push(xr);
      }
    }
    prevX = x;
    prev = cur;
  }
  return out;
}
