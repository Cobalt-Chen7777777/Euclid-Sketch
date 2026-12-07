/**
 * 抽屉里的「变换」一节：给选中图形作轴对称 / 中心对称 / 旋转 / 位似的像。
 * 像是活的：带 transformed 定义，源图形一动它就跟着动。
 */
import { useState } from "react";

import type { Shape } from "../model/types";
import type { TransformOp } from "../model/transforms";

interface Props {
  shape: Shape | null;
  onTransform: (shape: Shape, op: TransformOp, k?: number) => void;
}

/** 能变换的类型（与 transforms.ts 保持一致） */
const SUPPORTED = new Set(["point", "line", "ray", "circle", "ellipse", "rect", "polygon", "poly", "ink", "arc"]);

const OPS: { op: TransformOp; label: string }[] = [
  { op: "reflectX", label: "x 轴对称" },
  { op: "reflectY", label: "y 轴对称" },
  { op: "central", label: "中心对称" },
  { op: "rotate90", label: "逆时针 90°" },
  { op: "rotate270", label: "顺时针 90°" },
];

export function TransformSection({ shape, onTransform }: Props) {
  const [k, setK] = useState(2);
  if (!shape || !SUPPORTED.has(shape.type)) return null;
  return (
    <section className="drawer-sec">
      <h3>变换</h3>
      <div className="chips">
        {OPS.map((o) => (
          <button key={o.op} type="button" className="chip" onClick={() => onTransform(shape, o.op)}>{o.label}</button>
        ))}
      </div>
      <label className="drawer-row">
        <span>位似比</span>
        <input
          type="range" min={-3} max={3} step={0.5} value={k}
          onChange={(e) => setK(Number(e.target.value))}
          aria-label="位似比"
        />
        <output>{k}</output>
      </label>
      <div className="chips">
        <button type="button" className="chip" onClick={() => onTransform(shape, "scale", k)}>作位似像</button>
      </div>
      <p className="drawer-hint">变换以原点（坐标轴交点）为基准；作出来的像跟着源图形动。</p>
    </section>
  );
}
