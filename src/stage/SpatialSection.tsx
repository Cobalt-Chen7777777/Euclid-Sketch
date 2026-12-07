/**
 * 立体模型上的「空间点」面板：棱上点、面上点、垂足，外加三维距离与夹角。
 * 点全都挂在模型上，改参数就滑动，删模型自然一起没。
 */
import type { SolidShape, SpatialPoint } from "../model/types";
import { angle3, distance3, edgeLabel, makeSpatialPoint, solidEdges, solidFaces, spatialLabel, spatialPositions, supportsSurface } from "../solid/spatial";

interface Props {
  solid: SolidShape;
  onSpatial: (points: SpatialPoint[]) => void;
  /** 画布取点模式：在模型上点一下直接落点 */
  pickMode?: boolean;
  onTogglePick?: () => void;
  /** 3D 字母字号（顶点与空间点共用） */
  labelSize?: number | undefined;
  onLabelSize?: ((size: number) => void) | undefined;
}

export function SpatialSection({ solid, onSpatial, pickMode = false, onTogglePick, labelSize, onLabelSize }: Props) {
  const points = solid.spatial ?? [];
  const edges = solidEdges(solid);
  const faces = solidFaces(solid);
  const canSurface = supportsSurface(solid);
  // 圆柱、圆锥、圆台没有棱和平面面片，但能在表面上取点
  if (edges.length === 0 && faces.length === 0 && !canSurface) return null;

  const update = (id: string, patch: Partial<SpatialPoint>) =>
    onSpatial(points.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const remove = (id: string) => onSpatial(points.filter((p) => p.id !== id));

  // 字母在建点时定下并存在点里：删掉中间的点，后面的字母不会往前挪
  const name = (i: number) => spatialLabel(solid, i);
  const pos = spatialPositions(solid);
  const dist = pos.length >= 2 ? distance3(pos[0]!, pos[1]!) : null;
  const ang = pos.length >= 3 ? angle3(pos[0]!, pos[1]!, pos[2]!) : null;

  return (
    <div className="solid-section">
      <p className="drawer-sub">空间点</p>
      <div className="chips">
        {edges.length > 0 ? (
          <button type="button" className="chip"
            onClick={() => onSpatial([...points, makeSpatialPoint(solid, { edge: 0, t: 0.5 })])}
          >棱上</button>
        ) : null}
        {onTogglePick ? (
          <button type="button" className={`chip${pickMode ? " on" : ""}`} onClick={onTogglePick}
            title="打开后在模型上点棱或面，直接落一个空间点"
          >{pickMode ? "点模型取点…" : "画布取点"}</button>
        ) : null}
        {faces.length > 0 ? (
          <button type="button" className="chip"
            onClick={() => onSpatial([...points, makeSpatialPoint(solid, { kind: "face", face: 0, u: 0.5, v: 0.5 })])}
          >面上</button>
        ) : null}
        {supportsSurface(solid) ? (
          <button type="button" className="chip"
            onClick={() => onSpatial([...points, makeSpatialPoint(solid, { kind: "surface", angle: 0, t: 0.5 })])}
          >表面</button>
        ) : null}
        {points.length > 0 && edges.length > 0 ? (
          <button type="button" className="chip"
            onClick={() => onSpatial([...points, makeSpatialPoint(solid, { kind: "foot", from: points[0]!.id, edge: 0 })])}
          >垂足</button>
        ) : null}
      </div>

      {points.map((sp, i) => (
        <div key={sp.id} className="param-row">
          <input
            className="sp-label-input"
            value={sp.label ?? name(i)}
            maxLength={3}
            aria-label={`${name(i)} 的字母`}
            onChange={(e) => update(sp.id, { label: e.target.value })}
          />
          {sp.kind === "face" ? (
            <>
              <select className="set-select" value={sp.face ?? 0} aria-label={`${name(i)} 所在的面`}
                onChange={(e) => update(sp.id, { face: Number(e.target.value) })}>
                {faces.map((_, k) => <option key={k} value={k}>面 {k + 1}</option>)}
              </select>
              <input type="range" min={0} max={1} step={0.02} value={sp.u ?? 0.5} aria-label={`${name(i)} 面内横向`}
                onChange={(e) => update(sp.id, { u: Number(e.target.value) })} />
              <input type="range" min={0} max={1} step={0.02} value={sp.v ?? 0.5} aria-label={`${name(i)} 面内纵向`}
                onChange={(e) => update(sp.id, { v: Number(e.target.value) })} />
            </>
          ) : sp.kind === "surface" ? (
            <span className="sp-row-controls">
              <span className="sp-sub">
                <span>角度</span>
                <input
                  type="range" min={0} max={6.28} step={0.02} value={sp.angle ?? 0}
                  aria-label={`${name(i)} 方位角`}
                  onChange={(e) => update(sp.id, { angle: Number(e.target.value) })}
                />
                <output>{Math.round(((sp.angle ?? 0) * 180) / Math.PI)}°</output>
              </span>
              <span className="sp-sub">
                <span>母线</span>
                <input
                  type="range" min={0} max={1} step={0.01} value={sp.t ?? 0.5}
                  aria-label={`${name(i)} 沿母线的位置`}
                  onChange={(e) => update(sp.id, { t: Number(e.target.value) })}
                />
                <output>{Math.round((sp.t ?? 0.5) * 100)}%</output>
              </span>
            </span>
          ) : sp.kind === "foot" ? (
            <>
              <select className="set-select" value={sp.from ?? ""} aria-label={`${name(i)} 从哪个点投下来`}
                onChange={(e) => update(sp.id, { from: e.target.value })}>
                {points.filter((q) => q.id !== sp.id && q.kind !== "foot").map((q) => (
                  <option key={q.id} value={q.id}>{name(points.indexOf(q))}</option>
                ))}
              </select>
              <select className="set-select" value={sp.edge ?? 0} aria-label={`${name(i)} 投到哪条棱`}
                onChange={(e) => update(sp.id, { edge: Number(e.target.value) })}>
                {edges.map((_, k) => <option key={k} value={k}>{edgeLabel(solid, k)}</option>)}
              </select>
            </>
          ) : (
            <>
              <select className="set-select" value={sp.edge ?? 0} aria-label={`${name(i)} 所在的棱`}
                onChange={(e) => update(sp.id, { edge: Number(e.target.value) })}>
                {edges.map((_, k) => <option key={k} value={k}>{edgeLabel(solid, k)}</option>)}
              </select>
              <input type="range" min={0} max={1} step={0.01} value={sp.t ?? 0.5} aria-label={`${name(i)} 在棱上的位置`}
                onChange={(e) => update(sp.id, { t: Number(e.target.value) })} />
            </>
          )}
          <button type="button" className="fnpad-del" aria-label={`删除 ${name(i)}`} onClick={() => remove(sp.id)}>✕</button>
        </div>
      ))}

      {onLabelSize ? (
        <label className="param-row">
          <span>字母大小</span>
          <input
            type="range" min={10} max={20} step={1} value={labelSize ?? 12}
            aria-label="3D 字母大小"
            onChange={(e) => onLabelSize(Number(e.target.value))}
          />
          <output>{labelSize ?? 12}px</output>
        </label>
      ) : null}

      {dist !== null ? (
        <p className="solid-metrics">
          {name(0)}{name(1)} = {dist.toFixed(2)}
          {ang !== null ? ` · ∠${name(1)} = ${((ang * 180) / Math.PI).toFixed(1)}°` : ""}
        </p>
      ) : null}
    </div>
  );
}
