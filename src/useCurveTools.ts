/**
 * 曲线工具：给曲线上取的点画切线，以及求两条曲线的交点。
 * 切线与交点都落成普通图形（直线 / 点 + 标签），所以能正常拖动、删除、导出。
 */
import { useCallback } from "react";

import { findExtrema, findZeros, intersections, slopeAt, slopeText, tangentLine } from "./model/curveTools";
import { useFillBetween } from "./useFillBetween";
import { useFunctionActions } from "./useFunctionActions";
import { makeHolesRegion } from "./model/region";
import { isAreaShape } from "./model/outline";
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

/** 选中的曲线落零点 / 极值点：都是普通点 + 坐标标签，可以拖动、删除、导出 */
export function useCurveMarks(
  shapes: Shape[],
  selection: string[],
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  color: string,
  onToast: (msg: string) => void,
): { zeros: () => void; extrema: () => void } {
  const selectedCurve = useCallback((): FunctionShape | null => {
    const picked = new Set(selection);
    return shapes.find((s): s is FunctionShape => s.type === "function" && picked.has(s.id)) ?? null;
  }, [shapes, selection]);

  const drop = useCallback((dots: PointShape[], message: string) => {
    setShapes((prev) => {
      let next = [...prev, ...dots];
      for (const dot of dots) next = addValueLabel(next, dot, "value:coord");
      return next;
    });
    onToast(message);
  }, [setShapes, onToast]);

  const zeros = useCallback(() => {
    const curve = selectedCurve();
    if (!curve) {
      onToast("先框选一条函数曲线，再点「零点」");
      return;
    }
    const xs = findZeros(curve);
    if (xs.length === 0) {
      onToast("这条曲线在它的定义域里没有零点");
      return;
    }
    drop(xs.map((x, i) => ({
      id: newId(`zero${i}`), type: "point", x, y: 0, color, on: curve.id,
    })), `找到 ${xs.length} 个零点`);
  }, [selectedCurve, drop, color, onToast]);

  const extrema = useCallback(() => {
    const curve = selectedCurve();
    if (!curve) {
      onToast("先框选一条函数曲线，再点「极值」");
      return;
    }
    const list = findExtrema(curve);
    if (list.length === 0) {
      onToast("这条曲线在它的定义域里没有极值点");
      return;
    }
    drop(list.map((e, i) => ({
      id: newId(`${e.kind}${i}`), type: "point", x: e.x, y: e.y, color, on: curve.id,
    })), `找到 ${list.length} 个极值点`);
  }, [selectedCurve, drop, color, onToast]);

  return { zeros, extrema };
}

/** 三个曲线动作打包：App 里只接一行，省得每加一个工具就多一行 */
export function useCurveActions(
  shapes: Shape[],
  selection: string[],
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  xRange: [number, number],
  color: string,
  onToast: (msg: string) => void,
): {
  fillBetween: () => void;
  intersect: () => void;
  tangent: (pointId: string) => void;
  zeros: () => void;
  extrema: () => void;
  onDerivative: (shape: FunctionShape) => void;
  onIntegral: (shape: FunctionShape) => void;
  /** 套索条上的圆锥曲线 / 轨迹按钮：按选中的图形决定显示哪几个 */
  conicButtons: {
    onEllipse?: (() => void) | undefined;
    onHyperbola?: (() => void) | undefined;
    onParabola?: (() => void) | undefined;
    onLocus?: (() => void) | undefined;
  };
} {
  const fillBetween = useFillBetween(shapes, selection, setShapes, xRange, color, onToast);
  const intersect = useIntersections(shapes, selection, setShapes, color, onToast);
  const tangent = useAddTangent(shapes, setShapes, (xRange[1] - xRange[0]) / 6, onToast);
  const marks = useCurveMarks(shapes, selection, setShapes, color, onToast);
  const fns = useFunctionActions(shapes, selection, setShapes, color, onToast);
  const picked = shapes.filter((s) => selection.includes(s.id));
  const pointCount = picked.filter((s) => s.type === "point").length;
  const pickedPoints = picked.filter((s) => s.type === "point").length;
  const lineCount = picked.filter((s) => s.type === "line" || s.type === "ray").length;
  const makeLocus = () => {
    const picked = selection.map((id) => shapes.find((s) => s.id === id)).filter((s): s is Shape => Boolean(s));
    const driver = picked.find((s) => s.type === "point" && s.def?.kind === "pointOnShape");
    const tracer = picked.find((s) => s.type === "point" && s !== driver);
    if (!driver || !tracer) {
      onToast("先选一个「线上点」当驱动点，再选要描轨迹的另一个点");
      return;
    }
    const ink: Shape = {
      id: newId("locus"),
      type: "ink",
      points: [],
      color,
      width: 2,
      def: { kind: "locus", parents: [tracer.id, driver.id] },
    };
    setShapes((prev) => [...prev, ink]);
    onToast("已作出轨迹：拖驱动点看描出的曲线");
  };

  const makeHoles = () => {
    const picked = selection.map((id) => shapes.find((s) => s.id === id)).filter((s): s is Shape => Boolean(s));
    const region = makeHolesRegion(picked, color);
    if (!region) {
      onToast("先选两个以上封闭图形（圆、椭圆、矩形、多边形）再做挖空填充");
      return;
    }
    setShapes((prev) => [...prev, region]);
    onToast("已作挖空填充：重叠的部分留白");
  };

  const conicButtons = {
    onHoles: picked.filter(isAreaShape).length >= 2 ? makeHoles : undefined,
    onLocus: pickedPoints >= 2 ? makeLocus : undefined,
    onEllipse: pointCount === 3 ? () => fns.onConic("ellipse") : undefined,
    onHyperbola: pointCount === 3 ? () => fns.onConic("hyperbola") : undefined,
    onParabola: pointCount === 1 && lineCount === 1 ? () => fns.onConic("parabola") : undefined,
  };
  return {
    fillBetween, intersect, tangent, zeros: marks.zeros, extrema: marks.extrema,
    onDerivative: fns.onDerivative, onIntegral: fns.onIntegral, conicButtons,
  };
}
