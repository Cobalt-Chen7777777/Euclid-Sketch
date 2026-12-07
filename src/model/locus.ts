/**
 * 轨迹采样：让驱动点沿宿主走一圈，记下追踪点画出的曲线。
 * 求解器以回调传入，避免和 solve.ts 相互 import。
 */
import type { Shape } from "./types";

export interface TracePoint {
  x: number;
  y: number;
}

/** 影响这条轨迹的那部分图形的几何快照：只有它们变了才需要重新采样 */
export function locusSignature(shapes: Shape[], tracerId: string, driverId: string): string {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    const s = byId.get(id);
    if (!s) return;
    seen.add(id);
    for (const p of s.def?.parents ?? []) walk(p);
  };
  walk(tracerId);
  walk(driverId);
  const keys = ["x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "rotation"];
  return [...seen].sort().map((id) => {
    const s = byId.get(id) as unknown as Record<string, unknown>;
    const geom = keys.map((k) => (typeof s[k] === "number" ? `${k}=${s[k]}` : "")).join(",");
    return `${id}:${geom}:${JSON.stringify((s.def as { params?: unknown } | undefined)?.params ?? {})}`;
  }).join("|");
}

export function sampleLocus(
  shapes: Shape[],
  solve: (list: Shape[]) => Shape[],
  driverId: string,
  tracerId: string,
  steps: number,
): TracePoint[] {
  const driver = shapes.find((s) => s.id === driverId);
  const host = driver?.def ? shapes.find((s) => s.id === driver.def?.parents[0]) : undefined;
  if (!driver || !host) return [];
  const isCircle = host.type === "circle";
  const out: TracePoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = isCircle ? (i / steps) * Math.PI * 2 : i / steps;
    const patched = shapes.map((s) => (s.id === driverId && s.def
      ? { ...s, def: { ...s.def, params: { ...s.def.params, t } } }
      : s));
    const tracer = solve(patched).find((s) => s.id === tracerId);
    if (tracer && tracer.type === "point") out.push({ x: tracer.x, y: tracer.y });
  }
  return out;
}
