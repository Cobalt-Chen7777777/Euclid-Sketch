import { lazy, Suspense, useRef, useCallback, useEffect, useMemo, useState } from "react";
import { Canvas2D, type CanvasOptions, type Tool } from "./canvas/Canvas2D";
import type { Viewport } from "./canvas/viewport";
import { downloadDocument, renderExportDataUrl } from "./export/image";
import { isFormulaShape } from "./model/formula";
import {
  DEFAULT_DOCUMENT,
  type PrimitiveType,
  type Shape,
  type SketchDocument,
  type SolidKind,
  type SolidShape,
} from "./model/types";
import { createSolid } from "./solid/solids";
import { useMnContext } from "./useMnContext";
import { useResizablePanel } from "./useResizablePanel";
import { useExpandCurtain } from "./useExpandCurtain";
import { toolHasOptions } from "./stage/toolOptions";
import {
  DEFAULT_SETTINGS,
  clearStoredSettings,
  loadSettings,
  saveSettings,
  type SketchSettings,
} from "./settings/model";
import { SettingsPage } from "./settings/SettingsPage";
import { fitPanelHeight, useAutoFitHeight } from "./settings/useAutoFit";
import { PanelHeader, type PanelView } from "./PanelHeader";
import { ToolRail } from "./stage/ToolRail";
import { useAppQuickCreate } from "./useQuickCreate";
import { OptionsDrawer } from "./stage/OptionsDrawer";
import { ShapesPanel } from "./stage/ShapesPanel";
import { ShapePicker } from "./stage/ShapePicker";
import { useShapesPanel } from "./useShapesPanel";
import { useImageHydration } from "./useImageHydration";
import { FunctionPad } from "./stage/FunctionPad";
import { resolveTheme } from "./theme";
import { useLassoClipboard } from "./useLassoClipboard";
import { useHistoryShapes, useUndoHotkeys } from "./useHistoryShapes";
import { StageTopBar } from "./stage/StageTopBar";
import { ImagePreviewLayer } from "./stage/ImagePreviewLayer";
import { useCopySketch } from "./useCopySketch";
import { useLayers } from "./useLayers";
import { HiddenFileInputs } from "./HiddenFileInputs";
import { readDocumentFile } from "./io/documents";
import { useCardActions } from "./useCardActions";
import { useAi } from "./ai/useAi";
import { pageStorage } from "./ai/pageStorage";
import { TextEditorLayer } from "./stage/TextEditor";
import { useTextEditing } from "./useTextEditing";
import { loadDoc } from "./useDocAutosave";
import { useAutoVertexLabels, useLabelSync, useToggleLabel } from "./useLabels";
import { useCurveActions } from "./useCurveTools";
import { useConstruct } from "./useConstruct";
import { useShapeActions } from "./useShapeActions";
import { useAddFormula } from "./useAddFormula";
import { AutosaveNotice } from "./stage/AutosaveNotice";
import { estimateMiniSize, useMiniBarFit } from "./useMiniBarFit";
import { HistoryDialog } from "./stage/HistoryDialog";
import { CropDialog } from "./stage/CropDialog";
import { PasteImageSheet } from "./stage/PasteImageSheet";
import { useCardCropInsert } from "./useCardCropInsert";
import { useClipboardImage } from "./useClipboardImage";
import { useOpenAsMini } from "./useOpenAsMini";
import { useSettingsCloud } from "./settings/useSettingsCloud";
import { logHostEnv } from "./debug/env";
import { useImageActions } from "./useImageActions";
import { LassoBar } from "./stage/LassoBar";

const VIEW_W = 400, VIEW_H = 240;

/** AI 页按需加载：Markdown 清洗与请求逻辑不进首屏；不带 AI 的构建里整块去掉 */
const AI_ENABLED = __AI_ENABLED__;
const AiPage = AI_ENABLED ? lazy(() => import("./ai/AiPage").then((m) => ({ default: m.AiPage }))) : null;

/** 3D 舞台把 Three.js 一并带进来（约 800KB），第一次切到 3D 才加载 */
const SolidStage = lazy(() => import("./stage/SolidStage").then((m) => ({ default: m.SolidStage })));

interface AppProps {
  /** 入口传入：系统（或 MN）当前是否深色 */
  systemDark?: boolean;
  /** 入口传入：MN 自己声明的主题 */
  mnTheme?: string | null;
}

export function App({ systemDark = false, mnTheme = null }: AppProps = {}) {
  // ---- 设置：本地持久化，改一项存一项（顶点字母开关在建图形之前就要用） ----
  const [settings, setSettings] = useState<SketchSettings>(loadSettings);
  const updateSettings = useCallback((patch: Partial<SketchSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  // ---- 文档状态 ----
  const [doc, setDoc] = useState<SketchDocument>(() => loadDoc() ?? structuredClone(DEFAULT_DOCUMENT));
  /** 标签按锚点重算位置：图形一移动，顶点字母和数值标签就跟着（含隐藏状态） */
  const { shapes, rawSetShapes } = useLabelSync(doc, setDoc, settings.showVertexLabels);

  // 撤销/重做：包装 setShapes，所有改图形的操作自动进历史栈；新图形落地时补顶点字母
  const { commit, undo, redo, canUndo, canRedo, historyList, jumpBack, clearHistory } = useHistoryShapes(shapes, rawSetShapes);
  const setShapes = useAutoVertexLabels(commit, settings.autoVertexLabels);
  const onToggleLabel = useToggleLabel(setShapes);

  const [viewport, setViewport] = useState<Viewport>({
    width: VIEW_W,
    height: VIEW_H,
    xRange: [...doc.view.xRange] as [number, number],
    yRange: [...doc.view.yRange] as [number, number],
  });

  // ---- UI 状态 ----
  const [view, setView] = useState<PanelView>("canvas");
  /** 切到 AI 页之前抓的画布快照：AI 页会卸载画布，抓图只能在这一刻做 */
  const [canvasShot, setCanvasShot] = useState<string | null>(null);
  const [tab, setTab] = useState<"2d" | "fn" | "3d">("2d");
  const [tool, setTool] = useState<Tool>("select");
  const [optionsOpen, setOptionsOpen] = useState(false);
  /** 独立的「选择图形」小窗（点工具栏「全部图形」弹出） */
  const [pickerAnchor, setPickerAnchor] = useState<DOMRect | null>(null);
  const [createSize, setCreateSize] = useState({ r: 2, w: 4, h: 2.4, len: 4, deg: 60 });
  /** 绘图选项按钮的位置：抽屉贴着这个图标弹出，而不是固定贴在左边缘 */
  const [optionsAnchor, setOptionsAnchor] = useState<DOMRect | null>(null);
  // 橡皮 / 套索没有可选项：切过去时把已经开着的抽屉收起来，别让用户面对一个空面板
  const [histOpen, setHistOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formulaMsg, setFormulaMsg] = useState("");
  // 正在输入法里打字：暂停自动高度，避免键盘弹起/收起引发反复 mn.fit
  const [typing, setTyping] = useState(false);
  const [toast, setToast] = useState("");
  const [placeType, setPlaceType] = useState<PrimitiveType>("rect");
  const [solid, setSolid] = useState<SolidShape | null>(null);
  const captureRef = useRef<(() => string) | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 2200);
  }, []);

  const [currentLayer, setCurrentLayer] = useState(0);
  const layerOps = useLayers(shapes, setShapes, currentLayer, setCurrentLayer);

  // 卡片菜单命令通道的转发 ref：hook 回调只引用 ref，实际行为在后面绑定（避免闭包 TDZ）
  const cardImportRef = useRef<((nid: string) => void) | null>(null);
  const cardWriteRef = useRef<((nid: string) => void) | null>(null);

  // MN 卡片：学习集 + 焦点卡（写入/导入目标） + 能力探测 + 手动同步 + 卡片事件
  const { topic, cards, targetCard, setTargetCard, canWriteImage, refresh: refreshContext, lockTarget } = useMnContext(showToast, {
    onCommand: (id, noteid) => {
      setTargetCard(noteid);
      if (id === "import-image") cardImportRef.current?.(noteid);
      else if (id === "annotate") cardWriteRef.current?.(noteid);
      else showToast("目标卡已切换为点选的卡片");
    },
  });

  // ---- 设置：本地持久化，改一项存一项 ----
  const resetSettings = useCallback(() => {
    clearStoredSettings();
    setSettings({ ...DEFAULT_SETTINGS });
    showToast("已恢复默认设置");
  }, [showToast]);

  // 复制/导出图共用同一个底色设置，深色卡片上选「透明」不会留白块
  const { preview, copy: onCopyPng, closePreview } = useCopySketch(tab, captureRef, svgRef, shapes, (ok) =>
    showToast(ok ? "草图图片已复制：粘到别处再拿回来还能改" : "复制受限：已改为长按保存"), settings.exportBg);

  // 卡片读写与 AI 接线各自集中在一处，App 只做串联与布局
  const { onSyncTargetCard, onExportPng, onWriteToMN, onRestoreFromCard, onCopyTikz, docToExport } = useCardActions({
    shapes,
    doc,
    viewport,
    gridStep: settings.gridStep,
    tab,
    captureRef,
    svgRef,
    targetCard,
    refreshContext,
    setShapes,
    showToast,
    exportBg: settings.exportBg,
  });
  const ai = useAi({ shapes, setShapes, viewport, setViewport, targetCard, showToast, canvasShot });

  /** 切页：去 AI 页时先给画布留一张快照，供「附带画布」使用 */
  const onViewChange = useCallback((next: PanelView) => {
    if (next === "ai") {
      void renderExportDataUrl(tab, captureRef.current, svgRef.current)
        .then((r) => setCanvasShot(r.dataUrl))
        .catch(() => setCanvasShot(null));
    }
    setView(next);
  }, [tab]);

  // 从设置页改完 AI 配置后切到 AI 页：重新读一次，别用旧配置
  const reloadAiConfig = ai.reloadConfig;
  useEffect(() => {
    if (view === "ai") reloadAiConfig();
  }, [view, reloadAiConfig]);

  // 设置直接作为绘制参数的单一来源，避免画布与设置页各存一份导致不同步
  const color = settings.shapeColor;
  const penWidth = settings.penWidth;
  const placeSides = settings.polygonSides;

  const textEdit = useTextEditing({ color, layer: currentLayer, setShapes, setSelectedId });

  const canvasOptions: CanvasOptions = useMemo(() => ({
    // 空白画布 = 连网格和刻度一起关掉，只剩一张纸
    showGrid: settings.canvasBg === "coord" && settings.showGrid,
    showTicks: settings.canvasBg === "coord" && settings.showTicks,
    snapEnabled: settings.snapEnabled,
    gridStep: settings.gridStep,
    strokeWidth: settings.strokeWidth,
    eraserRadius: settings.eraserRadius,
    inkSmoothing: settings.inkSmoothing,
    specialAngleSnap: settings.specialAngleSnap, keyPoints: settings.keyPoints, keepChildren: settings.keepChildren,
    dashStyle: settings.dashStyle,
    allowTouchDraw: settings.allowTouchDraw,
    palmReject: settings.palmReject,
    debug: settings.debug,
  }), [settings]);

  // 面板尺寸记忆与收起/关闭（右下角把手拖动缩放）
  const { expandWithCurtain } = useExpandCurtain();
  const { resetSize, collapse, expand, close, onResizePointerDown, isResizing, previewSize } = useResizablePanel({
    remember: settings.rememberWindowSize,
  });
  // 收起为迷你条时暂停高度自适应，否则 mn.fit 会把迷你条撑回内容高度；拖动把手缩放时也暂停（避免 mn.fit 拉锯）
  const [collapsed, setCollapsed] = useState(false);
  useMiniBarFit(settings.miniActions.length, settings.miniOrientation === "v", collapsed);
  const autoFitRef = useAutoFitHeight(settings.autoFitHeight && !collapsed && !typing && !isResizing);
  // 快捷键（Ctrl/Cmd+Z / Shift+Z / Ctrl+Y）监听挂在面板根元素上
  useUndoHotkeys(autoFitRef, undo, redo);

  useOpenAsMini(settings, collapse, setCollapsed);

  const onCollapse = useCallback(() => {
    setCollapsed(true);
    // 与迷你条同一套栅格算出尺寸：收起只动一次尺寸，不会「先缩到一个值再跳一下」
    const bar = estimateMiniSize(settings.miniActions.length, settings.miniOrientation === "v");
    collapse({ width: bar.w, height: bar.h });
  }, [collapse, settings.miniActions.length, settings.miniOrientation]);
  /** 选图形类型：顺手清掉旧选中，否则抽屉还在给上一张图片显示参数，像「一点就跳去调图片」 */
  const choosePlaceType = useCallback((t: PrimitiveType) => { setPlaceType(t); setSelectedId(null); }, []);

  /** 切工具的统一入口：橡皮 / 套索没有「绘图选项」，切过去时把已经开着的抽屉收起 */
  const onTool = useCallback((next: Tool) => {
    setTool(next);
    setPickerAnchor(null);
    if (!toolHasOptions(next)) setOptionsOpen(false);
  }, []);

  const pickShape = useCallback((t: PrimitiveType) => { choosePlaceType(t); onTool("place"); }, [choosePlaceType, onTool]);
  const onExpand = useCallback(() => {
    setCollapsed(false);
    // 展开期间保持迷你布局，等窗口撑开到目标尺寸再切面板布局（否则内容被挤扁）
    expandWithCurtain(expand);
  }, [expand, expandWithCurtain]);

  // ---- 公式添加（由函数面板传入表达式，返回是否成功） ----
  const onAddFormula = useAddFormula({
    color, deg: settings.angleUnit === "deg", xRange: viewport.xRange as [number, number], setShapes, setTab,
    setMessage: setFormulaMsg, onToast: showToast,
  });

  // 套索多选 + 剪贴板（复制 / 剪切 / 粘贴 / 删除）
  const quickCreate = useAppQuickCreate({ viewport, color, layer: currentLayer, setShapes, onSelect: setSelectedId, onToast: showToast, keyPoints: settings.keyPoints });

  const { shapesOpen, shapesAnchor, openShapes, closeShapes, onToggleHidden } = useShapesPanel(setShapes, setSelectedId);
  const imgVersion = useImageHydration(shapes);
  const lasso = useLassoClipboard(shapes, setShapes, showToast, settings.keepChildren);
  const curveTools = useCurveActions(shapes, lasso.selectionIds, setShapes, viewport.xRange, color, showToast);
  /** 构造工具：点父图形 → 落一个带 def 的图形；作完自动回到选择工具 */
  const construct = useConstruct(shapes, setShapes, color, currentLayer, showToast, () => setTool("select"), () => { setTool("construct"); setOptionsOpen(false); });
  const lassoActions = { onZeros: curveTools.zeros, onExtrema: curveTools.extrema, ...curveTools.conicButtons };
  const shapeActions = useShapeActions(setShapes, setSelectedId, setTab, showToast, settings.keepChildren);
  const drawerActions = { onTangent: curveTools.tangent, onDerivative: curveTools.onDerivative, onIntegral: curveTools.onIntegral, onStartConstruct: construct.start, onTransform: shapeActions.transform, onCopyTikz };

  const imageInputRef = useRef<HTMLInputElement>(null);

  // 启动时把宿主环境记一行（拖拽条高度、窗口尺寸），真机排查布局用
  useEffect(() => { logHostEnv(); }, []);

  // 设置自动备份到目标卡 / 重装后自动恢复
  useSettingsCloud({ settings, targetCard, onRestore: updateSettings, onRestored: () => showToast("已从上次的卡片恢复插件设置") });

  // 卡片图插入：渲染 → 选区裁剪 → 进画布（逻辑在 useCardCropInsert）
  const { cropSrc, setCropSrc, onCropConfirm, onImportImage, onImportCardImage } = useCardCropInsert({
    viewport, color, shapes, setShapes, setSelectedId, setViewport, showToast,
    insertScale: settings.imageInsertScale,
    targetCard, refreshContext, lockTarget,
    askCardCrop: settings.askCardCrop,
  });

  const { pasteOpen, setPasteOpen, onInsertClipboardImage } = useClipboardImage({
    onFile: (file) => { void onImportImage(file); },
    showToast,
  });

  const onUpdateShape = useCallback((id: string, updater: (s: Shape) => Shape) => {
    setShapes((prev) => prev.map((s) => (s.id === id ? updater(s) : s)));
  }, [setShapes]);

  // 删除 / 虚线 / 图片锁定 / 立体展开图：集中在一处
  const { remove: onDeleteShape, toggleDashed: onToggleDashed, toggleLock: onToggleImageLock } = shapeActions;
  /** 等比缩放 / 默认大小 / 按真实比例校正（集中 hook） */
  const { onResizeImage, onFitImage, onNormalizeImage } = useImageActions(shapes, setShapes, viewport, showToast);

  // 清除所有「函数面板」绘制的图形；手画的图元/笔迹不受影响
  const onClearCurves = useCallback(() => {
    const removed = new Set(shapes.filter(isFormulaShape).map((x) => x.id));
    if (removed.size === 0) return;
    setShapes((prev) => prev.filter((x) => !removed.has(x.id)));
    setSelectedId((cur) => (cur && removed.has(cur) ? null : cur));
    showToast(`已清除 ${removed.size} 条函数曲线`);
  }, [shapes, setShapes, showToast]);

  /** 色板点击：选中图形时直接改它的颜色（同时记住为新图形默认色） */
  const onShapeColor = useCallback((c: string) => {
    updateSettings({ shapeColor: c });
    if (selectedId) {
      setShapes((prev) => prev.map((s) => (s.id === selectedId && "color" in s ? { ...s, color: c } : s)));
    }
  }, [updateSettings, selectedId, setShapes]);


  const onImportFile = useCallback(async (file: File) => {
    try {
      const parsed = await readDocumentFile(file);
      setDoc(parsed);
      setViewport({
        width: VIEW_W,
        height: VIEW_H,
        xRange: [...parsed.view.xRange] as [number, number],
        yRange: [...parsed.view.yRange] as [number, number],
      });
      setTab(parsed.shapes.some((s) => s.type === "solid") ? "3d" : "2d");
      const coordShape = parsed.shapes.find((s) => s.type === "coord");
      if (coordShape && coordShape.type === "coord") updateSettings({ gridStep: coordShape.grid });
      showToast("导入成功");
    } catch (e) {
      showToast(`导入失败：${e instanceof Error ? e.message : "未知错误"}`);
    }
  }, [updateSettings, showToast]);

  // ---- 导出 PNG / 写入批注：抽到 useCardActions ----

  // 卡片菜单命令的行为绑定：每次渲染更新 ref 指向最新闭包
  useEffect(() => {
    cardImportRef.current = (nid) => { void onImportCardImage(nid); };
    cardWriteRef.current = (nid) => { void onWriteToMN(nid); };
  });

  // 立体参数 / 空间点都是改同一个模型：形状数组里的那份也要跟着改，存档才对得上
  const patchSolid = (fn: (x: SolidShape) => SolidShape) => {
    setSolid((prev) => (prev ? fn(prev) : prev)); setShapes((prev) => prev.map((x) => (x.type === "solid" ? fn(x) : x)));
  };

  const onPickSolid = useCallback((kind: SolidKind) => {
    const next = createSolid(kind, color);
    setSolid(next);
    setShapes((prev) => [...prev.filter((x) => x.type !== "solid"), next]);
  }, [color, setShapes]);

  const resolvedTheme = resolveTheme(settings.theme, systemDark, mnTheme);

  return (
    <main className={`panel theme-${resolvedTheme}`} ref={autoFitRef}>
      <PanelHeader
        view={view}
        onViewChange={onViewChange}
        aiEnabled={AI_ENABLED}
        onCollapse={onCollapse}
        onExpand={onExpand}
        onClose={close}
        orientation={settings.miniOrientation}
        actions={settings.miniActions}
        onQuickShape={(kind) => { onExpand(); quickCreate(kind); setOptionsOpen(true); }}
        onQuickCopy={() => { void onCopyPng(); }}
        onQuickInsert={() => { void onImportCardImage(); }}
        onQuickCalc={() => { onExpand(); setView("canvas"); setTab("fn"); }}
        onQuickHistory={() => { onExpand(); setHistOpen(true); }}
        onQuickSettings={() => { onExpand(); setView("settings"); }}
      />

      <HistoryDialog open={histOpen} list={historyList} currentCount={shapes.length} currentShapes={shapes} onJump={jumpBack} onClose={() => setHistOpen(false)} onRestore={setDoc} onClearHistory={clearHistory} />
      <PasteImageSheet
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        onImage={(file) => { setPasteOpen(false); void onImportImage(file); }}
      />
      {cropSrc ? <CropDialog src={cropSrc} onCancel={() => setCropSrc(null)} onConfirm={(rect) => { void onCropConfirm(rect); }} /> : null}
      {toast ? <div className="toast" role="status">{toast}</div> : null}
      <AutosaveNotice doc={doc} onExport={() => downloadDocument(docToExport)} />
      <ImagePreviewLayer src={preview?.src ?? null} reason={preview?.reason} onClose={closePreview} onExport={() => { void onExportPng(); }} />
      {/* 窗口拖动缩放中：尺寸预览 HUD（拖动期间不调宿主接口，松手才生效） */}
      {previewSize ? (
        <div className="size-hud" role="status">
          {Math.round(previewSize.width)} × {Math.round(previewSize.height)}
        </div>
      ) : null}

      {view === "settings" ? (
        <div className="scroll">
          <SettingsPage
            onToast={showToast}
            settings={settings}
            onChange={updateSettings}
            onResetSettings={resetSettings}
            onResetWindow={() => { resetSize(); showToast("窗口尺寸已重置"); }}
            onFitNow={() => { fitPanelHeight(); showToast("已按内容调整高度"); }}
            onClearAiSessions={ai.chat.clearSessions}
            aiEnabled={AI_ENABLED}
            data={{
              topic,
              cards,
              targetCard,
              onTargetCard: setTargetCard,
              canWriteImage,
              onImport: () => fileInputRef.current?.click(),
              onExport: () => downloadDocument(docToExport),
              onExportPng,
              onWrite: () => { void onWriteToMN(); },
              onRestore: () => { void onRestoreFromCard(); },
            }}
          />
        </div>
      ) : view === "ai" && AI_ENABLED && AiPage ? (
        <Suspense fallback={<div className="ai-loading">正在加载…</div>}>
          <AiPage
            chat={ai.chat}
            config={ai.config}
            storage={pageStorage}
            onConfigSaved={ai.reloadConfig}
            dark={resolvedTheme === "dark"}
            onToCanvas={() => setView("canvas")}
            aiShapeCount={ai.aiCount}
            onWriteCard={() => { void ai.writeToCard(); }}
            cardTitle={cards.find((c) => c.noteid === targetCard)?.title ?? null}
            onToast={showToast}
            onPresetChange={ai.setActivePreset}
            onSearchChange={ai.setSearchEnabled}
          />
        </Suspense>
      ) : (
        <div className="stage">
          {tab !== "3d" ? (
            <Canvas2D key={`canvas-${imgVersion}`} shapes={shapes}
              setShapes={setShapes}
              viewport={viewport}
              setViewport={setViewport}
              tool={tool} onRequestTool={setTool} color={color}
              svgRef={svgRef}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onToast={showToast}
              dashStyle={settings.dashStyle}
              selectionIds={lasso.selectionIds}
              onSelectionChange={lasso.setSelectionIds}
              onToggleImageLock={onToggleImageLock}
              frozen={isResizing}
              placeType={placeType}
              placeSides={placeSides}
              penWidth={penWidth}
              options={canvasOptions}
              currentLayer={currentLayer}
              onRequestText={textEdit.openAt}
              onEditText={textEdit.openEdit}
              onConstructClick={construct.click}
            />
          ) : (
            <Suspense fallback={<div className="solid-loading">正在载入三维…</div>}>
              <SolidStage
                dark={resolvedTheme === "dark"}
                onExportPng={() => { void onExportPng(); }}
                solid={solid}
                onPick={onPickSolid}
                onParam={(key, value) => patchSolid((x) => ({ ...x, params: { ...x.params, [key]: value } }))} onSpatial={(points) => patchSolid((x) => ({ ...x, spatial: points }))} onLabelSize={(size) => patchSolid((x) => ({ ...x, labelSize: size }))}
                onReady={(fn) => { captureRef.current = fn; }}
                onNet={shapeActions.addNet}
                panelSide={settings.solidPanelSide}
                panelOpen={settings.solidPanelOpen}
                onTogglePanel={() => updateSettings({ solidPanelOpen: !settings.solidPanelOpen })}
                display={{ grid: settings.solidGrid, axes: settings.solidAxes, edges: settings.solidEdges }}
                vertexLabels={settings.autoVertexLabels}
              />
            </Suspense>
          )}

          <StageTopBar
            tab={tab}
            onTabChange={setTab}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
            history={{ list: historyList, count: shapes.length, onOpen: () => setHistOpen(true) }}
            onWrite={() => { void onCopyPng(); }}
            onSyncTarget={() => { void onSyncTargetCard(); }}
            cards={cards}
            targetCard={targetCard}
            topic={topic}
            canvasBg={settings.canvasBg}
            onCanvasBg={(canvasBg) => updateSettings({ canvasBg })}
            onOpenShapes={(rect) => { closeShapes(); setOptionsOpen(false); openShapes(rect); }}
            onClearShapes={() => {
              // 保留坐标系，清掉其余所有图形（之前条件写反，实际是删坐标系、留图形）
              setShapes((prev) => prev.filter((s2) => s2.type === "coord"));
              showToast("画布已清空");
            }}
          />

          {tab === "fn" ? (
            <FunctionPad
              onAdd={onAddFormula}
              onTypingChange={setTyping}
              onClose={() => setTab("2d")}
              message={formulaMsg}
              shapes={shapes}
              onDeleteShape={onDeleteShape}
              onClearCurves={onClearCurves}
              color={color}
            />
          ) : null}

          {tab !== "3d" ? (
            <>
            <ToolRail
              tool={tool}
              placeType={placeType}
              placement={settings.railPlacement} railTools={settings.railTools}
              onParamCreate={(id) => {
                onTool("place");
                setPlaceType(id as import("./model/types").PrimitiveType);
                setOptionsOpen(true);
              }}
              onTool={onTool}
              onOpenPicker={(rect) => { setPickerAnchor(rect); setSelectedId(null); }}
              onPlaceType={choosePlaceType}
              onImportImage={() => { void onImportCardImage(); }}
              optionsOpen={optionsOpen}
              onToggleOptions={(rect) => {
                // 两个浮层互斥：打开一个就收起另一个，免得叠在一起
                closeShapes();
                setOptionsOpen((v) => {
                  const next = !v;
                  setOptionsAnchor(next && rect ? rect : null);
                  return next;
                });
              }}
            />

            <LassoBar
              count={lasso.selectionIds.length}
              clipCount={lasso.clipboard.length}
              onCopy={lasso.copy}
              onCut={lasso.cut}
              onPaste={lasso.paste}
              onDelete={() => { lasso.erasePicked(); setSelectedId(null); }}
              onClear={lasso.clear}
              onFillBetween={curveTools.fillBetween} onIntersect={curveTools.intersect}
              {...lassoActions}
            />
            </>
          ) : null}

          {tab === "2d" ? (
            <p className="stage-hint">双指拖动平移 · 捏合缩放</p>
          ) : null}

          {tab === "2d" && optionsOpen ? (
            <OptionsDrawer
              anchor={optionsAnchor}
              onClose={() => setOptionsOpen(false)}
              canvasBg={settings.canvasBg}
              onCanvasBg={(canvasBg) => updateSettings({ canvasBg })}
              placeType={placeType}
              placeSides={placeSides} createSize={createSize} onCreateSize={(patch) => setCreateSize((prev) => ({ ...prev, ...patch }))}
              onPlaceSides={(n) => updateSettings({ polygonSides: n })}
              penWidth={penWidth}
              onPenWidth={(n) => updateSettings({ penWidth: n })}
              color={color}
              onColor={onShapeColor}
              shapes={shapes} selectedId={selectedId}
              onUpdateShape={onUpdateShape}
              onToggleLabel={onToggleLabel}
              {...drawerActions}
              layers={layerOps}
              currentLayer={currentLayer}
              onSelectLayer={setCurrentLayer}
              selectionIds={lasso.selectionIds.length > 0 ? lasso.selectionIds : selectedId ? [selectedId] : []}
              onResizeImage={onResizeImage} onFitImage={onFitImage} onNormalizeImage={onNormalizeImage}
              dashStyle={settings.dashStyle} onDashStyle={(dashStyle) => updateSettings({ dashStyle })}
              onExportPng={() => { void onExportPng(); }} onCopyPng={() => { void onCopyPng(); }}
              onImportImageFile={() => imageInputRef.current?.click()}
              onInsertClipboard={() => { void onInsertClipboardImage(); }}
              tool={tool}
              onQuickCreate={(kind) => { quickCreate(kind, { ...createSize, sides: placeSides }); setOptionsOpen(true); }}
              imageInsertScale={settings.imageInsertScale}
              onImageInsertScale={(imageInsertScale) => updateSettings({ imageInsertScale })}
            />
          ) : null}

          {tab === "2d" ? <ShapePicker anchor={pickerAnchor} current={placeType} onPick={pickShape} onClose={() => setPickerAnchor(null)} /> : null}

          {tab === "2d" && shapesOpen ? (
            <ShapesPanel anchor={shapesAnchor} shapes={shapes} selectedId={selectedId}
              onSelect={setSelectedId} onDeleteShape={onDeleteShape} onToggleDashed={onToggleDashed}
              onToggleImageLock={onToggleImageLock} onToggleHidden={onToggleHidden} onClose={closeShapes} />
          ) : null}

          <TextEditorLayer edit={textEdit} onTyping={setTyping} />
        </div>
      )}

      <HiddenFileInputs
        jsonInputRef={fileInputRef}
        imageInputRef={imageInputRef}
        onJsonFile={onImportFile}
        onImageFile={(f, i) => { void onImportImage(f, i); }}
      />

      {/* 右下角拖动缩放窗口；开启「跟随内容」时高度交给 mn.fit() */}
      {settings.autoFitHeight ? null : (
        <button
          type="button"
          className="resize-handle"
          aria-label="右下角拖动缩放窗口"
          title="拖动缩放；点击恢复默认尺寸"
          onPointerDown={onResizePointerDown}
        >
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <path d="M12 35C27 35 35 27 35 12" />
          </svg>
        </button>
      )}

    </main>
  );
}
