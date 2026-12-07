/**
 * 构造式图形的求解：按父图形算出坐标。
 *
 * 坐标只是缓存——每次图形变化后跑一遍 applyDefs，有 def 的图形重新算坐标，
 * 没 def 的（自由图形、笔迹、图片）原样通过。所以拖动一个自由点，
 * 依赖它的中点、垂线、外接圆会跟着动。
 *
 * 求值失败（平行线没有交点、三点共线画不出圆）时保留上一次的坐标，
 * 不把图形弄没——用户拖动过程中图形会短暂退化，松手常常又恢复正常。
 */
import type { Shape } from "./types";
import { verticesOf } from "./labels";
import { transformPatch, type TransformOp } from "./transforms";
import { locusSignature, sampleLocus } from "./locus";
import type { TracePoint } from "./locus";
import { evalExtra } from "./defExtra";

import { circleOf, len, lineEnds, pointOf, onShapePoint, segmentThrough, sub } from "./onShape";
import type { Pt } from "./onShape";

const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** 点到直线的投影（无限延长） */
function project(p: Pt, a: Pt, b: Pt): Pt | null {
  const ab = sub(b, a);
  const l2 = ab.x * ab.x + ab.y * ab.y;
  if (l2 < 1e-12) return null;
  const t = ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / l2;
  return { x: a.x + ab.x * t, y: a.y + ab.y * t };
}

/** 直线与直线：都按无限延长算 */
function lineLine(a1: Pt, a2: Pt, b1: Pt, b2: Pt): Pt[] {
  const d1 = sub(a2, a1);
  const d2 = sub(b2, b1);
  const den = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(den) < 1e-12) return [];
  const t = ((b1.x - a1.x) * d2.y - (b1.y - a1.y) * d2.x) / den;
  return [{ x: a1.x + d1.x * t, y: a1.y + d1.y * t }];
}

/** 直线与圆 */
function lineCircle(a1: Pt, a2: Pt, c: Pt, r: number): Pt[] {
  const d = sub(a2, a1);
  const f = sub(a1, c);
  const A = d.x * d.x + d.y * d.y;
  if (A < 1e-12) return [];
  const B = 2 * (f.x * d.x + f.y * d.y);
  const C = f.x * f.x + f.y * f.y - r * r;
  const disc = B * B - 4 * A * C;
  if (disc < -1e-9) return [];
  const sq = Math.sqrt(Math.max(0, disc));
  const ts = Math.abs(sq) < 1e-9 ? [-B / (2 * A)] : [(-B - sq) / (2 * A), (-B + sq) / (2 * A)];
  return ts.map((t) => ({ x: a1.x + d.x * t, y: a1.y + d.y * t }));
}

/** 圆与圆 */
function circleCircle(c1: Pt, r1: number, c2: Pt, r2: number): Pt[] {
  const d = sub(c2, c1);
  const dist = len(d);
  if (dist < 1e-9 || dist > r1 + r2 + 1e-9 || dist < Math.abs(r1 - r2) - 1e-9) return [];
  const a = (r1 * r1 - r2 * r2 + dist * dist) / (2 * dist);
  const h2 = r1 * r1 - a * a;
  const h = Math.sqrt(Math.max(0, h2));
  const base = { x: c1.x + (d.x * a) / dist, y: c1.y + (d.y * a) / dist };
  if (h < 1e-9) return [base];
  const ox = (-d.y / dist) * h;
  const oy = (d.x / dist) * h;
  return [{ x: base.x + ox, y: base.y + oy }, { x: base.x - ox, y: base.y - oy }];
}

/** 两个图形的所有交点（按 x、再按 y 排序；构造里的「第几个交点」就按这个顺序） */
export function intersectionCandidates(a: Shape | undefined, b: Shape | undefined): Pt[] {
  return sortIntersections(rawIntersections(a, b));
}

function rawIntersections(a: Shape | undefined, b: Shape | undefined): Pt[] {
  const la = lineEnds(a);
  const lb = lineEnds(b);
  const ca = circleOf(a);
  const cb = circleOf(b);
  if (la && lb) return lineLine(la[0], la[1], lb[0], lb[1]);
  if (la && cb) return lineCircle(la[0], la[1], cb.c, cb.r);
  if (ca && lb) return lineCircle(lb[0], lb[1], ca.c, ca.r);
  if (ca && cb) return circleCircle(ca.c, ca.r, cb.c, cb.r);
  return [];
}

/** 排序规则：先按 x 从左到右，x 相同再按 y 从下到上 */
const sortIntersections = (list: Pt[]): Pt[] =>
  list.slice().sort((m, n) => (Math.abs(m.x - n.x) > 1e-9 ? m.x - n.x : m.y - n.y));

/** 三点外接圆：共线时返回 null */
function circumcircle(a: Pt, b: Pt, c: Pt): { c: Pt; r: number } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const ux = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const uy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  const center = { x: ux, y: uy };
  return { c: center, r: Math.hypot(a.x - ux, a.y - uy) };
}

type Evaluated = { x: number; y: number } | { x1: number; y1: number; x2: number; y2: number } | { cx: number; cy: number; r: number };

/** 按 def 算出这个图形的新坐标；算不出来返回 null */
export function evaluateDef(shape: Shape, parents: (Shape | undefined)[]): Shape | null {
  const def = shape.def;
  if (!def) return null;
  const p = def.params ?? {};
  const num = (k: string, fallback: number): number => {
    const v = p[k];
    return typeof v === "number" ? v : fallback;
  };
  const pts = parents.map(pointOf);
  // 归 defExtra 管的构造先算：undefined 表示不归它管，继续走下面的 switch
  const extra = evalExtra(def.kind, parents, num);
  if (extra !== undefined) return extra ? { ...shape, ...extra } as Shape : null;

  let out: Evaluated | null = null;

  switch (def.kind) {
    case "midpoint": {
      const [a, b] = pts;
      if (a && b) out = mid(a, b);
      break;
    }
    case "divisionPoint": {
      const [a, b] = pts;
      const n = Math.max(2, Math.round(num("n", 2)));
      const index = Math.min(n - 1, Math.max(1, Math.round(num("index", 1))));
      if (a && b) out = { x: a.x + ((b.x - a.x) * index) / n, y: a.y + ((b.y - a.y) * index) / n };
      break;
    }
    case "foot": {
      const [pt, a, b] = pts;
      if (pt && a && b) out = project(pt, a, b);
      break;
    }
    case "perpendicular": {
      const [a, b, through] = pts;
      if (a && b && through) {
        const d = sub(b, a);
        out = segmentThrough(through, { x: -d.y, y: d.x }, len(d));
      }
      break;
    }
    case "parallel": {
      const [a, b, through] = pts;
      if (a && b && through) out = segmentThrough(through, sub(b, a), len(sub(b, a)));
      break;
    }
    case "perpBisector": {
      const [a, b] = pts;
      if (a && b) {
        const d = sub(b, a);
        out = segmentThrough(mid(a, b), { x: -d.y, y: d.x }, len(d));
      }
      break;
    }
    case "intersection": {
      const list = intersectionCandidates(parents[0], parents[1]);
      const branch = Math.max(0, Math.round(num("branch", 0)));
      out = list[branch] ?? null;
      break;
    }
    case "circle3": {
      const [a, b, c] = pts;
      if (a && b && c) {
        const circle = circumcircle(a, b, c);
        if (circle) out = { cx: circle.c.x, cy: circle.c.y, r: circle.r };
      }
      break;
    }
    case "triangleCenter": {
      const [a, b, c] = pts;
      if (!a || !b || !c) break;
      const kind = String(p.center ?? "centroid");
      if (kind === "centroid") out = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
      else if (kind === "circumcenter") {
        const circle = circumcircle(a, b, c);
        if (circle) out = circle.c;
      } else if (kind === "orthocenter") {
        const circle = circumcircle(a, b, c);
        if (circle) out = { x: a.x + b.x + c.x - 2 * circle.c.x, y: a.y + b.y + c.y - 2 * circle.c.y };
      } else {
        // 内心：按对边长度加权
        const la = Math.hypot(b.x - c.x, b.y - c.y);
        const lb = Math.hypot(a.x - c.x, a.y - c.y);
        const lc = Math.hypot(a.x - b.x, a.y - b.y);
        const sum = la + lb + lc;
        if (sum > 1e-9) out = { x: (la * a.x + lb * b.x + lc * c.x) / sum, y: (la * a.y + lb * b.y + lc * c.y) / sum };
      }
      break;
    }
    case "center": {
      // 圆的圆心点：拖圆或改半径时跟着走，本身不用拖
      const host = parents[0];
      if (host && (host.type === "circle" || host.type === "ellipse" || host.type === "arc")) {
        out = { x: host.cx, y: host.cy };
      }
      break;
    }
    case "transformed": {
      // 变换像：源图形一动，这里跟着重算
      const src = parents[0];
      if (src) {
        const patch = transformPatch(src, String(p.op ?? "reflectX") as TransformOp, num("k", 1));
        if (patch) return { ...shape, ...patch } as Shape;
      }
      break;
    }
    case "footOnLine": {
      const p = pointOf(parents[0]);
      const ends = lineEnds(parents[1]);
      if (p && ends) out = project(p, ends[0], ends[1]);
      break;
    }
    case "midpointOf": {
      // 线段（或射线）的中点：拖动线段时跟着走
      const ends = lineEnds(parents[0]);
      if (ends) out = { x: (ends[0].x + ends[1].x) / 2, y: (ends[0].y + ends[1].y) / 2 };
      break;
    }
    case "shapeVertex": {
      // 图形自己的第 index 个关键点（线段两端、矩形四角、多边形顶点、圆弧的圆心与两端）
      const host = parents[0];
      if (host) {
        const pts = verticesOf(host);
        const p = pts[Math.max(0, Math.round(num("index", 0)))];
        if (p) out = { x: p.x, y: p.y };
      }
      break;
    }
    case "pointOnShape": {
      const p = onShapePoint(parents[0], num("t", 0.5));
      if (p) out = p;
      break;
    }
  }

  if (!out) return null;
  return { ...shape, ...out } as Shape;
}

/**
 * 解算整张画布：有 def 的图形重算坐标。
 * 父图形没了的构造图形顺手丢掉（删点、粘贴半个片段都可能造成），
 * 所以删父图形不用各处再写一遍级联逻辑。
 * 结果没变化时返回原数组（引用不变），避免无谓重渲染。
 */
export function solveDefs(shapes: Shape[]): Shape[] {
  if (!shapes.some((s) => s.def)) return shapes;

  // 依赖还在的图形才留：自由图形先入集合，再一层层把父图形齐了的加进来
  const alive = new Set(shapes.filter((s) => !s.def).map((s) => s.id));
  for (let round = 0; round <= shapes.length; round += 1) {
    let grew = false;
    for (const s of shapes) {
      if (alive.has(s.id) || !s.def) continue;
      if (s.def.parents.every((p) => alive.has(p))) {
        alive.add(s.id);
        grew = true;
      }
    }
    if (!grew) break;
  }
  const kept = shapes.filter((s) => alive.has(s.id));
  const pruned = kept.length !== shapes.length;

  const byId = new Map(kept.map((s) => [s.id, s]));
  const solved = new Map<string, Shape>();
  const visiting = new Set<string>();

  const resolve = (id: string): Shape | undefined => {
    const cached = solved.get(id);
    if (cached) return cached;
    const shape = byId.get(id);
    if (!shape) return undefined;
    if (!shape.def || visiting.has(id)) {
      solved.set(id, shape);
      return shape;
    }
    visiting.add(id);
    const parents = shape.def.parents.map((pid) => resolve(pid));
    visiting.delete(id);
    const next = evaluateDef(shape, parents) ?? shape;
    solved.set(id, next);
    return next;
  };

  let changed = false;
  const out = kept.map((s) => {
    const next = resolve(s.id) ?? s;
    if (next !== s) changed = true;
    return next;
  });
  return changed || pruned ? out : shapes;
}

/** 轨迹缓存：key 是轨迹 id，值记着上次采样用的签名与结果 */
const locusCache = new Map<string, { sig: string; points: TracePoint[] }>();
const LOCUS_CACHE_MAX = 40;

export function applyDefs(shapes: Shape[]): Shape[] {
  const base = solveDefs(shapes);
  const loci = base.filter((s): s is Shape & { type: "ink" } => s.type === "ink" && s.def?.kind === "locus");
  if (loci.length === 0) return base;
  const steps = base.length > 120 ? 40 : 90;
  let out = base;
  for (const locus of loci) {
    const tracerId = locus.def?.parents[0] ?? "";
    const driverId = locus.def?.parents[1] ?? "";
    const sig = locusSignature(base, tracerId, driverId);
    const cached = locusCache.get(locus.id);
    let pts: TracePoint[];
    if (cached && cached.sig === sig) {
      pts = cached.points;
    } else {
      pts = sampleLocus(base, solveDefs, driverId, tracerId, steps);
      locusCache.set(locus.id, { sig, points: pts });
      if (locusCache.size > LOCUS_CACHE_MAX) locusCache.delete(locusCache.keys().next().value as string);
    }
    if (pts.length < 2) continue;
    const at = out.findIndex((s) => s.id === locus.id);
    if (at < 0) continue;
    const current = out[at] as Shape & { points?: TracePoint[] };
    if (current.points === pts) continue;   // 没变就不换对象，省得整层重渲染
    const next = [...out];
    next[at] = { ...out[at]!, points: pts } as Shape;
    out = next;
  }
  return out;
}

