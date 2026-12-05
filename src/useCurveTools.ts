/**
 * 曲线工具：给曲线上取的点画切线，以及求两条曲线的交点。
 * 切线与交点都落成普通图形（直线 / 点 + 标签），所以能正常拖动、删除、导出。
 */
import { useCallback } from "react";

import { intersections, slopeAt, slopeText, tangentLine } from "./model/curveTools";
import { useFillBetween } from "./useFillBetween";
import { addValueLabel } from "./model/labels";
import type { FunctionShape, LineShape, PointShape, Shape } from "./model/types";
import { newId } from "./model/types";

/** 给选中的点（自带 on 曲线 id）画一条切线与斜率标签 */
export function useAddTangent(
  shapes: Shape[],
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  halfLen: number,
  onToast: (msg: string) => void,
): (pointId: string) => void {
  return useCallback((pointId: string) => {
    const point = shapes.find((s): s is PointShape => s.type === "point" && s.id === pointId);
    const curve = point?.on ? shapes.find((s): s is FunctionShape => s.type === "function" && s.id === point.on) : undefined;
    if (!point || !curve) {
      onToast("这个点不是从曲线上取的，画不了切线");
      return;
    }
    const line = tangentLine(curve, { x: point.x, y: point.y }, halfLen, point.color);
    const m = slopeAt(curve, point.x);
    if (!line || m === null) {
      onToast("这个位置求不出切线（曲线在该点不可导）");
      return;
    }
    const tangent: LineShape = { ...line, id: newId("tangent") };
    setShapes((prev) => {
      const next = [...prev, tangent];
      return addValueLabel(next, tangent, "value:slope");
    });
    onToast(`已画切线：${slopeText(m)}`);
  }, [shapes, setShapes, halfLen, onToast]);
}

/** 两条曲线的交点：框选两条曲线后点「求交点」 */
export function useIntersections(
  shapes: Shape[],
  selection: string[],
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  color: string,
  onToast: (msg: string) => void,
): () => void {
  return useCallback(() => {
    const picked = new Set(selection);
    const curves = shapes.filter((s): s is FunctionShape => s.type === "function" && picked.has(s.id));
    if (curves.length < 2) {
      onToast("先用套索框选两条曲线，再点「求交点」");
      return;
    }
    const [a, b] = [curves[0]!, curves[1]!];
    const points = intersections(a, b, 6);
    if (points.length === 0) {
      onToast("这两条曲线在它们的定义域里没有交点");
      return;
    }
    const dots: PointShape[] = points.map((p, i) => ({
      id: newId(`cross${i}`),
      type: "point",
      x: p.x,
      y: p.y,
      color,
      on: a.id,
    }));
    setShapes((prev) => {
      let next = [...prev, ...dots];
      for (const dot of dots) next = addValueLabel(next, dot, "value:coord");
      return next;
    });
    onToast(`找到 ${points.length} 个交点`);
  }, [shapes, selection, setShapes, color, onToast]);
}

/** 三个曲线动作打包：App 里只接一行，省得每加一个工具就多一行 */
export function useCurveActions(
  shapes: Shape[],
  selection: string[],
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  xRange: [number, number],
  color: string,
  onToast: (msg: string) => void,
): { fillBetween: () => void; intersect: () => void; tangent: (pointId: string) => void } {
  const fillBetween = useFillBetween(shapes, selection, setShapes, xRange, color, onToast);
  const intersect = useIntersections(shapes, selection, setShapes, color, onToast);
  const tangent = useAddTangent(shapes, setShapes, (xRange[1] - xRange[0]) / 6, onToast);
  return { fillBetween, intersect, tangent };
}
