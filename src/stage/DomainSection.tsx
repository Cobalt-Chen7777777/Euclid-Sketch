/**
 * 抽屉里的「定义域」一节：给选中的曲线改绘制区间。
 * - 显函数：默认跟着视口铺满；点「限定区间」后只画这一段，可再改回全视口
 * - 参数方程 / 极坐标：改 t 区间（本来就按区间画）
 * - 隐函数：改采样框的 x / y 范围
 */
import type { Shape } from "../model/types";
import { ParamInput } from "./ParamInput";

interface Props {
  shape: Shape | null;
  onUpdateShape: (id: string, updater: (s: Shape) => Shape) => void;
}

export function DomainSection({ shape, onUpdateShape }: Props) {
  if (!shape) return null;
  const isFn = shape.type === "function";
  const isParam = shape.type === "parametric" || shape.type === "polar";
  const isImplicit = shape.type === "implicit";
  const isRegion = shape.type === "region";
  const head = <h3>定义域</h3>;
  if (!isFn && !isParam && !isImplicit && !isRegion) return null;

  // 区域填充：只改 x 区间（y 方向由两条曲线或不等式决定）
  if (shape.type === "region") {
    const [a, b] = shape.xRange;
    const set = (lo: number, hi: number) => {
      const x0 = Math.min(lo, hi), x1 = Math.max(lo, hi);
      if (x1 - x0 < 1e-6) return;
      onUpdateShape(shape.id, (s) => (s.type === "region" ? { ...s, xRange: [x0, x1] } : s));
    };
    return (
      <section className="drawer-sec">
        {head}
        <label className="param-row">
          <span>x 从</span>
          <ParamInput value={a} step="0.5" positive={false} onCommit={(v) => set(v, b)} />
          <span className="param-unit" />
        </label>
        <label className="param-row">
          <span>x 到</span>
          <ParamInput value={b} step="0.5" positive={false} onCommit={(v) => set(a, v)} />
          <span className="param-unit" />
        </label>
        <p className="drawer-hint">填充只画这一段；两条曲线之间、不等式区域都适用</p>
      </section>
    );
  }

  // 分段函数：列出各段，区间跟表达式一起改了才需要重画
  if (shape.type === "function" && shape.pieces && shape.pieces.length > 0) {
    return (
      <section className="drawer-sec">
        {head}
        {shape.pieces.map((piece, i) => (
          <p key={i} className="drawer-hint">
            {piece.from === Number.NEGATIVE_INFINITY ? "" : `x ≥ ${piece.from}：`}
            {`${piece.expr}${Number.isFinite(piece.to) ? `（x < ${piece.to}）` : ""}`}
          </p>
        ))}
        <p className="drawer-hint">分段函数在函数面板里写成「表达式, 条件」，用分号隔开，例如 x^2, x&lt;0; x, x&gt;=0</p>
      </section>
    );
  }

  // 显函数：两种状态——跟着视口，或限定在 [domain]
  if (shape.type === "function") {
    const domain = shape.domain;
    if (!domain) {
      return (
        <section className="drawer-sec">
          {head}
          <p className="drawer-hint">当前跟着视口铺满：缩放到哪里就画到哪里</p>
          <div className="chips">
            <button type="button" className="chip"
              onClick={() => onUpdateShape(shape.id, (s) => (s.type === "function"
                ? { ...s, domain: [...s.xRange] as [number, number] } : s))}
            >限定区间</button>
          </div>
        </section>
      );
    }
    const setRange = (a: number, b: number) => {
      const lo = Math.min(a, b), hi = Math.max(a, b);
      if (hi - lo < 1e-6) return;
      onUpdateShape(shape.id, (s) => (s.type === "function" ? { ...s, domain: [lo, hi] } : s));
    };
    return (
      <section className="drawer-sec">
        {head}
        <label className="param-row">
          <span>x 从</span>
          <ParamInput value={domain[0]} step="0.5" positive={false} onCommit={(v) => setRange(v, domain[1])} />
          <span className="param-unit" />
        </label>
        <label className="param-row">
          <span>x 到</span>
          <ParamInput value={domain[1]} step="0.5" positive={false} onCommit={(v) => setRange(domain[0], v)} />
          <span className="param-unit" />
        </label>
        <div className="chips">
          <button type="button" className="chip"
            onClick={() => onUpdateShape(shape.id, (s) => {
              if (s.type !== "function") return s;
              const next = { ...s };
              delete next.domain;
              return next;
            })}
          >改为全视口</button>
        </div>
        <p className="drawer-hint">区间外的部分不画；端点是闭区间</p>
      </section>
    );
  }

  // 参数方程 / 极坐标：t 区间
  if (isParam) {
    const range = (shape as { tRange: [number, number] }).tRange;
    const setRange = (a: number, b: number) => {
      const lo = Math.min(a, b), hi = Math.max(a, b);
      if (hi - lo < 1e-6) return;
      onUpdateShape(shape.id, (s) => (s.type === "parametric" || s.type === "polar"
        ? { ...s, tRange: [lo, hi] } : s));
    };
    return (
      <section className="drawer-sec">
        {head}
        <label className="param-row">
          <span>t 从</span>
          <ParamInput value={range[0]} step="0.5" positive={false} onCommit={(v) => setRange(v, range[1])} />
          <span className="param-unit" />
        </label>
        <label className="param-row">
          <span>t 到</span>
          <ParamInput value={range[1]} step="0.5" positive={false} onCommit={(v) => setRange(range[0], v)} />
          <span className="param-unit" />
        </label>
        <div className="chips">
          <button type="button" className="chip" onClick={() => setRange(0, Math.PI * 2)}>一整圈 0–2π</button>
        </div>
      </section>
    );
  }

  // 隐函数：采样框
  if (shape.type !== "implicit") return null;
  const setBox = (patch: { x?: [number, number]; y?: [number, number] }) => {
    onUpdateShape(shape.id, (s) => (s.type === "implicit" ? { ...s, ...patch } : s));
  };
  const setAxis = (axis: "x" | "y", a: number, b: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (hi - lo < 1e-6) return;
    setBox(axis === "x" ? { x: [lo, hi] } : { y: [lo, hi] });
  };
  return (
    <section className="drawer-sec">
      {head}
      <label className="param-row">
        <span>x 从</span>
        <ParamInput value={shape.xRange[0]} step="0.5" positive={false} onCommit={(v) => setAxis("x", v, shape.xRange[1])} />
        <span className="param-unit" />
      </label>
      <label className="param-row">
        <span>x 到</span>
        <ParamInput value={shape.xRange[1]} step="0.5" positive={false} onCommit={(v) => setAxis("x", shape.xRange[0], v)} />
        <span className="param-unit" />
      </label>
      <label className="param-row">
        <span>y 从</span>
        <ParamInput value={shape.yRange[0]} step="0.5" positive={false} onCommit={(v) => setAxis("y", v, shape.yRange[1])} />
        <span className="param-unit" />
      </label>
      <label className="param-row">
        <span>y 到</span>
        <ParamInput value={shape.yRange[1]} step="0.5" positive={false} onCommit={(v) => setAxis("y", shape.yRange[0], v)} />
        <span className="param-unit" />
      </label>
    </section>
  );
}

/** 角度 / 弧度：每个曲线自己记，改了立刻按新单位重算 */
export function AngleUnitSection({ shape, onUpdateShape }: Props) {
  if (!shape) return null;
  if (shape.type !== "function" && shape.type !== "parametric" && shape.type !== "polar" && shape.type !== "implicit") {
    return null;
  }
  const deg = Boolean(shape.deg);
  const set = (next: boolean) => {
    onUpdateShape(shape.id, (s) => {
      if (s.type !== "function" && s.type !== "parametric" && s.type !== "polar" && s.type !== "implicit") return s;
      if (!next) {
        const copy = { ...s };
        delete copy.deg;
        return copy;
      }
      return { ...s, deg: true };
    });
  };
  return (
    <section className="drawer-sec">
      <h3>角度单位</h3>
      <div className="chips">
        <button type="button" className={`chip${deg ? "" : " on"}`} onClick={() => set(false)}>弧度</button>
        <button type="button" className={`chip${deg ? " on" : ""}`} onClick={() => set(true)}>角度</button>
      </div>
      <p className="drawer-hint">选角度时 sin / cos / tan 的参数按度算（sin 30 = 0.5）；每个图形各自记住，旧图不受影响</p>
    </section>
  );
}
