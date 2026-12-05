/**
 * 画布上的指针登记：谁在按着、是不是双指、笔和手掌谁优先。
 *
 * 从 Canvas2D 里抽出来是因为这几条规则一改就容易踩坑：
 *   - 笔在写的时候，手掌/手指不能把笔画挤掉（以前会和笔凑成「双指」，直接把这一笔清空）
 *   - 笔落下来时，先把按着的手掌踢掉，从这一笔重新开始
 *   - 双指缩放只认两根手指，笔 + 手掌不算
 */
import type { Point2 } from "../model/types";

export interface PinchState {
  dist: number;
  center: Point2;
}

export interface RegisterResult {
  decision: "ignore" | "pinch" | "draw";
  /** 需要清掉旧的捏合状态（笔落下 / 新手势开始） */
  resetPinch?: boolean;
  pinch?: PinchState;
}

interface PointerLike {
  pointerId: number;
  pointerType: string;
  isPrimary: boolean;
}

interface DragLike {
  kind: string;
  pointerType?: string;
}

export function registerPointer(
  points: Map<number, Point2>,
  e: PointerLike,
  sp: Point2,
  drag: DragLike,
): RegisterResult {
  const isPen = e.pointerType === "pen";
  const penStroke = drag.kind === "ink" && drag.pointerType === "pen";
  // 用笔写的时候，其它指针一律不登记：它们会和笔凑成「双指」，把刚起头的笔画清掉
  if (penStroke && !isPen) return { decision: "ignore" };
  let resetPinch = false;
  if (isPen && points.size > 0) {
    // 笔优先：先踢掉按着的触摸（多半是手掌）
    points.clear();
    resetPinch = true;
  }
  if (e.isPrimary) {
    points.clear();
    resetPinch = true;
  }
  points.set(e.pointerId, sp);
  // 双指缩放只认两根手指
  if (points.size === 2 && !isPen && !penStroke) {
    const [a, b] = [...points.values()];
    if (!a || !b) return { decision: "draw", resetPinch };
    return {
      decision: "pinch",
      resetPinch,
      pinch: { dist: Math.hypot(a.x - b.x, a.y - b.y), center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } },
    };
  }
  return { decision: "draw", resetPinch };
}
