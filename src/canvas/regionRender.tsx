/**
 * 区域填充的画法：两条曲线之间 / 不等式 / 多轮廓组合（挖空填充）。
 * 单独放一个文件，免得 ShapeLayer 越堆越长。
 */
import type { ReactElement } from "react";

import { pathFromPoints } from "./paths";
import type { Viewport } from "./viewport";
import { regionPolygon } from "../model/region";
import type { RegionShape } from "../model/types";

export function renderRegion(shape: RegionShape, v: Viewport, stroke: string, sw: number): ReactElement | null {
  const opacity = shape.opacity ?? 0.18;
  // 多轮廓组合：按奇偶规则填充，重叠处留白
  if (shape.mode === "parts") {
    const parts = (shape.parts ?? []).filter((p) => p.length >= 3);
    if (parts.length === 0) return null;
    return (
      <path
        d={parts.map((p) => pathFromPoints(p, v, true) + " Z").join(" ")}
        fill={stroke}
        fillRule="evenodd"
        fillOpacity={opacity}
        stroke={stroke}
        strokeWidth={Math.max(1, sw / 2)}
        strokeOpacity={0.5}
        strokeLinejoin="round"
      />
    );
  }
  const { points } = regionPolygon(shape, v);
  if (points.length < 3) return null;
  return (
    <path
      d={pathFromPoints(points, v, true) + " Z"}
      fill={stroke}
      fillOpacity={opacity}
      stroke={stroke}
      strokeWidth={Math.max(1, sw / 2)}
      strokeOpacity={0.5}
      strokeLinejoin="round"
    />
  );
}
