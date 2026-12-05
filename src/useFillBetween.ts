/**
 * 区域填充的入口：把框选到的两条曲线变成一块填充。
 * 上下判定取视口中点处两条曲线的值，大的当上边界（取不到值时按框选顺序）。
 */
import { useCallback } from "react";

import { safeCompile } from "./model/formula";
import { makeBetweenRegion } from "./model/region";
import type { FunctionShape, Range, Shape } from "./model/types";

export function useFillBetween(
  shapes: Shape[],
  selection: string[],
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  xRange: Range,
  color: string,
  onToast: (msg: string) => void,
): () => void {
  return useCallback(() => {
    const picked = new Set(selection);
    const curves = shapes.filter((s): s is FunctionShape => s.type === "function" && picked.has(s.id));
    if (curves.length < 2) {
      onToast("先用套索框选两条曲线，再点「填充之间」");
      return;
    }
    const mid = (xRange[0] + xRange[1]) / 2;
    const yAt = (c: FunctionShape): number => {
      try {
        const v = safeCompile(c.expr, c.deg)({ x: mid, pi: Math.PI, e: Math.E });
        return Number.isFinite(v) ? v : Number.NEGATIVE_INFINITY;
      } catch {
        return Number.NEGATIVE_INFINITY;
      }
    };
    const [a, b] = [curves[0]!, curves[1]!];
    const [upper, lower] = yAt(a) >= yAt(b) ? [a, b] : [b, a];
    setShapes((prev) => [
      ...prev,
      makeBetweenRegion(upper.expr, lower.expr, [xRange[0], xRange[1]], color),
    ]);
    onToast(`已填充 ${upper.expr} 与 ${lower.expr} 之间`);
  }, [shapes, selection, setShapes, xRange, color, onToast]);
}
