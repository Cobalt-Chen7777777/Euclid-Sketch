/**
 * 圆锥曲线的焦点定义 → 隐函数表达式（F(x,y) = 0）。
 * 画图沿用现有的隐函数采样，所以这里只负责把几何定义写成表达式：
 *   椭圆   |PF₁| + |PF₂| = 2a
 *   双曲线 ||PF₁| - |PF₂|| = 2a（取绝对值，两支都画）
 *   抛物线 |PF| = 点到准线的距离
 */
import type { Point2, Range } from "./types";

export interface ConicResult {
  /** F(x,y) = 0 的左边 */
  expr: string;
  /** 采样框 */
  xRange: Range;
  yRange: Range;
}

const num = (v: number): string => {
  if (Number.isInteger(v)) return String(v);
  const s = String(v);
  // 求值器的词法只认小数，不认 1e-7 这种写法
  if (!s.includes("e") && !s.includes("E")) return s;
  return v.toFixed(12).replace(/0+$/, "").replace(/\.$/, "");
};

const dist = (p: Point2): string =>
  `sqrt((x - (${num(p.x)})) ^ 2 + (y - (${num(p.y)})) ^ 2)`;

const distance = (a: Point2, b: Point2): number => Math.hypot(a.x - b.x, a.y - b.y);

function bounds(points: Point2[], pad: number): { xRange: Range; yRange: Range } {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x0 = Math.min(...xs) - pad;
  const x1 = Math.max(...xs) + pad;
  const y0 = Math.min(...ys) - pad;
  const y1 = Math.max(...ys) + pad;
  return { xRange: [x0, x1], yRange: [y0, y1] };
}

/** 以 F₁、F₂ 为焦点、过点 P 的椭圆 */
export function ellipseThrough(f1: Point2, f2: Point2, through: Point2): ConicResult | null {
  const focal = distance(f1, f2);
  const twoA = distance(through, f1) + distance(through, f2);
  // 2a 必须大于焦距，否则退化（线段或没有曲线）
  if (!(twoA > focal + 1e-9)) return null;
  const { xRange, yRange } = bounds([f1, f2, through], Math.max(twoA / 2, focal / 2) + 1);
  return { expr: `${dist(f1)} + ${dist(f2)} - ${num(twoA)}`, xRange, yRange };
}

/** 以 F₁、F₂ 为焦点、过点 P 的双曲线（两支都画） */
export function hyperbolaThrough(f1: Point2, f2: Point2, through: Point2): ConicResult | null {
  const focal = distance(f1, f2);
  const twoA = Math.abs(distance(through, f1) - distance(through, f2));
  if (!(twoA > 1e-9) || !(twoA < focal - 1e-9)) return null;
  const { xRange, yRange } = bounds([f1, f2, through], Math.max(twoA / 2, focal / 2) + 1);
  return { expr: `abs(${dist(f1)} - ${dist(f2)}) - ${num(twoA)}`, xRange, yRange };
}

/** 以 focus 为焦点、过 a—b 两点的直线为准线的抛物线 */
export function parabolaFrom(focus: Point2, a: Point2, b: Point2): ConicResult | null {
  const A = b.y - a.y;
  const B = a.x - b.x;
  const C = b.x * a.y - a.x * b.y;
  const len = Math.hypot(A, B);
  if (!(len > 1e-9)) return null;
  // 焦点落在准线上就没有抛物线
  if (Math.abs(A * focus.x + B * focus.y + C) / len < 1e-9) return null;
  const expr = `${dist(focus)} - abs((${num(A)}) * x + (${num(B)}) * y + (${num(C)})) / ${num(len)}`;
  const { xRange, yRange } = bounds([focus, a, b], 4);
  return { expr, xRange, yRange };
}
