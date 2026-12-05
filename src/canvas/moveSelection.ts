/** 拖动选中集：整批平移，锚定标签跟着自己的锚点走 */
import type { Shape } from "../model/types";
import { translateShape } from "../model/lasso";

export function moveSelection(prev: Shape[], ids: string[], dx: number, dy: number): Shape[] {
  const moving = new Set(ids);
  return prev.map((s) => {
    if (!moving.has(s.id)) return s;
    // 锚点图形也在这一批里：标签跟着平移，偏移量不变；只拖标签时才把位移记进偏移
    const soloLabel = s.type === "text" && Boolean(s.anchor) && !moving.has(s.anchor!.shapeId);
    return translateShape(s, dx, dy, soloLabel);
  });
}
