/**
 * 构造工具：每种构造要几个父图形、每步提示什么、产出什么类型的图形。
 * 坐标先给 0，落地后由 solve.ts 立刻按父图形算出来。
 */
import type { Shape } from "./types";
import type { ShapeDef } from "./def";
import { newId } from "./types";
import { CONSTRUCTS } from "./constructSpecs";

export { CONSTRUCTS } from "./constructSpecs";
export type { ConstructSpec } from "./constructSpecs";

export type ConstructKind =
  | "midpoint"
  | "foot"
  | "perpendicular"
  | "parallel"
  | "perpBisector"
  | "intersection"
  | "circle3"
  | "triangleCenter"
  | "divisionPoint"
  | "angleBisector" | "incircle" | "regularVertex" | "compass" | "tangentAt";

export interface ConstructParams {
  /** 等分点：分成几份、取第几个 */
  n?: number;
  index?: number;
  /** 三角形的心：外心 / 内心 / 重心 / 垂心 */
  center?: "centroid" | "circumcenter" | "incenter" | "orthocenter";
  /** 交点取第几个（0 起，按 x 从左到右排） */
  branch?: number;
}

const POINT_KINDS = new Set<ConstructKind>([
  "midpoint", "foot", "intersection", "triangleCenter", "divisionPoint", "regularVertex",
]);
const LINE_KINDS = new Set<ConstructKind>(["perpendicular", "parallel", "perpBisector", "angleBisector", "tangentAt"]);
const CIRCLE_KINDS = new Set<ConstructKind>(["circle3", "incircle", "compass"]);

/** 这个图形能不能当这种构造的父图形 */
export function acceptsParent(kind: ConstructKind, shape: Shape, index = 0): boolean {
  const spec = CONSTRUCTS[kind];
  if (spec.accepts === "point") return shape.type === "point";
  if (spec.accepts === "circleThenPoint") return index === 0 ? shape.type === "circle" : shape.type === "point";
  return shape.type === "line" || shape.type === "ray" || shape.type === "circle";
}

/** 按构造规则产出一个图形（坐标是占位，随后由 solve.ts 填） */
export function buildConstruct(
  kind: ConstructKind,
  parents: Shape[],
  color: string,
  params: ConstructParams = {},
  layer?: number,
): Shape | null {
  const spec = CONSTRUCTS[kind];
  if (parents.length !== spec.picks) return null;
  const def: ShapeDef = { kind, parents: parents.map((p) => p.id) };
  if (kind === "triangleCenter") def.params = { center: params.center ?? "centroid" };
  if (kind === "divisionPoint") {
    def.params = { n: Math.max(2, params.n ?? 3), index: Math.max(1, params.index ?? 1) };
  }
  if (kind === "intersection") def.params = { branch: Math.max(0, Math.round(params.branch ?? 0)) };
  if (kind === "regularVertex") {
    def.params = { n: Math.max(3, params.n ?? 4), index: Math.max(1, params.index ?? 2) };
  }
  const base = { id: newId(kind), color, def, ...(layer === undefined ? {} : { layer }) };
  if (POINT_KINDS.has(kind)) return { ...base, type: "point", x: 0, y: 0 };
  if (LINE_KINDS.has(kind)) return { ...base, type: "line", x1: 0, y1: 0, x2: 1, y2: 0 };
  if (CIRCLE_KINDS.has(kind)) return { ...base, type: "circle", cx: 0, cy: 0, r: 1 };
  return null;
}
