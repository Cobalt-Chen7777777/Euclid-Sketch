/** 图形级动作：删除、虚线、图片锁定、立体展开图 */
import { useCallback } from "react";

import { DASHABLE } from "./model/types";
import type { Shape, SolidShape } from "./model/types";
import { toggleImageLock } from "./canvas/imageOps";
import { netShapes } from "./solid/net";
import { makeTransformed, type TransformOp } from "./model/transforms";
import { deleteShapes } from "./model/def";

/** 展开图落在画布中心，1 个模型单位 = 1 格 */
export const NET_LAYOUT = { cx: 0, cy: 0, scale: 1 };

export function useShapeActions(
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>,
  setTab: React.Dispatch<React.SetStateAction<"2d" | "fn" | "3d">>,
  onToast: (msg: string) => void,
  /** 删父图形时保留子图形（降级成自由图形） */
  keepChildren = false,
) {
  const remove = useCallback((id: string) => {
    setShapes((prev) => deleteShapes(prev, new Set([id]), keepChildren));
    setSelectedId((cur) => (cur === id ? null : cur));
  }, [setShapes, setSelectedId, keepChildren]);

  /** 切换某个已有图形的虚线线型 */
  const toggleDashed = useCallback((id: string) => {
    setShapes((prev) => prev.map((x) => {
      if (x.id !== id || !DASHABLE.has(x.type)) return x;
      const cur = "dashed" in x && x.dashed;
      return { ...x, dashed: !cur } as typeof x;
    }));
  }, [setShapes]);

  /** 切换图片锁定（锁定后橡皮擦不掉，仍可拖动缩放） */
  const toggleLock = useCallback((id: string) => {
    setShapes((prev) => toggleImageLock(prev, id, onToast));
  }, [setShapes, onToast]);

  /** 作变换像：轴对称 / 中心对称 / 旋转 / 位似，结果跟着源图形动 */
  const transform = useCallback((src: Shape, op: TransformOp, k = 1, layer?: number) => {
    const made = makeTransformed(src, op, k, layer);
    if (!made) {
      onToast("这个图形暂不支持变换（文字、图片、函数曲线不参与）");
      return;
    }
    setShapes((prev) => [...prev, made]);
    setSelectedId(made.id);
  }, [setShapes, setSelectedId, onToast]);

  /** 立体模型展开图：画进 2D 画布并切过去 */
  const addNet = useCallback((solid: SolidShape) => {
    const shapes = netShapes(solid, { ...NET_LAYOUT, color: solid.color });
    if (shapes.length === 0) {
      onToast("这个模型展不平（球、圆环、半球没有平面展开图）");
      return;
    }
    setShapes((prev) => [...prev, ...shapes]);
    setTab("2d");
    onToast("已生成展开图：可以拖动、标注、导出");
  }, [setShapes, setTab, onToast]);

  return { remove, toggleDashed, toggleLock, addNet, transform };
}
