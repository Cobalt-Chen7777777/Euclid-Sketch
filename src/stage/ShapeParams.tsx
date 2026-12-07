/**
 * 抽屉里的「几何参数」：按选中图形类型给出能精确输入的数值。
 * 构造出来的图形（带 def）位置由父图形决定，这里不给输入框，只说明一句。
 */
import type { Shape } from "../model/types";
import { intersectionCandidates } from "../model/solve";
import { freeAncestors } from "../model/inverseDrag";
import {
  anchorOf, anchorPatch, arcAngleDeg, arcAnglePatch, arcRadiusPatch, circleRadiusPatch, ellipseRadiiPatch,
  lineLength, lineLengthPatch, polygonRadiusPatch, polygonSidesPatch, rectSizePatch,
} from "../model/paramEdits";
import { polygonToIrregular } from "../model/poly";
import { ParamInput } from "./ParamInput";
import { AngleParams } from "./AngleParams";
import { AngleDial } from "./AngleDial";
import { PolyParams } from "./PolyParams";
import { RotateDial } from "./RotateDial";

interface Props {
  shape: Shape | null;
  onUpdateShape: (id: string, updater: (s: Shape) => Shape) => void;
  /** 画布上全部图形：交点需要它来算有几个候选 */
  shapes?: Shape[];
}

/** 有几何参数可输的类型 */
const PARAM_TYPES = new Set(["line", "circle", "arc", "angle", "point", "ellipse", "rect", "polygon", "poly", "text"]);

export function ShapeParams({ shape, onUpdateShape, shapes = [] }: Props) {
  if (!shape) return null;
  if (shape.def) {
    // 交点：可能有两个候选，给一个切换
    const isIntersection = shape.def.kind === "intersection";
    const a = isIntersection ? shapes.find((s) => s.id === shape.def?.parents[0]) : undefined;
    const b = isIntersection ? shapes.find((s) => s.id === shape.def?.parents[1]) : undefined;
    const list = isIntersection ? intersectionCandidates(a, b) : [];
    const branch = Math.max(0, Math.round(Number(shape.def.params?.branch ?? 0)));
    // 拖动时动哪个自由点：有两个以上才需要选
    const ancestors = shape.type === "point" ? freeAncestors(shapes, shape.id) : [];
    const nameOf = (s: Shape): string => {
      const label = shapes.find((q) => q.type === "text" && q.anchor?.shapeId === s.id && q.anchor.role.startsWith("vertex:"));
      if (label && label.type === "text") return label.text;
      return s.type === "point" ? `(${s.x.toFixed(1)}, ${s.y.toFixed(1)})` : "图形";
    };
    return (
      <section className="drawer-sec">
        <h3>几何参数</h3>
        {list.length > 1 ? (
          <label className="param-row">
            <span>第几个</span>
            <select
              className="set-select"
              value={branch}
              aria-label="取第几个交点"
              onChange={(e) => {
                const next = Number(e.target.value);
                onUpdateShape(shape.id, (s) => (s.def
                  ? { ...s, def: { ...s.def, params: { ...s.def.params, branch: next } } }
                  : s));
              }}
            >
              {list.map((_, i) => <option key={i} value={i}>第 {i + 1} 个</option>)}
            </select>
          </label>
        ) : null}
        {ancestors.length > 1 ? (
          <label className="param-row">
            <span>拖动时动</span>
            <select
              className="set-select"
              value={shape.dragParent ?? ""}
              aria-label="拖动时移动哪个自由点"
              onChange={(e) => {
                const next = e.target.value;
                onUpdateShape(shape.id, (s) => {
                  const rest = { ...s };
                  delete rest.dragParent;
                  return next ? { ...rest, dragParent: next } : rest;
                });
              }}
            >
              <option value="">自动（离得最近的）</option>
              {ancestors.map((x) => <option key={x.id} value={x.id}>{nameOf(x)}</option>)}
            </select>
          </label>
        ) : null}
        <p className="drawer-hint">
          {list.length > 1
            ? `这个交点在 ${list.length} 个候选里取第 ${branch + 1} 个（按 x 从左到右排）。`
            : "这个图形由父图形算出来，位置不用手输；拖动父图形它就跟着动，也可以直接拖它反推。"}
        </p>
      </section>
    );
  }
  if (!PARAM_TYPES.has(shape.type)) return null;
  const anchor = anchorOf(shape);
  return (
    <section className="drawer-sec">
      <h3>几何参数</h3>
      {anchor ? (
        <>
          <label className="param-row">
            <span>位置 x</span>
            <ParamInput value={Math.round(anchor.x * 100) / 100} step="0.5" positive={false}
              onCommit={(vv) => onUpdateShape(shape.id, (s) => anchorPatch(s, "x", vv))} />
            <span className="param-unit">格</span>
          </label>
          <label className="param-row">
            <span>位置 y</span>
            <ParamInput value={Math.round(anchor.y * 100) / 100} step="0.5" positive={false}
              onCommit={(vv) => onUpdateShape(shape.id, (s) => anchorPatch(s, "y", vv))} />
            <span className="param-unit">格</span>
          </label>
        </>
      ) : null}
      {shape.type === "point" ? (
        <>
          <label className="param-row">
            <span>x</span>
            <ParamInput value={shape.x} step="0.5" positive={false}
              onCommit={(v) => onUpdateShape(shape.id, (s) => (s.type === "point" ? { ...s, x: v } : s))} />
            <span className="param-unit">格</span>
          </label>
          <label className="param-row">
            <span>y</span>
            <ParamInput value={shape.y} step="0.5" positive={false}
              onCommit={(v) => onUpdateShape(shape.id, (s) => (s.type === "point" ? { ...s, y: v } : s))} />
            <span className="param-unit">格</span>
          </label>
        </>
      ) : shape.type === "line" ? (
        <>
          <label className="param-row">
            <span>长度</span>
            <ParamInput value={lineLength(shape)} step="0.5"
              onCommit={(len) => onUpdateShape(shape.id, (s) => (s.type === "line" ? { ...s, ...lineLengthPatch(s, len) } : s))} />
            <span className="param-unit">格</span>
          </label>
          <RotateDial shape={shape} onUpdateShape={onUpdateShape} />
        </>
      ) : shape.type === "circle" ? (
        <label className="param-row">
          <span>半径</span>
          <ParamInput value={shape.r} step="0.5"
            onCommit={(r) => onUpdateShape(shape.id, (s) => (s.type === "circle" ? { ...s, ...circleRadiusPatch(r) } : s))} />
          <span className="param-unit">格</span>
        </label>
      ) : shape.type === "angle" ? (
        <AngleParams shape={shape} onUpdateShape={onUpdateShape} />
      ) : shape.type === "ellipse" ? (
        <>
          <label className="param-row">
            <span>横轴 a</span>
            <ParamInput value={shape.rx} step="0.5"
              onCommit={(v) => onUpdateShape(shape.id, (s2) => (s2.type === "ellipse" ? { ...s2, ...ellipseRadiiPatch(v, s2.ry) } : s2))} />
            <span className="param-unit">格</span>
          </label>
          <label className="param-row">
            <span>纵轴 b</span>
            <ParamInput value={shape.ry} step="0.5"
              onCommit={(v) => onUpdateShape(shape.id, (s2) => (s2.type === "ellipse" ? { ...s2, ...ellipseRadiiPatch(s2.rx, v) } : s2))} />
            <span className="param-unit">格</span>
          </label>
          <RotateDial shape={shape} onUpdateShape={onUpdateShape} />
        </>
      ) : shape.type === "rect" ? (
        <>
          <label className="param-row">
            <span>宽</span>
            <ParamInput value={Math.abs(shape.x2 - shape.x1)} step="0.5"
              onCommit={(v) => onUpdateShape(shape.id, (s2) => (s2.type === "rect" ? { ...s2, ...rectSizePatch(s2, v, Math.abs(s2.y2 - s2.y1)) } : s2))} />
            <span className="param-unit">格</span>
          </label>
          <label className="param-row">
            <span>高</span>
            <ParamInput value={Math.abs(shape.y2 - shape.y1)} step="0.5"
              onCommit={(v) => onUpdateShape(shape.id, (s2) => (s2.type === "rect" ? { ...s2, ...rectSizePatch(s2, Math.abs(s2.x2 - s2.x1), v) } : s2))} />
            <span className="param-unit">格</span>
          </label>
          <RotateDial shape={shape} onUpdateShape={onUpdateShape} />
        </>
      ) : shape.type === "polygon" ? (
        <>
          <label className="drawer-row">
            <span>边数</span>
            <input
              type="range" min={3} max={24} step={1} value={shape.sides}
              onChange={(e) => onUpdateShape(shape.id, (s2) =>
                s2.type === "polygon" ? { ...s2, ...polygonSidesPatch(Number(e.target.value)) } : s2)}
            />
            <output>{shape.sides}</output>
          </label>
          <label className="param-row">
            <span>半径</span>
            <ParamInput value={shape.r} step="0.5"
              onCommit={(v) => onUpdateShape(shape.id, (s2) => (s2.type === "polygon" ? { ...s2, ...polygonRadiusPatch(v) } : s2))} />
            <span className="param-unit">格</span>
          </label>
          <div className="dial-row">
            <AngleDial
              deg={((Math.round((shape.rotation * 180) / Math.PI) % 360) + 360) % 360}
              onChange={(d) => onUpdateShape(shape.id, (s2) =>
                s2.type === "polygon" ? { ...s2, rotation: (d * Math.PI) / 180 } : s2)}
              label="多边形旋转角度"
            />
            <span className="drawer-hint">拖动旋钮自由旋转</span>
            <output>{((Math.round((shape.rotation * 180) / Math.PI) % 360) + 360) % 360}°</output>
          </div>
          <div className="chips">
            <button
              type="button"
              className="chip"
              title="转成每个顶点都能拖、每条边都能单独给长度的多边形"
              onClick={() => onUpdateShape(shape.id, (s2) => (s2.type === "polygon" ? polygonToIrregular(s2) : s2))}
            >边长可调</button>
          </div>
        </>
      ) : shape.type === "poly" && shape.kind === "irregular" ? (
        <PolyParams shape={shape} onUpdateShape={onUpdateShape} />
      ) : shape.type === "arc" ? (
        <>
          <label className="param-row">
            <span>半径</span>
            <ParamInput value={shape.r} step="0.5"
              onCommit={(r) => onUpdateShape(shape.id, (s) => (s.type === "arc" ? { ...s, ...arcRadiusPatch(r) } : s))} />
            <span className="param-unit">格</span>
          </label>
          <label className="param-row">
            <span>起始</span>
            <ParamInput value={arcAngleDeg(shape.startAngle)} step="5"
              onCommit={(deg) => onUpdateShape(shape.id, (s) => (s.type === "arc" ? { ...s, ...arcAnglePatch("startAngle", deg) } : s))} />
            <span className="param-unit">°</span>
          </label>
          <label className="param-row">
            <span>终止</span>
            <ParamInput value={arcAngleDeg(shape.endAngle)} step="5"
              onCommit={(deg) => onUpdateShape(shape.id, (s) => (s.type === "arc" ? { ...s, ...arcAnglePatch("endAngle", deg) } : s))} />
            <span className="param-unit">°</span>
          </label>
          <RotateDial shape={shape} onUpdateShape={onUpdateShape} />
        </>
      ) : null}
      <p className="drawer-hint">数值以网格为单位；弧的起止角按 0–360° 输入，逆时针为正</p>
    </section>
  );
}
