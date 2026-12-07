/**
 * 3D 舞台：左边（或右边）是模型画布，参数面板贴在另一侧，可一键收起。
 * 与 2D 画布共用同一块「舞台」区域，切换时不改变窗口布局。
 *
 * 为什么这么排：面板在 420px 宽时，模型和参数竖排会互相挤；
 * 改成「画布铺满 + 参数浮在侧边」，画布始终是满宽，收起后就是一整块。
 */
import { useState } from "react";

import type { SolidKind, SolidShape } from "../model/types";
import { SolidView, type SolidMode } from "../solid/SolidView";
import { ParamNumber } from "./ParamNumber";
import { SOLID_LIBRARY } from "../solid/solids";
import { metricsText } from "../solid/metrics";
import { sectionArea, sectionPoints, supportsSection } from "../solid/section";
import { hasNet } from "../solid/net";
import { sectionPickPoints, sectionThroughPoints } from "../solid/planeSection";
import { makeSpatialPoint } from "../solid/spatial";
import { SpatialSection } from "./SpatialSection";
import type { SpatialPoint } from "../model/types";

interface Props {
  solid: SolidShape | null;
  dark?: boolean;
  onPick: (kind: SolidKind) => void;
  onParam: (key: string, value: number) => void;
  onReady: (capture: () => string) => void;
  /** 导出当前 3D 视图为 PNG */
  onExportPng?: () => void;
  /** 生成展开图画进 2D 画布 */
  onNet?: (solid: SolidShape) => void;
  /** 参数面板贴哪一侧（模型在另一侧） */
  panelSide?: "left" | "right";
  /** 参数面板是否展开 */
  panelOpen?: boolean;
  onTogglePanel?: () => void;
  /** 3D 场景显示开关（网格 / 坐标轴 / 棱线） */
  display?: { grid: boolean; axes: boolean; edges: boolean };
  /** 模型顶点字母（跟随「自动标顶点字母」开关） */
  vertexLabels?: boolean;
  /** 空间点变更（棱上取点 / 删除） */
  onSpatial?: (points: SpatialPoint[]) => void;
  /** 3D 字母字号变更 */
  onLabelSize?: ((size: number) => void) | undefined;
}

/** 一圈（或多圈）平面多边形在空间里的面积 */
function loopsArea(loops: { x: number; y: number; z: number }[][] | null): number {
  let total = 0;
  for (const pts of loops ?? []) {
    if (pts.length < 3) continue;
    let ax = 0, ay = 0, az = 0;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      ax += a.y * b.z - a.z * b.y;
      ay += a.z * b.x - a.x * b.z;
      az += a.x * b.y - a.y * b.x;
    }
    total += Math.hypot(ax, ay, az) / 2;
  }
  return total;
}

export function SolidStage({
  solid, onPick, onParam, onReady, dark = false, onExportPng, onNet,
  panelSide = "right", panelOpen = true, onTogglePanel, display, vertexLabels = false, onSpatial, onLabelSize,
}: Props) {
  const meta = solid ? SOLID_LIBRARY.find((m) => m.kind === solid.kind) : null;
  // 半透明（默认，能看见背面结构）/ 实体（隐藏棱用虚线）
  const [mode, setMode] = useState<SolidMode>("ghost");
  // 截面：null = 不画；axis 水平用 y，过轴用 z
  const [cut, setCut] = useState<{ axis: "y" | "z"; at: number } | null>(null);
  /** 过三点截面：三个顶点的序号；null 表示没用这个模式 */
  const [threePoint, setThreePoint] = useState<[number, number, number] | null>(null);
  /** 画布取点：点棱或面就落一个空间点 */
  const [pickMode, setPickMode] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  const picks = solid ? sectionPickPoints(solid) : [];
  const toV = (i: number) => picks[i]?.p ?? { x: 0, y: 0, z: 0 };
  const loops = solid && threePoint && picks.length >= 3
    ? sectionThroughPoints(solid, toV(threePoint[0]), toV(threePoint[1]), toV(threePoint[2]))
    : null;

  return (
    <div className="solid-stage" data-side={panelSide} data-open={panelOpen ? "true" : "false"}>
      <div className="solid-canvas-area">
        {solid && meta ? (
          <SolidView
            solid={solid}
            section={threePoint ? null : cut}
            sectionLoops={loops}
            height="auto"
            editable
            onParam={(key, value) => onParam(key, value)}
            onReady={onReady}
            mode={mode}
            resetSignal={resetSignal}
            dark={dark}
            grid={display?.grid}
            axes={display?.axes}
            edges={display?.edges}
            vertexLabels={vertexLabels}
            pickMode={pickMode}
            onSpatialPick={(pick) => {
              if (!solid || !onSpatial) return;
              const point = makeSpatialPoint(solid, { ...pick, ...(pick.kind === "face" ? { kind: "face" as const } : {}) });
              onSpatial([...(solid.spatial ?? []), point]);
            }}
          />
        ) : (
          <p className="empty">选一个立体模型开始构图</p>
        )}
      </div>

      {/* 收起/展开把手：贴着面板那一侧的边，收起后依然看得见 */}
      {onTogglePanel ? (
        <button
          type="button"
          className={`solid-panel-tab${panelOpen ? " open" : ""}`}
          onClick={onTogglePanel}
          aria-label={panelOpen ? "收起参数面板" : "展开参数面板"}
          aria-expanded={panelOpen}
          title={panelOpen ? "收起参数面板（只留模型）" : "展开参数面板"}
        >{panelOpen ? "›" : "‹"}</button>
      ) : null}

      <aside className={`solid-panel${panelOpen ? "" : " closed"}`} aria-label="立体参数">
        <div className="solid-panel-body">
          <div className="solid-models">
            {SOLID_LIBRARY.map((m) => (
              <button
                key={m.kind}
                type="button"
                className={`solid-card${solid?.kind === m.kind ? " active" : ""}`}
                onClick={() => onPick(m.kind)}
              >
                <span className="solid-icon">{m.icon}</span>
                <span>{m.name}</span>
              </button>
            ))}
          </div>

          {solid && meta ? (
            <>
              <div className="solid-toolbar">
                <div className="seg small" role="group" aria-label="显示方式">
                  <button className={mode === "ghost" ? "on" : ""} onClick={() => setMode("ghost")}>透明</button>
                  <button className={mode === "solid" ? "on" : ""} onClick={() => setMode("solid")}>实体</button>
                </div>
                <button type="button" className="chip" onClick={() => setResetSignal((n) => n + 1)}>复位视角</button>
                {onExportPng ? (
                  <button type="button" className="chip" onClick={onExportPng}>导出 PNG</button>
                ) : null}
                {onNet && hasNet(solid.kind) ? (
                  <button type="button" className="chip" onClick={() => onNet(solid)}>展开图</button>
                ) : null}
              </div>

              <div className="params">
                {meta.params.map((p) => (
                  <label key={p.key} className="param-row">
                    <span>{p.label}</span>
                    <input
                      type="range" min={p.min} max={p.max} step={p.step}
                      value={solid.params[p.key] ?? p.default}
                      onChange={(e) => onParam(p.key, Number(e.target.value))}
                    />
                    <ParamNumber
                      value={solid.params[p.key] ?? p.default}
                      step={p.step}
                      decimals={p.step < 1 ? 2 : 1}
                      min={p.min}
                      max={p.max}
                      ariaLabel={p.label}
                      onCommit={(v) => onParam(p.key, v)}
                    />
                  </label>
                ))}
              </div>

              {/* 旋转与不透明度：模型自己的外观参数 */}
              <label className="param-row">
                <span>旋转</span>
                <input type="range" min={0} max={359} step={1}
                  value={Math.round(solid.params.rotY ?? 0)}
                  onChange={(e) => onParam("rotY", Number(e.target.value))} />
                <output>{Math.round(solid.params.rotY ?? 0)}°</output>
              </label>
              <label className="param-row">
                <span>不透明度</span>
                <input type="range" min={0.15} max={1} step={0.05}
                  value={solid.params.opacity ?? 0.42}
                  onChange={(e) => onParam("opacity", Number(e.target.value))} />
                <output>{Math.round((solid.params.opacity ?? 0.42) * 100)}%</output>
              </label>

              {/* 截面：水平 / 过轴两种预设，水平面的高度可拖 */}
              {supportsSection(solid.kind) ? (
                <div className="solid-section">
                  <div className="chips">
                    <button type="button" className={`chip${cut === null ? " on" : ""}`} onClick={() => setCut(null)}>无截面</button>
                    <button type="button" className={`chip${cut?.axis === "y" ? " on" : ""}`}
                      onClick={() => setCut({ axis: "y", at: 0 })}
                    >水平截面</button>
                    <button type="button" className={`chip${cut?.axis === "z" ? " on" : ""}`}
                      onClick={() => setCut({ axis: "z", at: 0 })}
                    >过轴截面</button>
                    {picks.length >= 3 ? (
                      <button type="button" className={`chip${threePoint ? " on" : ""}`}
                        onClick={() => { setThreePoint(threePoint ? null : [0, 1, 2]); setCut(null); }}
                      >过三点</button>
                    ) : null}
                  </div>
                  {threePoint ? (
                    <div className="chips">
                      {[0, 1, 2].map((slot) => (
                        <label key={slot} className="param-row">
                          <span>点 {slot + 1}</span>
                          <select
                            className="set-select"
                            value={threePoint[slot]}
                            aria-label={`第 ${slot + 1} 个点`}
                            onChange={(e) => {
                              const next = [...threePoint] as [number, number, number];
                              next[slot] = Number(e.target.value);
                              setThreePoint(next);
                            }}
                          >
                            {picks.map((pick, i) => (
                              <option key={i} value={i}>{pick.label}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  ) : null}
                  {cut?.axis === "y" ? (
                    <label className="param-row">
                      <span>截面高度</span>
                      <input type="range" min={-2.5} max={2.5} step={0.1} value={cut.at}
                        onChange={(e) => setCut({ axis: "y", at: Number(e.target.value) })} />
                      <output>{cut.at.toFixed(1)}</output>
                    </label>
                  ) : null}
                </div>
              ) : (
                <p className="hint">圆环的截面是两圈曲线，画出来容易误读，暂不支持</p>
              )}

              {/* 空间点：棱上 / 面上 / 垂足，外加空间测量 */}
              {onSpatial ? <SpatialSection solid={solid} onSpatial={onSpatial} pickMode={pickMode} onTogglePick={() => setPickMode((v) => !v)} labelSize={solid.labelSize} onLabelSize={onLabelSize} /> : null}

              <p className="solid-metrics">{metricsText(solid)}</p>
              {cut || (threePoint && loops) ? (
                <p className="solid-metrics">
                  截面 S = {(Math.round((threePoint ? loopsArea(loops) : sectionArea(sectionPoints(solid, cut!), cut!.axis)) * 100) / 100).toFixed(2)}
                </p>
              ) : null}
              <p className="hint">拖动蓝色圆点改尺寸（数值会实时显示） · 单指旋转 · 双指缩放</p>
            </>
          ) : (
            <p className="hint">先在上面选一个模型</p>
          )}
        </div>
      </aside>
    </div>
  );
}
