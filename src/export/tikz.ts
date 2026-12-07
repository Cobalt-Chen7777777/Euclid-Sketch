/**
 * TikZ 导出：把画布上的图形换成一段可以直接粘进 LaTeX 的 tikzpicture。
 *
 * 尺寸走和画布同一套比例：1 个数学单位 = 屏幕上那么多像素，换算成 bp 写进
 * `x=..bp, y=..bp`，所以编译出来的图与画布等比例；线宽、点半径、字号都用 bp 固定，
 * 不会跟着坐标缩放变粗变细。
 *
 * 曲线是采样成折线导出的：TikZ 没有"函数图像"，采样足够密时肉眼看不出来。
 */
import type { Viewport } from "../canvas/viewport";
import { sampleImplicit } from "../model/implicit";
import { sampleFunction, sampleParametric, samplePolar } from "../model/sampling";
import { polygonPoints } from "../model/geometry";
import { regionPolygon } from "../model/region";
import type { Point2, Shape } from "../model/types";

export interface TikzOptions {
  /** 整体放大倍数：1 = 与画布同大 */
  scale?: number;
}

export interface TikzResult {
  code: string;
  /** 没导出的图形（图片、立体模型、坐标系） */
  skipped: string[];
}

const num = (v: number): string => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};

const pt = (p: Point2): string => `(${num(p.x)},${num(p.y)})`;

/** #rgb / #rrggbb → TikZ 的 rgb 颜色 */
function colorOf(c: string | undefined): string {
  const hex = (c ?? "#1f1f1f").replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((ch) => ch + ch).join("") : hex;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return "{rgb,255:red,31;green,31;blue,31}";
  return `{rgb,255:red,${r};green,${g};blue,${b}}`;
}

function styleOf(s: Shape, extra = ""): string {
  const parts = [`color=${colorOf((s as { color?: string }).color)}`];
  if ("dashed" in s && s.dashed) parts.push("dashed");
  if (extra) parts.push(extra);
  return `[${parts.join(", ")}]`;
}

/** 文本转义：LaTeX 特殊字符加反斜杠 */
const esc = (t: string): string => t.replace(/([\\{}%&#_$])/g, "\\$1");

/** 折线转 TikZ：点数太多时按步长抽稀，路径不至于长到没法读 */
function polyline(points: Point2[], limit = 240): Point2[] {
  if (points.length <= limit) return points;
  const step = Math.ceil(points.length / limit);
  const out = points.filter((_, i) => i % step === 0);
  const last = points[points.length - 1];
  if (last && out[out.length - 1] !== last) out.push(last);
  return out;
}

/** 把一条采样曲线按大跳变（间断点）切成若干段 */
function splitAtJumps(points: Point2[], maxJump: number): Point2[][] {
  const out: Point2[][] = [];
  let cur: Point2[] = [];
  for (const p of points) {
    const prev = cur[cur.length - 1];
    if (prev && (Math.hypot(p.x - prev.x, p.y - prev.y) > maxJump || !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
      if (cur.length > 1) out.push(cur);
      cur = [];
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    }
    cur.push(p);
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

export function toTikz(shapes: Shape[], view: Viewport, opts: TikzOptions = {}): TikzResult {
  const scale = opts.scale ?? 1;
  const worldWidth = Math.max(1e-6, view.xRange[1] - view.xRange[0]);
  const pxPerUnit = view.width / worldWidth;
  // 1 bp ≈ 1.333 px（96dpi），所以 px → bp 乘 0.75
  const unit = Math.max(0.2, Math.round(pxPerUnit * 0.75 * scale * 100) / 100);
  const maxJump = (view.yRange[1] - view.yRange[0]) * 1.5;

  const lines: string[] = [
    `% Euclid Sketch TikZ 导出`,
    `\\begin{tikzpicture}[x=${unit}bp, y=${unit}bp, line width=0.8bp, line cap=round, line join=round]`,
  ];
  const skipped: string[] = [];

  for (const s of shapes) {
    switch (s.type) {
      case "coord":
        break;
      case "point":
        lines.push(`  \\fill${styleOf(s)} ${pt({ x: s.x, y: s.y })} circle [radius=1.6bp];`);
        break;
      case "line":
      case "ray":
        lines.push(`  \\draw${styleOf(s)} ${pt({ x: s.x1, y: s.y1 })} -- ${pt({ x: s.x2, y: s.y2 })};`);
        break;
      case "circle":
        lines.push(`  \\draw${styleOf(s)} ${pt({ x: s.cx, y: s.cy })} circle [radius=${num(s.r)}];`);
        break;
      case "ellipse":
        lines.push(`  \\draw${styleOf(s)} ${pt({ x: s.cx, y: s.cy })} ellipse [x radius=${num(s.rx)}, y radius=${num(s.ry)}];`);
        break;
      case "rect":
        lines.push(`  \\draw${styleOf(s)} ${pt({ x: s.x1, y: s.y1 })} rectangle ${pt({ x: s.x2, y: s.y2 })};`);
        break;
      case "arc": {
        const start = { x: s.cx + s.r * Math.cos(s.startAngle), y: s.cy + s.r * Math.sin(s.startAngle) };
        const a0 = (s.startAngle * 180) / Math.PI;
        const a1 = (s.endAngle * 180) / Math.PI;
        lines.push(`  \\draw${styleOf(s)} ${pt(start)} arc [radius=${num(s.r)}, start angle=${num(a0)}, end angle=${num(a1)}];`);
        break;
      }
      case "polygon": {
        const pts = polygonPoints(s);
        lines.push(`  \\draw${styleOf(s)} ${pts.map(pt).join(" -- ")} -- cycle;`);
        break;
      }
      case "poly": {
        const pts = s.points;
        if (pts.length < 2) break;
        const closed = s.kind !== "irregular" || s.closed !== false;
        lines.push(`  \\draw${styleOf(s)} ${polyline(pts).map(pt).join(" -- ")}${closed ? " -- cycle" : ""};`);
        break;
      }
      case "ink": {
        const pts = polyline(s.points);
        if (pts.length < 2) break;
        lines.push(`  \\draw${styleOf(s)} ${pts.map(pt).join(" -- ")};`);
        break;
      }
      case "function": {
        for (const seg of splitAtJumps(sampleFunction(s, 400), maxJump)) {
          lines.push(`  \\draw${styleOf(s)} ${polyline(seg).map(pt).join(" -- ")};`);
        }
        break;
      }
      case "parametric": {
        for (const seg of splitAtJumps(sampleParametric(s, 400), maxJump)) {
          lines.push(`  \\draw${styleOf(s)} ${polyline(seg).map(pt).join(" -- ")};`);
        }
        break;
      }
      case "polar": {
        for (const seg of splitAtJumps(samplePolar(s), maxJump)) {
          lines.push(`  \\draw${styleOf(s)} ${polyline(seg).map(pt).join(" -- ")};`);
        }
        break;
      }
      case "implicit": {
        for (const [a, b] of sampleImplicit(s)) {
          lines.push(`  \\draw${styleOf(s)} ${pt(a)} -- ${pt(b)};`);
        }
        break;
      }
      case "angle": {
        const arm = (len: number, ang: number) => pt({ x: s.vx + len * Math.cos(ang), y: s.vy + len * Math.sin(ang) });
        lines.push(`  \\draw${styleOf(s)} (${num(s.vx)},${num(s.vy)}) -- ${arm(s.len ?? 2, s.a1)};`);
        lines.push(`  \\draw${styleOf(s)} (${num(s.vx)},${num(s.vy)}) -- ${arm(s.len2 ?? 2, s.a2)};`);
        break;
      }
      case "region": {
        const opacity = Math.round((s.opacity ?? 0.18) * 100) / 100;
        if (s.mode === "parts") {
          const parts = (s.parts ?? []).filter((part) => part.length >= 3);
          if (parts.length === 0) break;
          const paths = parts.map((part) => `${part.map(pt).join(" -- ")} -- cycle`).join(" ");
          lines.push(`  \\fill[color=${colorOf(s.color)}, opacity=${opacity}, even odd rule] ${paths};`);
        } else {
          const { points } = regionPolygon(s, view);
          if (points.length < 3) break;
          lines.push(`  \\fill[color=${colorOf(s.color)}, opacity=${opacity}] ${points.map(pt).join(" -- ")} -- cycle;`);
        }
        break;
      }
      case "text": {
        const anchor = s.align === "center" ? "base" : s.align === "right" ? "east" : "west";
        const body = s.latex ? `$${s.text}$` : esc(s.text);
        lines.push(`  \\node[anchor=${anchor}, inner sep=1pt, color=${colorOf(s.color)}] at ${pt({ x: s.x, y: s.y })} {${body}};`);
        break;
      }
      default:
        skipped.push(s.type);
        break;
    }
  }

  lines.push("\\end{tikzpicture}");
  return { code: lines.join("\n"), skipped: [...new Set(skipped)] };
}
