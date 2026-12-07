/** 画布上的拖动状态机：每种拖动一个分支，指针事件只负责推进状态。 */
import type { Point2 } from "../model/types";

export type DragState =
  | { kind: "none" }
  | { kind: "lasso"; points: Point2[] }
  | { kind: "draw"; start: Point2; current: Point2; raw: Point2 }
  | { kind: "ink"; points: Point2[]; startedAt: number; pointerType: string }
  | { kind: "curve"; points: Point2[]; tangents: (Point2 | undefined)[] }
  | { kind: "angleArm2"; v: Point2; arm1: Point2; current: Point2 }
  | { kind: "erase" }
  | { kind: "moveSel"; last: Point2; ids: string[] }
  | { kind: "inverse"; id: string };
