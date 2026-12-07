/**
 * 草图数据的内嵌格式：PNG 元数据里存一份，读回来重建图形。
 *
 * 只存图形本身（坐标系属于画布，不存），id 一律重映射——
 * 粘回画布时不能和已有图形撞 id，标签锚点也要跟着改。
 */
import type { Shape } from "../model/types";

/** PNG iTXt 的关键字 */
export const SKETCH_KEYWORD = "EuclidSketch";

/** 超过这个长度就不内嵌：元数据撑太大，粘到别处容易出问题 */
const MAX_CHARS = 512_000;

const KNOWN_TYPES = new Set([
  "coord", "circle", "ellipse", "arc", "rect", "polygon", "ray", "function",
  "parametric", "polar", "implicit", "point", "line", "ink", "angle", "poly",
  "image", "solid", "text", "region",
]);

/** 把图形编码成一段文本；没有可存的内容或太大时返回 null */
export function encodeSketch(shapes: Shape[]): string | null {
  const kept = shapes.filter((s) => s.type !== "coord");
  if (kept.length === 0) return null;
  const text = JSON.stringify({ v: 1, s: kept });
  return text.length <= MAX_CHARS ? text : null;
}

/** 从文本还原图形（已重映射 id）；格式不对返回 null */
export function decodeSketch(text: string): Shape[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const raw = (parsed as { s?: unknown }).s;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const shapes: Shape[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const s = item as { id?: unknown; type?: unknown };
    if (typeof s.id !== "string" || typeof s.type !== "string" || !KNOWN_TYPES.has(s.type)) return null;
    if (s.type === "coord") continue;
    shapes.push(item as Shape);
  }
  return shapes.length > 0 ? remapIds(shapes) : null;
}

/** 给一批图形换新 id，并同步 on 与标签锚点 */
export function remapIds(shapes: Shape[]): Shape[] {
  const map = new Map<string, string>();
  for (const s of shapes) map.set(s.id, freshId(s.type));
  return shapes.map((s) => {
    const next: Shape = { ...s, id: map.get(s.id) ?? freshId(s.type) };
    if (next.type === "point" && next.on) next.on = map.get(next.on) ?? next.on;
    if (next.type === "text" && next.anchor) {
      next.anchor = { ...next.anchor, shapeId: map.get(next.anchor.shapeId) ?? next.anchor.shapeId };
    }
    return next;
  });
}

let counter = 0;

function freshId(type: string): string {
  counter += 1;
  return `${type}-restore-${Date.now().toString(36)}-${counter}`;
}
