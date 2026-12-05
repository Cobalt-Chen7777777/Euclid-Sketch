/** 测量工具：拖出一条量线，松手后在中点挂长度标签 */
import type { LineShape, Point2, Shape } from "./types";
import { newId } from "./types";
import { addValueLabel } from "./labels";

/** 距离太近（拖一下手抖）就不生成量线 */
const MIN_LEN = 0.15;

export function measureLine(start: Point2, end: Point2, color: string): LineShape | null {
  if (Math.hypot(end.x - start.x, end.y - start.y) < MIN_LEN) return null;
  return {
    id: newId("measure"),
    type: "line",
    x1: start.x,
    y1: start.y,
    x2: end.x,
    y2: end.y,
    measure: true,
    color,
  };
}

/** 量线落地时顺手挂上长度标签 */
export function measureWithLabel(shapes: Shape[], line: Shape): Shape[] {
  return line.type === "line" && line.measure ? addValueLabel(shapes, line, "value:length") : shapes;
}
