/**
 * 立体模型的可拖手柄：把手柄拖到哪，对应参数就变到哪。
 * 纯计算，不依赖 Three.js——SolidView 负责把 world 坐标喂进来。
 *
 * 四类语义：
 *   radial   —— 到 Y 轴的水平距离，改半径类参数（r / rTop / tube / a）
 *   vertical —— 竖直高度，改 h
 *   planar   —— 沿某一坐标轴的距离，改长宽深（box 的 w / h / d）
 *   yaw      —— 绕竖直轴的转角（模型旋转）
 *   count    —— 整数档位（边数 / 分段数），上下拖一格改一档
 */
import type { SolidShape } from "../model/types";

export interface HandleSpec {
  id: string;
  key: string;
  /** 手柄在世界坐标里的位置 */
  pos: [number, number, number];
  axis: "radial" | "vertical" | "planar-x" | "planar-y" | "planar-z" | "yaw" | "count";
  /** 手柄当前值（用于计算增量） */
  value: number;
  min: number;
  max: number;
  label: string;
  /** 只读参考点：vertical 手柄的基准高度、count 手柄的换算比例 */
  base?: number;
  /** 模型已转过的角度（度）：手柄位置跟着转，取值时要转回去 */
  yaw?: number;
}

/** 依据当前参数算出各手柄的位置与它控制的参数 */
export function buildHandles(solid: SolidShape): HandleSpec[] {
  const p = solid.params;
  const r = p.r ?? 2;
  const h = p.h ?? 3;
  const half = h / 2;
  const yaw = p.rotY ?? 0;

  const base: HandleSpec[] = [];
  switch (solid.kind) {
    case "cone":
      base.push(
        { id: "r", key: "r", pos: [r, -half, 0], axis: "radial", value: r, min: 0.5, max: 4, label: "底面半径" },
        { id: "h", key: "h", pos: [0, half, 0], axis: "vertical", value: h, min: 0.5, max: 6, label: "高", base: -half },
      );
      break;
    case "cylinder":
      base.push(
        { id: "r", key: "r", pos: [r, -half, 0], axis: "radial", value: r, min: 0.5, max: 4, label: "半径" },
        { id: "h", key: "h", pos: [r, half, 0], axis: "vertical", value: h, min: 0.5, max: 6, label: "高", base: -half },
      );
      break;
    case "sphere":
    case "hemisphere":
      // 半球几何体只占 y ∈ [0, r]，SolidView 会把它整体下移 r/2，手柄落在赤道上
      base.push({ id: "r", key: "r", pos: [r, solid.kind === "hemisphere" ? -r / 2 : 0, 0], axis: "radial", value: r, min: 0.5, max: 4, label: "半径" });
      break;
    case "pyramid":
      base.push(
        { id: "r", key: "r", pos: [r, -half, 0], axis: "radial", value: r, min: 0.5, max: 4, label: "底面半径" },
        { id: "h", key: "h", pos: [0, half, 0], axis: "vertical", value: h, min: 0.5, max: 6, label: "高", base: -half },
      );
      break;
    case "prismFrustum":
    case "frustum":
      base.push(
        { id: "r", key: "r", pos: [r, -half, 0], axis: "radial", value: r, min: 0.3, max: 4, label: "下底半径" },
        { id: "rTop", key: "rTop", pos: [p.rTop ?? 0.9, half, 0], axis: "radial", value: p.rTop ?? 0.9, min: 0.2, max: 4, label: "上底半径" },
        { id: "h", key: "h", pos: [0, half, 0], axis: "vertical", value: h, min: 0.5, max: 6, label: "高", base: -half },
      );
      break;
    case "torus":
      base.push(
        { id: "r", key: "r", pos: [r + (p.tube ?? 0.6), 0, 0], axis: "radial", value: r, min: 1, max: 4, label: "主半径" },
        { id: "tube", key: "tube", pos: [r, p.tube ?? 0.6, 0], axis: "vertical", value: p.tube ?? 0.6, min: 0.2, max: 1.5, label: "管半径", base: 0 },
      );
      break;
    case "cube": {
      const a = p.a ?? 2;
      base.push({ id: "a", key: "a", pos: [a / 2, a / 2, a / 2], axis: "radial", value: a, min: 0.5, max: 4, label: "棱长" });
      break;
    }
    case "box": {
      const w = p.w ?? 3;
      const bh = p.h ?? 2;
      const d = p.d ?? 1.6;
      base.push(
        { id: "w", key: "w", pos: [w / 2, 0, 0], axis: "planar-x", value: w, min: 0.5, max: 5, label: "长" },
        { id: "h", key: "h", pos: [0, bh / 2, 0], axis: "vertical", value: bh, min: 0.5, max: 5, label: "高", base: -bh / 2 },
        { id: "d", key: "d", pos: [0, 0, d / 2], axis: "planar-z", value: d, min: 0.5, max: 5, label: "宽" },
      );
      break;
    }
    default:
      break;
  }

  // 旋转手柄（每种立体都有）：放在底面外沿，拖它绕竖直轴转
  const rr = Math.max(1, r);
  base.push({
    id: "rotY", key: "rotY", pos: [rr * 1.2, -half, 0], axis: "yaw",
    value: yaw, min: 0, max: 359, label: "旋转",
  });
  // 整数档位：边数 / 分段数
  if (p.sides !== undefined) {
    base.push({ id: "sides", key: "sides", pos: [-rr * 1.2, half, 0], axis: "count", value: p.sides, min: 3, max: 12, label: "边数" });
  }
  if (p.seg !== undefined) {
    base.push({ id: "seg", key: "seg", pos: [-rr * 1.2, -half, 0], axis: "count", value: p.seg, min: 8, max: 64, label: "分段数" });
  }

  if (!yaw) return base;
  // 模型转过之后，手柄跟着转（取值时再转回来）
  const a = (yaw * Math.PI) / 180;
  return base.map((sp) => ({
    ...sp,
    yaw,
    pos: [
      sp.pos[0] * Math.cos(a) - sp.pos[2] * Math.sin(a),
      sp.pos[1],
      sp.pos[0] * Math.sin(a) + sp.pos[2] * Math.cos(a),
    ] as [number, number, number],
  }));
}

/** 拖动起点：整数档位与旋转要按「相对起点的位移」算，不能只看当前点 */
export interface DragOrigin {
  world: { x: number; y: number; z: number };
  value: number;
}

/** 每拖多少世界单位改一档（边数 / 分段数） */
const COUNT_STEP = 0.22;

/** 把拖到的世界坐标换算成参数值（已按 min/max 钳制） */
export function resolveValue(spec: HandleSpec, world: { x: number; y: number; z: number }, origin?: DragOrigin): number {
  // 模型转过的角度：先把点转回模型的本地坐标，平面类手柄才算得准
  let w = world;
  if (spec.yaw) {
    const a = (-spec.yaw * Math.PI) / 180;
    w = {
      x: world.x * Math.cos(a) - world.z * Math.sin(a),
      y: world.y,
      z: world.x * Math.sin(a) + world.z * Math.cos(a),
    };
  }
  let raw: number;
  switch (spec.axis) {
    case "radial":
      raw = Math.hypot(w.x, w.z);
      // box 的棱长等于对角点距离的 2/√3；其余几何体直接就是半径
      if (spec.key === "a") raw = Math.hypot(w.x, w.y, w.z) * (2 / Math.sqrt(3));
      break;
    case "vertical":
      raw = w.y - (spec.base ?? 0);
      break;
    case "planar-x":
      raw = Math.abs(w.x) * 2;
      break;
    case "planar-y":
      raw = Math.abs(w.y) * 2;
      break;
    case "planar-z":
      raw = Math.abs(w.z) * 2;
      break;
    case "yaw": {
      // 绕竖直轴转：按指针相对模型中心的方位角变化量
      const angle = (p: { x: number; z: number }) => (Math.atan2(p.z, p.x) * 180) / Math.PI;
      const from = origin ? angle(origin.world) : angle({ x: spec.pos[0], z: spec.pos[2] });
      const base = origin ? origin.value : spec.value;
      raw = base + (angle(w) - from);
      while (raw < 0) raw += 360;
      while (raw > 360) raw -= 360;
      break;
    }
    case "count": {
      if (!origin) return spec.value;
      raw = origin.value + Math.round((w.y - origin.world.y) / COUNT_STEP);
      break;
    }
    default:
      raw = spec.value;
  }
  const v = Math.min(spec.max, Math.max(spec.min, raw));
  return spec.axis === "count" ? Math.round(v) : Math.round(v * 100) / 100;
}
