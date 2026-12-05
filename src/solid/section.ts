/**
 * 立体模型的截面：用解析法算平面与模型表面的交线。
 *
 * 只支持三种预设里的两种（与轴垂直的水平面 y = 常数、过轴的竖直面 z = 0），
 * 覆盖正方体、长方体、圆柱、圆锥、球、棱锥、圆台、棱台；球与半球另有处理。
 * 圆环的截面是两条/四条曲线，画出来容易误导，暂不支持（在提示里说明）。
 */
import type { SolidShape } from "../model/types";

export interface SectionPoint {
  x: number;
  y: number;
  z: number;
}

export type SectionPlane = { axis: "y" | "z"; at: number };

const P = (solid: SolidShape, key: string, fallback: number): number => {
  const v = solid.params[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
};

const circle = (r: number, at: number, axis: "y" | "z", n = 72): SectionPoint[] => {
  const out: SectionPoint[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = (Math.PI * 2 * i) / n;
    out.push(axis === "y"
      ? { x: r * Math.cos(a), y: at, z: r * Math.sin(a) }
      : { x: r * Math.cos(a), y: r * Math.sin(a), z: at });
  }
  return out;
};

const polygon = (r: number, sides: number, at: number, axis: "y" | "z"): SectionPoint[] => {
  const out: SectionPoint[] = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (Math.PI * 2 * i) / sides + Math.PI / 2;
    out.push(axis === "y"
      ? { x: r * Math.cos(a), y: at, z: -r * Math.sin(a) }
      : { x: r * Math.cos(a), y: r * Math.sin(a), z: at });
  }
  return out;
};

const rect = (halfX: number, halfY: number, at: number, axis: "y" | "z"): SectionPoint[] =>
  axis === "y"
    ? [
        { x: -halfX, y: at, z: -halfY }, { x: halfX, y: at, z: -halfY },
        { x: halfX, y: at, z: halfY }, { x: -halfX, y: at, z: halfY },
      ]
    : [
        { x: -halfX, y: -halfY, z: at }, { x: halfX, y: -halfY, z: at },
        { x: halfX, y: halfY, z: at }, { x: -halfX, y: halfY, z: at },
      ];

/** 这个模型支不支持截面 */
export function supportsSection(kind: SolidShape["kind"]): boolean {
  return kind !== "torus";
}

/**
 * 截面的顶点（按顺序连起来就是一个闭合多边形）。
 * 平面落在模型外面时返回空数组。
 */
export function sectionPoints(solid: SolidShape, plane: SectionPlane): SectionPoint[] {
  const { kind } = solid;
  const { axis, at } = plane;
  // 三种预设里「过轴」就是 x=0 或 z=0 的竖直面；这里用 z = at
  switch (kind) {
    case "cube": {
      const a = P(solid, "a", 2) / 2;
      if (axis === "y" && Math.abs(at) > a) return [];
      if (axis === "z" && Math.abs(at) > a) return [];
      return rect(a, a, at, axis);
    }
    case "box": {
      const w = P(solid, "w", 3) / 2, h = P(solid, "h", 2) / 2, d = P(solid, "d", 1.6) / 2;
      if (axis === "y") return Math.abs(at) > h ? [] : rect(w, d, at, "y");
      return Math.abs(at) > d ? [] : rect(w, h, at, "z");
    }
    case "cylinder": {
      const r = P(solid, "r", 1.5), h = P(solid, "h", 3) / 2;
      if (axis === "y") return Math.abs(at) > h ? [] : circle(r, at, "y");
      return Math.abs(at) > r ? [] : rect(Math.sqrt(r * r - at * at), h, at, "z");
    }
    case "cone": {
      const r = P(solid, "r", 2), h = P(solid, "h", 3) / 2;
      if (axis === "y") {
        if (Math.abs(at) > h) return [];
        const rr = (r * (h - at)) / (2 * h);
        return rr <= 1e-9 ? [] : circle(rr, at, "y");
      }
      // 竖直过轴：等腰三角形（顶点在上）
      if (Math.abs(at) > r) return [];
      const half = Math.sqrt(Math.max(0, r * r - at * at));
      return [{ x: -half, y: -h, z: at }, { x: half, y: -h, z: at }, { x: 0, y: h, z: at }];
    }
    case "pyramid": {
      const r = P(solid, "r", 2), h = P(solid, "h", 3) / 2, sides = Math.round(P(solid, "sides", 4));
      if (axis === "y") {
        if (Math.abs(at) > h) return [];
        const rr = (r * (h - at)) / (2 * h);
        return rr <= 1e-9 ? [] : polygon(rr, sides, at, "y");
      }
      const edge = r * Math.cos(Math.PI / sides);
      if (Math.abs(at) > edge) return [];
      const half = edge;
      return [{ x: -half, y: -h, z: at }, { x: half, y: -h, z: at }, { x: 0, y: h, z: at }];
    }
    case "sphere": {
      const r = P(solid, "r", 2);
      if (axis === "y") return Math.abs(at) >= r ? [] : circle(Math.sqrt(r * r - at * at), at, "y");
      return Math.abs(at) >= r ? [] : circle(r, at, "z");
    }
    case "hemisphere": {
      const r = P(solid, "r", 2);
      if (axis === "y") {
        // 半球：上半 y ≥ 0，下半是平面圆面
        if (at < 0 || at >= r) return at === 0 ? circle(r, 0, "y") : [];
        return circle(Math.sqrt(r * r - at * at), at, "y");
      }
      // 过轴的竖直截面是半个圆加一条底边
      const out: SectionPoint[] = [];
      for (let i = 0; i <= 36; i += 1) {
        const a = Math.PI - (Math.PI * i) / 36;
        out.push({ x: r * Math.cos(a), y: r * Math.sin(a), z: at });
      }
      return out;
    }
    case "frustum":
    case "prismFrustum": {
      const rb = P(solid, "r", 2), rt = P(solid, "rTop", kind === "frustum" ? 1 : 0.9), h = P(solid, "h", 3) / 2;
      if (axis === "y") {
        if (Math.abs(at) > h) return [];
        const rr = rb + ((rt - rb) * (at + h)) / (2 * h);
        if (kind === "frustum") return circle(rr, at, "y");
        return polygon(rr, Math.round(P(solid, "sides", 4)), at, "y");
      }
      if (Math.abs(at) > rb) return [];
      // 竖切：梯形
      const halfB = kind === "frustum" ? rb : rb * Math.cos(Math.PI / Math.round(P(solid, "sides", 4)));
      const halfT = kind === "frustum" ? rt : rt * Math.cos(Math.PI / Math.round(P(solid, "sides", 4)));
      return [
        { x: -halfB, y: -h, z: at }, { x: halfB, y: -h, z: at },
        { x: halfT, y: h, z: at }, { x: -halfT, y: h, z: at },
      ];
    }
    default:
      return [];
  }
}

/** 截面的面积（多边形面积，按平面坐标算） */
export function sectionArea(points: SectionPoint[], axis: "y" | "z"): number {
  if (points.length < 3) return 0;
  const u = (p: SectionPoint) => (axis === "y" ? p.x : p.x);
  const v = (p: SectionPoint) => (axis === "y" ? p.z : p.y);
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += u(a) * v(b) - u(b) * v(a);
  }
  return Math.abs(sum) / 2;
}
