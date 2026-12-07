/** 「曲线上取点」：命中曲线 / 线段 / 圆后落一个点，并记住它来自哪个图形 */
import type { PointShape, Shape } from "../model/types";
import { newId } from "../model/types";
import { addValueLabel } from "../model/labels";
import { pickOnCurve } from "../model/curveTools";
import { hitTest } from "../model/geometry";
import { isSelectable, sortForRender } from "../model/layers";
import { onShapeParam, onShapePoint } from "../model/onShape";

/** 命中的线段 / 射线 / 圆（取最上面那个） */
function hostAt(shapes: Shape[], world: { x: number; y: number }, tol: number): Shape | null {
  const hosts = shapes.filter((s) => s.type === "line" || s.type === "ray" || s.type === "circle");
  return sortForRender(hosts).filter(isSelectable).reverse().find((s) => hitTest(s, world, tol)) ?? null;
}

export function pickPointAt(
  shapes: Shape[],
  world: { x: number; y: number },
  tol: number,
  commit: (updater: (prev: Shape[]) => Shape[]) => void,
  color: string,
): string | null {
  const hit = pickOnCurve(shapes, world, tol);
  if (hit) {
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

  // 线段 / 圆上取点：带 def，能沿着宿主动
  const host = hostAt(shapes, world, tol);
  if (!host) return null;
  const t = onShapeParam(host, world);
  const at = t === null ? null : onShapePoint(host, t);
  if (t === null || !at) return null;
  const point: Shape = {
    id: newId("point"),
    type: "point",
    x: at.x,
    y: at.y,
    color,
    def: { kind: "pointOnShape", parents: [host.id], params: { t } },
  };
  commit((prev) => addValueLabel([...prev, point], point, "value:coord"));
  return point.id;
}
