/**
 * 套索多选与剪贴板：框选 → 复制 / 剪切 / 粘贴 / 删除。
 * 剪贴板保存在面板会话内（切换 2D/3D 页不丢，刷新后清空）。
 */
import { useCallback, useState } from "react";

import { shiftShape } from "./model/lasso";
import { deleteShapes, remapRefs } from "./model/def";
import type { Shape } from "./model/types";

export function useLassoClipboard(
  shapes: Shape[],
  setShapes: (updater: (prev: Shape[]) => Shape[]) => void,
  showToast: (msg: string) => void,
  /** 删父图形时保留子图形（降级成自由图形） */
  keepChildren = false,
) {
  const [selectionIds, setSelectionIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<Shape[]>([]);

  const copy = useCallback(() => {
    const picked = shapes.filter((s) => selectionIds.includes(s.id));
    if (picked.length === 0) return;
    setClipboard(picked);
    showToast(`已复制 ${picked.length} 个图形`);
  }, [shapes, selectionIds, showToast]);

  const erasePicked = useCallback(() => {
    const ids = new Set(selectionIds);
    if (ids.size === 0) return;
    // 锁定图形（图片防误删锁）不参与删除
    const lockedCount = shapes.filter((s) => ids.has(s.id) && s.locked).length;
    // 依赖它们的构造图形由求解器顺手清掉（父图形没了）
    const deletable = new Set([...ids].filter((id) => !shapes.find((s) => s.id === id)?.locked));
    setShapes((prev) => deleteShapes(prev, deletable, keepChildren));
    setSelectionIds([]);
    showToast(lockedCount > 0
      ? `已删除 ${ids.size - lockedCount} 个，${lockedCount} 个已锁定跳过`
      : `已删除 ${ids.size} 个图形`);
  }, [shapes, selectionIds, setShapes, showToast, keepChildren]);

  const cut = useCallback(() => {
    copy();
    erasePicked();
  }, [copy, erasePicked]);

  const paste = useCallback(() => {
    if (clipboard.length === 0) {
      showToast("剪贴板是空的，先框选并复制");
      return;
    }
    const cloned = clipboard.map((s, i) => shiftShape(s, 0.8 + i * 0.25, 0.8));
    // 粘出来的这批要自成一套：def 的父 id、标签锚点、点所在曲线都指向复制品
    const map = new Map(clipboard.map((s, i) => [s.id, cloned[i]!.id]));
    const fixed = cloned.map((s) => remapRefs(s, map));
    setShapes((prev) => [...prev, ...fixed]);
    setSelectionIds(fixed.map((s) => s.id));
    showToast(`已粘贴 ${fixed.length} 个图形`);
  }, [clipboard, setShapes, showToast]);

  const clear = useCallback(() => setSelectionIds([]), []);

  return { selectionIds, setSelectionIds, clipboard, copy, cut, paste, erasePicked, clear };
}
