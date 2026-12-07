/**
 * 抽屉里的「标注」一节：给选中的图形挂长度 / 半径 / 面积 / 坐标标签，
 * 选中文字时可以转角度。标签本身是文字图元，锚在图形上，图形一动就跟着走。
 */
import type { Shape } from "../model/types";
import { hasLabel, labelRolesFor } from "../model/labels";

const STEP = Math.PI / 12; // 15°

interface Props {
  shape: Shape | null;
  shapes: Shape[];
  onUpdateShape: (id: string, updater: (s: Shape) => Shape) => void;
  onToggleLabel: (shapeId: string, role: string) => void;
  /** 给曲线上取的点画切线 */
  onTangent?: (pointId: string) => void;
}

export function LabelSection({ shape, shapes, onUpdateShape, onToggleLabel, onTangent }: Props) {
  if (!shape) return null;
  const roles = labelRolesFor(shape);
  const isText = shape.type === "text";
  const onCurve = shape.type === "point" && Boolean(shape.on);
  if (roles.length === 0 && !isText && !onCurve) return null;

  const rotate = (delta: number) => {
    onUpdateShape(shape.id, (s) => (s.type === "text" ? { ...s, rot: (s.rot ?? 0) + delta } : s));
  };

  return (
    <section className="drawer-sec">
      <h3>标注</h3>
      {roles.length > 0 ? (
        <div className="chips">
          {roles.map(({ role, label }) => {
            const on = hasLabel(shapes, shape.id, role);
            return (
              <button
                key={role}
                type="button"
                className={`chip${on ? " on" : ""}`}
                onClick={() => onToggleLabel(shape.id, role)}
              >{on ? `隐藏${label}` : `标${label}`}</button>
            );
          })}
        </div>
      ) : null}
      {onCurve && onTangent ? (
        <div className="chips">
          <button type="button" className="chip" onClick={() => onTangent(shape.id)}>画切线</button>
        </div>
      ) : null}
      {isText ? (
        <label className="param-row">
          <span>字号</span>
          <input
            type="range" min={0.4} max={3} step={0.1} value={shape.size}
            aria-label="字号"
            onChange={(e) => onUpdateShape(shape.id, (s) => (s.type === "text" ? { ...s, size: Number(e.target.value) } : s))}
          />
          <output>{shape.size.toFixed(1)}</output>
        </label>
      ) : null}
      {isText ? (
        <div className="chips">
          <button type="button" className="chip" onClick={() => rotate(-STEP)}>逆时针 15°</button>
          <button type="button" className="chip" onClick={() => rotate(STEP)}>顺时针 15°</button>
          <button type="button" className="chip"
            onClick={() => onUpdateShape(shape.id, (s) => (s.type === "text" ? { ...s, rot: 0 } : s))}
          >不旋转</button>
        </div>
      ) : null}
      <p className="drawer-hint">
        {isText ? "文字可以转任意角度，导出时按旋转后的样子落图" : "数值标签锚在图形上，拖动图形会跟着；顶点字母双击可改名、可直接拖动挪位置"}
      </p>
    </section>
  );
}
