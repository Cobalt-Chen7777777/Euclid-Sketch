/**
 * 构造式图形的通用操作：定义类型、依赖关系、级联删除、复制时的 id 重映射。
 */
import type { Shape } from "./types";

/** 父图形按什么规则算出子图形 */
export type DefKind =
  | "midpoint" | "foot" | "perpendicular" | "parallel" | "perpBisector"
  | "intersection" | "circle3" | "triangleCenter" | "divisionPoint" | "pointOnShape"
  | "center" | "shapeVertex" | "midpointOf" | "footOnLine" | "transformed" | "locus"
  | "angleBisector" | "incircle" | "regularVertex" | "compass" | "tangentAt";

export interface ShapeDef {
  kind: DefKind;
  /** 父图形 id，含义随 kind 而定（见 construct.ts 的说明） */
  parents: string[];
  /** 额外参数：n / index / branch / center 类型 */
  params?: Record<string, number | string>;
}

export const isDerived = (s: Shape): boolean => Boolean(s.def);

export const depsOf = (s: Shape): string[] => s.def?.parents ?? [];

/** 删除一批图形，依赖它们的图形一起删（父没了，子就没有意义） */
export function cascadeDelete(shapes: Shape[], ids: Set<string>): Shape[] {
  let doomed = new Set(ids);
  for (;;) {
    const next = new Set(doomed);
    for (const s of shapes) {
      if (doomed.has(s.id)) continue;
      if (depsOf(s).some((p) => doomed.has(p))) next.add(s.id);
    }
    if (next.size === doomed.size) break;
    doomed = next;
  }
  return shapes.filter((s) => !doomed.has(s.id));
}

/**
 * 删除一批图形。
 * keepChildren = true 时，把「依赖被删图形」的构造图形降级成自由图形（坐标就是当前位置），
 * 父图形没了也不会被求解器顺手清掉——这就是「删父保子」。
 */
export function deleteShapes(shapes: Shape[], ids: Set<string>, keepChildren = false): Shape[] {
  const kept = shapes.filter((s) => !ids.has(s.id));
  if (!keepChildren) return kept;
  return kept.map((s) => {
    if (!s.def || !s.def.parents.some((p) => ids.has(p))) return s;
    const rest = { ...s };
    delete rest.def;
    return rest;
  });
}

/** 复制一批图形后重映射 id：def 里的父 id 要指向复制出来的那批 */
export function remapDefs(shapes: Shape[], map: Map<string, string>): Shape[] {
  return shapes.map((s) => {
    if (!s.def) return s;
    return { ...s, def: { ...s.def, parents: s.def.parents.map((p) => map.get(p) ?? p) } };
  });
}

/** 单个图形的引用重映射：def 的父 id、点所在的曲线、标签锚点 */
export function remapRefs(shape: Shape, map: Map<string, string>): Shape {
  let next = shape;
  if (next.def) {
    next = { ...next, def: { ...next.def, parents: next.def.parents.map((p) => map.get(p) ?? p) } };
  }
  if (next.type === "point" && next.on) {
    next = { ...next, on: map.get(next.on) ?? next.on };
  }
  if (next.type === "text" && next.anchor) {
    next = { ...next, anchor: { ...next.anchor, shapeId: map.get(next.anchor.shapeId) ?? next.anchor.shapeId } };
  }
  return next;
}

/** 图形的一句话关系说明，用于图形清单 */
export function describeDef(s: Shape, nameOf: (id: string) => string): string | null {
  const def = s.def;
  if (!def) return null;
  const names = def.parents.map(nameOf).join("、");
  switch (def.kind) {
    case "midpoint": return `中点（${names}）`;
    case "foot": return `垂足（${names}）`;
    case "perpendicular": return `垂线（${names}）`;
    case "parallel": return `平行线（${names}）`;
    case "perpBisector": return `垂直平分线（${names}）`;
    case "intersection": return `交点（${names}）`;
    case "circle3": return `过三点的圆（${names}）`;
    case "triangleCenter": return `三角形的心（${names}）`;
    case "divisionPoint": return `等分点（${names}）`;
    case "pointOnShape": return `图形上的点（${names}）`;
    case "center": return `圆心（${names}）`;
    case "shapeVertex": return `顶点（${names}）`;
    case "midpointOf": return `中点（${names}）`;
    case "footOnLine": return `垂足（${names}）`;
    case "transformed": return `变换像（${names}）`;
    case "locus": return `轨迹（${names}）`;
    case "angleBisector": return `角平分线（${names}）`;
    case "incircle": return `内切圆（${names}）`;
    case "regularVertex": return `正多边形顶点（${names}）`;
    case "compass": return `圆规圆（${names}）`;
    case "tangentAt": return `切线（${names}）`;
  }
}
