/* eslint-disable no-restricted-syntax -- 色板色点要按颜色动态内联背景，其余为声明式渲染 */
/** 抽屉里的「图形颜色」：改的是当前选中这个图形的颜色，不是新图形的默认色 */
import { PALETTE, type Shape } from "../model/types";

interface Props {
  shape: Shape | null;
  onUpdateShape: (id: string, updater: (s: Shape) => Shape) => void;
}

export function ShapeColorSection({ shape, onUpdateShape }: Props) {
  if (!shape || !("color" in shape)) return null;
  const current = shape.color;
  return (
    <section className="drawer-sec">
      <h3>图形颜色</h3>
      <div className="swatches">
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            className={`swatch${current === c ? " on" : ""}`}
            style={{ background: c }}
            aria-label={`颜色 ${c}`}
            aria-pressed={current === c}
            onClick={() => onUpdateShape(shape.id, (s) => ({ ...s, color: c } as Shape))}
          />
        ))}
      </div>
      <p className="drawer-hint">只改选中这一个图形；函数、区域、文字、图元都适用</p>
    </section>
  );
}
