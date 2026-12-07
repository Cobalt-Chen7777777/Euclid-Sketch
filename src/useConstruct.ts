/**
 * 构造工具的点击流程：点选父图形 → 凑够了就落一个带 def 的图形。
 * 每点一下给一句提示，凑不够就继续等；点错类型、重复点同一个都会提示。
 */
import { useCallback, useState } from "react";

import { CONSTRUCTS, acceptsParent, buildConstruct } from "./model/construct";
import type { ConstructKind, ConstructParams } from "./model/construct";
import type { Point2, Shape } from "./model/types";
import { intersectionCandidates } from "./model/solve";

export interface ConstructState {
  kind: ConstructKind;
  picks: string[];
  params: ConstructParams;
}

export interface ConstructApi {
  active: ConstructState | null;
  /** 进入某个构造（由抽屉里的按钮触发） */
  start: (kind: ConstructKind, params?: ConstructParams) => void;
  /** 画布上点了一下：id 为命中的图形（没点中为 null），world 用来挑最近的交点 */
  click: (id: string | null, world?: Point2) => void;
}

export function useConstruct(
  shapes: Shape[],
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>,
  color: string,
  layer: number | undefined,
  showToast: (msg: string) => void,
  onFinish: () => void,
  /** 进入构造：上层据此切到构造工具、收起抽屉 */
  onEnter: () => void,
): ConstructApi {
  const [active, setActive] = useState<ConstructState | null>(null);

  const start = useCallback((kind: ConstructKind, params: ConstructParams = {}) => {
    setActive({ kind, picks: [], params });
    onEnter();
    showToast(`${CONSTRUCTS[kind].label}：${CONSTRUCTS[kind].hints[0] ?? ""}`);
  }, [showToast, onEnter]);

  const click = useCallback((id: string | null, world?: Point2) => {
    if (!active) return;
    const spec = CONSTRUCTS[active.kind];
    if (!id) {
      showToast("请点画布上已有的点、线段或圆");
      return;
    }
    const shape = shapes.find((s) => s.id === id);
    if (!shape) return;
    if (!acceptsParent(active.kind, shape, active.picks.length)) {
      showToast(spec.accepts === "point" ? "这个构造只认点：请点一个点" : "这个构造只认线段或圆");
      return;
    }
    if (active.picks.includes(id)) {
      showToast("这个图形已经选过了");
      return;
    }
    const picks = [...active.picks, id];
    if (picks.length < spec.picks) {
      setActive({ ...active, picks });
      showToast(spec.hints[picks.length] ?? "");
      return;
    }
    const parents = picks.map((pid) => shapes.find((s) => s.id === pid)).filter((s): s is Shape => Boolean(s));
    const params = { ...active.params };
    // 交点：点在哪一个交点附近就取哪一个
    if (active.kind === "intersection" && world) {
      const list = intersectionCandidates(parents[0], parents[1]);
      let best = 0;
      let bestDist = Infinity;
      list.forEach((c, i) => {
        const d = Math.hypot(c.x - world.x, c.y - world.y);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      params.branch = best;
    }
    const made = buildConstruct(active.kind, parents, color, params, layer);
    setActive(null);
    onFinish();
    if (!made) {
      showToast("构造失败：选中的图形不满足条件");
      return;
    }
    setShapes((prev) => [...prev, made]);
    showToast(`已作出${spec.label}，拖动父图形看它跟着动`);
  }, [active, shapes, setShapes, color, layer, showToast, onFinish]);

  return { active, start, click };
}
