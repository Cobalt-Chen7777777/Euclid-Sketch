/**
 * 变换：轴对称、中心对称、旋转、位似。
 * 变换出来的图形是「活的」——它带 transformed 定义，源图形一动它就跟着动。
 * 只处理能在原地变换的几何量（点、线段、圆、椭圆、矩形、多边形、自由多边形、笔迹），
 * 文字 / 图片 / 函数曲线直接不参与。
 */
import type { Point2, Shape } from "./types";
import { newId } from "./types";

export type TransformOp = "reflectX" | "reflectY" | "central" | "rotate90" | "rotate270" | "scale";

export const TRANSFORM_LABEL: Record<TransformOp, string> = {
  reflectX: "关于 x 轴对称",
  reflectY: "关于 y 轴对称",
  central: "关于原点中心对称",
  rotate90: "绕原点逆时针转 90°",
  rotate270: "绕原点顺时针转 90°",
  scale: "以原点为中心位似",
};

/** 一个点经过变换后的位置（位似的比例取 k） */
export function applyPoint(p: Point2, op: TransformOp, k = 1): Point2 {
  switch (op) {
    case "reflectX": return { x: p.x, y: -p.y };
    case "reflectY": return { x: -p.x, y: p.y };
    case "central": return { x: -p.x, y: -p.y };
    case "rotate90": return { x: -p.y, y: p.x };
    case "rotate270": return { x: p.y, y: -p.x };
    case "scale": return { x: p.x * k, y: p.y * k };
  }
}

/**
 * 源图形 → 变换后的几何字段；不能变换的类型返回 null。
 * 只返回要覆盖的字段，调用方用它打补丁。
 */
export function transformPatch(src: Shape, op: TransformOp, k = 1): Partial<Shape> | null {
  const move = (p: Point2) => applyPoint(p, op, k);
  switch (src.type) {
    case "point":
      return move(src);
    case "line":
    case "ray": {
      const a = move({ x: src.x1, y: src.y1 });
      const b = move({ x: src.x2, y: src.y2 });
      return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    }
    case "circle": {
      const c = move({ x: src.cx, y: src.cy });
      return { cx: c.x, cy: c.y, r: Math.abs(src.r * (op === "scale" ? k : 1)) };
    }
    case "ellipse": {
      const c = move({ x: src.cx, y: src.cy });
      const swap = op === "rotate90" || op === "rotate270";
      const f = op === "scale" ? Math.abs(k) : 1;
      const rx = (swap ? src.ry : src.rx) * f;
      const ry = (swap ? src.rx : src.ry) * f;
      return { cx: c.x, cy: c.y, rx, ry };
    }
    case "rect": {
      const a = move({ x: src.x1, y: src.y1 });
      const b = move({ x: src.x2, y: src.y2 });
      return { x1: Math.min(a.x, b.x), y1: Math.min(a.y, b.y), x2: Math.max(a.x, b.x), y2: Math.max(a.y, b.y) };
    }
    case "polygon": {
      const c = move({ x: src.cx, y: src.cy });
      const delta = op === "rotate90" ? Math.PI / 2 : op === "rotate270" ? -Math.PI / 2 : 0;
      const f = op === "scale" ? Math.abs(k) : 1;
      return { cx: c.x, cy: c.y, r: src.r * f, rotation: src.rotation + delta };
    }
    case "poly":
    case "ink":
      return { points: src.points.map(move) };
    case "arc": {
      const c = move({ x: src.cx, y: src.cy });
      const delta = op === "rotate90" ? Math.PI / 2 : op === "rotate270" ? -Math.PI / 2 : 0;
      const flip = op === "reflectX" || op === "reflectY" || op === "central";
      const f = op === "scale" ? Math.abs(k) : 1;
      return {
        cx: c.x, cy: c.y, r: src.r * f,
        startAngle: flip ? -src.endAngle + delta : src.startAngle + delta,
        endAngle: flip ? -src.startAngle + delta : src.endAngle + delta,
      };
    }
    default:
      return null;
  }
}

/** 造一个变换像（带 def，跟着源图形动）；类型不支持时返回 null */
export function makeTransformed(src: Shape, op: TransformOp, k = 1, layer?: number): Shape | null {
  const patch = transformPatch(src, op, k);
  if (!patch) return null;
  const copy = { ...src, ...patch, id: newId("transformed"), labeled: false } as Shape & { def?: unknown };
  delete (copy as { def?: unknown }).def;
  return {
    ...copy,
    ...(layer === undefined ? {} : { layer }),
    def: { kind: "transformed", parents: [src.id], params: { op, k } },
  } as Shape;
}
