/** 立体模型类型（3D 舞台与导出共用） */
export type SolidKind =
  | "cone" | "cylinder" | "sphere" | "pyramid" | "torus"
  | "cube" | "box" | "frustum" | "prismFrustum" | "hemisphere";

export interface SolidShape {
  id: string;
  type: "solid";
  kind: SolidKind;
  /** 各模型参数，键随 kind 不同 */
  params: Record<string, number>;
  color: string;
  /** 空间点：挂在某条棱上（edge 为棱序号，t 为 0…1 的比例） */
  spatial?: SpatialPoint[];
  /** 3D 字母（顶点与空间点）的字号，px；不填用默认 12 */
  labelSize?: number;
}

/**
 * 立体模型上的一个点（几何数据在 solid/spatial.ts 里算）：
 * - 省略 kind / kind = edge：挂在第 edge 条棱上，比例 t
 * - kind = face：挂在第 face 个面上，面内参数 u、v（0…1）
 * - kind = foot：另一个空间点 from 在第 edge 条棱上的垂足（垂足点用 t 用不到）
 */
export interface SpatialPoint {
  id: string;
  /** 显示的字母（A、B、I…）：建点时定下来，删别的点也不重排 */
  label?: string;
  kind?: "edge" | "face" | "foot" | "surface";
  edge?: number;
  t?: number;
  face?: number;
  u?: number;
  v?: number;
  /** 曲面上的方位角（弧度，kind = surface 时用） */
  angle?: number;
  /** 垂足：从哪个空间点投下来 */
  from?: string;
}
