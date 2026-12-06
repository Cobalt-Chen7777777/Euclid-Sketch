/** 公式面板提交：解析成图形落地，失败时把原因写到面板上 */
import { useCallback } from "react";

import { parseFormula } from "./model/formula";
import { parseInequality } from "./model/region";
import type { Shape } from "./model/types";

interface Args {
  color: string;
  /** 新曲线按哪种角度单位（设置里的默认值） */
  deg: boolean;
  /** 当前视口的 x 区间：曲线与区域默认只画这一段，之后可在抽屉里改 */
  xRange: [number, number];
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>;
  setTab: React.Dispatch<React.SetStateAction<"2d" | "fn" | "3d">>;
  setMessage: (msg: string) => void;
  onToast: (msg: string) => void;
}

export function useAddFormula({ color, deg, xRange, setShapes, setTab, setMessage, onToast }: Args) {
  type Opts = { domain?: [number, number] | undefined; color?: string | undefined };
  return useCallback((src: string, opts?: Opts): { ok: boolean } => {
    // 不等式不带 x 区间：直接按当前视口填，之后能改
    const ineq = parseInequality(src, color);
    if (ineq) {
      setShapes((prev) => [...prev, { ...ineq, xRange: [xRange[0], xRange[1]] }]);
      setMessage("");
      setTab((cur) => (cur === "fn" ? "fn" : "2d"));
      onToast("已添加填充区域（可在「定义域」里改区间）");
      return { ok: true };
    }
    const result = parseFormula(src, opts?.color ?? color, deg);
    if (result.kind === "error") {
      setMessage(result.message);
      return { ok: false };
    }
    // 显函数先按视口定一个默认区间：用户点曲线就能在抽屉里改
    const wantDomain = opts?.domain ?? ([xRange[0], xRange[1]] as [number, number]);
    const shape = result.kind === "function" && !result.shape.pieces && !result.shape.domain
      ? { ...result.shape, domain: wantDomain }
      : result.shape;
    setShapes((prev) => [...prev, shape]);
    setMessage("");
    // 在函数面板里连续绘制时不切走，切回 2D 反而会把面板关掉
    setTab((cur) => (cur === "fn" ? "fn" : "2d"));
    onToast("已添加公式图形");
    return { ok: true };
  }, [color, deg, xRange, setShapes, setTab, setMessage, onToast]);
}
