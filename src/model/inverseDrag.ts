/**
 * 反推拖动：拖一个"算出来的点"（中点、垂足、交点、四心……）时，
 * 反过来挪动它依赖的自由点，让这个点跟上手指。
 *
 * 做法是数值求解：先找出目标点的自由祖先，猜一个位移，解一遍图、看目标点偏了多少，
 * 用有限差分的雅可比修正，几轮就贴上了。非线性构造（垂足、交点）也能收敛到附近。
 */
import { solveDefs } from "./solve";
import type { Point2, Shape } from "./types";

export interface InverseDrag {
  /** 要挪的自由点 */
  parentId: string;
  /** 相对当前位置的位移（世界坐标） */
  dx: number;
  dy: number;
}

/** 目标点依赖的自由点（能直接拖的那些） */
export function freeAncestors(shapes: Shape[], id: string, seen = new Set<string>()): Shape[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const out: Shape[] = [];
  const walk = (sid: string) => {
    if (seen.has(sid)) return;
    seen.add(sid);
    const s = byId.get(sid);
    if (!s) return;
    if (!s.def) {
      if (s.type === "point") out.push(s);
      return;
    }
    for (const p of s.def.parents) walk(p);
  };
  walk(id);
  return out;
}

/** 先试指定的父点；没指定就按离目标点近的优先，都不行再挨个试 */
function orderAncestors(parents: Shape[], world: Point2, preferredId?: string): Shape[] {
  const center = (s: Shape): Point2 => (s.type === "point" ? { x: s.x, y: s.y } : { x: 0, y: 0 });
  return [...parents].sort((a, b) => {
    if (preferredId) {
      if (a.id === preferredId) return -1;
      if (b.id === preferredId) return 1;
    }
    const da = Math.hypot(center(a).x - world.x, center(a).y - world.y);
    const db = Math.hypot(center(b).x - world.x, center(b).y - world.y);
    return da - db;
  });
}

const shiftParent = (shapes: Shape[], parentId: string, dx: number, dy: number): Shape[] =>
  shapes.map((s) => (s.id === parentId && s.type === "point" ? { ...s, x: s.x + dx, y: s.y + dy } : s));

const positionOf = (shapes: Shape[], id: string): Point2 | null => {
  const s = solveDefs(shapes).find((q) => q.id === id);
  return s && s.type === "point" ? { x: s.x, y: s.y } : null;
};

/**
 * 求"把 parent 挪多少才能让 id 落到 world"。
 * 找不到自由点或解不出来时返回 null。
 */
export function inverseDrag(
  shapes: Shape[],
  id: string,
  world: Point2,
  maxIter = 6,
  preferredId?: string,
): InverseDrag | null {
  const parents = orderAncestors(freeAncestors(shapes, id), world, preferredId);
  // 依次试每个自由祖先：有的构造对某个方向不敏感（比如垂足竖直拖不动），换一个再试
  for (const parent of parents) {
    const solved = solveFor(shapes, id, world, parent.id, maxIter);
    if (solved) return { parentId: parent.id, dx: solved.dx, dy: solved.dy };
  }
  return null;
}

function solveFor(
  shapes: Shape[],
  id: string,
  world: Point2,
  parentId: string,
  maxIter: number,
): { dx: number; dy: number } | null {
  let dx = 0;
  let dy = 0;
  const eps = 0.05;
  for (let iter = 0; iter < maxIter; iter += 1) {
    const at = positionOf(shiftParent(shapes, parentId, dx, dy), id);
    if (!at) return null;
    const ex = world.x - at.x;
    const ey = world.y - at.y;
    if (Math.hypot(ex, ey) < 1e-4) return { dx, dy };

    const px = positionOf(shiftParent(shapes, parentId, dx + eps, dy), id);
    const py = positionOf(shiftParent(shapes, parentId, dx, dy + eps), id);
    if (!px || !py) return null;
    const j11 = (px.x - at.x) / eps;
    const j12 = (py.x - at.x) / eps;
    const j21 = (px.y - at.y) / eps;
    const j22 = (py.y - at.y) / eps;
    const det = j11 * j22 - j12 * j21;
    const cx = Math.hypot(j11, j21);
    const cy = Math.hypot(j12, j22);

    if (Math.abs(det) > 1e-9) {
      dx += (ex * j22 - ey * j12) / det;
      dy += (ey * j11 - ex * j21) / det;
    } else if (cx >= cy && cx > 1e-6) {
      // 只有 x 方向有效：沿这一列做最小二乘
      dx += (ex * j11 + ey * j21) / (cx * cx);
    } else if (cy > 1e-6) {
      dy += (ex * j12 + ey * j22) / (cy * cy);
    } else {
      return null;   // 这个祖先怎么挪都不动目标点
    }
  }
  // 最后一轮误差还太大就当没解出来
  const end = positionOf(shiftParent(shapes, parentId, dx, dy), id);
  if (!end) return null;
  return Math.hypot(world.x - end.x, world.y - end.y) < 0.05 ? { dx, dy } : null;
}

/** 把反推结果落到图形数组上 */
export function applyInverseDrag(shapes: Shape[], drag: InverseDrag): Shape[] {
  return shiftParent(shapes, drag.parentId, drag.dx, drag.dy);
}
