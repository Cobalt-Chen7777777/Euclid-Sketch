/**
 * 构造求值的"加餐"：角平分线、内切圆、正多边形顶点、圆规、切线。
 * 单独放一个文件，solve.ts 只负责调度，免得越堆越长。
 */
import { circleOf, len, pointOf, segmentThrough, sub } from "./onShape";
import type { Shape } from "./types";

export type ExtraEvaluated =
  | { x: number; y: number }
  | { x1: number; y1: number; x2: number; y2: number }
  | { cx: number; cy: number; r: number };

/**
 * 返回 undefined 表示"这种构造不归这里管"；返回 null 表示管了但算不出来。
 */
export function evalExtra(
  kind: string,
  parents: (Shape | undefined)[],
  num: (k: string, fallback: number) => number,
): ExtraEvaluated | null | undefined {
  switch (kind) {
    case "angleBisector": {
      // ∠AVC 的平分线：过 V，方向是两条边单位向量之和
      const [A, V, C] = parents.map(pointOf);
      if (!A || !V || !C) return null;
      const u = sub(A, V);
      const w = sub(C, V);
      const lu = len(u);
      const lw = len(w);
      if (lu < 1e-9 || lw < 1e-9) return null;
      return segmentThrough(V, { x: u.x / lu + w.x / lw, y: u.y / lu + w.y / lw }, Math.max(lu, lw));
    }
    case "incircle": {
      const [a, b, c] = parents.map(pointOf);
      if (!a || !b || !c) return null;
      const la = Math.hypot(b.x - c.x, b.y - c.y);
      const lb = Math.hypot(a.x - c.x, a.y - c.y);
      const lc = Math.hypot(a.x - b.x, a.y - b.y);
      const sum = la + lb + lc;
      if (sum < 1e-9) return null;
      const center = { x: (la * a.x + lb * b.x + lc * c.x) / sum, y: (la * a.y + lb * b.y + lc * c.y) / sum };
      const ab = sub(b, a);
      const lab = len(ab);
      if (lab < 1e-9) return null;
      // 半径 = 内心到 AB 的距离
      const r = Math.abs((center.x - a.x) * ab.y - (center.y - a.y) * ab.x) / lab;
      return r > 1e-9 ? { cx: center.x, cy: center.y, r } : null;
    }
    case "regularVertex": {
      // 以 AB 为一边、逆时针作正 n 边形，取第 index 个顶点（A 为 0、B 为 1）
      const [A, B] = parents.map(pointOf);
      if (!A || !B) return null;
      const n = Math.max(3, Math.round(num("n", 3)));
      const index = Math.max(0, Math.round(num("index", 0)));
      const d = sub(B, A);
      // 逐条边累加：第 k 个顶点 = 前一个顶点 + 把 AB 转 (k-1)·(2π/n)
      let cur = { x: A.x, y: A.y };
      for (let k = 0; k < index; k += 1) {
        const ang = (Math.PI * 2 * k) / n;
        cur = {
          x: cur.x + d.x * Math.cos(ang) - d.y * Math.sin(ang),
          y: cur.y + d.x * Math.sin(ang) + d.y * Math.cos(ang),
        };
      }
      return cur;
    }
    case "compass": {
      const [O, A, B] = parents.map(pointOf);
      if (!O || !A || !B) return null;
      const r = Math.hypot(B.x - A.x, B.y - A.y);
      return r > 1e-9 ? { cx: O.x, cy: O.y, r } : null;
    }
    case "tangentAt": {
      // 圆上一点的切线：与半径垂直
      const c = circleOf(parents[0]);
      const p = pointOf(parents[1]);
      if (!c || !p) return null;
      const d = sub(p, c.c);
      if (len(d) < 1e-9) return null;
      return segmentThrough(p, { x: -d.y, y: d.x }, c.r * 1.2);
    }
    default:
      return undefined;
  }
}
