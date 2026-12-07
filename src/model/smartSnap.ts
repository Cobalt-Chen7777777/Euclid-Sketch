/**
 * 智能吸附：画点时靠近「关系点」就吸过去，并且落成真正的关系——
 * 吸到线段中点就变成一个中点，吸到三角形的心就是那个心，拖父图形时它跟着动。
 *
 * 只给出候选，是否采用由调用方决定（画布按像素容差挑最近的一个）。
 */
import type { Point2, Shape } from "./types";
import type { ShapeDef } from "./def";

export interface SnapTarget {
  point: Point2;
  /** 提示文字：中点 / 重心 / 外心 / 内心 / 垂心 */
  label: string;
  def: ShapeDef;
}

const CENTERS: { key: string; label: string }[] = [
  { key: "centroid", label: "重心" },
  { key: "circumcenter", label: "外心" },
  { key: "incenter", label: "内心" },
  { key: "orthocenter", label: "垂心" },
];

/**
 * 画布上现有的关系点：各线段的中点、每个自由点到每条直线的垂足、
 * 以及每三个自由点构成的三角形的四心。
 * near 给了就只取离它最近的若干个点来组三角形——这样点多了也不会漏掉手边那些，
 * 同时把 O(n³) 的候选数压住。
 */
export function snapTargets(shapes: Shape[], near?: Point2, pointLimit = 12): SnapTarget[] {
  const out: SnapTarget[] = [];
  for (const s of shapes) {
    if (s.type !== "line" && s.type !== "ray") continue;
    out.push({
      point: { x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 },
      label: "中点",
      def: { kind: "midpointOf", parents: [s.id] },
    });
  }

  // 垂足：每个自由点到每条直线的垂足
  type Pt = Extract<Shape, { type: "point" }>;
  type Seg = Extract<Shape, { type: "line" } | { type: "ray" }>;
  const lines = shapes.filter((s): s is Seg => s.type === "line" || s.type === "ray");
  const freePts = shapes.filter((s): s is Pt => s.type === "point" && !s.def && !s.hidden);
  for (const p of freePts) {
    for (const l of lines) {
      const foot = projectOnLine(p, l);
      if (!foot) continue;
      out.push({ point: foot, label: "垂足", def: { kind: "footOnLine", parents: [p.id, l.id] } });
    }
  }

  // 自由点（不是构造出来的）三三组合；按离 near 的距离取前 pointLimit 个
  const limited = [...freePts]
    .sort((a, b) => (near
      ? Math.hypot(a.x - near.x, a.y - near.y) - Math.hypot(b.x - near.x, b.y - near.y)
      : 0))
    .slice(0, pointLimit);
  for (let i = 0; i < limited.length; i += 1) {
    for (let j = i + 1; j < limited.length; j += 1) {
      for (let k = j + 1; k < limited.length; k += 1) {
        const a = limited[i]!;
        const b = limited[j]!;
        const c = limited[k]!;
        const center = triangleCenterOf(a, b, c, "centroid");
        if (!center) continue;
        for (const kind of CENTERS) {
          const p = triangleCenterOf(a, b, c, kind.key);
          if (!p) continue;
          out.push({
            point: p,
            label: kind.label,
            def: { kind: "triangleCenter", parents: [a.id, b.id, c.id], params: { center: kind.key } },
          });
        }
      }
    }
  }
  return out;
}

function triangleCenterOf(a: Point2, b: Point2, c: Point2, kind: string): Point2 | null {
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(cross) < 1e-9) return null;   // 三点共线：没有心
  if (kind === "centroid") return { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
  const la = Math.hypot(b.x - c.x, b.y - c.y);
  const lb = Math.hypot(a.x - c.x, a.y - c.y);
  const lc = Math.hypot(a.x - b.x, a.y - b.y);
  if (kind === "incenter") {
    const sum = la + lb + lc;
    if (sum < 1e-9) return null;
    return { x: (la * a.x + lb * b.x + lc * c.x) / sum, y: (la * a.y + lb * b.y + lc * c.y) / sum };
  }
  // 外心：两条中垂线的交点；垂心 = 三点之和 - 2·外心
  const d = 2 * cross;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const ox = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const oy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  if (kind === "circumcenter") return { x: ox, y: oy };
  if (kind === "orthocenter") return { x: a.x + b.x + c.x - 2 * ox, y: a.y + b.y + c.y - 2 * oy };
  return null;
}

/** 点到直线（无限延长）的垂足 */
function projectOnLine(p: Point2, l: { x1: number; y1: number; x2: number; y2: number }): Point2 | null {
  const dx = l.x2 - l.x1;
  const dy = l.y2 - l.y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return null;
  const t = ((p.x - l.x1) * dx + (p.y - l.y1) * dy) / len2;
  return { x: l.x1 + dx * t, y: l.y1 + dy * t };
}

/** 离 world 最近、且在 tol 范围内的关系点；没有就返回 null */
export function nearestSnapTarget(shapes: Shape[], world: Point2, tol: number, targets?: SnapTarget[]): SnapTarget | null {
  let best: SnapTarget | null = null;
  let bestDist = tol;
  for (const t of targets ?? snapTargets(shapes, world)) {
    const d = Math.hypot(t.point.x - world.x, t.point.y - world.y);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

/** 画线段时顺一下方向：靠近已有直线的平行 / 垂直方向就精确对齐（长度不变） */
export function snapLineAngle(start: Point2, end: Point2, shapes: Shape[], tolRad = 0.06): Point2 {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return end;
  const ang = Math.atan2(dy, dx);
  let best = end;
  let bestDiff = tolRad;
  for (const s of shapes) {
    if (s.type !== "line" && s.type !== "ray") continue;
    const base = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    for (const cand of [base, base + Math.PI / 2]) {
      let diff = Math.abs(ang - cand) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < bestDiff) {
        bestDiff = diff;
        best = { x: start.x + Math.cos(cand) * len, y: start.y + Math.sin(cand) * len };
      }
    }
  }
  return best;
}
