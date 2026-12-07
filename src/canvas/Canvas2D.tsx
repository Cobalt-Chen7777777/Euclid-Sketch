/** 2D 画布：SVG 渲染 + 交互（选择 / 圆规 / 绘制 / 画笔 / 橡皮 / 套索 / 角度 / 曲线；滚轮与双指缩放）。 */
/* eslint-disable no-restricted-syntax -- SVG 画布的 touch-action/cursor 需内联样式，其余为声明式渲染 */
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { CurveDraft } from "./CurveDraft";
import { useHandleDrag } from "./useHandleDrag";

import { createAngle } from "../model/angle";
import { lassoSelect, shapeBBox } from "../model/lasso";
import { moveSelection } from "./moveSelection";
import { constructPick, createByDrag, dragDerivedPoint, eraseShape, measureLine, measureWithLabel, pickOnCanvas, pickShapeAt, placePoint } from "./toolCommit";
import { isEraseable, isSelectable, sortForRender } from "../model/layers";
import { buildCurve } from "../model/curve";
import { snapWorld } from "../model/snap";
import { getHandles, hitTest, type Handle } from "../model/geometry";
import { withKeyPoints } from "../model/create";
import { appendInkSamples } from "./inkSample";
import { commitInk } from "./inkCommit";
import { registerPointer } from "./pointerBook";
import { smoothPoints } from "../model/ink";
import { clampToView } from "./viewport";
import type { InkShape, Point2, PrimitiveType, Shape, TextShape } from "../model/types";
import { ImageLockBadges } from "./imageLock";
import { ShapeLayer } from "./ShapeLayer";
import { notePointerEnd, notePointerStart, type PenState } from "./palmGuard";
import {
  fitViewport,
  panRange,
  toScreen,
  toWorld,
  zoomViewport,
  type Viewport,
} from "./viewport";
import type { DragState } from "./dragState";
import { cursorFor } from "./toolCursor";
import { textAt } from "./textPick";

export type Tool = "select" | "place" | "pen" | "eraser" | "angle" | "lasso" | "curve" | "text" | "measure" | "pick" | "construct";

/** 曲线收尾的双击判据：真机上 260ms 偏紧（笔双击常落在 280~320ms），放宽到 320ms / 1 格 */
const CURVE_DBL_MS = 320;
const CURVE_DBL_GAP = 1.0;

/** 来自设置页的画布行为开关 */
export interface CanvasOptions {
  showGrid: boolean;
  showTicks: boolean;
  snapEnabled: boolean;
  gridStep: number;
  strokeWidth: number;
  eraserRadius: number;
  inkSmoothing: boolean;
  /** 画角度时第二条边吸附到特殊角（30/45/60/90…）；keyPoints：新画的图形顺手落下关键点 */
  specialAngleSnap: boolean; keyPoints: boolean; keepChildren: boolean;
  /** 线型：画布样式开关——开启后画什么都画成虚线 */
  dashStyle: boolean;
  /** 手指触控作图：关闭后手指不能画图（双指平移缩放保留），仅 Apple Pencil / 鼠标可作图 */
  allowTouchDraw: boolean;
  /** 手掌防误触：忽略大接触面积、笔在位时的手指、以及误触产生的极短笔迹 */
  palmReject: boolean;
  /** 调试：把每次笔画的压感范围记进诊断日志（真机确认设备给不给压感用） */
  debug?: boolean;
}

interface Props {
  shapes: Shape[];
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>;
  viewport: Viewport;
  setViewport: React.Dispatch<React.SetStateAction<Viewport>>;
  /** 曲线画完请求切回选择工具（避免继续加点造成误触） */
  onRequestTool?: (tool: Tool) => void;
  tool: Tool;
  color: string;
  svgRef: React.RefObject<SVGSVGElement | null>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onToast?: (msg: string) => void;
  /** 图片锁定切换（锁定后橡皮擦不掉） */
  onToggleImageLock: (id: string) => void;
  /** 窗口拖动缩放中：冻结视口重算（SVG 自己拉伸，松手后一次算完），避免每帧全量重绘 */
  frozen?: boolean;
  /** place 工具要绘制的图元类型与边数 */
  /** 线型：画布样式开关——开启后画什么都画成虚线 */
  dashStyle: boolean;
  /** 套索/多选：当前选中的图形 id 集合 */
  selectionIds: string[];
  onSelectionChange: (ids: string[]) => void;
  placeType: PrimitiveType;
  placeSides: number;
  /** pen 工具笔宽（屏幕像素） */
  penWidth: number;
  /** 设置页下发的外观与行为开关 */
  options: CanvasOptions;
  /** 新建图形归属的图层 */
  currentLayer: number;
  /** 文字 / 构造工具的回调：点画布后交给上层处理 */
  onRequestText?: (at: Point2) => void; onEditText?: (shape: TextShape) => void; onConstructClick?: (id: string | null) => void;
  imgVersion?: number | undefined; // 图片补载后 +1，让被 memo 住的画布重绘
}

export const Canvas2D = memo(function Canvas2D(props: Props) {
  const {
    shapes, setShapes, viewport: v, setViewport, tool, color, onRequestTool,
    currentLayer,
    svgRef, selectedId, onSelect, onToast, placeType, placeSides, penWidth, options,
    selectionIds, onSelectionChange, onToggleImageLock, frozen = false, imgVersion,
    onRequestText, onEditText, onConstructClick,
  } = props;

  const [drag, setDrag] = useState<DragState>({ kind: "none" });
  // 角度工具的三步草稿：顶点 → 第一条边 → 第二条边
  const [angleDraft, setAngleDraft] = useState<{ v: Point2; arm1?: Point2; tool: Tool } | null>(null);
  const [hoverWorld, setHoverWorld] = useState<Point2 | null>(null);
  const lastCurveDown = useRef<{ at: number; x: number; y: number } | null>(null);
  const finishCurveRef = useRef<((keepTool?: boolean) => void) | null>(null);
  const pointers = useRef<Map<number, Point2>>(new Map());
  const pinch = useRef<{ dist: number; center: Point2 } | null>(null);
  /** 笔的在场状态（active / 最后一次抬起时间），由 palmGuard 维护 */
  const pen = useRef<PenState>({ active: false, lastAt: 0 });


  // WKWebView 里只有非 passive 的 touchstart 才能拦住宿主原生手势（拖窗口/滚动）。
  // React 的 onTouchStart 是 passive 的，所以这里用原生监听补一道。
  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof el.addEventListener !== "function") return;
    const block = (event: TouchEvent) => { event.preventDefault(); };
    el.addEventListener("touchstart", block, { passive: false });
    el.addEventListener("touchmove", block, { passive: false });
    return () => {
      el.removeEventListener("touchstart", block);
      el.removeEventListener("touchmove", block);
    };
  }, [svgRef]);

  // SVG preserveAspectRatio=none 会自行拉伸铺满，松手（frozen→false）时 effect 重跑，
  // 首次 schedule 立即 apply 一次——避免拖动中反复全量重绘网格与图形
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || typeof ResizeObserver !== "function") return;

    const apply = () => {
      const rect = svgEl.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) return;
      // 拖动把手缩放窗口时也要同步（frozen 只用来省掉网格重绘，不能省 viewBox）：
      // 之前 frozen 直接 return，整个拖动过程 SVG 都在被单向拉伸 —— 就是「方框畸变」。
      // 关键：先在当前帧把 viewBox 写成容器实际尺寸，再交给 React 更新 state。
      // React 的 setState 在 ResizeObserver 回调里会被调度到下一次渲染，中间那一帧
      // preserveAspectRatio="none" 会把网格/方框非等比拉伸——真机上看到的就是
      // 「缩放动画中方框畸变、圆角不连贯」。双写消除这一帧（后续渲染写入相同的值，不跳变）。
      svgEl.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
      setViewport((prev) => {
        // 阈值 0.5px：差 1px 就会被拉伸，所以不能像以前那样容忍 6px
        if (Math.abs(prev.width - rect.width) < 0.5 && Math.abs(prev.height - rect.height) < 0.5) return prev;
        // fitViewport 固定 px/单位：尺寸变化只改变「看得到多少」，图形大小与位置都不动
        return fitViewport(prev, rect.width, rect.height);
      });
    };

    // 同步 apply：ResizeObserver 回调本身在 layout 之后、paint 之前，
    // 此时 setState 能让 viewBox 与容器尺寸在同一帧对齐。
    // 之前用 rAF 合并会晚一帧 —— 那一帧里 svg 被 preserveAspectRatio=none 拉伸，
    // 表现就是「拖窗口时网格/方框突然变形一下」。
    const schedule = () => {
      apply();
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(svgEl);
    schedule();
    return () => {
      observer.disconnect();
    };
  }, [setViewport, svgRef, frozen]);

  const localPoint = useCallback((e: { clientX: number; clientY: number }): Point2 => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (v.width / rect.width), y: (e.clientY - rect.top) * (v.height / rect.height) };
  }, [svgRef, v.width, v.height]);

  const snap = useCallback(
    (world: Point2, allowGrid = true, excludeId?: string) => snapWorld(world, { shapes, v, enabled: options.snapEnabled,
      showGrid: options.showGrid, gridStep: options.gridStep }, allowGrid, excludeId),
    [shapes, v, options.snapEnabled, options.showGrid, options.gridStep]);


  /** 橡皮擦：删除命中图形（坐标轴 / 隐藏层 / 锁定图形不可删） */
  const eraseAt = useCallback((world: Point2) => {
    const tolWorld = (options.eraserRadius / v.width) * (v.xRange[1] - v.xRange[0]);
    const hit = sortForRender(shapes)
      .filter(isEraseable)
      .reverse()
      .find((s) => s.type !== "coord" && hitTest(s, world, tolWorld));
    if (hit) {
      setShapes((prev) => eraseShape(prev, hit.id, options.keepChildren));
      if (selectedId === hit.id) onSelect(null);
    }
  }, [shapes, v, setShapes, selectedId, onSelect, options.eraserRadius, options.keepChildren]);

  const hitHandle = useCallback((sp: Point2): { id: string; handle: Handle } | null => {
    if (!selectedId) return null;
    const shape = shapes.find((s) => s.id === selectedId);
    if (!shape) return null;
    for (const h of getHandles(shape, shapes)) {
      // 旋转钮会被夹在画面内（大图形时角点在屏幕外），命中判定要跟渲染保持一致
      const hs0 = toScreen(h.at, v);
      const hs = h.id === "rot" ? clampToView(hs0, v) : hs0;
      // 10px 而非 14px：Apple Pencil 落点精确，14px 时「想拖动图形」常被误判成「抓控制点」，
      // 一移动就把图形改形（手指较粗反而很少命中，所以只有笔出问题）
      if (Math.hypot(hs.x - sp.x, hs.y - sp.y) <= 10) return { id: shape.id, handle: h };
    }
    return null;
  }, [selectedId, shapes, v]);

  /** 整组拖动命中：点在包围盒内即算（比点选宽松） */
  const hitSelected = useCallback((world: Point2): boolean => {
    if (selectionIds.length === 0) return false;
    const pad = (10 / v.width) * (v.xRange[1] - v.xRange[0]);
    return [...shapes]
      .reverse()
      .some((s) => {
        if (!selectionIds.includes(s.id)) return false;
        const b = shapeBBox(s);
        return world.x >= b.x1 - pad && world.x <= b.x2 + pad && world.y >= b.y1 - pad && world.y <= b.y2 + pad;
      });
  }, [selectionIds, shapes, v]);

  /** 切走角度工具就丢掉未画完的草稿，避免切回来时旧顶点「复活」 */
  useEffect(() => { if (tool !== "angle") setAngleDraft(null); }, [tool]);

  // 面板切 tab（2D ↔ 3D ↔ 函数）会让画布卸载：把已点的曲线控制点落形，
  // 否则「画到一半切走」等于把这条曲线丢掉（真机上表现为画完就消失）
  const dragRef = useRef(drag);
  dragRef.current = drag;
  /** 当前笔画的每点压感（与 drag.points 对齐） */
  const inkPressRef = useRef<number[]>([]);
  const inkOptsRef = useRef({ color, penWidth, currentLayer, setShapes });
  inkOptsRef.current = { color, penWidth, currentLayer, setShapes };
  useEffect(() => () => {
    const d = dragRef.current;
    if (d.kind !== "curve" || d.points.length < 2) return;
    const opts = inkOptsRef.current;
    const ink = buildCurve(d.points, opts.color, opts.penWidth, d.tangents);
    if (!ink) return;
    opts.setShapes((prev) => [...prev, { ...ink, layer: opts.currentLayer }]);
  }, []);

  /** 控制点拖动：window 级监听（SVG 的 pointer capture 在 iOS 上不可靠） */
  const handleDrag = useHandleDrag({
    svgRef,
    // 排除被拖图形自身：拖端点时吸附到「自己另一端」会让图形瞬间变形
    toWorldAt: (sp, canSnap, excludeId) =>
      (canSnap ? snap(toWorld(sp, v), false, excludeId) : toWorld(sp, v)),
    setShapes,
  });

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // 切走曲线工具时把已有控制点落形，而不是直接丢掉
    // —— 此前「点一下别的工具，画好的曲线就消失」就是这里静默清空的
    if (tool !== "curve" && drag.kind === "curve") finishCurveRef.current?.();
    // 关键：画布上的拖拽必须只画图，不能让宿主把它当成「拖动面板窗口」。
    // preventDefault 让这次触摸不被宿主的原生手势接管，stopPropagation 断掉冒泡。
    e.preventDefault();
    e.stopPropagation();

    // 笔优先 + 手掌防误触：判定与诊断日志都在 palmGuard 里
    const { penInHand, ignore } = notePointerStart(e, pen.current, options.palmReject);
    if (ignore) return;

    // 捕获挂在 svg 本身：捕获在子节点上时，预览重渲染可能把节点换掉导致捕获丢失
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 指针已失效或合成事件，忽略 */ }
    const sp = localPoint(e);
    // 指针登记：笔优先、手掌不抢笔画、双指只认两根手指（规则都在 pointerBook 里）
    const reg = registerPointer(pointers.current, e, sp, drag);
    if (reg.decision === "ignore") return;
    if (reg.resetPinch) pinch.current = null;
    if (reg.pinch) pinch.current = reg.pinch;
    if (reg.decision === "pinch") {
      // 正在画曲线时双指缩放：先落形再缩放（此前直接 setDrag none，草稿跟着手势一起没了）
      if (drag.kind === "curve") finishCurveRef.current?.(true);
      else setDrag({ kind: "none" });
      return;
    }

    // 手指画图开关：关闭后手指触摸不画图（双指手势在上面已处理），只有笔/鼠标可作图
    if (e.pointerType === "touch" && !options.allowTouchDraw) return;
    // 笔在屏上或刚抬起：单指不画图，避免写字时虎口蹭出笔画。
    // 注意此时指针已经登记过，所以双指捏合缩放仍然正常。
    if (e.pointerType === "touch" && options.palmReject && penInHand) return;

    const worldRaw = toWorld(sp, v);
    // 文字工具：点一下就把锚点交给上层，编辑器在画布上方弹出
    if (tool === "text") {
      onRequestText?.(worldRaw);
      return;
    }
    // 构造工具：点中的图形交给上层当父对象，不在这里改任何坐标
    if (tool === "construct") { constructPick(shapes, worldRaw, v, onConstructClick); return; }
    // 手柄只在选择 / 曲线工具下抢：绘制工具优先画新图形，避免在旧图形上起笔时改到它
    if ((tool === "select" || tool === "curve") && selectedId) {
      const hh = hitHandle(sp);
      if (hh) { handleDrag.start(hh.id, hh.handle); return; }
    }

    if (tool === "lasso") {
      // 已有框选结果时，按住其中任意图形 → 整组拖动；否则开始新框选
      if (hitSelected(worldRaw)) {
        setDrag({ kind: "moveSel", last: worldRaw, ids: [...selectionIds] });
        return;
      }
      setDrag({ kind: "lasso", points: [worldRaw] });
      return;
    }

    if (tool === "select") {
      // 按住已框选 → 整组拖动；按住当前选中的图形 → 单图形拖动；否则清空多选并重新点选
      const tolW = (14 / v.width) * (v.xRange[1] - v.xRange[0]);
      const sel = selectedId ? shapes.find((s) => s.id === selectedId) : null;
      if (hitSelected(worldRaw)) { setDrag({ kind: "moveSel", last: worldRaw, ids: [...selectionIds] }); return; }
      if (sel && hitTest(sel, worldRaw, tolW)) { setDrag(sel.def ? { kind: "inverse", id: sel.id } : { kind: "moveSel", last: worldRaw, ids: [sel.id] }); return; }
      onSelectionChange([]);
    }

    if (tool === "eraser") {
      setDrag({ kind: "erase" });
      eraseAt(worldRaw);
      return;
    }

    if (tool === "pen") {
      inkPressRef.current = [e.pressure > 0 ? e.pressure : 0.5];
      setDrag({ kind: "ink", points: [worldRaw], startedAt: Date.now(), pointerType: e.pointerType });
      return;
    }

    if (tool === "curve") {
      // 曲线：每点一下加一个控制点；按下后拖动 = 该点的切线（钢笔手感）
      // 双击判定放在这里：第二次按下就直接收尾，避免先把一个重合点加进去再被去重删掉
      const now = Date.now();
      const w = snap(worldRaw);
      const prev = lastCurveDown.current;
      // 只有「又快又几乎落在同一点」才算双击收尾——只看时间会把正常连点吞掉
      // 双击收尾：只有已经攒够 2 个点才认；点数不够时把这一下当成正常加点（否则第二条点永远加不进去）
      const enough = drag && drag.kind === "curve" && drag.points.length >= 2;
      if (enough && prev && now - prev.at < CURVE_DBL_MS && Math.hypot(w.x - prev.x, w.y - prev.y) < CURVE_DBL_GAP) {
        lastCurveDown.current = null;
        finishCurveRef.current?.();
        return;
      }
      lastCurveDown.current = { at: now, x: w.x, y: w.y };
      setDrag((d) => (d && d.kind === "curve"
        ? { ...d, points: [...d.points, w], tangents: [...d.tangents, undefined] }
        : { kind: "curve", points: [w], tangents: [undefined] }));
      return;
    }

    if (tool === "angle") {
      // 点击推进草稿：第 1 下顶点，第 2 下定第一条边，第 3 下成角
      const world = snap(worldRaw);
      if (!angleDraft || angleDraft.tool !== tool) {
        setAngleDraft({ v: world, tool });
        onToast?.("已定顶点，再点一下定第一条边");
      } else if (!angleDraft.arm1) {
        setAngleDraft({ ...angleDraft, arm1: world });
        onToast?.("再点一下定第二条边，角度按你点的位置算");
      } else {
        // 第三次按下开始拖第二边：拖动实时预览，松手处即为边长（此前一按下就成角，拖动无效）
        setDrag({ kind: "angleArm2", v: angleDraft.v, arm1: angleDraft.arm1, current: world });
      }
      return;
    }

    // 曲线上取点：点到曲线附近就落一个点，并挂上坐标标签
    if (tool === "pick") { pickOnCanvas(shapes, worldRaw, v, setShapes, color, onToast, onSelect); return; }

    // 拖动绘制（含测量）：按下定起点，拖动决定大小，松开成图（点类型仍是单击）
    if (tool === "place" || tool === "measure") {
      const world = snap(worldRaw);
      if (tool === "place" && placeType === "point") {
        placePoint(shapes, worldRaw, world, v, color, currentLayer, setShapes, onSelect, onToast);
        return;
      }
      setDrag({ kind: "draw", start: world, current: world, raw: world });
      return;
    }


    const tolWorld = (14 / v.width) * (v.xRange[1] - v.xRange[0]);
    const hitShape = pickShapeAt(shapes, worldRaw, tolWorld);
    onSelect(hitShape ? hitShape.id : null);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const sp = localPoint(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, sp);

    if (pointers.current.size === 2 && pinch.current) {
      const vals = [...pointers.current.values()];
      const a = vals[0];
      const b = vals[1];
      if (a && b) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        // 双指几乎重合时 dist 极小，倍率会爆掉；限制单帧 [0.5, 2] 且过近不缩放
        const safePrev = Math.max(pinch.current.dist, 8);
        const safeNow = Math.max(dist, 8);
        const factor = Math.min(2, Math.max(0.5, safePrev / safeNow));
        const prevCenter = pinch.current.center;
        setViewport((prev) => {
          let next = zoomViewport(prev, center, factor);
          // 双指整体拖动：中心位移换算成世界平移，捏合与拖动可同时进行
          const spanX = next.xRange[1] - next.xRange[0];
          const spanY = next.yRange[1] - next.yRange[0];
          const dx = ((center.x - prevCenter.x) / prev.width) * spanX;
          const dy = ((center.y - prevCenter.y) / prev.height) * spanY;
          next = { ...next, xRange: panRange(next.xRange, -dx), yRange: panRange(next.yRange, dy) };
          return next;
        });
        pinch.current = { dist, center };
      }
      return;
    }

    if (drag.kind === "curve") {
      // 钢笔式：按下后拖出的方向/长度就是该点的出向切线，决定这一处曲率
      const world = toWorld(sp, v);
      const last = drag.points[drag.points.length - 1];
      if (!last) return;
      const tx = world.x - last.x;
      const ty = world.y - last.y;
      if (Math.hypot(tx, ty) <= 0.5) return;
      const tg = [...drag.tangents];
      tg[drag.points.length - 1] = { x: tx, y: ty };
      setDrag({ kind: "curve", points: drag.points, tangents: tg });
      return;
    }

    if (drag.kind === "angleArm2") {
      const world = snap(toWorld(sp, v));
      setDrag({ kind: "angleArm2", v: drag.v, arm1: drag.arm1, current: world });
      return;
    }

    if (drag.kind === "moveSel") {
      const world = toWorld(sp, v);
      if (world.x !== drag.last.x || world.y !== drag.last.y) {
        setShapes((prev) => moveSelection(prev, drag.ids, world.x - drag.last.x, world.y - drag.last.y));
        setDrag({ kind: "moveSel", last: world, ids: drag.ids });
      }
      return;
    }
    if (drag.kind === "inverse") { dragDerivedPoint(shapes, drag.id, toWorld(sp, v), setShapes); return; }

    if (drag.kind === "lasso") {
      const world = toWorld(sp, v);
      setDrag((d) => {
        if (d.kind !== "lasso") return d;
        const last = d.points[d.points.length - 1];
        if (last && Math.hypot(world.x - last.x, world.y - last.y) < 0.15) return d;
        return { ...d, points: [...d.points, world] };
      });
      return;
    }

    if (tool === "angle") {
      setHoverWorld(toWorld(sp, v));
      return;
    }

    // 手写采样要换算每个合成事件的坐标，先把 SVG 的屏幕位置取下来（事件回调返回后 currentTarget 会失效）
    const svgRect = (e.currentTarget as SVGSVGElement | null)?.getBoundingClientRect() ?? null;

    // 手写：点与压感一起收（压感存 ref，不塞进渲染状态，免得每帧多分配一次大数组）
    const ink = dragRef.current;
    if (ink.kind === "ink") {
      const native = e.nativeEvent;
      const coalesced = typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
      const pxToWorld = (v.xRange[1] - v.xRange[0]) / Math.max(1, v.width);
      const next = appendInkSamples(ink.points, inkPressRef.current, coalesced.length > 0 ? coalesced : [native],
        svgRect, sp, (q) => toWorld(q, v), pxToWorld);
      if (next.points.length !== ink.points.length) {
        inkPressRef.current = next.pressures;
        setDrag({ ...ink, points: next.points });
      }
      return;
    }

    setDrag((d) => {
      switch (d.kind) {
        case "draw": {
          const raw = toWorld(sp, v);
          return { ...d, raw, current: snap(raw) };
        }
        case "erase":
          eraseAt(toWorld(sp, v));
          return d;
        default:
          return d;
      }
    });
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    // 笔离屏：开始计算虎口误触窗口期
    notePointerEnd(e, pen.current);

    if (drag.kind === "curve") return; // 曲线逐点累积：抬笔不清空，双击才结束

    if (drag.kind === "angleArm2") {
      // 抬手位置优先：真机 pointerup 的坐标有时是 0，只有它明显可信时才用，
      // 否则退回拖动过程中最后一次已知位置（此前一律用后者，抬手瞬间会少一截，看着像「有延迟」）
      const up = localPoint(e);
      const world = Number.isFinite(up.x) && Number.isFinite(up.y) && (up.x !== 0 || up.y !== 0)
        ? snap(toWorld(up, v))
        : drag.current;
      const { shape, deg, snapped } = createAngle(drag.v, drag.arm1, world, color, options.specialAngleSnap);
      const styled = options.dashStyle ? ({ ...shape, dashed: true } as Shape) : shape;
      setShapes((prev) => [...prev, { ...styled, layer: currentLayer }]);
      onSelect(shape.id);
      setAngleDraft(null);
      onToast?.(`角度 ${deg.toFixed(1)}°${snapped ? "（已吸附特殊角）" : ""}`);
      setDrag({ kind: "none" });
      // 画完切回选择工具：否则下一次点击会开始新角度，看起来像「还得再点一下确认」
      onRequestTool?.("select");
      return;
    }

    if (drag.kind === "lasso") {
      const ids = lassoSelect(shapes.filter(isSelectable), drag.points);
      onSelectionChange(ids);
      onToast?.(ids.length > 0 ? `已框选 ${ids.length} 个图形` : "框选区域内没有图形");
    } else if (drag.kind === "draw") {
      const shape = tool === "measure" ? measureLine(drag.start, drag.current, color) : createByDrag(placeType, drag.start, drag.current, color, placeSides, shapes);
      if (shape) {
        const styled = options.dashStyle ? ({ ...shape, dashed: true } as Shape) : shape;
        setShapes((prev) => measureWithLabel([...prev, ...withKeyPoints(styled, currentLayer, options.keyPoints)], styled));
        onSelect(styled.id);
      }
    } else if (drag.kind === "ink") {
      const ink = commitInk(drag, localPoint(e), e.pressure, v, {
        color, width: penWidth, smoothing: options.inkSmoothing, palmReject: options.palmReject,
        pressures: inkPressRef.current, debug: options.debug ?? false,
      }, (sp) => toWorld(sp, v));
      if (ink) setShapes((prev) => [...prev, { ...ink, layer: currentLayer }]);
    }
    setDrag({ kind: "none" });
  };

  /** 双击（或切走工具）结束曲线：去重后落成平滑笔迹。keepTool=true 时留在曲线工具 */
  const finishCurve = (keepTool = false) => {
    const d = drag;
    if (!d || d.kind !== "curve") return;
    // 只有 1 个点就收尾等于把用户刚画的取消掉——继续等他点第二个点
    if (d.points.length < 2) {
      // 只有一个点：结束这次草稿（不清空的话切走工具后它会回来）
      setDrag({ kind: "none" });
      onToast?.("曲线至少需要 2 个控制点，已取消");
      return;
    }
    setDrag({ kind: "none" });
    // 双击结束会多落一个点：与上一个点几乎重合时丢掉，避免出现「一坨」控制点。
    // 但不能把点数降到 2 以下——否则整条曲线会被 buildCurve 判为无效而「消失」。
    const pts = [...d.points];
    const lastP = pts[pts.length - 1], prevP = pts[pts.length - 2];
    if (pts.length > 2 && lastP && prevP && Math.hypot(lastP.x - prevP.x, lastP.y - prevP.y) < 0.2) pts.pop();
    const ink = buildCurve(pts, color, penWidth, d.tangents);
    if (!ink) {
      onToast?.("曲线至少需要 2 个控制点，已取消");
      return;
    }
    if (!keepTool) onRequestTool?.("select");
    setShapes((prev) => [...prev, { ...ink, layer: currentLayer }]);
    onSelect(ink.id);
    onToast?.(`曲线完成：${ink.points.length} 个控制点，拖手柄调曲率`);
  };
  finishCurveRef.current = finishCurve;

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setViewport((prev) => zoomViewport(prev, localPoint(e), e.deltaY > 0 ? 1.1 : 0.9));
  };


  // 角度草稿预览：只定了顶点时显示一个点，定了一条边后实时预览角度
  const anglePreview: Shape | null = (() => {
    if (tool !== "angle" || !angleDraft || angleDraft.tool !== tool) return null;
    const v0 = angleDraft.v;
    if (!angleDraft.arm1) return { id: "preview-angle-v", type: "point", x: v0.x, y: v0.y, color };
    const end = drag.kind === "angleArm2" ? drag.current : hoverWorld;
    if (!end) return null;
    return createAngle(v0, angleDraft.arm1, end, color, options.specialAngleSnap).shape;
  })();

  // 拖动绘制/笔迹的实时预览
  const previewShape: Shape | null = anglePreview ?? (
    drag.kind === "draw"
      ? createByDrag(placeType, drag.start, drag.raw, color, placeSides, shapes)
      : drag.kind === "curve"
        ? (drag.points.length >= 2
            ? ({ id: "preview-curve", type: "ink", points: drag.points, color, width: penWidth, smooth: true } as Shape)
            : null)
        : drag.kind === "ink"
        ? ({
            id: "preview",
            type: "ink",
            // 预览与落笔用同一套平滑：否则抬笔瞬间笔迹会「抖一下」变样
            points: options.inkSmoothing ? smoothPoints(drag.points) : drag.points,
            color,
            width: penWidth,
          } satisfies InkShape)
        : null);

  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool !== "select") return;
    const world = toWorld(localPoint(e), v);
    const tolW = (14 / v.width) * (v.xRange[1] - v.xRange[0]);
    const hit = textAt(shapes, world, tolW);
    if (hit) onEditText?.(hit);
  };

  const cursor = cursorFor(tool);

  return (
    <div className="canvas-stage">
      <svg
        ref={svgRef}
        className="canvas-svg"
        viewBox={`0 0 ${v.width} ${v.height}`}
        preserveAspectRatio="none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
        style={{ touchAction: "none", cursor }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width={v.width} height={v.height} fill="var(--canvas-bg, #fffdf8)" />
        {drag.kind === "lasso" && drag.points.length > 1 ? (
          <polygon
            points={drag.points.map((q) => { const p2 = toScreen(q, v); return `${p2.x},${p2.y}`; }).join(" ")}
            fill="rgba(37, 99, 235, .08)"
            stroke="#2563eb"
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
        ) : null}
        {selectionIds.map((id) => {
          const sh = shapes.find((q) => q.id === id);
          if (!sh) return null;
          const b = shapeBBox(sh);
          const p1 = toScreen({ x: b.x1, y: b.y2 }, v);
          const p2 = toScreen({ x: b.x2, y: b.y1 }, v);
          return (
            <rect key={`sel-${id}`} x={p1.x} y={p1.y} width={p2.x - p1.x} height={p2.y - p1.y}
              fill="none" stroke="#2563eb" strokeWidth={1.2} strokeDasharray="4 4" opacity={0.8} />
          );
        })}
        {/* 曲线草稿：锚点 + 切线手柄实时预览（钢笔手感的关键反馈） */}
        {drag.kind === "curve" ? (
          <CurveDraft points={drag.points} tangents={drag.tangents} viewport={v} color={color} />
        ) : null}
        {/* 图片锁定徽标：点击切换橡皮保护 */}        <ShapeLayer
          shapes={shapes}
          viewport={v}
          highlightId={selectedId}
          selectionIds={selectionIds}
          lassoPoints={drag.kind === "lasso" ? drag.points : null}
          previewShape={previewShape}
          labelShape={handleDrag.dragId ? shapes.find((s2) => s2.id === handleDrag.dragId) ?? null : null}
          imgVersion={imgVersion} showGrid={options.showGrid} showTicks={options.showTicks}
          gridStep={options.gridStep}
          strokeWidth={options.strokeWidth}
          gridLite={frozen}
        />
      </svg>
      {/* 图片锁定徽标：HTML 覆盖层（SVG 内固定尺寸图形会随 viewBox 拉伸变形，锁会歪） */}
      <ImageLockBadges shapes={shapes} v={v} onToggle={onToggleImageLock} />
    </div>
  );
});
