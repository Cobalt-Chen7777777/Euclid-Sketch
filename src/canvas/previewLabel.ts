/** 绘制中的实时参数：按图形类型给出最有用的数值 */
import { shapeBBox } from "../model/lasso";
import type { Shape } from "../model/types";

export function previewLabel(shape: Shape): string {
  const f = (n: number) => n.toFixed(2);
  switch (shape.type) {
    case "circle": return `r = ${f(shape.r)}`;
    case "ellipse": return `a ${f(shape.rx)} · b ${f(shape.ry)}`;
    case "rect": return `${f(Math.abs(shape.x2 - shape.x1))} × ${f(Math.abs(shape.y2 - shape.y1))}`;
    case "line": case "ray": return `长 ${f(Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1))}`;
    case "polygon": return `${shape.sides} 边 · r ${f(shape.r)}`;
    case "arc": return `r ${f(shape.r)} · ${Math.round(Math.abs(shape.endAngle - shape.startAngle) * 180 / Math.PI)}°`;
    case "point": return `(${f(shape.x)}, ${f(shape.y)})`;
    case "image": return `${f(shape.w)} × ${f(shape.h)}`;
    case "poly": {
      const bb = shapeBBox(shape);
      return `${f(bb.x2 - bb.x1)} × ${f(bb.y2 - bb.y1)}`;
    }
    default: return "";
  }
}
