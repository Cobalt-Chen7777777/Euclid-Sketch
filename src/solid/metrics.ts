/**
 * 立体模型的体积与表面积。
 * 参数就是 SOLID_LIBRARY 里那几项（半径、高、棱长……），
 * 这里只做公式计算，不碰 Three.js，方便单测。
 */
import type { SolidShape } from "../model/types";

export interface SolidMetrics {
  /** 体积 */
  volume: number;
  /** 表面积（含底面） */
  area: number;
}

const p = (solid: SolidShape, key: string, fallback: number): number => {
  const v = solid.params[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
};

/** 正多边形的面积与外接圆半径 */
const polygonArea = (sides: number, r: number): number => (sides * r * r * Math.sin((2 * Math.PI) / sides)) / 2;
const polygonPerimeter = (sides: number, r: number): number =>
  2 * sides * r * Math.sin(Math.PI / sides);

export function solidMetrics(solid: SolidShape): SolidMetrics {
  const { kind } = solid;
  switch (kind) {
    case "cone": {
      const r = p(solid, "r", 2), h = p(solid, "h", 3);
      const l = Math.hypot(r, h);
      return { volume: (Math.PI * r * r * h) / 3, area: Math.PI * r * (r + l) };
    }
    case "cylinder": {
      const r = p(solid, "r", 1.5), h = p(solid, "h", 3);
      return { volume: Math.PI * r * r * h, area: 2 * Math.PI * r * (r + h) };
    }
    case "sphere": {
      const r = p(solid, "r", 2);
      return { volume: (4 / 3) * Math.PI * r ** 3, area: 4 * Math.PI * r * r };
    }
    case "pyramid": {
      const sides = p(solid, "sides", 4), r = p(solid, "r", 2), h = p(solid, "h", 3);
      const base = polygonArea(sides, r);
      // 斜高：顶点到底边中点
      const apothem = r * Math.cos(Math.PI / sides);
      const slant = Math.hypot(apothem, h);
      return {
        volume: (base * h) / 3,
        area: base + (polygonPerimeter(sides, r) * slant) / 2,
        
      };
    }
    case "prismFrustum": {
      const sides = p(solid, "sides", 4), r = p(solid, "r", 2), rt = p(solid, "rTop", 0.9), h = p(solid, "h", 3);
      const a1 = polygonArea(sides, r);
      const a2 = polygonArea(sides, rt);
      // 斜高：上下底边心距之差与高构成的直角三角形
      const ap1 = r * Math.cos(Math.PI / sides);
      const ap2 = rt * Math.cos(Math.PI / sides);
      const slant = Math.hypot(ap1 - ap2, h);
      return {
        volume: (h / 3) * (a1 + a2 + Math.sqrt(a1 * a2)),
        area: a1 + a2 + ((polygonPerimeter(sides, r) + polygonPerimeter(sides, rt)) * slant) / 2,
        
      };
    }
    case "frustum": {
      const r = p(solid, "r", 2), rt = p(solid, "rTop", 1), h = p(solid, "h", 3);
      const slant = Math.hypot(r - rt, h);
      return {
        volume: (Math.PI * h * (r * r + r * rt + rt * rt)) / 3,
        area: Math.PI * (r * r + rt * rt + (r + rt) * slant),
        
      };
    }
    case "torus": {
      const R = p(solid, "r", 2), tube = p(solid, "tube", 0.6);
      return { volume: 2 * Math.PI * Math.PI * R * tube * tube, area: 4 * Math.PI * Math.PI * R * tube };
    }
    case "hemisphere": {
      const r = p(solid, "r", 2);
      return { volume: (2 / 3) * Math.PI * r ** 3, area: 3 * Math.PI * r * r };
    }
    case "cube": {
      const a = p(solid, "a", 2);
      return { volume: a ** 3, area: 6 * a * a };
    }
    case "box": {
      const w = p(solid, "w", 3), h = p(solid, "h", 2), d = p(solid, "d", 1.6);
      return { volume: w * h * d, area: 2 * (w * h + w * d + h * d) };
    }
    default:
      return { volume: 0, area: 0 };
  }
}

/** 一行字：V = 12.57，S = 37.70 */
export function metricsText(solid: SolidShape): string {
  const m = solidMetrics(solid);
  const f = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
  return `V = ${f(m.volume)} · S = ${f(m.area)}`;
}
