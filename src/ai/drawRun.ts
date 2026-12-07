/**
 * 把 AI 写下的绘图命令变成真实图形。
 *
 * 曲线类交给现有的 parseFormula：它认参数方程、圆、椭圆、极坐标、隐函数与显函数，
 * 所以 AI 写 `x^2+y^2=4` 也会得到圆。每个图形都带 `ai` 标记并落在 AI 图层上，
 * 在数量、坐标范围与区间上都有硬上限，超出一条命令就整块拒绝，原因交回给模型。
 */
import { parseFormula } from "../model/formula";
import { buildConstruct } from "../model/construct";
import type { ConstructKind } from "../model/construct";
import { AI_LAYER } from "../model/layers";
import { newId, type Shape } from "../model/types";
import { parseDraw, type DrawArg, type DrawCommand } from "./drawGrammar";

export const DRAW_MAX_PER_BLOCK = 12;
export const AI_MAX_SHAPES = 200;
/** 坐标或参数的绝对值上限，防止模型写出 1e9 这类会把画布撑坏的值 */
export const MAX_ABS = 10000;
const DEFAULT_COLOR = "#2563eb";

export interface DrawRunResult {
  shapes: Shape[];
  errors: string[];
  view: [number, number, number, number] | null;
  clearAi: boolean;
}

function textArg(cmd: DrawCommand, index: number): string {
  const value = cmd.args[index];
  if (typeof value !== "string") throw new Error(`命令参数类型不对：${cmd.name}`);
  return value;
}

function numArg(cmd: DrawCommand, index: number): number {
  const value: DrawArg | undefined = cmd.args[index];
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > MAX_ABS) {
    throw new Error(`数值超出范围：${cmd.name}`);
  }
  return value;
}

function expectArgs(cmd: DrawCommand, count: number): void {
  if (cmd.args.length !== count) throw new Error(`命令参数个数不对：${cmd.name}`);
}

function withAi<T extends { id: string }>(shape: T): Shape {
  return { ...shape, ai: true, layer: AI_LAYER } as unknown as Shape;
}

/** 曲线类命令统一走 parseFormula；失败时抛出带原因的 Error */
function curve(cmd: DrawCommand, input: string): Shape {
  const result = parseFormula(input, DEFAULT_COLOR);
  if (result.kind === "error") {
    throw new Error(`无法识别的公式：${input}：${result.message}`);
  }
  return withAi(result.shape);
}

function runCommand(cmd: DrawCommand, names: Map<string, Shape>): { shape?: Shape; view?: [number, number, number, number]; name?: string } {
  switch (cmd.name) {
    case "func": {
      expectArgs(cmd, 1);
      return { shape: curve(cmd, textArg(cmd, 0)) };
    }
    case "param": {
      expectArgs(cmd, 4);
      const xExpr = textArg(cmd, 0);
      const yExpr = textArg(cmd, 1);
      const from = numArg(cmd, 2);
      const to = numArg(cmd, 3);
      if (from >= to) throw new Error("区间起点必须小于终点");
      const shape = curve(cmd, `x=${xExpr},y=${yExpr}`);
      if (shape.type !== "parametric") throw new Error("无法识别的参数方程");
      return { shape: { ...shape, tRange: [from, to] } };
    }
    case "polar": {
      expectArgs(cmd, 3);
      const expr = textArg(cmd, 0);
      const from = numArg(cmd, 1);
      const to = numArg(cmd, 2);
      if (from >= to) throw new Error("区间起点必须小于终点");
      const shape = curve(cmd, `r=${expr}`);
      if (shape.type !== "polar") throw new Error("无法识别的极坐标方程");
      return { shape: { ...shape, tRange: [from, to] } };
    }
    case "point": {
      const named = typeof cmd.args[0] === "string";
      expectArgs(cmd, named ? 3 : 2);
      if (named) {
        const x = numArg(cmd, 1);
        const y = numArg(cmd, 2);
        const shape = withAi({ id: newId("point"), type: "point", x, y, color: DEFAULT_COLOR } as Shape);
        return { shape, name: textArg(cmd, 0) };
      }
      const x = numArg(cmd, 0);
      const y = numArg(cmd, 1);
      return {
        shape: withAi({
          id: newId("pt"),
          type: "point",
          x,
          y,
          color: DEFAULT_COLOR,
        }),
      };
    }
    case "line": {
      const named = typeof cmd.args[0] === "string";
      expectArgs(cmd, named ? 5 : 4);
      if (named) {
        const x1 = numArg(cmd, 1);
        const y1 = numArg(cmd, 2);
        const x2 = numArg(cmd, 3);
        const y2 = numArg(cmd, 4);
        const shape = withAi({ id: newId("line"), type: "line", x1, y1, x2, y2, color: DEFAULT_COLOR } as Shape);
        return { shape, name: textArg(cmd, 0) };
      }
      const x1 = numArg(cmd, 0);
      const y1 = numArg(cmd, 1);
      const x2 = numArg(cmd, 2);
      const y2 = numArg(cmd, 3);
      return {
        shape: withAi({
          id: newId("ln"),
          type: "line",
          x1,
          y1,
          x2,
          y2,
          color: DEFAULT_COLOR,
        }),
      };
    }
    case "view": {
      expectArgs(cmd, 4);
      const xMin = numArg(cmd, 0);
      const xMax = numArg(cmd, 1);
      const yMin = numArg(cmd, 2);
      const yMax = numArg(cmd, 3);
      if (xMin >= xMax || yMin >= yMax) throw new Error("视口区间起点必须小于终点");
      return { view: [xMin, xMax, yMin, yMax] };
    }
    case "text": {
      expectArgs(cmd, 3);
      const text = textArg(cmd, 0);
      const x = numArg(cmd, 1);
      const y = numArg(cmd, 2);
      return {
        shape: withAi({
          id: newId("tx"),
          type: "text",
          x,
          y,
          text,
          size: 0.9,
          color: DEFAULT_COLOR,
          align: "left",
        }),
      };
    }
    case "midpoint":
    case "perp":
    case "parallel":
    case "foot":
    case "circle3":
    case "inter": {
      const kindMap: Record<string, ConstructKind> = {
        midpoint: "midpoint",
        perp: "perpendicular",
        parallel: "parallel",
        foot: "foot",
        circle3: "circle3",
        inter: "intersection",
      };
      const spec = { midpoint: 3, perp: 4, parallel: 4, foot: 4, circle3: 4, inter: 3 }[cmd.name]!;
      expectArgs(cmd, spec);
      const name = textArg(cmd, 0);
      const picked: Shape[] = [];
      for (let i = 1; i < spec; i += 1) {
        const label = textArg(cmd, i);
        const shape = names.get(label);
        if (!shape) throw new Error(`找不到图形 ${label}：先用 point("${label}", x, y) 或 line("${label}", …) 画出来`);
        picked.push(shape);
      }
      const made = buildConstruct(kindMap[cmd.name]!, picked, DEFAULT_COLOR, {}, AI_LAYER);
      if (!made) throw new Error(`构造失败：${cmd.name} 的参数不匹配`);
      return { shape: withAi(made), name };
    }
    case "center": {
      expectArgs(cmd, 5);
      const name = textArg(cmd, 0);
      const pts = [1, 2, 3].map((i) => {
        const label = textArg(cmd, i);
        const shape = names.get(label);
        if (!shape) throw new Error(`找不到图形 ${label}`);
        return shape;
      });
      const kind = textArg(cmd, 4);
      if (!["centroid", "circumcenter", "incenter", "orthocenter"].includes(kind)) {
        throw new Error("center 的最后一个参数只能是 centroid / circumcenter / incenter / orthocenter");
      }
      const made = buildConstruct("triangleCenter", pts, DEFAULT_COLOR, { center: kind as "centroid" }, AI_LAYER);
      if (!made) throw new Error("构造失败：center 需要三个点");
      return { shape: withAi(made), name };
    }
    default:
      throw new Error(`不认识的命令：${cmd.name}`);
  }
}

export function runDraw(source: string, existingAiCount: number): DrawRunResult {
  const doc = parseDraw(source);
  const errors = doc.errors.map((e) => `第 ${e.line} 行：${e.message}`);
  const commands = doc.commands;

  if (commands.some((c) => c.name === "clear_ai")) {
    if (commands.length > 1) return { shapes: [], errors: [...errors, "clear_ai 必须单独一个块"], view: null, clearAi: false };
    if (errors.length > 0) return { shapes: [], errors, view: null, clearAi: false };
    return { shapes: [], errors: [], view: null, clearAi: true };
  }

  const shapes: Shape[] = [];
  /** 名字 → 图形：构造命令靠它引用前面画好的点和线 */
  const names = new Map<string, Shape>();
  let view: [number, number, number, number] | null = null;
  for (const cmd of commands) {
    try {
      const out = runCommand(cmd, names);
      if (out.shape) shapes.push(out.shape);
      if (out.shape && out.name) names.set(out.name, out.shape);
      if (out.view) view = out.view;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }

  if (errors.length > 0) return { shapes: [], errors, view: null, clearAi: false };
  if (shapes.length > DRAW_MAX_PER_BLOCK) {
    return { shapes: [], errors: [`一个绘图块最多 ${DRAW_MAX_PER_BLOCK} 个图形`], view: null, clearAi: false };
  }
  if (existingAiCount + shapes.length > AI_MAX_SHAPES) {
    return { shapes: [], errors: [`AI 图层的图形不能超过 ${AI_MAX_SHAPES} 个`], view: null, clearAi: false };
  }
  return { shapes, errors: [], view, clearAi: false };
}
