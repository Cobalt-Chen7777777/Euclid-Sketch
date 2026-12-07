/**
 * 精确值识别：把数值结果认成 3π/4、√7/3、e²-1 这样的漂亮形式。
 *
 * 做法：先试分数（连分数展开，分母 ≤ 1000），再试 a + b·c（c 取 π、e、√2…，
 * a、b 是分母较小的分数）。误差要求 < 1e-10（相对），所以随手拖出来的长度
 * 几乎不会被"认错"；认不出来返回 null，调用方照旧显示小数。
 *
 * 已经有三位以内小数的数不参与识别——3.5 显示成 "7/2" 只会让人困惑。
 */

export interface Exact {
  /** 纯文本，给标签用 */
  text: string;
  /** LaTeX，给 TikZ / 公式用 */
  latex: string;
}

interface Constant {
  value: number;
  text: string;
  latex: string;
  /** 越少见的常数越不优先 */
  cost: number;
}

const CONSTANTS: Constant[] = [
  { value: Math.PI, text: "π", latex: "\\pi", cost: 1 },
  { value: Math.E, text: "e", latex: "e", cost: 1 },
  { value: Math.SQRT2, text: "√2", latex: "\\sqrt{2}", cost: 1 },
  { value: Math.sqrt(3), text: "√3", latex: "\\sqrt{3}", cost: 1 },
  { value: Math.sqrt(5), text: "√5", latex: "\\sqrt{5}", cost: 2 },
  { value: Math.sqrt(6), text: "√6", latex: "\\sqrt{6}", cost: 2 },
  { value: Math.sqrt(7), text: "√7", latex: "\\sqrt{7}", cost: 3 },
  { value: Math.log(2), text: "ln 2", latex: "\\ln 2", cost: 2 },
  { value: Math.log(3), text: "ln 3", latex: "\\ln 3", cost: 2 },
  { value: Math.PI * Math.PI, text: "π²", latex: "\\pi^{2}", cost: 3 },
  { value: Math.E * Math.E, text: "e²", latex: "e^{2}", cost: 2 },
  { value: 1 / Math.E, text: "1/e", latex: "e^{-1}", cost: 3 },
  { value: Math.SQRT2 * Math.PI, text: "√2π", latex: "\\sqrt{2}\\pi", cost: 3 },
  { value: Math.sqrt(3) * Math.PI, text: "√3π", latex: "\\sqrt{3}\\pi", cost: 3 },
];

/** 相对误差上限：松一点会把 3.0000001 认成 3，紧一点又认不出浮点算出来的 √7/3 */
const TOL = 1e-10;

interface Fraction {
  p: number;
  q: number;
}

/** 连分数逼近：在分母 ≤ maxDen 的分数里找最接近 x 的；误差不达标返回 null */
function rationalize(x: number, maxDen: number, tol = TOL): Fraction | null {
  if (!Number.isFinite(x)) return null;
  const sign = x < 0 ? -1 : 1;
  const target = Math.abs(x);
  const limit = tol * Math.max(1, target);
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = target;
  for (let i = 0; i < 40; i += 1) {
    const a = Math.floor(b);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDen || k2 <= 0) break;
    if (Math.abs(target - h2 / k2) <= limit) return { p: sign * h2, q: k2 };
    h0 = h1; h1 = h2;
    k0 = k1; k1 = k2;
    const frac = b - a;
    if (frac < 1e-12) break;
    b = 1 / frac;
  }
  return null;
}

/** 分数的"复杂程度"：分母越大、分子位数越多，越不像人写的答案 */
function complexity(f: Fraction): number {
  const digits = String(Math.abs(f.p)).length;
  return (f.q === 1 ? 0 : 2) + (digits > 2 ? digits - 2 : 0) + (f.q > 12 ? 2 : 0);
}

function fractionText(f: Fraction): string {
  return f.q === 1 ? String(f.p) : `${f.p}/${f.q}`;
}

function fractionLatex(f: Fraction): string {
  if (f.q === 1) return String(f.p);
  return f.p < 0 ? `-\\frac{${-f.p}}{${f.q}}` : `\\frac{${f.p}}{${f.q}}`;
}

/** b·c 的文本：符号写在最前，分母挂在常数符号后面（3π/4 而不是 3/4π） */
function timesText(b: Fraction, c: Constant): string {
  const sign = b.p < 0 ? "-" : "";
  const p = Math.abs(b.p);
  if (b.q === 1) return `${sign}${p === 1 ? "" : p}${c.text}`;
  return `${sign}${p === 1 ? "" : p}${c.text}/${b.q}`;
}

function timesLatex(b: Fraction, c: Constant): string {
  const sign = b.p < 0 ? "-" : "";
  const p = Math.abs(b.p);
  if (b.q === 1) return `${sign}${p === 1 ? "" : p}${c.latex}`;
  return `${sign}\\frac{${p === 1 ? "" : p}${c.latex}}{${b.q}}`;
}

/** a + b·c 的文本，a 为 0 时只剩 b·c；a 为负时把常数项挪到前面（e²-1 而不是 -1+e²） */
function sumText(a: Fraction, b: Fraction, c: Constant): string {
  if (a.p === 0) return timesText(b, c);
  const tail = timesText(b, c);
  const tailNegative = tail.startsWith("-");
  const aText = fractionText(a);
  if (!tailNegative && a.p < 0) return `${tail}-${fractionText({ p: -a.p, q: a.q })}`;
  return `${aText}${tailNegative ? "-" : "+"}${tailNegative ? tail.slice(1) : tail}`;
}

function sumLatex(a: Fraction, b: Fraction, c: Constant): string {
  if (a.p === 0) return timesLatex(b, c);
  const tail = timesLatex(b, c);
  const tailNegative = tail.startsWith("-");
  const aText = fractionLatex(a);
  if (!tailNegative && a.p < 0) return `${tail}-${fractionLatex({ p: -a.p, q: a.q })}`;
  return `${aText}${tailNegative ? "-" : "+"}${tailNegative ? tail.slice(1) : tail}`;
}

/** 已经有三位以内小数、且不算大的数：交给原来的两位小数显示 */
function isShortDecimal(x: number): boolean {
  return Math.abs(x - Math.round(x * 1000) / 1000) < 1e-9;
}

const cache = new Map<string, Exact | null>();
const CACHE_MAX = 800;

/** 识别一个数值的精确形式；认不出来返回 null */
export function exactValue(v: number): Exact | null {
  if (!Number.isFinite(v) || Math.abs(v) > 1e6) return null;
  const key = v.toPrecision(15);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const result = recognize(v);
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(key, result);
  return result;
}

function recognize(v: number): Exact | null {
  if (Math.abs(v) < 1e-12) return null;
  if (isShortDecimal(v)) return null;

  // 纯分数
  const plain = rationalize(v, 1000);
  if (plain) return { text: fractionText(plain), latex: fractionLatex(plain) };

  // a + b·c
  let best: { score: number; a: Fraction; b: Fraction; c: Constant } | null = null;
  for (const c of CONSTANTS) {
    for (let q = 1; q <= 12; q += 1) {
      for (let p = -12; p <= 12; p += 1) {
        if (p === 0) continue;
        if (gcd(Math.abs(p), q) !== 1) continue;
        const b = { p, q };
        const rest = v - (p / q) * c.value;
        const a = rest === 0 ? { p: 0, q: 1 } : rationalize(rest, 60);
        if (!a) continue;
        if (Math.abs(v - (a.p / a.q + (p / q) * c.value)) > TOL * Math.max(1, Math.abs(v))) continue;
        const score = c.cost * 2 + complexity(a) + complexity(b);
        if (!best || score < best.score) best = { score, a, b, c };
      }
    }
  }
  if (!best) return null;
  return { text: sumText(best.a, best.b, best.c), latex: sumLatex(best.a, best.b, best.c) };
}

function gcd(a: number, b: number): number {
  while (b !== 0) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

/** 角度（弧度）→ 好看的角度文本：30°、45°、120°、π/6 rad 之类 */
export function exactDegrees(rad: number): string | null {
  const deg = (rad * 180) / Math.PI;
  if (!Number.isFinite(deg)) return null;
  const rounded = Math.round(deg);
  if (Math.abs(deg - rounded) < 1e-9) return `${rounded}°`;
  const f = rationalize(deg, 60, 1e-9);
  if (f && Math.abs(f.p / f.q - deg) < 1e-9) {
    const sign = f.p < 0 ? "-" : "";
    return `${sign}${Math.abs(f.p)}/${f.q}°`;
  }
  return null;
}
