/**
 * 定积分：复合辛普森。
 * 区间里只要有一个点算不出来（超出定义域、垂直渐近线）就返回 null，
 * 不做「跳过坏点继续算」——那样给出的值会悄悄错掉。
 */
import type { FunctionShape } from "./types";
import { functionValue } from "./curveTools";
import { exactValue } from "./exact";

/** 上下限顺序随便写，内部换成从小到大 */
export function definiteIntegral(shape: FunctionShape, a: number, b: number, steps = 512): number | null {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (!(hi > lo)) return null;
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (hi - lo) / n;
  let sum = 0;
  for (let i = 0; i <= n; i += 1) {
    const y = functionValue(shape, lo + i * h);
    if (y === null || Math.abs(y) > 1e8) return null;
    sum += y * (i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2);
  }
  const value = (h / 3) * sum;
  return Number.isFinite(value) ? value : null;
}

/** 曲线下方面积的文本：∫ = 2.67（能认成精确值时写 2π/3 这类） */
export function integralText(value: number): string {
  return `∫ = ${exactValue(value)?.text ?? Math.round(value * 10000) / 10000}`;
}
