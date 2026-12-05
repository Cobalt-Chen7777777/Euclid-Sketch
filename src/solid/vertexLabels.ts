/**
 * 立体模型的顶点字母：只给「顶点位置确定」的几种模型标（正方体、长方体、棱锥）。
 * 圆柱、圆锥、球、圆环这些顶面/底面是圆，逐点标字母没有意义，不标。
 * 纯计算，渲染由 SolidView 把局部坐标投影到屏幕。
 */
import type { SolidShape } from "../model/types";

const P = (solid: SolidShape, key: string, fallback: number): number => {
  const v = solid.params[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
};

/** 顶点（模型本地坐标；底面在下、y 轴向上） */
export function modelVertices(solid: SolidShape): [number, number, number][] {
  switch (solid.kind) {
    case "cube": {
      const a = P(solid, "a", 2) / 2;
      return [
        [-a, -a, -a], [a, -a, -a], [a, -a, a], [-a, -a, a],   // 底面 A–D
        [-a, a, -a], [a, a, -a], [a, a, a], [-a, a, a],        // 顶面 E–H
      ];
    }
    case "box": {
      const w = P(solid, "w", 3) / 2, h = P(solid, "h", 2) / 2, d = P(solid, "d", 1.6) / 2;
      return [
        [-w, -h, -d], [w, -h, -d], [w, -h, d], [-w, -h, d],
        [-w, h, -d], [w, h, -d], [w, h, d], [-w, h, d],
      ];
    }
    case "pyramid": {
      const r = P(solid, "r", 2), h = P(solid, "h", 3) / 2, sides = Math.round(P(solid, "sides", 4));
      const out: [number, number, number][] = [];
      for (let i = 0; i < sides; i += 1) {
        const a = (Math.PI * 2 * i) / sides + Math.PI / 2;
        out.push([r * Math.cos(a), -h, -r * Math.sin(a)]);
      }
      out.push([0, h, 0]);  // 顶点字母放在最后
      return out;
    }
    default:
      return [];
  }
}

/** 顶点字母：A、B、C… 用完再从 A₁ 开始 */
export function vertexLetters(count: number): string[] {
  const L = "ABCDEFGHIJKLMNOP";
  return Array.from({ length: count }, (_, i) => (i < L.length ? L[i]! : `${L[i % L.length]}${Math.floor(i / L.length)}`));
}
