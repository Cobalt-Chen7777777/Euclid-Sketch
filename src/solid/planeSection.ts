/**
 * 过三点的截面：把立体模型的三角网格逐个三角形与平面求交，
 * 再把交线首尾相接串成闭环。曲面体（圆柱、圆锥、球）用同一套逻辑，
 * 分段越密截面越顺滑。
 */
import { buildGeometry, geometryTriangles } from "./geometry";
import { modelVertices } from "./vertexLabels";
import type { SolidShape } from "../model/types";

export interface Vec3P {
  x: number;
  y: number;
  z: number;
}

interface Plane {
  /** 单位法向量 */
  n: Vec3P;
  /** n·p = d */
  d: number;
}

const sub = (a: Vec3P, b: Vec3P): Vec3P => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a: Vec3P, b: Vec3P): Vec3P => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const dot = (a: Vec3P, b: Vec3P): number => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec3P): number => Math.sqrt(dot(a, a));

/** 三点定平面；三点共线返回 null */
export function planeThrough(a: Vec3P, b: Vec3P, c: Vec3P): Plane | null {
  const n = cross(sub(b, a), sub(c, a));
  const l = len(n);
  if (l < 1e-9) return null;
  const unit = { x: n.x / l, y: n.y / l, z: n.z / l };
  return { n: unit, d: dot(unit, a) };
}

const quant = (v: number): number => Math.round(v * 1e4) / 1e4;
const key = (p: Vec3P): string => `${quant(p.x)},${quant(p.y)},${quant(p.z)}`;

/** 三角形与平面的交线段；不相交或整条退化时返回 null */
function triangleSegment(t: [Vec3P, Vec3P, Vec3P], plane: Plane): [Vec3P, Vec3P] | null {
  const d = t.map((v) => dot(plane.n, v) - plane.d);
  const eps = 1e-7;
  if (d.every((v) => v > eps) || d.every((v) => v < -eps)) return null;
  const hits: Vec3P[] = [];
  for (let i = 0; i < 3; i += 1) {
    const j = (i + 1) % 3;
    const di = d[i]!;
    const dj = d[j]!;
    if (Math.abs(di) < eps) hits.push(t[i]!);
    if ((di > eps && dj < -eps) || (di < -eps && dj > eps)) {
      const k = di / (di - dj);
      hits.push({
        x: t[i]!.x + (t[j]!.x - t[i]!.x) * k,
        y: t[i]!.y + (t[j]!.y - t[i]!.y) * k,
        z: t[i]!.z + (t[j]!.z - t[i]!.z) * k,
      });
    }
  }
  // 去重后应当正好两个端点
  const uniq: Vec3P[] = [];
  for (const p of hits) {
    if (!uniq.some((q) => key(q) === key(p))) uniq.push(p);
  }
  return uniq.length === 2 ? [uniq[0]!, uniq[1]!] : null;
}

/** 去掉"位于同一条直线上"的多余顶点：网格三角化会在平面上留下多余折点 */
function simplify(loop: Vec3P[]): Vec3P[] {
  if (loop.length <= 3) return loop;
  const out: Vec3P[] = [];
  for (let i = 0; i < loop.length; i += 1) {
    const a = loop[(i - 1 + loop.length) % loop.length]!;
    const b = loop[i]!;
    const c = loop[(i + 1) % loop.length]!;
    if (len(cross(sub(b, a), sub(c, b))) > 1e-6) out.push(b);
  }
  return out.length >= 3 ? out : loop;
}

/** 把一堆线段串成闭环（按端点重合拼接） */
function chain(segments: [Vec3P, Vec3P][]): Vec3P[][] {
  const buckets = new Map<string, number[]>();
  segments.forEach((seg, i) => {
    for (const p of seg) {
      const k = key(p);
      const list = buckets.get(k) ?? [];
      list.push(i);
      buckets.set(k, list);
    }
  });
  const used = new Array<boolean>(segments.length).fill(false);
  const loops: Vec3P[][] = [];

  const nextFrom = (p: Vec3P, skip: number): number => {
    const list = buckets.get(key(p)) ?? [];
    return list.find((i) => i !== skip && !used[i]) ?? -1;
  };

  for (let start = 0; start < segments.length; start += 1) {
    if (used[start]) continue;
    used[start] = true;
    const loop: Vec3P[] = [segments[start]![0]];
    let cur = segments[start]!;
    let tail = cur[1];
    loop.push(tail);
    for (let guard = 0; guard < segments.length + 2; guard += 1) {
      const at = key(tail);
      if (at === key(loop[0]!)) break;   // 回到起点，闭环
      const i = nextFrom(tail, -1);
      if (i < 0) break;
      used[i] = true;
      cur = segments[i]!;
      tail = key(cur[0]) === at ? cur[1] : cur[0];
      loop.push(tail);
    }
    // 收尾时会把起点再 push 一次，闭环去掉尾部重复点
    if (loop.length > 3 && key(loop[0]!) === key(loop[loop.length - 1]!)) loop.pop();
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** 过三点作立体模型的截面；三点共线或切不到实体时返回 null */
export function sectionThroughPoints(solid: SolidShape, a: Vec3P, b: Vec3P, c: Vec3P): Vec3P[][] | null {
  const plane = planeThrough(a, b, c);
  if (!plane) return null;
  const pts = geometryTriangles(buildGeometry(solid));
  const segs: [Vec3P, Vec3P][] = [];
  for (let i = 0; i + 8 < pts.length; i += 9) {
    const t: [Vec3P, Vec3P, Vec3P] = [
      { x: pts[i]!, y: pts[i + 1]!, z: pts[i + 2]! },
      { x: pts[i + 3]!, y: pts[i + 4]!, z: pts[i + 5]! },
      { x: pts[i + 6]!, y: pts[i + 7]!, z: pts[i + 8]! },
    ];
    const seg = triangleSegment(t, plane);
    if (seg && len(sub(seg[0], seg[1])) > 1e-6) segs.push(seg);
  }
  if (segs.length === 0) return null;
  // 平面正好压在某条棱上时，相邻两个三角形会给出同一条线段：去掉重复的
  const seen = new Set<string>();
  const unique = segs.filter(([a, b]) => {
    const k = [key(a), key(b)].sort().join("|");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const loops = chain(unique).map(simplify);
  return loops.length > 0 ? loops : null;
}

/**
 * 过三点截面可以选的点：多面体用顶点；圆柱、圆锥、圆台用上下底圆周上的采样点
 * （角度与 three 的 CylinderGeometry 对齐，保证平面确实经过网格上的点）。
 */
export function sectionPickPoints(solid: SolidShape): { p: Vec3P; label: string }[] {
  const verts = modelVertices(solid);
  if (verts.length >= 3) {
    const L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    return verts.map((v, i) => ({ p: { x: v[0], y: v[1], z: v[2] }, label: L[i] ?? `V${i + 1}` }));
  }
  const p = solid.params;
  const r = p.r ?? 2;
  const h = p.h ?? 3;
  const rTop = p.rTop ?? 1;
  const n = 8;
  const rim = (radius: number, y: number, tag: string) =>
    Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n;
      return { p: { x: radius * Math.sin(a), y, z: radius * Math.cos(a) }, label: `${tag}${i + 1}` };
    });
  const half = h / 2;
  switch (solid.kind) {
    case "cylinder":
      return [...rim(r, -half, "下"), ...rim(r, half, "上")];
    case "cone":
      return [...rim(r, -half, "底"), { p: { x: 0, y: half, z: 0 }, label: "顶" }];
    case "frustum":
      return [...rim(r, -half, "下"), ...rim(rTop, half, "上")];
    case "hemisphere": {
      // 半球：赤道一圈 + 顶点（几何里下半被切掉，赤道在 y = 0）
      return [...rim(r, 0, "赤"), { p: { x: 0, y: r, z: 0 }, label: "顶" }];
    }
    default:
      return [];
  }
}
