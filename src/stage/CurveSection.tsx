/**
 * 抽屉里的「函数分析」一节：给选中的显函数画导函数、算定积分。
 * 两条都落成普通图形（曲线 / 文字），画完能拖、能删、能导出。
 */
import type { FunctionShape, Shape } from "../model/types";

interface Props {
  shape: Shape | null;
  onDerivative: (shape: FunctionShape) => void;
  onIntegral: (shape: FunctionShape) => void;
}

export function CurveSection({ shape, onDerivative, onIntegral }: Props) {
  if (!shape || shape.type !== "function") return null;
  return (
    <section className="drawer-sec">
      <h3>函数分析</h3>
      <div className="chips">
        <button type="button" className="chip" onClick={() => onDerivative(shape)}>画导函数</button>
        <button type="button" className="chip" onClick={() => onIntegral(shape)}>定积分</button>
      </div>
      <p className="drawer-hint">
        导函数按符号求导后画成新曲线；定积分在曲线的定义域上算，没限定区间就是整段视口区间。
      </p>
    </section>
  );
}
