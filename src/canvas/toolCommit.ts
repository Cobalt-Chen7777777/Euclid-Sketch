/**
 * 画布上「一次点击就落图形」的工具：测量线的落地与曲线上取点。
 * 放在这里而不是 Canvas2D 里，是因为 Canvas2D 已经很挤了。
 */
import type { Shape } from "../model/types";
import type { Viewport } from "./viewport";
import { pickPointAt } from "./pickCommit";
import { hitTest } from "../model/geometry";
import { createPrimitive, createPrimitiveByDrag } from "../model/create";
import { nearestSnapTarget, snapLineAngle } from "../model/smartSnap";
import { applyInverseDrag, inverseDrag } from "../model/inverseDrag";
import { deleteShapes } from "../model/def";
import { newId } from "../model/types";
import { isSelectable, sortForRender } from "../model/layers";

export { measureLine, measureWithLabel } from "../model/measure";

/** 点选最该选中的图形：锚定在图形上的字母/数值标签让位给图形本身 */
export function pickShapeAt(shapes: Shape[], world: { x: number; y: number }, tol: number): Shape | null {
  const hits = sortForRender(shapes).filter(isSelectable).reverse().filter((s) => hitTest(s, world, tol));
  return hits.find((s) => !(s.type === "text" && s.anchor)) ?? hits[0] ?? null;
}

/** 拖动成图：线段 / 射线 / 箭头会顺一下方向，靠近已有线的平行或垂直方向时精确对齐 */
export function createByDrag(
  placeType: Parameters<typeof createPrimitiveByDrag>[0],
  start: { x: number; y: number },
  current: { x: number; y: number },
  color: string,
  sides: number,
  shapes: Shape[],
): Shape | null {
  const lineLike = placeType === "line" || placeType === "ray" || placeType === "arrow";
  const end = lineLike ? snapLineAngle(start, current, shapes) : current;
  return createPrimitiveByDrag(placeType, start, end, color, sides);
}

/**
 * 点工具：靠近关系点（线段中点、三角形的心）就落成一个带 def 的点，
 * 拖父图形时它跟着动；否则按网格吸附的位置落一个普通点。
 */
export function placePoint(
  shapes: Shape[],
  raw: { x: number; y: number },
  snapped: { x: number; y: number },
  v: Viewport,
  color: string,
  layer: number,
  commit: (updater: (prev: Shape[]) => Shape[]) => void,
  onSelect?: (id: string | null) => void,
  onToast?: (msg: string) => void,
): void {
  const tol = (14 / v.width) * (v.xRange[1] - v.xRange[0]);
  const target = nearestSnapTarget(shapes, raw, tol);
  const made = target
    ? { id: newId("point"), type: "point" as const, x: target.point.x, y: target.point.y, color, layer, def: target.def }
    : (() => {
      const p = createPrimitive("point", snapped, color);
      return p ? { ...p, layer } : null;
    })();
  if (!made) return;
  commit((prev) => [...prev, made]);
  onSelect?.(made.id);
  if (target) onToast?.(`已吸附到${target.label}`);
}

/** 构造工具：命中一个图形就交给上层当父对象；点空了也回调，由上层提示 */
export function constructPick(
  shapes: Shape[],
  world: { x: number; y: number },
  v: Viewport,
  onPick?: (id: string | null, world: { x: number; y: number }) => void,
): void {
  const tol = (14 / v.width) * (v.xRange[1] - v.xRange[0]);
  onPick?.(pickShapeAt(shapes, world, tol)?.id ?? null, world);
}

/** 曲线上取点：命中就落点，没命中提示一句 */
export function pickOnCanvas(
  shapes: Shape[],
  world: { x: number; y: number },
  v: Viewport,
  commit: (updater: (prev: Shape[]) => Shape[]) => void,
  color: string,
  onToast?: (msg: string) => void,
  onSelect?: (id: string | null) => void,
): void {
  const tol = (14 / v.width) * (v.xRange[1] - v.xRange[0]);
  const id = pickPointAt(shapes, world, tol, commit, color);
  if (!id) { onToast?.("点在曲线 / 线段 / 圆附近才能取到点"); return; }
  // 取到的点直接选中：抽屉里就能接着画切线
  onSelect?.(id);
}

/** 拖"算出来的点"：反推着移动它的自由祖先（拖中点就是拖父点） */
export function dragDerivedPoint(
  shapes: Shape[],
  id: string,
  world: { x: number; y: number },
  commit: (updater: (prev: Shape[]) => Shape[]) => void,
): void {
  const preferred = shapes.find((s) => s.id === id)?.dragParent;
  const res = inverseDrag(shapes, id, world, 6, preferred);
  if (res) commit((prev) => applyInverseDrag(prev, res));
}

/** 删一个图形：按设置决定要不要连带删掉依赖它的构造图形 */
export function eraseShape(shapes: Shape[], id: string, keepChildren: boolean): Shape[] {
  return deleteShapes(shapes, new Set([id]), keepChildren);
}
