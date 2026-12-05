/** 「曲线上取点」：命中曲线后落一个带坐标标签的点，并记住它来自哪条曲线 */
import type { PointShape, Shape } from "../model/types";
import { newId } from "../model/types";
import { addValueLabel } from "../model/labels";
import { pickOnCurve } from "../model/curveTools";

export function pickPointAt(
  shapes: Shape[],
  world: { x: number; y: number },
  tol: number,
  commit: (updater: (prev: Shape[]) => Shape[]) => void,
  color: string,
): string | null {
  const hit = pickOnCurve(shapes, world, tol);
  if (!hit) return null;
  const point: PointShape = {
    id: newId("point"),
    type: "point",
    x: hit.point.x,
    y: hit.point.y,
    color,
    on: hit.shape.id,
  };
  commit((prev) => addValueLabel([...prev, point], point, "value:coord"));
  return point.id;
}
