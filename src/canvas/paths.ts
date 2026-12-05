/** 把点序列转成 SVG path 的几种写法（曲线/笔迹/隐函数共用） */
import { toScreen, type Viewport } from "./viewport";

/** 折线；breakOnJump 时，屏幕上纵向跳变超过半个画布就断开（渐近线处不拉竖线） */
export function pathFromPoints(points: { x: number; y: number }[], v: Viewport, breakOnJump = false): string {
  if (points.length === 0) return "";
  const jump = breakOnJump ? v.height * 0.9 : Number.POSITIVE_INFINITY;
  const narrowX = v.width * 0.02; // 只有「x 几乎没动、y 却飞了」才算渐近线，真正的陡坡不该断
  let d = "";
  let penDown = false;
  let prevY = Number.NaN;
  let prevX = Number.NaN;
  for (const p of points) {
    const s = toScreen(p, v);
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) { penDown = false; continue; }
    const tooFar = penDown && Number.isFinite(prevY) && Math.abs(s.y - prevY) > jump
      && Math.abs(s.x - prevX) < narrowX;
    d += `${penDown && !tooFar ? "L" : "M"}${s.x.toFixed(1)},${s.y.toFixed(1)} `;
    penDown = true;
    prevY = s.y;
    prevX = s.x;
  }
  return d.trim();
}

/**
 * 手写笔迹：经过每个采样点的三次贝塞尔（Catmull-Rom 转贝塞尔）。
 *
 * 旧写法是「以采样点为控制点、以相邻点中点为端点」的二次贝塞尔——
 * 它不经过采样点，等于把每个点都削掉一半，快速连笔时笔迹会缩、会发软；
 * 换成经过采样点、切线取自前后邻点的三次贝塞尔，曲率是连续的，笔锋跟手。
 * 控制点长度再钳到弦长的 45% 以内，急转弯处不会打结或过冲。
 */
export function pathSmoothThrough(points: { x: number; y: number }[], v: Viewport): string {
  if (points.length === 0) return "";
  const sp = points.map((p) => toScreen(p, v)).filter((s) => Number.isFinite(s.x) && Number.isFinite(s.y));
  if (sp.length === 0) return "";
  const at = (p: { x: number; y: number }) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  // 只有一个点：画一段极短的线段，配圆头笔帽就是一个墨点。
  // 只写 M 的话 SVG 不描边，笔按下去第一帧什么都看不到，像「没反应」。
  if (sp.length === 1) {
    const p0 = sp[0]!;
    return `M${at(p0)} l0.01,0`;
  }
  if (sp.length === 2) return `M${at(sp[0]!)} L${at(sp[1]!)}`;

  let d = `M${at(sp[0]!)}`;
  for (let i = 0; i < sp.length - 1; i += 1) {
    const p0 = sp[i - 1] ?? sp[i]!;
    const p1 = sp[i]!;
    const p2 = sp[i + 1]!;
    const p3 = sp[i + 2] ?? p2;
    const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const cap = chord * 0.45;
    const c1 = clampTo({ x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }, p1, cap);
    const c2 = clampTo({ x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }, p2, cap);
    d += ` C${at(c1)} ${at(c2)} ${at(p2)}`;
  }
  return d;
}

/** 把点钳在中心点半径 cap 以内：急转弯时控制点不会甩出去 */
function clampTo(p: { x: number; y: number }, center: { x: number; y: number }, cap: number): { x: number; y: number } {
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  const len = Math.hypot(dx, dy);
  if (len <= cap || len === 0) return p;
  const k = cap / len;
  return { x: center.x + dx * k, y: center.y + dy * k };
}
