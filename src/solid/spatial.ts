/**
 * 立体模型上的空间点与空间测量。
 * 点挂在棱上（用棱序号 + 比例表示），拖比例就沿棱滑动；测量直接算三维距离与夹角。
 * 纯计算，渲染由 SolidView 负责。
 */
import type { SolidShape, SpatialPoint } from "../model/types";
import { newId } from "../model/types";
import { letterAt } from "../model/labels";

const P = (solid: SolidShape, key: string, fallback: number): number => {
  const v = solid.params[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
};
import { modelVertices } from "./vertexLabels";
import type { Vec3P } from "./planeSection";

/** 多面体的棱（顶点序号对，顺序与 modelVertices 一致） */
export function solidEdges(solid: SolidShape): [number, number][] {
  const n = modelVertices(solid).length;
  switch (solid.kind) {
    case "cube":
    case "box": {
      const out: [number, number][] = [];
      for (let i = 0; i < 4; i += 1) {
        out.push([i, (i + 1) % 4]);
        out.push([i + 4, 4 + ((i + 1) % 4)]);
        out.push([i, i + 4]);
      }
      return out;
    }
    case "pyramid": {
      const sides = n - 1;      // 最后一个顶点是锥顶
      const out: [number, number][] = [];
      for (let i = 0; i < sides; i += 1) {
        out.push([i, (i + 1) % sides]);
        out.push([i, n - 1]);
      }
      return out;
    }
    default:
      return [];
  }
}

/** 棱上比例 t 处的三维点（模型本地坐标） */
export function edgePoint(solid: SolidShape, edge: number, t: number): Vec3P | null {
  const e = solidEdges(solid)[edge];
  const verts = modelVertices(solid);
  if (!e) return null;
  const a = verts[e[0]];
  const b = verts[e[1]];
  if (!a || !b) return null;
  const k = Math.min(1, Math.max(0, t));
  return {
    x: a[0] + (b[0] - a[0]) * k,
    y: a[1] + (b[1] - a[1]) * k,
    z: a[2] + (b[2] - a[2]) * k,
  };
}

/** 多面体的面（顶点序号环，按 modelVertices 的顺序） */
export function solidFaces(solid: SolidShape): number[][] {
  const n = modelVertices(solid).length;
  switch (solid.kind) {
    case "cube":
    case "box":
      return [
        [0, 1, 2, 3], [4, 5, 6, 7],
        [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
      ];
    case "pyramid": {
      const sides = n - 1;
      const out: number[][] = [Array.from({ length: sides }, (_, i) => i)];
      for (let i = 0; i < sides; i += 1) out.push([i, (i + 1) % sides, n - 1]);
      return out;
    }
    default:
      return [];
  }
}

/** 面内参数 (u, v) 处的三维点：四边形按双线性插值，三角形按重心坐标 */
export function facePoint(solid: SolidShape, face: number, u: number, v: number): Vec3P | null {
  const ring = solidFaces(solid)[face];
  const verts = modelVertices(solid);
  if (!ring || ring.length < 3) return null;
  const p = ring.map((i) => verts[i]!).filter(Boolean);
  if (p.length < 3) return null;
  const lerp = (a: [number, number, number], b: [number, number, number], k: number) =>
    [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k] as [number, number, number];
  if (p.length === 4) {
    // 双线性：先沿上下边插值，再在两条之间插值
    const bot = lerp(p[0]!, p[1]!, u);
    const top = lerp(p[3]!, p[2]!, u);
    const mid = lerp(bot, top, v);
    return { x: mid[0], y: mid[1], z: mid[2] };
  }
  // 三角形：u、v 加起来超过 1 就折回来，保证点落在三角形里
  const a = Math.min(1, Math.max(0, u));
  const b = Math.min(1, Math.max(0, v));
  const k = a + b > 1 ? 1 / (a + b) : 1;
  return {
    x: p[0]![0] + (p[1]![0] - p[0]![0]) * a * k + (p[2]![0] - p[0]![0]) * b * k,
    y: p[0]![1] + (p[1]![1] - p[0]![1]) * a * k + (p[2]![1] - p[0]![1]) * b * k,
    z: p[0]![2] + (p[1]![2] - p[0]![2]) * a * k + (p[2]![2] - p[0]![2]) * b * k,
  };
}

/** 这个模型支持「表面取点」吗（圆柱、圆锥、圆台） */
export const supportsSurface = (solid: SolidShape): boolean =>
  solid.kind === "cylinder" || solid.kind === "cone" || solid.kind === "frustum";

/**
 * 曲面上的点：angle 是方位角、t 是沿母线从下到上的比例。
 * 取值方式和渲染的 CylinderGeometry 对齐（x = r·sinθ、z = r·cosθ）。
 */
export function surfacePoint(solid: SolidShape, angle: number, t: number): Vec3P | null {
  const r = P(solid, "r", 1.5);
  const rTop = P(solid, "rTop", 1);
  const h = P(solid, "h", 3);
  const k = Math.min(1, Math.max(0, t));
  const y = -h / 2 + h * k;
  let radius: number;
  if (solid.kind === "cylinder") radius = r;
  else if (solid.kind === "cone") radius = r * (1 - k);
  else if (solid.kind === "frustum") radius = r + (rTop - r) * k;
  else return null;
  return { x: radius * Math.sin(angle), y, z: radius * Math.cos(angle) };
}

/** 从曲面上的本地点反推 (angle, t)（取最近的方位角、夹在 0…1 的高度） */
export function surfaceParam(solid: SolidShape, local: Vec3P): { angle: number; t: number } | null {
  if (!supportsSurface(solid)) return null;
  const h = P(solid, "h", 3);
  const t = Math.min(1, Math.max(0, (local.y + h / 2) / h));
  return { angle: Math.atan2(local.x, local.z), t };
}

/** 点到线段的垂足（夹在线段内） */
export function footOnEdge(solid: SolidShape, edge: number, from: Vec3P): Vec3P | null {
  const e = solidEdges(solid)[edge];
  const verts = modelVertices(solid);
  if (!e) return null;
  const a = verts[e[0]];
  const b = verts[e[1]];
  if (!a || !b) return null;
  const ab = { x: b[0] - a[0], y: b[1] - a[1], z: b[2] - a[2] };
  const len2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
  if (len2 < 1e-12) return null;
  const k = Math.min(1, Math.max(0, ((from.x - a[0]) * ab.x + (from.y - a[1]) * ab.y + (from.z - a[2]) * ab.z) / len2));
  return { x: a[0] + ab.x * k, y: a[1] + ab.y * k, z: a[2] + ab.z * k };
}

/** 一组空间点的三维坐标（垂足按先算出来的点定位，所以按顺序解） */
export function spatialPositions(solid: SolidShape): Vec3P[] {
  const byId = new Map<string, Vec3P>();
  const out: Vec3P[] = [];
  for (const sp of solid.spatial ?? []) {
    const raw = sp.kind === "face"
      ? facePoint(solid, sp.face ?? 0, sp.u ?? 0.5, sp.v ?? 0.5)
      : sp.kind === "surface"
        ? surfacePoint(solid, sp.angle ?? 0, sp.t ?? 0.5)
      : sp.kind === "foot"
        ? (sp.from && byId.get(sp.from) ? footOnEdge(solid, sp.edge ?? 0, byId.get(sp.from)!) : null)
        : edgePoint(solid, sp.edge ?? 0, sp.t ?? 0.5);
    const p = raw ?? { x: 0, y: 0, z: 0 };
    byId.set(sp.id, p);
    out.push(p);
  }
  return out;
}

export const distance3 = (a: Vec3P, b: Vec3P): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** ∠ABC（弧度）：三条边都退化成 0 时返回 null */
export function angle3(a: Vec3P, b: Vec3P, c: Vec3P): number | null {
  const u = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
  const lu = Math.hypot(u.x, u.y, u.z);
  const lv = Math.hypot(v.x, v.y, v.z);
  if (lu < 1e-9 || lv < 1e-9) return null;
  const cos = (u.x * v.x + u.y * v.y + u.z * v.z) / (lu * lv);
  return Math.acos(Math.min(1, Math.max(-1, cos)));
}

/** 棱的名字：A–B 这种，列表里显示用 */
export function edgeLabel(solid: SolidShape, edge: number): string {
  const e = solidEdges(solid)[edge];
  if (!e) return "棱";
  const L = "ABCDEFGHIJKLMNOP";
  const name = (i: number) => L[i] ?? `V${i + 1}`;
  return `${name(e[0])}–${name(e[1])}`;
}

/** 第 index 个空间点的字母：存过就用存的，旧数据按位置推算 */
export function spatialLabel(solid: SolidShape, index: number): string {
  const sp = solid.spatial?.[index];
  if (sp?.label) return sp.label;
  return letterAt(modelVertices(solid).length + index);
}

/** 新点用第一个没被占用的字母：接在模型顶点后面，删过的字母可以再被用 */
export function nextSpatialLabel(solid: SolidShape, extra: SpatialPoint[] = []): string {
  const base = modelVertices(solid).length;
  const points = [...(solid.spatial ?? []), ...extra];
  const used = new Set(points.map((p, i) => p.label ?? letterAt(base + i)));
  for (let i = base; i < base + 200; i += 1) {
    const letter = letterAt(i);
    if (!used.has(letter)) return letter;
  }
  return "";
}

/** 造一个带字母的空间点（面板加点和画布取点都走这里） */
export function makeSpatialPoint(
  solid: SolidShape,
  patch: Omit<SpatialPoint, "id" | "label"> & { id?: string },
): SpatialPoint {
  const point: SpatialPoint = { id: patch.id ?? newId("sp"), ...patch, label: nextSpatialLabel(solid) };
  return point;
}
