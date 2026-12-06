/**
 * 公式解析：把用户输入的数学表达式解析为可渲染的图形数据。
 * 支持四类：
 *   1. 圆的方程：x^2 + y^2 = r^2、(x-a)^2 + (y-b)^2 = r^2
 *   2. 椭圆方程：x^2/a^2 + y^2/b^2 = 1
 *   3. 函数：y = f(x) 或直接写 f(x)，如 sin(x)、x^2
 *   4. 参数方程：x = f(t), y = g(t)，如 x=cos(t), y=sin(t)
 *
 * 用轻量自研求值器 expr.ts 做编译与求值（替代 mathjs 以大幅减小包体积）。
 */
import { parseInequality } from "./region";
import { compileExpr, type EvalFn } from "./expr";

import type { CircleShape, EllipseShape, FunctionShape, ImplicitShape, ParametricShape, PolarShape, Point2, RegionShape, Shape } from "./types";
import { newId, PALETTE } from "./types";

export type ParseResult =
  | { kind: "circle"; shape: CircleShape }
  | { kind: "ellipse"; shape: EllipseShape }
  | { kind: "function"; shape: FunctionShape }
  | { kind: "parametric"; shape: ParametricShape }
  | { kind: "polar"; shape: PolarShape }
  | { kind: "implicit"; shape: ImplicitShape }
  | { kind: "region"; shape: RegionShape }
  | { kind: "error"; message: string };

/** 将常见数学写法规范化为可解析形式 */
export function normalize(input: string): string {
  // 「sin x」「sin pi」这种省略括号的写法先补成 sin(x)：直接去掉空格会粘成 sinx，
  // 求值时就被当成未知变量，画出来是一条空曲线
  const withParens = input.replace(
    /(?<![A-Za-z])(sin|cos|tan|asin|acos|atan|ln|log|exp|sqrt|abs|nroot)\s+([0-9a-zA-Zπ°]+)/g,
    "$1($2)",
  );
  return withParens
    .replace(/[×·]/g, "*")
    .replace(/[÷]/g, "/")
    .replace(/[−–—]/g, "-")
    // 上标：从微信/网页复制来的 x²+y²=1 也要认
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    // 中文数学写法：语音/输入法常出「x方加y方等于1」
    .replace(/加/g, "+")
    .replace(/减/g, "-")
    .replace(/乘/g, "*")
    .replace(/除/g, "/")
    .replace(/等于/g, "=")
    .replace(/的平方/g, "^2")
    .replace(/平方/g, "^2")
    .replace(/([xy\d)])\s*方/g, "$1^2")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/\[/g, "(")
    .replace(/\]/g, ")")
    .replace(/\s+/g, "")
    // xy 这类连写按隐式乘法拆开（expx 里的 x 后面不是字母，不会误伤）
    .replace(/([xy])(?=[xy])/g, "$1*")
    .replace(/\^/g, "^");
}

/** 编译缓存：表达式字符串 → 编译结果。避免每次渲染重复编译。 */
const compileCache = new Map<string, EvalFn>();

/** 安全编译表达式，返回求值函数（带缓存） */
/** 编译表达式（供采样模块复用）；deg 为角度制开关，缓存按两者分开 */
export function safeCompile(expr: string, deg = false): EvalFn {
  const key = deg ? `deg|${expr}` : expr;
  const cached = compileCache.get(key);
  if (cached) return cached;
  const compiled = compileExpr(expr, deg);
  compileCache.set(key, compiled);
  return compiled;
}

/** 求值（供采样模块复用） */
export function evalNumber(fn: EvalFn, scope: Record<string, number>): number {
  const value = fn(scope);
  if (!Number.isFinite(value)) throw new Error("表达式结果不是有限数字");
  return value;
}

/** 尝试解析圆的方程。返回 null 表示不是圆方程。 */
function tryCircle(raw: string, color: string): CircleShape | null {
  const s = normalize(raw);
  // 归一化 π
  if (!s.includes("=")) return null;
  const eqIndex = s.indexOf("=");
  const left = s.slice(0, eqIndex);
  const right = s.slice(eqIndex + 1);

  // 标准式：(x-a)^2+(y-b)^2=r^2  或  x^2+y^2=r^2
  const std =
    /^\(?x([+-]\d+(?:\.\d+)?)?\)?\^2\+?\(?y([+-]\d+(?:\.\d+)?)?\)?\^2$/i;
  const m = left.match(std);
  if (!m) return null;

  // left 中 x 的偏移：x+3 表示 a=-3；x-3 表示 a=3
  const parseOffset = (token?: string): number => {
    if (!token) return 0;
    const n = Number(token);
    return Number.isFinite(n) ? -n : 0;
  };
  const cx = parseOffset(m[1]);
  const cy = parseOffset(m[2]);

  // 右侧应为 r^2 或数字
  let r: number;
  if (/^[\d.]+(?:\^2)?$/.test(right)) {
    const base = right.replace(/\^2$/, "");
    const squared = right.endsWith("^2");
    const n = Number(base);
    r = squared ? Math.sqrt(n) : Math.sqrt(n);
  } else {
    try {
      const fn = safeCompile(right);
      const val = evalNumber(fn, { pi: Math.PI });
      r = Math.sqrt(Math.abs(val));
    } catch {
      return null;
    }
  }
  if (!Number.isFinite(r) || r <= 0) return null;

  return {
    id: newId("circle"),
    type: "circle",
    cx,
    cy,
    r,
    source: raw.trim(),
    color,
  };
}

/** 解析椭圆方程：x^2/a^2 + y^2/b^2 = 1（可带平移） */
function tryEllipse(raw: string, color: string): EllipseShape | null {
  const s = normalize(raw);
  if (!s.includes("=")) return null;
  const eq = s.indexOf("=");
  const left = s.slice(0, eq);
  const right = s.slice(eq + 1);
  if (right !== "1" && right !== "1.0") return null;

  // (x-a)^2 / A + (y-b)^2 / B，A/B 为 a^2 / b^2
  const re = /^\(?x([+-][\d.]+)?\)?\^2\/([\d.]+(?:\^2)?)\+?\(?y([+-][\d.]+)?\)?\^2\/([\d.]+(?:\^2)?)$/i;
  const m = left.match(re);
  if (!m) return null;

  const denom = (token: string): number => {
    const squared = token.endsWith("^2");
    const base = Number(token.replace(/\^2$/, ""));
    if (!Number.isFinite(base) || base <= 0) return NaN;
    return squared ? base * base : base;
  };
  const a2 = denom(m[2] ?? "");
  const b2 = denom(m[4] ?? "");
  if (!Number.isFinite(a2) || !Number.isFinite(b2)) return null;

  const offset = (token?: string): number => (token ? -Number(token) : 0);
  return {
    id: newId("ellipse"),
    type: "ellipse",
    cx: offset(m[1]),
    cy: offset(m[3]),
    rx: Math.sqrt(a2),
    ry: Math.sqrt(b2),
    source: raw.trim(),
    color,
  };
}

/** 解析参数方程：x=..., y=...（用逗号或分号分隔） */
function tryParametric(raw: string, color: string): ParametricShape | null {
  const s = normalize(raw);
  // 形如 x=cos(t),y=sin(t)
  const re = /^x=([^,;]+)[,;]y=([^,;]+)$/i;
  const m = s.match(re);
  if (!m || !m[1] || !m[2]) return null;
  try {
    safeCompile(m[1]);
    safeCompile(m[2]);
  } catch {
    return null;
  }
  return {
    id: newId("param"),
    type: "parametric",
    xExpr: m[1],
    yExpr: m[2],
    tRange: [0, Math.PI * 2],
    source: raw.trim(),
    color,
  };
}

/**
 * 极坐标：r = f(θ)。θ 写成 theta 或 中文 theta 都行，内部统一成变量 t。
 * 例如 r=1+cos(t)、r=2sin(3theta)。
 */
function tryPolar(raw: string, color: string): PolarShape | null {
  const s = normalize(raw).replace(/θ/g, "t").replace(/theta/gi, "t");
  const m = s.match(/^r=([^,;]+)$/i);
  if (!m || !m[1]) return null;
  const expr = m[1];
  try {
    safeCompile(expr);
  } catch {
    return null;
  }
  return {
    id: newId("polar"),
    type: "polar",
    expr,
    tRange: [0, Math.PI * 2],
    source: raw.trim(),
    color,
  };
}

/**
 * 解析隐函数：任意 F(x,y)=0。
 * 圆的方程与椭圆方程在上面已经单独认出来了（它们还能给出圆心半径等参数），
 * 走到这里的都是没有显式解的方程：xy=1、x^3+y^3-3xy=0、x^2=4（两条竖直线）。
 */
function tryImplicit(raw: string, color: string): ImplicitShape | null {
  const s = normalize(raw);
  const eq = s.indexOf("=");
  if (eq <= 0) return null;
  const lhs = s.slice(0, eq);
  const rhs = s.slice(eq + 1);
  if (!lhs || !rhs) return null;
  // y=f(x) 与 f(x)=... 交给 tryFunction
  if (lhs === "y" || /^f\(/.test(lhs)) return null;
  const expr = `(${lhs})-(${rhs})`;
  if (!/[xy]/.test(expr)) return null;
  try {
    safeCompile(expr);
  } catch {
    return null;
  }
  return {
    id: newId("implicit"),
    type: "implicit",
    expr,
    xRange: [-10, 10],
    yRange: [-10, 10],
    source: raw.trim(),
    color,
  };
}

/** 解析函数 y=f(x) */
/** 解析失败的具体原因：给用户一句能看懂的提示，而不是「无法识别」 */
let parseHint = "";

/**
 * 编译能通过不等于求值能通过：`sinx` 会被当成变量，直到求值才抛「未知变量」。
 * 这里按几个采样点试算，全都抛错才判定无效（`sqrt` 在负半轴返回 NaN、`1/x` 在 0 处是 Infinity，都不算错）。
 */
function evaluable(fn: EvalFn, scope: Record<string, number>): boolean {
  const samples = [0.37, 1.13, -0.61, 2.71];
  for (const v of samples) {
    const s: Record<string, number> = { pi: Math.PI, e: Math.E };
    for (const k of Object.keys(scope)) s[k] = v;
    try {
      fn(s);
      return true;
    } catch {
      /* 换下一个采样点 */
    }
  }
  return false;
}

function tryFunction(raw: string, color: string): FunctionShape | null {
  const s = normalize(raw).replace(/^y=/i, "");
  if (!s) return null;
  // 去掉外层方括号已被 normalize 处理
  let fn: EvalFn;
  try {
    fn = safeCompile(s);
  } catch {
    return null;
  }
  if (!evaluable(fn, { x: 0 })) {
    parseHint = `函数写法没认出来：${raw.trim()}。函数要写成 sin(x) 这样，括号别省（比如 sinx 会被当成一个变量）`;
    return null;
  }
  return {
    id: newId("fn"),
    type: "function",
    expr: s,
    xRange: [-10, 10],
    source: raw.trim(),
    color,
  };
}

/** 能记角度制的曲线：显函数、参数方程、极坐标、隐函数 */
const DEG_KINDS = new Set(["function", "parametric", "polar", "implicit"]);

export function parseFormula(
  input: string,
  color: string = PALETTE[0] ?? "#2563eb",
  deg = false,
): ParseResult {
  const raw = input.trim();
  if (!raw) return { kind: "error", message: "请输入公式" };
  parseHint = "";

  const parsed = parseCurve(raw, color);
  // 角度制：图形自己记住这个开关，之后回放/导出都按它算
  if (deg && parsed.kind !== "error" && DEG_KINDS.has(parsed.shape.type)) {
    return { ...parsed, shape: { ...parsed.shape, deg: true } } as ParseResult;
  }
  return parsed;
}

function parseCurve(raw: string, color: string): ParseResult {
  // 不等式先认：y < x^2 这种不是函数，交给区域填充
  const ineq = parseInequality(raw, color);
  if (ineq) return { kind: "region", shape: ineq };
  // 顺序很重要：参数方程 > 圆方程 > 椭圆方程 > 函数
  const param = tryParametric(raw, color);
  if (param) return { kind: "parametric", shape: param };

  const circle = tryCircle(raw, color);
  if (circle) return { kind: "circle", shape: circle };

  const ellipse = tryEllipse(raw, color);
  if (ellipse) return { kind: "ellipse", shape: ellipse };

  const polar = tryPolar(raw, color);
  if (polar) return { kind: "polar", shape: polar };

  const implicit = tryImplicit(raw, color);
  if (implicit) return { kind: "implicit", shape: implicit };

  const fn = tryFunction(raw, color);
  if (fn) return { kind: "function", shape: fn };

  return { kind: "error", message: parseHint || "无法识别的公式，请检查语法" };
}
/** 圆上的采样点（用于统一导出与吸附） */
export function sampleCircle(shape: CircleShape, samples = 120): Point2[] {
  const pts: Point2[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const a = (Math.PI * 2 * i) / samples;
    pts.push({ x: shape.cx + shape.r * Math.cos(a), y: shape.cy + shape.r * Math.sin(a) });
  }
  return pts;
}

/**
 * 是否由「函数面板」绘制出来的图形。
 * 函数 / 参数方程恒为公式图形；圆与椭圆只有带 source 才算
 * （手动拖出的圆、椭圆不带 source，清除函数时不能误删）。
 */
export function isFormulaShape(shape: Shape): boolean {
  if (shape.type === "function" || shape.type === "parametric" || shape.type === "implicit" || shape.type === "polar") return true;
  if (shape.type === "circle" || shape.type === "ellipse") {
    return typeof shape.source === "string" && shape.source.length > 0;
  }
  return false;
}
