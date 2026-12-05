/** 画布文字拾取：双击 / 命中时只找文字图元，按渲染顺序从最上面的开始。 */
import { hitTest } from "../model/geometry";
import { isSelectable, sortForRender } from "../model/layers";
import type { Point2, Shape, TextShape } from "../model/types";

export function textAt(shapes: Shape[], world: Point2, tol: number): TextShape | null {
  const hit = sortForRender(shapes)
    .filter(isSelectable)
    .reverse()
    .find((s) => s.type === "text" && hitTest(s, world, tol));
  return hit ? (hit as TextShape) : null;
}
