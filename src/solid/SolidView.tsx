/* eslint-disable no-restricted-globals, no-restricted-syntax -- Three.js 需命令式挂载 canvas 与访问渲染 API */
/**
 * Three.js 立体模型视图。
 * 支持触控旋转/缩放（OrbitControls），参数变化时重建几何体，
 * 通过 onReady 暴露截图方法用于 PNG 导出。
 */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { SolidShape } from "../model/types";
import { blockHostTouch } from "../touchGuard";
import { useSolidHandles } from "./useSolidHandles";
import { modelVertices } from "./vertexLabels";
import { sectionPoints, type SectionPlane } from "./section";

/** ghost：半透明面 + 棱线；solid：不透明面 + 可见棱实线 + 隐藏棱虚线 */
export type SolidMode = "ghost" | "solid";

interface Props {
  solid: SolidShape;
  /** 固定像素高；传 "auto" 时跟随父容器（面板拖大，3D 跟着变大） */
  height?: number | "auto";
  onReady?: (capture: () => string) => void;
  /** 显示模式，默认半透明（能看到背面结构，符合几何图示习惯） */
  mode?: SolidMode;
  /** 变化时把相机复位到初始视角 */
  resetSignal?: number;
  /** 深色主题：场景底色、网格与坐标轴都要跟着变 */
  dark?: boolean;
  /** 拖动模型上的手柄改参数（不传则只看不能改） */
  onParam?: (key: string, value: number) => void;
  /** 是否显示可拖手柄 */
  editable?: boolean;
  /** 截面：与轴垂直的水平面或过轴的竖直面；不传则不画 */
  section?: SectionPlane | null;
  /** 顶点字母（A/B/C…）：正方体、长方体、棱锥这类位置确定的模型才标 */
  vertexLabels?: boolean | undefined;
  /** 场景辅助：网格 / 坐标轴 / 棱线，默认都显示 */
  grid?: boolean | undefined;
  axes?: boolean | undefined;
  edges?: boolean | undefined;
}

interface SceneRefs {
  scene: THREE.Scene;
  group: THREE.Group;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  renderer: THREE.WebGLRenderer;
}

const LETTERS = "ABCDEFGHIJKL";

/** 按截面顶点数补/删字母 span（位置每帧由 animate 里投影写进去） */
function syncSectionLabels(
  count: number,
  layer: React.RefObject<HTMLDivElement | null>,
  anchors: React.RefObject<HTMLSpanElement[]>,
): void {
  const box = layer.current;
  if (!box) return;
  while (box.children.length > count) box.removeChild(box.lastChild!);
  while (box.children.length < count) {
    const span = document.createElement("span");
    span.className = "solid-label";
    span.textContent = LETTERS[box.children.length] ?? "";
    box.appendChild(span);
  }
  anchors.current = [...box.children] as HTMLSpanElement[];
}


/** 按顶点数补/删字母 span；位置每帧由 syncVertexLabels 投影写入 */
function syncVertexLetters(count: number, layer: React.RefObject<HTMLDivElement | null>): void {
  const box = layer.current;
  if (!box) return;
  while (box.children.length > count) box.removeChild(box.lastChild!);
  const letters = "ABCDEFGHIJKLMNOP";
  while (box.children.length < count) {
    const span = document.createElement("span");
    span.className = "solid-label";
    const i = box.children.length;
    span.textContent = i < letters.length ? letters[i]! : `${letters[i % letters.length]}${Math.floor(i / letters.length)}`;
    box.appendChild(span);
  }
}

function buildGeometry(solid: SolidShape): THREE.BufferGeometry {
  const p = solid.params;
  switch (solid.kind) {
    case "cone":
      return new THREE.ConeGeometry(p.r ?? 2, p.h ?? 3, Math.round(p.seg ?? 32));
    case "cylinder":
      return new THREE.CylinderGeometry(p.r ?? 1.5, p.r ?? 1.5, p.h ?? 3, Math.round(p.seg ?? 32));
    case "sphere":
      return new THREE.SphereGeometry(p.r ?? 2, Math.round(p.seg ?? 32), Math.round((p.seg ?? 32) / 2));
    case "pyramid":
      return new THREE.ConeGeometry(p.r ?? 2, p.h ?? 3, Math.round(p.sides ?? 4), 1);
    case "torus":
      return new THREE.TorusGeometry(p.r ?? 2, p.tube ?? 0.6, 16, Math.round(p.seg ?? 32));
    case "cube":
      return new THREE.BoxGeometry(p.a ?? 2, p.a ?? 2, p.a ?? 2);
    case "box":
      return new THREE.BoxGeometry(p.w ?? 3, p.h ?? 2, p.d ?? 1.6);
    case "frustum":
      return new THREE.CylinderGeometry(p.rTop ?? 1, p.r ?? 2, p.h ?? 3, Math.round(p.seg ?? 32));
    case "prismFrustum":
      return new THREE.CylinderGeometry(p.rTop ?? 0.9, p.r ?? 2, p.h ?? 3, Math.round(p.sides ?? 4), 1);
    case "hemisphere":
      return new THREE.SphereGeometry(p.r ?? 2, Math.round(p.seg ?? 32), Math.round((p.seg ?? 32) / 2), 0, Math.PI * 2, 0, Math.PI / 2);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

export function SolidView({
  solid, height = "auto", onReady, mode = "ghost", resetSignal = 0, dark = false,
  onParam, editable = false, section = null, grid: showGrid = true, axes: showAxes = true, edges: showEdges = true,
  vertexLabels = false,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SceneRefs | null>(null);
  const onReadyRef = useRef(onReady);
  const homeRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  /** 截面字母的容器与每帧的投影位置 */
  const labelRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLSpanElement[]>([]);
  const anchorPosRef = useRef<THREE.Vector3[]>([]);
  const vertexLayerRef = useRef<HTMLDivElement | null>(null);
  // 动画循环里读 ref，避免因为开关变化重建整个场景
  const vertexLabelsRef = useRef(vertexLabels);
  const vertexPosRef = useRef<THREE.Vector3[]>([]);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const axesRef = useRef<THREE.AxesHelper | null>(null);
  /** 相机适配：包围球半径 + 适配函数 */
  const radiusRef = useRef(2);
  const fitRef = useRef<((radius: number) => void) | null>(null);
  const [glError, setGlError] = useState(false);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  // 初始化场景（仅一次，依赖 height）
  /** 正在拖尺寸手柄：这期间不改相机距离，否则每帧缩放看起来像整体在抖 */
  const draggingRef = useRef(false);
  useEffect(() => { vertexLabelsRef.current = vertexLabels; }, [vertexLabels]);
  const handles = useSolidHandles({
    sceneRef, solid, onParam, enabled: editable && !!onParam, draggingRef,
    onDragEnd: () => { fitRef.current?.(radiusRef.current); },
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // 拦住宿主的原生触摸手势：否则在 3D 画布上拖动（旋转视角 / 拖尺寸手柄）会被当成「拖动面板窗口」，
    // 主面板就跟着手指乱跑。React 的 preventDefault 拦不住 WKWebView 里的宿主手势，必须挂原生监听。
    const releaseTouch = blockHostTouch(mount);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(dark ? "#1f1d1a" : "#f7f5f0");

    const width = mount.clientWidth || 400;
    // "auto" 时读容器真实高度，避免写死 300/320 后改动面板留白
    const boxH = height === "auto" ? mount.clientHeight || 300 : height;
    const camera = new THREE.PerspectiveCamera(45, width / boxH, 0.1, 100);
    camera.position.set(5, 4, 6);
    homeRef.current = { pos: camera.position.clone(), target: new THREE.Vector3(0, 0, 0) };

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setTimeout(() => setGlError(true), 0);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // 第三个参数 false：只改绘制缓冲，不改 canvas 的 CSS 尺寸。
    // 改 CSS 尺寸会让容器跟着变，ResizeObserver 再回调 → 就是那个 "loop completed with undelivered notifications"
    renderer.setSize(width, boxH, false);
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = true;
    controls.target.set(0, 0, 0);
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    scene.add(new THREE.AmbientLight(0xffffff, 0.78));
    const dir = new THREE.DirectionalLight(0xffffff, 0.7);
    dir.position.set(5, 8, 6);
    scene.add(dir);
    const dir2 = new THREE.DirectionalLight(0xffffff, 0.35);
    dir2.position.set(-5, 2, -4);
    scene.add(dir2);

    const grid = new THREE.GridHelper(20, 20, dark ? 0x4a453d : 0xbcb6aa, dark ? 0x39352f : 0xe0dcd2);
    grid.position.y = -2.6;
    grid.visible = showGrid;
    gridRef.current = grid;
    scene.add(grid);

    // 三轴：x 偏红、y 偏绿、z 偏蓝，与数学习惯一致，但压低饱和度避免抢主体
    const axes = new THREE.AxesHelper(3.4);
    const axisMat = axes.material as THREE.LineBasicMaterial;
    axisMat.transparent = true;
    axisMat.opacity = dark ? 0.5 : 0.35;
    axes.position.y = -2.6;
    axes.visible = showAxes;
    axesRef.current = axes;
    scene.add(axes);

    const group = new THREE.Group();
    scene.add(group);

    // 模型顶点字母：另一层 span，位置每帧按组的矩阵投影
    const vertexLayer = document.createElement("div");
    vertexLayer.className = "solid-labels";
    mount.appendChild(vertexLayer);
    vertexLayerRef.current = vertexLayer;

    // 截面顶点字母：单独一层绝对定位的 span，每帧把 3D 点投影到屏幕上
    const labelLayer = document.createElement("div");
    labelLayer.className = "solid-labels";
    mount.appendChild(labelLayer);
    labelRef.current = labelLayer;

    /** 按模型包围球与画布宽高比把相机拉到合适距离：宽屏里模型不会缩成一小块 */
    const fitTo = (radius: number) => {
      const aspect = Math.max(0.2, camera.aspect);
      const dist = Math.max(2, radius * 3.1 * Math.max(1, 1.25 / aspect));
      const dir = camera.position.clone().sub(controls.target).normalize();
      camera.position.copy(controls.target).add(dir.multiplyScalar(dist));
      controls.update();
      homeRef.current = { pos: camera.position.clone(), target: controls.target.clone() };
    };
    fitRef.current = fitTo;

    sceneRef.current = { scene, group, camera, controls, renderer };

    let raf = 0;
    const vec = new THREE.Vector3();
    const syncVertexLabels = () => {
      const layer = vertexLayerRef.current;
      if (!layer || !vertexLabelsRef.current || layer.childElementCount === 0) return;
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      const group = sceneRef.current?.group;
      if (!group) return;
      const spans = [...layer.children] as HTMLSpanElement[];
      spans.forEach((span, i) => {
        const local = vertexPosRef.current[i];
        if (!local) { span.style.display = "none"; return; }
        vec.copy(local).applyMatrix4(group.matrixWorld).project(camera);
        span.style.display = "block";
        span.style.transform = `translate(${((vec.x + 1) / 2) * w}px, ${((1 - vec.y) / 2) * h}px) translate(-50%, -140%)`;
      });
    };

    const syncLabels = () => {
      const layer = labelRef.current;
      const anchors = anchorRef.current;
      if (!layer || anchors.length === 0) return;
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      anchors.forEach((span, i) => {
        const p = anchorPosRef.current[i];
        if (!p) { span.style.display = "none"; return; }
        vec.copy(p).project(camera);
        span.style.display = "block";
        span.style.transform = `translate(${((vec.x + 1) / 2) * w}px, ${((1 - vec.y) / 2) * h}px) translate(-50%, -130%)`;
      });
    };

    const animate = () => {
      raf = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
      syncLabels();
      syncVertexLabels();
    };
    animate();

    onReadyRef.current?.(() => {
      // 导出按 2 倍像素渲染一次，再恢复原比率：插进卡片放大也不糊
      const prevRatio = renderer.getPixelRatio();
      const size = renderer.getSize(new THREE.Vector2());
      renderer.setPixelRatio(Math.max(2, prevRatio));
      renderer.setSize(size.x, size.y, false);
      controls.update();
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL("image/png");
      renderer.setPixelRatio(prevRatio);
      renderer.setSize(size.x, size.y, false);
      renderer.render(scene, camera);
      return url;
    });

    let pending = 0;
    let last = { w: width, h: boxH };
    const observer = new ResizeObserver(() => {
      // 放到下一帧处理：观察者回调里直接改尺寸会再触发观察者，浏览器会报 ResizeObserver loop
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        const w = Math.max(80, Math.round(mount.clientWidth));
        const h = height === "auto" ? Math.max(120, Math.round(mount.clientHeight)) : height;
        if (Math.abs(w - last.w) < 2 && Math.abs(h - last.h) < 2) return;
        last = { w, h };
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        if (!draggingRef.current) fitRef.current?.(radiusRef.current);
      });
    });
    observer.observe(mount);


  return () => {
      cancelAnimationFrame(raf);
      if (pending) cancelAnimationFrame(pending);
      observer.disconnect();
      controls.dispose();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      if (labelLayer.parentNode === mount) mount.removeChild(labelLayer);
      releaseTouch();
      if (vertexLayer.parentNode === mount) mount.removeChild(vertexLayer);
      vertexLayerRef.current = null;
      vertexPosRef.current = [];
      labelRef.current = null;
      anchorRef.current = [];
      anchorPosRef.current = [];
      sceneRef.current = null;
    };
  }, [height, dark, showGrid, showAxes]);

  // 视角复位
  useEffect(() => {
    const refs = sceneRef.current;
    const home = homeRef.current;
    if (!refs || !home || resetSignal === 0) return;
    refs.camera.position.copy(home.pos);
    refs.controls.target.copy(home.target);
    refs.controls.update();
  }, [resetSignal]);

  // 参数/类型/颜色变化：重建几何体
  // 显示开关：只切可见性，不重建场景
  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
    if (axesRef.current) axesRef.current.visible = showAxes;
  }, [showGrid, showAxes]);

  useEffect(() => {
    const refs = sceneRef.current;
    if (!refs) return;
    const { group } = refs;
    for (const child of [...group.children]) {
      group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        const mat = child.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    }
    const geo = buildGeometry(solid);
    const ghost = mode === "ghost";
    // 面：纸白/浅灰打底，掺一点图形颜色（14%），换色能看出来但不抢眼；深色模式底色压暗一档
    const base = new THREE.Color(dark ? 0xded8cc : 0xf8f5ee);
    const tint = new THREE.Color(solid.color);
    const fill = base.clone().lerp(tint, 0.14);
    const opacity = Math.min(1, Math.max(0.15, solid.params.opacity ?? 0.42));
    const edgeTone = dark ? 0xcfc8ba : 0x33302a;
    const mat = new THREE.MeshStandardMaterial({
      color: fill,
      metalness: 0.02,
      roughness: 0.55,
      flatShading: solid.kind === "pyramid",
      transparent: ghost,
      opacity: ghost ? opacity : 1,
      depthWrite: !ghost,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const edges = new THREE.EdgesGeometry(geo, 20);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: edgeTone, transparent: true, opacity: ghost ? 0.62 : 0.95 }),
    );
    line.visible = showEdges;
    geo.computeBoundingBox();
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    radiusRef.current = geo.boundingSphere?.radius ?? 2;
    if (!draggingRef.current) fitRef.current?.(radiusRef.current);
    if (geo.boundingBox) {
      const cy = (geo.boundingBox.min.y + geo.boundingBox.max.y) / 2;
      mesh.position.y = -cy;
      line.position.y = -cy;
    }
    group.add(mesh);

    // 实体模式下：先画一遍「全部棱线（虚线、不做深度测试）」再画一遍可见棱实线，
    // 这样被面挡住的棱呈现为虚线——教材里立体图的画法
    if (!ghost) {
      const hidden = new THREE.LineSegments(
        edges.clone(),
        new THREE.LineDashedMaterial({
          color: edgeTone, transparent: true, opacity: 0.5,
          dashSize: 0.16, gapSize: 0.12, depthTest: false,
        }),
      );
      hidden.computeLineDistances();
      hidden.position.copy(line.position);
      hidden.visible = showEdges;
      group.add(hidden);
    }
    group.add(line);

    // 截面：一圈交线 + 半透明填充（跟着几何体一起做中心偏移）
    const pts = section ? sectionPoints(solid, section) : [];
    if (pts.length >= 2) {
      const at = mesh.position.y;
      const vecs = pts.map((p) => new THREE.Vector3(p.x, p.y + at, p.z));
      group.add(new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(vecs),
        new THREE.LineBasicMaterial({ color: 0xd2563b }),
      ));
      if (vecs.length >= 3) {
        const center = vecs.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / vecs.length);
        const verts: number[] = [];
        for (let i = 0; i < vecs.length; i += 1) {
          const a = vecs[i]!;
          const b = vecs[(i + 1) % vecs.length]!;
          verts.push(center.x, center.y, center.z, a.x, a.y, a.z, b.x, b.y, b.z);
        }
        const fillGeo = new THREE.BufferGeometry();
        fillGeo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
        // 圆截面的顶点是 72 个采样点，逐个标字母会糊成一团：只在多边形截面（≤ 8 个顶点）上标
        const labelCount = vecs.length <= 8 ? vecs.length : 0;
        anchorPosRef.current = labelCount > 0 ? vecs.map((v) => v.clone()) : [];
        syncSectionLabels(labelCount, labelRef, anchorRef);
        group.add(new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({
          color: 0xd2563b, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false,
        })));
      }
    }
    if (pts.length < 2) { syncSectionLabels(0, labelRef, anchorRef); anchorPosRef.current = []; }
    // 顶点字母：按当前模型算一遍局部坐标（组会旋转，投影时再乘矩阵）
    vertexPosRef.current = vertexLabels ? modelVertices(solid).map((v) => new THREE.Vector3(v[0], v[1], v[2])) : [];
    syncVertexLetters(vertexPosRef.current.length, vertexLayerRef);

    // 模型绕竖直轴转：底面多边形的朝向也能调
    group.rotation.y = (((solid.params.rotY ?? 0) * Math.PI) / 180);
  }, [solid, mode, section, dark, showEdges, vertexLabels]);

  if (glError) {
    return <div className="solid-mount solid-error" style={{ height: height === "auto" ? "100%" : height }}>当前设备不支持 WebGL，无法显示立体模型。可尝试更新 MarginNote 或使用 2D 构图。</div>;
  }
  return (
    <div
      ref={mountRef}
      className="solid-mount"
      style={{ width: "100%", ...(height === "auto" ? {} : { height }) }}
    >
      {/* 拖动尺寸时的实时读数：手指正按着手柄，读数跟手走 */}
      {handles.active ? (
        <div className="solid-hud">
          {handles.active.label} = {handles.active.value.toFixed(2)}
        </div>
      ) : null}
    </div>
  );
}
