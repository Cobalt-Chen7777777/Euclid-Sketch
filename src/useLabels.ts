/**
 * 标签接线：
 * - useLabelSync：渲染用同步过位置的图形；写回文档时也先同步，保存/导出都拿到最新位置
 * - useAutoVertexLabels：新图形落地时补顶点字母（开关关着就原样通过）
 */
import { useCallback, useMemo } from "react";

import { addValueLabel, addVertexLabels, hasLabel, removeLabels, syncLabels, withoutVertexLabels } from "./model/labels";
import { applyDefs } from "./model/solve";
import type { Shape, SketchDocument } from "./model/types";

export function useLabelSync(
  doc: SketchDocument,
  setDoc: React.Dispatch<React.SetStateAction<SketchDocument>>,
  /** 关掉后画布与导出都不带顶点字母（文档里仍然保留，打开就回来） */
  showVertexLabels = true,
): { shapes: Shape[]; rawSetShapes: React.Dispatch<React.SetStateAction<Shape[]>> } {
  // 先按父图形解算构造图形，再让标签跟到新位置；显示开关在这一步过滤
  const shapes = useMemo(() => {
    const list = syncLabels(applyDefs(doc.shapes));
    return showVertexLabels ? list : withoutVertexLabels(list);
  }, [doc.shapes, showVertexLabels]);
  const rawSetShapes = useCallback<React.Dispatch<React.SetStateAction<Shape[]>>>((updater) => {
    setDoc((prev) => ({
      ...prev,
      shapes: applyDefs(typeof updater === "function" ? updater(syncLabels(applyDefs(prev.shapes))) : updater),
    }));
  }, [setDoc]);
  return { shapes, rawSetShapes };
}

export function useAutoVertexLabels(
  commit: React.Dispatch<React.SetStateAction<Shape[]>>,
  enabled: boolean,
): React.Dispatch<React.SetStateAction<Shape[]>> {
  return useCallback<React.Dispatch<React.SetStateAction<Shape[]>>>((updater) => {
    commit((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return enabled ? addVertexLabels(next) : next;
    });
  }, [commit, enabled]);
}

/** 挂上 / 去掉数值标签：同一个角色再点一次是去掉 */
export function useToggleLabel(
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
): (shapeId: string, role: string) => void {
  return useCallback((shapeId: string, role: string) => {
    setShapes((prev) => {
      if (hasLabel(prev, shapeId, role)) return removeLabels(prev, shapeId, role);
      const target = prev.find((s) => s.id === shapeId);
      return target ? addValueLabel(prev, target, role) : prev;
    });
  }, [setShapes]);
}
