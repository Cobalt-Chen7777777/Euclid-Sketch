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
}
