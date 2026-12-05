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
}

export function SolidStage({
  solid, onPick, onParam, onReady, dark = false, onExportPng, onNet,
  panelSide = "right", panelOpen = true, onTogglePanel, display, vertexLabels = false,
}: Props) {
  const meta = solid ? SOLID_LIBRARY.find((m) => m.kind === solid.kind) : null;
  // 半透明（默认，能看见背面结构）/ 实体（隐藏棱用虚线）
  const [mode, setMode] = useState<SolidMode>("ghost");
  // 截面：null = 不画；axis 水平用 y，过轴用 z
  const [cut, setCut] = useState<{ axis: "y" | "z"; at: number } | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  return (
    <div className="solid-stage" data-side={panelSide} data-open={panelOpen ? "true" : "false"}>
      <div className="solid-canvas-area">
        {solid && meta ? (
          <SolidView
            solid={solid}
            section={cut}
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
                  </div>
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

              {/* 体积与表面积跟着参数实时算，做题时直接抄；有截面时补一行截面面积 */}
              <p className="solid-metrics">{metricsText(solid)}</p>
              {cut ? (
                <p className="solid-metrics">
                  截面 S = {(Math.round(sectionArea(sectionPoints(solid, cut), cut.axis) * 100) / 100).toFixed(2)}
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
