/** 公式面板提交：解析成图形落地，失败时把原因写到面板上 */
import { useCallback } from "react";

import { parseFormula } from "./model/formula";
import type { Shape } from "./model/types";

interface Args {
  color: string;
  /** 新曲线按哪种角度单位（设置里的默认值） */
  deg: boolean;
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>;
  setTab: React.Dispatch<React.SetStateAction<"2d" | "fn" | "3d">>;
  setMessage: (msg: string) => void;
  onToast: (msg: string) => void;
}

export function useAddFormula({ color, deg, setShapes, setTab, setMessage, onToast }: Args) {
  return useCallback((src: string): { ok: boolean } => {
    const result = parseFormula(src, color, deg);
    if (result.kind === "error") {
      setMessage(result.message);
      return { ok: false };
    }
    setShapes((prev) => [...prev, result.shape]);
    setMessage("");
    // 在函数面板里连续绘制时不切走，切回 2D 反而会把面板关掉
    setTab((cur) => (cur === "fn" ? "fn" : "2d"));
    onToast("已添加公式图形");
    return { ok: true };
  }, [color, deg, setShapes, setTab, setMessage, onToast]);
}
