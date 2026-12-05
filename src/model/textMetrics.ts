/**
 * 文字图元的尺寸估算。
 *
 * SVG 里的文字只有渲染后才知道精确宽度，而命中、套索包围盒、拖动手柄都需要
 * 在纯计算层拿到尺寸。这里按「中文/全角算 1 个字宽、其余算 0.55」估算，
 * 对数学标注这类短文本足够；字号以世界单位计（1 = 一个网格高）。
 */
import type { TextShape } from "./types";

/** 行高相对字号的倍数 */
export const TEXT_LINE_HEIGHT = 1.25;
/** 基线以上的高度：字号的一部分留给字母的上半截 */
const ASCENT = 0.9;

export function textLines(text: string): string[] {
  return text.length > 0 ? text.split("\n") : [""];
}

/** 单个字符的宽度（单位：字号） */
export function charWidth(ch: string): number {
  // CJK、假名、韩文、全角标点与 emoji 按一个字宽；拉丁字母与数字窄一些
  return /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60\uffe0-\uffe6]|[\u{1f300}-\u{1faff}]/u.test(ch)
    ? 1
    : 0.55;
}

export function textWidth(text: string, size: number): number {
  const widest = Math.max(
    ...textLines(text).map((line) => [...line].reduce((w, ch) => w + charWidth(ch), 0)),
  );
  return widest * size;
}

export function textHeight(text: string, size: number): number {
  return textLines(text).length * TEXT_LINE_HEIGHT * size;
}

export interface TextBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** 文字的包围盒（世界坐标）；对齐只影响水平方向 */
export function textBox(shape: TextShape): TextBox {
  const w = shape.latex && shape.svgW ? (shape.svgW / 1000) * shape.size : textWidth(shape.text, shape.size);
  const h = shape.latex && shape.svgH ? (shape.svgH / 1000) * shape.size : textHeight(shape.text, shape.size);
  const left = shape.align === "center" ? shape.x - w / 2 : shape.align === "right" ? shape.x - w : shape.x;
  const top = shape.y - ASCENT * shape.size;
  return { x1: left, y1: top, x2: left + w, y2: top + h };
}
