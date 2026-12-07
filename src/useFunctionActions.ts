/**
 * 函数与圆锥曲线的动作：画导函数、求定积分、按焦点作圆锥曲线。
 * 结果都落成普通图形（曲线 / 文字），能正常拖动、删除、导出。
 */
import { useCallback } from "react";

import { differentiate } from "./model/ast";
import { ellipseThrough, hyperbolaThrough, parabolaFrom } from "./model/conic";
import { definiteIntegral, integralText } from "./model/integral";
import type { FunctionShape, ImplicitShape, LineShape, PointShape, Shape, TextShape } from "./model/types";
import { newId } from "./model/types";

export interface FunctionActions {
  onDerivative: (shape: FunctionShape) => void;
  onIntegral: (shape: FunctionShape) => void;
  onConic: (kind: "ellipse" | "hyperbola" | "parabola") => void;
}

export function useFunctionActions(
  shapes: Shape[],
  selection: string[],
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  color: string,
  showToast: (msg: string) => void,
): FunctionActions {
  const onDerivative = useCallback((shape: FunctionShape) => {
    if (shape.deg) {
      showToast("角度制的曲线先切回弧度再求导，否则系数会差一个 π/180");
      return;
    }
    const text = differentiate(shape.expr);
    if (!text) {
      showToast("这个函数不能符号求导（分段、取整这类请用切线看局部斜率）");
      return;
    }
    const derived: FunctionShape = {
      id: newId("df"),
      type: "function",
      expr: text,
      xRange: shape.xRange,
      color,
      source: `f'(x) = ${text}`,
      ...(shape.domain ? { domain: shape.domain } : {}),
    };
    setShapes((prev) => [...prev, derived]);
    showToast(`已画导函数：${text}`);
  }, [setShapes, color, showToast]);

  const onIntegral = useCallback((shape: FunctionShape) => {
    const [a, b] = shape.domain ?? shape.xRange;
    const value = definiteIntegral(shape, a, b);
    if (value === null) {
      showToast("这段区间里有算不出来的点（渐近线或超出定义域），没给积分值");
      return;
    }
    const label: TextShape = {
      id: newId("integral"),
      type: "text",
      x: (a + b) / 2,
      y: 0,
      text: integralText(value),
      size: 0.5,
      color,
      align: "center",
    };
    setShapes((prev) => [...prev, label]);
    showToast(`${integralText(value)}（x 从 ${Math.round(a * 100) / 100} 到 ${Math.round(b * 100) / 100}）`);
  }, [setShapes, color, showToast]);

  const onConic = useCallback((kind: "ellipse" | "hyperbola" | "parabola") => {
    const picked = selection
      .map((id) => shapes.find((s) => s.id === id))
      .filter((s): s is Shape => Boolean(s));
    const points = picked.filter((s): s is PointShape => s.type === "point");
    const lines = picked.filter((s): s is LineShape => s.type === "line" || s.type === "ray");

    let result: { expr: string; xRange: [number, number]; yRange: [number, number] } | null;
    let source: string;
    if (kind === "parabola") {
      const [focus] = points;
      const [directrix] = lines;
      if (!focus || !directrix) {
        showToast("抛物线要选一个焦点和一个准线（点 + 线段）");
        return;
      }
      result = parabolaFrom(focus, { x: directrix.x1, y: directrix.y1 }, { x: directrix.x2, y: directrix.y2 });
      source = "抛物线";
    } else {
      if (points.length < 3) {
        showToast("先选三个点：前两个是焦点，第三个是曲线经过的点");
        return;
      }
      const [f1, f2, through] = points;
      result = kind === "ellipse"
        ? ellipseThrough(f1!, f2!, through!)
        : hyperbolaThrough(f1!, f2!, through!);
      source = kind === "ellipse" ? "椭圆" : "双曲线";
    }
    if (!result) {
      showToast(`这三个点定不出${source}（焦点与经过点的位置不满足定义）`);
      return;
    }
    const shape: ImplicitShape = {
      id: newId(kind),
      type: "implicit",
      expr: result.expr,
      xRange: result.xRange,
      yRange: result.yRange,
      color,
      source,
    };
    setShapes((prev) => [...prev, shape]);
    showToast(`已按焦点作${source}`);
  }, [shapes, selection, setShapes, color, showToast]);

  return { onDerivative, onIntegral, onConic };
}
