/**
 * 立体模型的展开图：把表面的平面展开画进 2D 画布。
 * 支持正方体、长方体、圆柱、圆锥（四种最常考的）；
 * 展开图是一组普通图形（矩形 / 多边形 / 圆），可以直接拖动、标注、导出。
 */
import type { Point2, Shape, SolidShape } from "../model/types";
import { newId } from "../model/types";

interface Layout {
  /** 世界坐标里的中心 */
  cx: number;
  cy: number;
  /** 模型单位 → 画布单位 */
  scale: number;
  color: string;
}

const P = (solid: SolidShape, key: string, fallback: number): number => {
  const v = solid.params[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
};

const rect = (x: number, y: number, w: number, h: number, color: string): Shape => ({
  id: newId("rect"),
  type: "rect",
  x1: x,
  y1: y,
  x2: x + w,
  y2: y + h,
  color,
});

const circle = (cx: number, cy: number, r: number, color: string): Shape => ({
  id: newId("circle"),
  type: "circle",
  cx,
  cy,
  r,
  color,
});

const poly = (points: Point2[], color: string): Shape => ({
  id: newId("poly"),
  type: "poly",
  kind: "irregular",
  points,
  closed: true,
  color,
});

/** 正方体的十字展开：四个侧面一排，上下两个面接在第二格上 */
function cubeNet(side: number, l: Layout): Shape[] {
  const s = side * l.scale;
  const x0 = l.cx - s * 1.5;
  const y0 = l.cy - s * 1.5;
  const shapes: Shape[] = [];
  for (let i = 0; i < 4; i += 1) shapes.push(rect(x0 + i * s, y0 + s, s, s, l.color));
  shapes.push(rect(x0 + s, y0, s, s, l.color));
  shapes.push(rect(x0 + s, y0 + 2 * s, s, s, l.color));
  return shapes;
}

/** 长方体：四个侧面一排 + 上下两个面 */
function boxNet(w: number, h: number, d: number, l: Layout): Shape[] {
  const W = w * l.scale, H = h * l.scale, D = d * l.scale;
  const x0 = l.cx - (W * 2);
  const y0 = l.cy - (H + D) / 2;
  const shapes: Shape[] = [];
  for (let i = 0; i < 4; i += 1) shapes.push(rect(x0 + i * W, y0 + D, W, H, l.color));
  shapes.push(rect(x0, y0, W, D, l.color));
  shapes.push(rect(x0, y0 + D + H, W, D, l.color));
  return shapes;
}

/** 圆柱：一个长方形侧面 + 上下两个圆 */
function cylinderNet(r: number, h: number, l: Layout): Shape[] {
  const R = r * l.scale, H = h * l.scale;
  const W = 2 * Math.PI * R;
  const x0 = l.cx - W / 2;
  const y0 = l.cy - H / 2;
  return [
    rect(x0, y0, W, H, l.color),
    circle(x0 + W * 0.2, y0 - R - Math.max(0.4, H * 0.06), R, l.color),
    circle(x0 + W * 0.8, y0 - R - Math.max(0.4, H * 0.06), R, l.color),
  ];
}

/** 圆锥：一个扇形（用多段折线近似）+ 底面圆 */
function coneNet(r: number, h: number, l: Layout): Shape[] {
  const R = r * l.scale;
  const H = h * l.scale;
  const slant = Math.hypot(R, H);
  const angle = (2 * Math.PI * R) / slant;
  const apex: Point2 = { x: l.cx, y: l.cy - slant * 0.25 };
  const pts: Point2[] = [apex];
  const steps = 40;
  for (let i = 0; i <= steps; i += 1) {
    const a = -Math.PI / 2 - angle / 2 + (angle * i) / steps;
    pts.push({ x: apex.x + slant * Math.cos(a), y: apex.y + slant * Math.sin(a) });
  }
  return [poly(pts, l.color), circle(l.cx, l.cy + R * 1.6, R, l.color)];
}

/** 生成展开图；不支持的类型返回空数组（球、圆环、半球展不平） */
export function netShapes(solid: SolidShape, layout: Layout): Shape[] {
  const l = layout;
  switch (solid.kind) {
    case "cube": return cubeNet(P(solid, "a", 2), l);
    case "box": return boxNet(P(solid, "w", 3), P(solid, "h", 2), P(solid, "d", 1.6), l);
    case "cylinder": return cylinderNet(P(solid, "r", 1.5), P(solid, "h", 3), l);
    case "cone": return coneNet(P(solid, "r", 2), P(solid, "h", 3), l);
    default: return [];
  }
}

/** 这个模型能不能展开 */
export function hasNet(kind: SolidShape["kind"]): boolean {
  return kind === "cube" || kind === "box" || kind === "cylinder" || kind === "cone";
}
