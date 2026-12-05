/**
 * 画布上「一次点击就落图形」的工具：测量线的落地与曲线上取点。
 * 放在这里而不是 Canvas2D 里，是因为 Canvas2D 已经很挤了。
 */
import type { Shape } from "../model/types";
import type { Viewport } from "./viewport";
import { pickPointAt } from "./pickCommit";

export { measureLine, measureWithLabel } from "../model/measure";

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
  if (!id) { onToast?.("点在曲线附近才能取到点"); return; }
  // 取到的点直接选中：抽屉里就能接着画切线
  onSelect?.(id);
}
