/**
 * 取一个图形的外轮廓（世界坐标，首尾不重复）。用于「挖空填充」：
 * 把几个封闭图形转成轮廓，交给区域按奇偶规则填充。
 */
import { polygonPoints } from "./geometry";
import type { Point2, Shape } from "./types";

const SAMPLES = 96;

/** 圆 / 椭圆 / 圆弧这类曲线转成密集折线 */
function ellipsePoints(cx: number, cy: number, rx: number, ry: number, from = 0, to = Math.PI * 2): Point2[] {
  const out: Point2[] = [];
  const steps = Math.max(8, Math.round((SAMPLES * Math.abs(to - from)) / (Math.PI * 2)));
  for (let i = 0; i < steps; i += 1) {
    const a = from + ((to - from) * i) / steps;
    out.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  }
  return out;
}

/** 封闭图形 → 轮廓点；不是面积图形（线段、文字、图片……）返回 null */
export function outlineOf(shape: Shape): Point2[] | null {
  switch (shape.type) {
    case "circle":
      return ellipsePoints(shape.cx, shape.cy, shape.r, shape.r);
    case "ellipse":
      return ellipsePoints(shape.cx, shape.cy, shape.rx, shape.ry);
    case "arc":
      return ellipsePoints(shape.cx, shape.cy, shape.r, shape.r, shape.startAngle, shape.endAngle);
    case "rect":
      return [
        { x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y1 },
        { x: shape.x2, y: shape.y2 }, { x: shape.x1, y: shape.y2 },
      ];
    case "polygon":
      return polygonPoints(shape);
    case "poly":
      return shape.points.length >= 3 ? shape.points : null;
    case "region":
      return shape.mode === "parts" ? (shape.parts?.flat() ?? null) : null;
    default:
      return null;
  }
}

/** 图形能不能参与挖空填充 */
export const isAreaShape = (shape: Shape): boolean => outlineOf(shape) !== null;

/** 少数几个轮廓的并包围盒 */
export function outlinesBox(parts: Point2[][]): { x1: number; y1: number; x2: number; y2: number } | null {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const part of parts) {
    for (const p of part) {
      x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y);
      x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y);
    }
  }
  return Number.isFinite(x1) ? { x1, y1, x2, y2 } : null;
}
