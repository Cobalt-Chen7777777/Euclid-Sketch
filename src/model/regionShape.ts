/** 区域填充的图形定义（单独一份，types.ts 已经很长了） */
import type { Range } from "./types";

/** 不等式关系：< / ≤ / > / ≥ */
export type RegionRel = "lt" | "lte" | "gt" | "gte";

/**
 * 区域填充：两条曲线之间或不等式围成的面积。
 * between 用 upper/lower 两条显函数；ineq 用 expr + rel。
 */
export interface RegionShape {
  id: string;
  type: "region";
  mode: "between" | "ineq";
  /** 上边界 y = upper(x) */
  upper?: string;
  /** 下边界 y = lower(x) */
  lower?: string;
  /** 不等式右边 y = expr(x) */
  expr?: string;
  rel?: RegionRel;
  /** 填充的 x 范围 */
  xRange: Range;
  /** 填充透明度（默认 0.18） */
  opacity?: number;
  /** 角度制：表达式里的三角函数按角度解释 */
  deg?: boolean;
  color: string;
}
