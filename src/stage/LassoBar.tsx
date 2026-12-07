/**
 * 套索框选操作条：有选中时提供 复制/剪切/删除；
 * 剪贴板非空时保留「粘贴」——剪切或删除后选择清空，但内容仍可贴回。
 */
interface Props {
  count: number;
  clipCount: number;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onClear: () => void;
  /** 选中的两条曲线之间做填充 */
  onFillBetween?: () => void;
  /** 求选中两条曲线的交点 */
  onIntersect?: () => void;
  /** 选中一条曲线时标出它的零点 */
  onZeros?: () => void;
  /** 选中一条曲线时标出它的极值点 */
  onExtrema?: () => void;
  /** 选中三个点时按焦点作椭圆 / 双曲线（前两个是焦点，第三个是经过的点） */
  onEllipse?: (() => void) | undefined;
  onHyperbola?: (() => void) | undefined;
  /** 选中一个点 + 一条线时作抛物线（点为焦点，线为准线） */
  onParabola?: (() => void) | undefined;
  /** 选中两个点（其中一个是线上点）时作轨迹 */
  onLocus?: (() => void) | undefined;
  /** 选中两个以上封闭图形时作挖空填充 */
  onHoles?: (() => void) | undefined;
}

export function LassoBar({ count, clipCount, onCopy, onCut, onPaste, onDelete, onClear, onFillBetween, onIntersect, onZeros, onExtrema, onEllipse, onHyperbola, onParabola, onLocus, onHoles }: Props) {
  if (count === 0 && clipCount === 0) return null;
  return (
    <div className="lasso-bar" role="toolbar" aria-label="框选操作">
      <span className="lasso-count">{count > 0 ? `已选 ${count}` : `剪贴板 ${clipCount} 条`}</span>
      {count > 0 ? (
        <>
          <button type="button" onClick={onCopy}>复制</button>
          <button type="button" onClick={onCut}>剪切</button>
          {onFillBetween && count >= 2 ? (
            <button type="button" onClick={onFillBetween}>填充之间</button>
          ) : null}
          {onIntersect && count >= 2 ? (
            <button type="button" onClick={onIntersect}>求交点</button>
          ) : null}
          {onZeros && count >= 1 ? (
            <button type="button" onClick={onZeros}>零点</button>
          ) : null}
          {onExtrema && count >= 1 ? (
            <button type="button" onClick={onExtrema}>极值</button>
          ) : null}
          {onEllipse ? <button type="button" onClick={onEllipse}>作椭圆</button> : null}
          {onHyperbola ? <button type="button" onClick={onHyperbola}>作双曲线</button> : null}
          {onParabola ? <button type="button" onClick={onParabola}>作抛物线</button> : null}
          {onLocus ? <button type="button" onClick={onLocus}>作轨迹</button> : null}
          {onHoles ? <button type="button" onClick={onHoles}>挖空填充</button> : null}
          <button type="button" className="danger" onClick={onDelete}>删除</button>
          <button type="button" onClick={onClear}>取消</button>
        </>
      ) : null}
      {clipCount > 0 ? (
        <button type="button" onClick={onPaste}>粘贴</button>
      ) : null}
    </div>
  );
}
