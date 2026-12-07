/**
 * 顶点字母与数值标签。
 *
 * 标签本身就是 TextShape（可编辑、可拖、可导出），只是多一个 `anchor`：
 * 指向某个图形的某个位置，渲染前由 syncLabels 按锚点重新算 x/y，
 * 所以图形一移动，字母就跟着走。
 *
 * 角色（role）：
 *   vertex:<第几个顶点>   点、线段、多边形、矩形、角度
 *   value:length          线段 / 测量线的长度
 *   value:radius          圆的半径
 *   value:area            多边形、矩形的面积
 *   value:coord           点的坐标
 */
import type { LabelAnchor, Point2, Shape, TextShape } from "./types";
import { newId } from "./types";
import { polygonPoints } from "./geometry";
import { textBox } from "./textMetrics";
import { exactValue } from "./exact";

/** A..Z，用完再 A₁..Z₁，再 A₂…：不重排已有字母，只往后取 */
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** 字母标签的默认字号（世界单位） */
export const LABEL_SIZE = 0.55;

/**
 * 支持自动标点的图形：
 *   点 / 线段 / 射线（两端）/ 矩形（四角）/ 多边形 / 自由多边形 / 角度顶点 /
 *   圆与椭圆的圆心 / 圆弧的圆心与两端
 */
const VERTEX_SHAPES = new Set([
  "point", "line", "ray", "rect", "polygon", "poly", "angle", "circle", "ellipse", "arc",
]);

/** 图形的顶点（世界坐标） */
export function verticesOf(shape: Shape): Point2[] {
  switch (shape.type) {
    case "point": return [{ x: shape.x, y: shape.y }];
    case "line":
    case "ray": return [{ x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 }];
    case "rect": {
      const corners = [
        { x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y1 },
        { x: shape.x2, y: shape.y2 }, { x: shape.x1, y: shape.y2 },
      ];
      // 矩形转过就把角点一起转（rot 是屏幕顺时针，世界坐标里要取负）
      const rot = shape.rot ?? 0;
      if (!rot) return corners;
      const cx = (shape.x1 + shape.x2) / 2;
      const cy = (shape.y1 + shape.y2) / 2;
      const cos = Math.cos(-rot);
      const sin = Math.sin(-rot);
      return corners.map((p) => ({
        x: cx + (p.x - cx) * cos - (p.y - cy) * sin,
        y: cy + (p.x - cx) * sin + (p.y - cy) * cos,
      }));
    }
    case "polygon": return polygonPoints(shape);
    case "poly": return shape.points.map((p) => ({ x: p.x, y: p.y }));
    case "angle": return [{ x: shape.vx, y: shape.vy }];
    // 圆的圆心
    case "circle":
    case "ellipse": return [{ x: shape.cx, y: shape.cy }];
    // 圆弧：圆心 + 起止点（起止点按角度落在圆周上）
    case "arc": return [
      { x: shape.cx, y: shape.cy },
      { x: shape.cx + shape.r * Math.cos(shape.startAngle), y: shape.cy + shape.r * Math.sin(shape.startAngle) },
      { x: shape.cx + shape.r * Math.cos(shape.endAngle), y: shape.cy + shape.r * Math.sin(shape.endAngle) },
    ];
    default: return [];
  }
}

/** 图形的重心：用来决定字母往哪边推 */
function centroidOf(points: Point2[]): Point2 {
  if (points.length === 0) return { x: 0, y: 0 };
  const sx = points.reduce((a, p) => a + p.x, 0);
  const sy = points.reduce((a, p) => a + p.y, 0);
  return { x: sx / points.length, y: sy / points.length };
}

/** 锚点位置；锚定的图形不在了返回 null */
export function anchorPoint(shape: Shape, role: string): Point2 | null {
  if (role.startsWith("vertex:")) {
    const i = Number(role.slice("vertex:".length));
    return verticesOf(shape)[i] ?? null;
  }
  if (role === "value:length") {
    if (shape.type === "line" || shape.type === "ray") {
      return { x: (shape.x1 + shape.x2) / 2, y: (shape.y1 + shape.y2) / 2 };
    }
    return null;
  }
  if (role === "value:radius") {
    return shape.type === "circle" ? { x: shape.cx + shape.r, y: shape.cy } : null;
  }
  if (role === "value:area") {
    const pts = verticesOf(shape);
    return pts.length >= 3 ? centroidOf(pts) : null;
  }
  if (role === "value:coord") {
    return shape.type === "point" ? { x: shape.x, y: shape.y } : null;
  }
  if (role === "value:slope") {
    return shape.type === "line" || shape.type === "ray"
      ? { x: (shape.x1 + shape.x2) / 2, y: (shape.y1 + shape.y2) / 2 }
      : null;
  }
  return null;
}

const round2 = (v: number): string => {
  const r = Math.round(v * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r);
};

/** 数值标签的文字：能认成精确值就写 3π/4、√7/3，认不出来退回两位小数 */
function num(v: number): string {
  return exactValue(v)?.text ?? round2(v);
}

export function distance(a: Point2, b: Point2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** 多边形（鞋带公式）面积 */
export function polygonArea(points: Point2[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/** 数值标签的文字：长度 / 半径 / 面积 / 坐标 */
export function valueText(shape: Shape, role: string): string | null {
  if (role === "value:length") {
    if (shape.type === "line" || shape.type === "ray") {
      const d = distance({ x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 });
      return shape.type === "line" && shape.measure ? num(d) : `|AB| = ${num(d)}`;
    }
    return null;
  }
  if (role === "value:radius") return shape.type === "circle" ? `r = ${num(shape.r)}` : null;
  if (role === "value:area") {
    const pts = verticesOf(shape);
    return pts.length >= 3 ? `S = ${num(polygonArea(pts))}` : null;
  }
  if (role === "value:coord") {
    return shape.type === "point" ? `(${num(shape.x)}, ${num(shape.y)})` : null;
  }
  if (role === "value:slope") {
    if (shape.type !== "line" && shape.type !== "ray") return null;
    const dx = shape.x2 - shape.x1;
    return Math.abs(dx) < 1e-9 ? "k 不存在" : `k = ${num((shape.y2 - shape.y1) / dx)}`;
  }
  return null;
}

/** 已经用掉的字母（含用户改过的），新字母从后面接着取 */
function usedLetters(shapes: Shape[]): Set<string> {
  const used = new Set<string>();
  for (const s of shapes) {
    if (s.type !== "text" || !s.anchor) continue;
    if (!s.anchor.role.startsWith("vertex:")) continue;
    used.add(s.text);
  }
  return used;
}

const SUBSCRIPTS = ["₀", "₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈", "₉"];

/** 26 往后用下标：A₁…Z₁、A₂…，读起来仍是"一个字母" */
const subscript = (n: number): string =>
  String(n).split("").map((d) => SUBSCRIPTS[Number(d)] ?? d).join("");

/** 第 n 个可用字母：A…Z，然后 A₁…Z₁、A₂… */
export function letterAt(index: number): string {
  const base = LETTERS[index % 26]!;
  const round = Math.floor(index / 26);
  return round === 0 ? base : `${base}${subscript(round)}`;
}

/** 图形颜色（坐标系这类没有 color 的退回墨色） */
function colorOf(shape: Shape): string {
  return "color" in shape ? shape.color : "#2a2723";
}

function makeLabel(text: string, at: Point2, anchor: LabelAnchor, color: string): TextShape {
  return {
    id: newId("label"),
    type: "text",
    x: at.x,
    y: at.y,
    text,
    size: LABEL_SIZE,
    color,
    align: "center",
    anchor,
  };
}

interface LabelBox { x1: number; x2: number; y1: number; y2: number }

/** 标签的包围盒：直接用画布排版用的那套文字度量，长字母、带下标的也不会算窄 */
function labelBox(text: string, at: Point2): LabelBox {
  const b = textBox({
    id: "measure", type: "text", x: at.x, y: at.y, text, size: LABEL_SIZE, color: "#000", align: "center",
  });
  return { x1: b.x1, x2: b.x2, y1: b.y1, y2: b.y2 };
}

const boxesOverlap = (a: LabelBox, b: LabelBox): boolean =>
  a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/** 同一个位置挤了别的标签，就沿原方向一点点往外推，直到不撞 */
function placeOffset(text: string, base: Point2, dir: Point2, occupied: LabelBox[]): Point2 {
  let k = 1;
  for (let i = 0; i < 6; i += 1) {
    const off = { x: dir.x * k, y: dir.y * k };
    const box = labelBox(text, { x: base.x + off.x, y: base.y + off.y });
    if (!occupied.some((b) => boxesOverlap(b, box))) {
      occupied.push(box);
      return off;
    }
    k += 0.8;
  }
  return { x: dir.x * k, y: dir.y * k };
}

/** 字母相对顶点的偏移方向：从重心指向顶点，往外推一点 */
function outward(vertex: Point2, center: Point2): Point2 {
  const dx = vertex.x - center.x;
  const dy = vertex.y - center.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { x: 0, y: LABEL_SIZE * 0.9 };
  const k = LABEL_SIZE * 0.95 / len;
  return { x: dx * k, y: dy * k };
}

/**
 * 给新图形补顶点字母。
 * 已有 `labeled` 标记的图形不再处理（用户删掉的字母不会自己长回来），
 * 字母按当前画布上已用的往后取，所以老图形的字母不会重排。
 */
export function addVertexLabels(shapes: Shape[]): Shape[] {
  const used = usedLetters(shapes);
  let cursor = 0;
  const take = (): string => {
    let letter = letterAt(cursor);
    while (used.has(letter)) { cursor += 1; letter = letterAt(cursor); }
    cursor += 1;
    used.add(letter);
    return letter;
  };

  // 画布上已有的字母先占住位置，新字母绕着它们放
  const occupied: LabelBox[] = shapes
    .filter((s): s is TextShape => s.type === "text" && Boolean(s.anchor?.role.startsWith("vertex:")))
    .map((s) => labelBox(s.text, { x: s.x, y: s.y }));

  const out: Shape[] = [];
  const labels: TextShape[] = [];
  let changed = false;
  for (const shape of shapes) {
    out.push(shape);
    if (!VERTEX_SHAPES.has(shape.type) || shape.labeled || shape.ai) continue;
    const pts = verticesOf(shape);
    if (pts.length === 0) continue;
    const center = centroidOf(pts);
    pts.forEach((p, i) => {
      const letter = take();
      const off = placeOffset(letter, p, outward(p, center), occupied);
      labels.push({
        ...makeLabel(letter, { x: p.x, y: p.y }, { shapeId: shape.id, role: `vertex:${i}`, dx: off.x, dy: off.y }, colorOf(shape)),
      });
    });
    out[out.length - 1] = { ...shape, labeled: true };
    changed = true;
  }
  return changed ? [...out, ...labels] : shapes;
}

/**
 * 按锚点重算标签位置：图形移动、缩放后字母跟着走；
 * 锚定的图形被删掉就把标签一起收走；锚定的图形隐藏，标签也隐藏。
 */
export function syncLabels(shapes: Shape[]): Shape[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  let changed = false;
  const out: Shape[] = [];
  for (const shape of shapes) {
    if (shape.type !== "text" || !shape.anchor) { out.push(shape); continue; }
    const target = byId.get(shape.anchor.shapeId);
    if (!target) { changed = true; continue; }
    const p = anchorPoint(target, shape.anchor.role);
    if (!p) { changed = true; continue; }
    const x = p.x + shape.anchor.dx;
    const y = p.y + shape.anchor.dy;
    const hidden = Boolean(target.hidden);
    if (x === shape.x && y === shape.y && hidden === Boolean(shape.hidden)) { out.push(shape); continue; }
    changed = true;
    out.push({ ...shape, x, y, hidden });
  }
  return changed ? out : shapes;
}

/** 给某个图形挂一个数值标签（同一角色只挂一个） */
export function addValueLabel(shapes: Shape[], target: Shape, role: string): Shape[] {
  if (shapes.some((s) => s.type === "text" && s.anchor?.shapeId === target.id && s.anchor.role === role)) {
    return shapes;
  }
  const text = valueText(target, role);
  if (text === null) return shapes;
  const at = anchorPoint(target, role);
  if (!at) return shapes;
  const label = makeLabel(text, at, { shapeId: target.id, role, dx: LABEL_SIZE * 0.4, dy: LABEL_SIZE * 1.2 }, colorOf(target));
  return [...shapes, label];
}

/** 去掉某个图形的某类数值标签；role 为空时去掉它的全部标签 */
export function removeLabels(shapes: Shape[], shapeId: string, role?: string): Shape[] {
  return shapes.filter((s) => {
    if (s.type !== "text" || s.anchor?.shapeId !== shapeId) return true;
    return role ? s.anchor.role !== role : false;
  });
}

/** 这个图形能挂哪些数值标签（抽屉里按这个列按钮） */
export function labelRolesFor(shape: Shape): { role: string; label: string }[] {
  const out: { role: string; label: string }[] = [];
  if (shape.type === "line" || shape.type === "ray") out.push({ role: "value:length", label: "长度" });
  if (shape.type === "circle") out.push({ role: "value:radius", label: "半径" });
  if (shape.type === "rect" || shape.type === "polygon" || shape.type === "poly") {
    out.push({ role: "value:area", label: "面积" });
  }
  if (shape.type === "point") out.push({ role: "value:coord", label: "坐标" });
  if (shape.type === "line") out.push({ role: "value:slope", label: "斜率" });
  return out;
}

/** 这个图形当前有没有某类数值标签 */
export function hasLabel(shapes: Shape[], shapeId: string, role: string): boolean {
  return shapes.some((s) => s.type === "text" && s.anchor?.shapeId === shapeId && s.anchor.role === role);
}

/** 去掉顶点字母（显示开关关掉时用）；长度、半径这类数值标签不受影响 */
export function withoutVertexLabels(shapes: Shape[]): Shape[] {
  return shapes.filter((s) => !(s.type === "text" && s.anchor?.role.startsWith("vertex:")));
}
