/** 图形的一句话描述（图形列表与批注文本共用） */
import type { Shape } from "./types";
import { describeRegion } from "./region";
import { describeDef } from "./def";
import { encodeSketch, decodeSketch } from "../io/sketchCodec";
import { decodeBase64, encodeBase64 } from "../io/base64";

/** 图形在清单里的名字：优先用画布上的顶点字母，没有就叫「图形」 */
function nameOf(shapes: Shape[], id: string): string {
  const label = shapes.find((s) => s.type === "text" && s.anchor?.shapeId === id && s.anchor.role.startsWith("vertex:"));
  return label && label.type === "text" ? label.text : "图形";
}

export function describeShape(s: Shape): string {
  switch (s.type) {
    case "coord": return "坐标系";
    case "region": return `区域 ${describeRegion(s)}`;
    case "function":
      return s.pieces && s.pieces.length > 0
        ? `分段函数（${s.pieces.length} 段）`
        : (s.source ? `函数 ${s.source}` : `函数 ${s.expr}`);
    case "circle": return s.source ? `圆 ${s.source}` : `圆 (${s.cx.toFixed(1)},${s.cy.toFixed(1)}) r=${s.r.toFixed(1)}`;
    case "ellipse": return `椭圆 (${s.cx.toFixed(1)},${s.cy.toFixed(1)}) a=${s.rx.toFixed(1)} b=${s.ry.toFixed(1)}`;
    case "arc": return `圆弧 r=${s.r.toFixed(1)} ${(s.startAngle * 180 / Math.PI).toFixed(0)}°~${(s.endAngle * 180 / Math.PI).toFixed(0)}°`;
    case "rect": return `矩形 (${s.x1.toFixed(1)},${s.y1.toFixed(1)})→(${s.x2.toFixed(1)},${s.y2.toFixed(1)})`;
    case "polygon": return `${s.sides}边形 r=${s.r.toFixed(1)}`;
    case "ray": return `射线 (${s.x1.toFixed(1)},${s.y1.toFixed(1)})→`;
    case "parametric": return `x=${s.xExpr}, y=${s.yExpr}`;
    case "polar": return `极坐标 r = ${s.expr}`;
    case "implicit": return s.source ? `方程 ${s.source}` : `F(x,y)=0`;
    case "point": return `点 (${s.x.toFixed(1)},${s.y.toFixed(1)})`;
    case "line": return "线段";
    case "ink": return `笔迹（${s.points.length} 点）`;
    case "poly": {
      const labels = { star: "星形", rhombus: "菱形", trapezoid: "梯形", arrow: "箭头", irregular: "多边形" } as const;
      return labels[s.kind];
    }
    case "angle": {
      const a = Math.abs(((s.a2 - s.a1) * 180) / Math.PI);
      const deg = a > 180 ? 360 - a : a;
      return `角 ${deg.toFixed(1)}°`;
    }
    case "solid": return `立体模型 ${s.kind}`;
    case "text": return s.latex ? `公式 ${s.text}` : `文字「${s.text.replace(/\n/g, " ")}」`;
    default: return "图形";
  }
}

/** 批注正文：整份草图清单（写入卡片用）——分组结构化，函数带可复现公式 */
export function buildSketchReport(shapes: Shape[]): string {
  const total = shapes.filter((s) => s.type !== "coord").length;
  const lines: string[] = [`【Euclid Sketch 草图 · 共 ${total} 项】`];

  const section = (title: string, items: string[]) => {
    if (items.length === 0) return;
    lines.push("", `〔${title}〕`, ...items.map((t, i) => `${i + 1}. ${t}`));
  };

  const fns: string[] = [];
  const geos: string[] = [];
  const imgs: string[] = [];
  const inks: string[] = [];
  const solids: string[] = [];
  for (const s of shapes) {
    if (s.type === "coord") continue;
    // 圆心 / 顶点这些跟着图形走的点不单独列：列出来只会把清单撑长
    if (s.type === "point" && s.def && (s.def.kind === "center" || s.def.kind === "shapeVertex")) continue;
    if (s.type === "function") {
      fns.push(`f(x) = ${s.source || s.expr}（可在插件函数面板复现）`);
    } else if (s.type === "parametric") {
      fns.push(`参数方程 x=${s.xExpr}, y=${s.yExpr}`);
    } else if (s.type === "image") {
      imgs.push(`题目/素材底图（${Math.round(s.w)}×${Math.round(s.h)} 世界单位${s.locked ? "，已锁定" : ""}）`);
    } else if (s.type === "ink") {
      inks.push(`手写笔迹（${s.points.length} 个采样点）`);
    } else if (s.type === "solid") {
      solids.push(`${describeShape(s)} ${JSON.stringify(s.params)}`);
    } else {
      const relation = describeDef(s, (id) => nameOf(shapes, id));
      geos.push(relation ? `${relation} ${describeShape(s)}` : describeShape(s));
    }
  }
  section("函数曲线（可在插件中复现）", fns);
  section("几何图形", geos);
  section("图片", imgs);
  section("手写笔迹", inks);
  section("立体模型", solids);

  lines.push("", "草图配图：请用插件「导出 PNG」保存，再在 MN 里作为图片或子卡插图插入。");
  const data = encodeSketch(shapes);
  if (data && data.length <= MAX_DATA_CHARS) {
    lines.push("", `${DATA_MARK}${encodeBase64(data)}`);
  }
  return lines.join("\n");
}

/** 批注里可还原数据行的标记 */
export const DATA_MARK = "〔草图数据〕";

/** 一行数据最多这么多字符：批注太长在 MN 里不好看，也怕撞上接口上限 */
const MAX_DATA_CHARS = 6000;

/** 从批注文字里取出图形数据；没有或读不出返回 null */
export function parseSketchReport(text: string): Shape[] | null {
  const at = text.indexOf(DATA_MARK);
  if (at < 0) return null;
  const rest = text.slice(at + DATA_MARK.length);
  const line = rest.split("\n")[0] ?? "";
  const b64 = line.trim();
  if (!b64) return null;
  const json = decodeBase64(b64);
  return json ? decodeSketch(json) : null;
}
