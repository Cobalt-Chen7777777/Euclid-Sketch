/**
 * 轻量符号引擎：把表达式解析成多项式，支持展开、化简、数值代入与二次因式分解。
 * 只做多项式（加、减、乘、非负整数次幂、除以常数），不引入 eval，也不依赖外部 CAS。
 */
import { Frac, formatFrac, fr, parseFrac } from "./fraction";

interface Term {
  coef: Frac;
  vars: Record<string, number>;
}

export type Poly = Map<string, Term>;

const EMPTY: Record<string, number> = {};

function keyOf(vars: Record<string, number>): string {
  return Object.entries(vars)
    .filter(([, p]) => p > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([v, p]) => (p === 1 ? v : `${v}^${p}`))
    .join("*");
}

function addTerm(poly: Poly, coef: Frac, vars: Record<string, number>): void {
  if (coef.isZero()) return;
  const key = keyOf(vars);
  const old = poly.get(key);
  if (old) {
    const sum = old.coef.add(coef);
    if (sum.isZero()) poly.delete(key);
    else old.coef = sum;
  } else {
    poly.set(key, { coef, vars: { ...vars } });
  }
}

function mulVars(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [v, p] of Object.entries(b)) out[v] = (out[v] ?? 0) + p;
  return out;
}

export function polyMul(a: Poly, b: Poly): Poly {
  const out: Poly = new Map();
  for (const ta of a.values()) {
    for (const tb of b.values()) {
      addTerm(out, ta.coef.mul(tb.coef), mulVars(ta.vars, tb.vars));
    }
  }
  return out;
}

export function polyPow(p: Poly, exponent: number): Poly {
  if (exponent < 0 || exponent > 8) throw new Error("指数只支持 0 到 8");
  let out: Poly = new Map([["", { coef: fr(1), vars: EMPTY }]]);
  for (let i = 0; i < exponent; i += 1) out = polyMul(out, p);
  return out;
}

export function polyScale(p: Poly, k: Frac): Poly {
  const out: Poly = new Map();
  for (const t of p.values()) addTerm(out, t.coef.mul(k), t.vars);
  return out;
}

/** 把多项式输出成规范字符串 */
export function formatPoly(p: Poly): string {
  const terms = [...p.values()].sort((a, b) => {
    const da = Object.values(a.vars).reduce((s, n) => s + n, 0);
    const db = Object.values(b.vars).reduce((s, n) => s + n, 0);
    if (da !== db) return db - da;
    return keyOf(a.vars).localeCompare(keyOf(b.vars));
  });
  if (terms.length === 0) return "0";
  let out = "";
  terms.forEach((t, i) => {
    const neg = t.coef.n < 0n;
    const abs = neg ? t.coef.neg() : t.coef;
    const vars = keyOf(t.vars);
    const coeff = abs.eq(fr(1)) && vars ? "" : formatFrac(abs);
    const body = vars ? (coeff ? `${coeff}*${vars}` : vars) : formatFrac(abs);
    if (i === 0) out += neg ? `-${body}` : body;
    else out += neg ? ` - ${body}` : ` + ${body}`;
  });
  return out;
}

type Token = { type: "num" | "var" | "op" | "(" | ")"; value: string };

function tokenize(src: string): Token[] {
  const text = src.replace(/\s+/g, "");
  const out: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (/\d/.test(ch) || (ch === "." && /\d/.test(text[i + 1] ?? ""))) {
      let j = i;
      while (j < text.length && /[\d.]/.test(text[j]!)) j += 1;
      out.push({ type: "num", value: text.slice(i, j) });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < text.length && /[a-zA-Z]/.test(text[j]!)) j += 1;
      out.push({ type: "var", value: text.slice(i, j) });
      i = j;
      continue;
    }
    if ("+-*/^()".includes(ch)) {
      out.push({ type: ch === "(" || ch === ")" ? ch : "op", value: ch });
      i += 1;
      continue;
    }
    throw new Error(`不支持的字符：${ch}`);
  }
  return out;
}

class Parser {
  private index = 0;
  private readonly tokens: Token[];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.index];
  }

  private take(): Token {
    const t = this.tokens[this.index];
    if (!t) throw new Error("表达式不完整");
    this.index += 1;
    return t;
  }

  parse(): Poly {
    const p = this.expr();
    if (this.index !== this.tokens.length) throw new Error("表达式有多余内容");
    return p;
  }

  private expr(): Poly {
    let left = this.term();
    for (;;) {
      const t = this.peek();
      if (t?.type === "op" && (t.value === "+" || t.value === "-")) {
        this.take();
        const right = this.term();
        const signed = t.value === "-" ? polyScale(right, fr(-1)) : right;
        const merged: Poly = new Map();
        for (const x of [...left.values(), ...signed.values()]) addTerm(merged, x.coef, x.vars);
        left = merged;
      } else break;
    }
    return left;
  }

  private startsPrimary(t: Token | undefined): boolean {
    return !!t && (t.type === "num" || t.type === "var" || t.type === "(");
  }

  private term(): Poly {
    let left = this.factor();
    for (;;) {
      const t = this.peek();
      if (t?.type === "op" && t.value === "*") {
        this.take();
        left = polyMul(left, this.factor());
        continue;
      }
      if (t?.type === "op" && t.value === "/") {
        this.take();
        const divisor = this.factor();
        const term = [...divisor.values()];
        if (term.length !== 1 || keyOf(term[0]!.vars) !== "") throw new Error("暂不支持除以含变量的表达式");
        left = polyScale(left, fr(1).div(term[0]!.coef));
        continue;
      }
      if (this.startsPrimary(t)) {
        left = polyMul(left, this.factor());
        continue;
      }
      break;
    }
    return left;
  }

  private factor(): Poly {
    let base = this.primary();
    const t = this.peek();
    if (t?.type === "op" && t.value === "^") {
      this.take();
      const exp = this.take();
      if (exp.type !== "num" || !/^\d+$/.test(exp.value)) throw new Error("指数必须是非负整数");
      base = polyPow(base, Number(exp.value));
    }
    return base;
  }

  private primary(): Poly {
    const t = this.take();
    if (t.type === "num") {
      const value = parseFrac(t.value);
      if (!value) throw new Error(`不是数字：${t.value}`);
      return new Map([["", { coef: value, vars: EMPTY }]]);
    }
    if (t.type === "var") {
      return new Map([[t.value, { coef: fr(1), vars: { [t.value]: 1 } }]]);
    }
    if (t.type === "(") {
      const inner = this.expr();
      const close = this.take();
      if (close.type !== ")") throw new Error("缺少右括号");
      return inner;
    }
    throw new Error("表达式不完整");
  }
}

export function parsePoly(source: string): Poly {
  if (!source.trim()) throw new Error("表达式是空的");
  return new Parser(tokenize(source)).parse();
}

/** 数值代入：变量只接受数字 */
export function substitute(poly: Poly, values: Record<string, Frac>): Poly {
  const out: Poly = new Map();
  for (const t of poly.values()) {
    let coef = t.coef;
    const vars: Record<string, number> = { ...t.vars };
    for (const [v, p] of Object.entries(t.vars)) {
      const value = values[v];
      if (!value) continue;
      coef = coef.mul(fracPow(value, p));
      delete vars[v];
    }
    addTerm(out, coef, vars);
  }
  return out;
}

function fracPow(value: Frac, exponent: number): Frac {
  let out = fr(1);
  for (let i = 0; i < exponent; i += 1) out = out.mul(value);
  return out;
}

/** 只含 x、次数不超过 2 时，尝试有理系数因式分解 */
export function factorQuadratic(p: Poly): string | null {
  const coeff: [Frac, Frac, Frac] = [fr(0), fr(0), fr(0)];
  for (const t of p.values()) {
    if (Object.keys(t.vars).some((v) => v !== "x")) return null;
    const power = t.vars.x ?? 0;
    if (power > 2) return null;
    coeff[power] = t.coef;
  }
  const [c, b, a] = coeff;
  if (a.isZero()) return null;
  const disc = b.mul(b).sub(fr(4).mul(a).mul(c));
  if (disc.n < 0n) return null;
  const sqrt = sqrtFrac(disc);
  if (!sqrt) return null;
  const twoA = fr(2).mul(a);
  const r1 = b.neg().add(sqrt).div(twoA);
  const r2 = b.neg().sub(sqrt).div(twoA);
  const factorOf = (r: Frac) => (r.isZero() ? "x" : r.n < 0n ? `(x+${formatFrac(r.neg())})` : `(x-${formatFrac(r)})`);
  const lead = a.eq(fr(1)) ? "" : a.eq(fr(-1)) ? "-" : `${formatFrac(a)}*`;
  return r1.eq(r2) ? `${lead}${factorOf(r1)}^2` : `${lead}${factorOf(r1)}*${factorOf(r2)}`;
}

function sqrtFrac(f: Frac): Frac | null {
  const rn = isqrt(f.n);
  const rd = isqrt(f.d);
  if (rn === null || rd === null) return null;
  return new Frac(rn, rd);
}

function isqrt(n: bigint): bigint | null {
  if (n < 0n) return null;
  if (n < 2n) return n;
  let lo = 0n;
  let hi = n;
  while (lo <= hi) {
    const mid = (lo + hi) / 2n;
    const sq = mid * mid;
    if (sq === n) return mid;
    if (sq < n) lo = mid + 1n;
    else hi = mid - 1n;
  }
  return null;
}
