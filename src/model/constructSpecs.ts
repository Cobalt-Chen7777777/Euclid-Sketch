/**
 * 构造工具的说明表：每种构造要几个父图形、每步提示什么、父图形接受什么类型。
 * 数据单独放一份，construct.ts 只管怎么造图形。
 */
export interface ConstructSpec {
  label: string;
  picks: number;
  hints: string[];
  accepts: "point" | "lineOrCircle" | "circleThenPoint";
}

import type { ConstructKind } from "./construct";

export const CONSTRUCTS: Record<ConstructKind, ConstructSpec> = {
  midpoint: {
    label: "中点", picks: 2, accepts: "point",
    hints: ["点第一个点", "点第二个点：作出它们的中点"],
  },
  foot: {
    label: "垂足", picks: 3, accepts: "point",
    hints: ["点要作垂足的点", "点直线上的第一个点", "点直线上的第二个点"],
  },
  perpendicular: {
    label: "垂线", picks: 3, accepts: "point",
    hints: ["点直线上的第一个点", "点直线上的第二个点", "点垂线要经过的点"],
  },
  parallel: {
    label: "平行线", picks: 3, accepts: "point",
    hints: ["点参考直线的第一个点", "点参考直线的第二个点", "点平行线要经过的点"],
  },
  perpBisector: {
    label: "垂直平分线", picks: 2, accepts: "point",
    hints: ["点线段的第一个端点", "点线段的第二个端点"],
  },
  intersection: {
    label: "交点", picks: 2, accepts: "lineOrCircle",
    hints: ["点第一条直线或圆", "点第二条直线或圆"],
  },
  circle3: {
    label: "过三点的圆", picks: 3, accepts: "point",
    hints: ["点第一个点", "点第二个点", "点第三个点"],
  },
  triangleCenter: {
    label: "三角形的心", picks: 3, accepts: "point",
    hints: ["点第一个顶点", "点第二个顶点", "点第三个顶点"],
  },
  divisionPoint: {
    label: "等分点", picks: 2, accepts: "point",
    hints: ["点线段的第一个端点", "点线段的第二个端点"],
  },
  angleBisector: {
    label: "角平分线", picks: 3, accepts: "point",
    hints: ["点角的一条边上一点", "点角的顶点", "点角的另一条边上一点"],
  },
  incircle: {
    label: "内切圆", picks: 3, accepts: "point",
    hints: ["点第一个顶点", "点第二个顶点", "点第三个顶点"],
  },
  regularVertex: {
    label: "正多边形顶点", picks: 2, accepts: "point",
    hints: ["点第一个顶点", "点第二个顶点：其余顶点按这个边作"],
  },
  compass: {
    label: "圆规", picks: 3, accepts: "point",
    hints: ["点圆心", "点半径的一端", "点半径的另一端"],
  },
  tangentAt: {
    label: "切线", picks: 2, accepts: "circleThenPoint",
    hints: ["点一个圆", "点圆上的一点：作这一点的切线"],
  },
};

