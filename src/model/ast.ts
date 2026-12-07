/**
 * 表达式的语法树、符号求导与化简。
 *
 * 求值器（expr.ts）直接编译成闭包，看不出结构；求导要看得见结构，所以这里
 * 复用同一个词法分析，另建一棵树。输出用 toText 转回表达式源码，仍由 expr.ts 求值——
 * 这样曲线绘制、取点、切线全都自动支持导函数，不用改采样层。
 */
import { autoCloseParens, tokenize } from "./expr";
import type { Token } from "./expr";

export type Node =
  | { k: "num"; v: number }
  | { k: "const"; name: "pi" | "e" }
  | { k: "var"; name: string }
  | { k: "add"; a: Node; b: Node }
  | { k: "sub"; a: Node; b: Node }
  | { k: "mul"; a: Node; b: Node }
  | { k: "div"; a: Node; b: Node }
  | { k: "pow"; a: Node; b: Node }
  | { k: "neg"; a: Node }
  | { k: "fn"; name: string; a: Node }
  | { k: "logb"; a: Node; b: Node };

const num = (v: number): Node => ({ k: "num", v });
const add = (a: Node, b: Node): Node => ({ k: "add", a, b });
const sub = (a: Node, b: Node): Node => ({ k: "sub", a, b });
const mul = (a: Node, b: Node): Node => ({ k: "mul", a, b });
const div = (a: Node, b: Node): Node => ({ k: "div", a, b });
const pow = (a: Node, b: Node): Node => ({ k: "pow", a, b });
const neg = (a: Node): Node => ({ k: "neg", a });
const fn = (name: string, a: Node): Node => ({ k: "fn", name, a });

const ONE = num(1);
const ZERO = num(0);

const UNARY_FNS = new Set([
  "sin", "cos", "tan", "asin", "acos", "atan", "sqrt", "abs",
  "log", "ln", "exp", "floor", "ceil", "round", "sign",
]);

/** 解析表达式；语法与求值器一致（含隐式乘法、|x|、log(a,b)、nroot(n,x)） */
export function parseAst(source: string): Node {
  const tokens = tokenize(autoCloseParens(source));
  let pos = 0;
  let barDepth = 0;
  const peek = (): Token | undefined => tokens[pos];
  const eat = (): Token | undefined => tokens[pos++];

  function expr(): Node {
    let left = term();
    for (;;) {
      const tk = peek();
      if (tk?.t === "op" && (tk.v === "+" || tk.v === "-")) {
        eat();
        const right = term();
        left = tk.v === "+" ? add(left, right) : sub(left, right);
      } else break;
    }
    return left;
  }

  function term(): Node {
    let left = unary();
    for (;;) {
      const tk = peek();
      if (tk?.t === "op" && (tk.v === "*" || tk.v === "/")) {
        eat();
        const right = unary();
        left = tk.v === "*" ? mul(left, right) : div(left, right);
      } else if (tk?.t === "id" || tk?.t === "num" || tk?.t === "lp" || (tk?.t === "bar" && barDepth === 0)) {
        // 隐式乘法：2x、3sin(x)、x(y+1)
        left = mul(left, unary());
      } else break;
    }
    return left;
  }

  function unary(): Node {
    const tk = peek();
    if (tk?.t === "op" && (tk.v === "+" || tk.v === "-")) {
      eat();
      const inner = unary();
      return tk.v === "-" ? neg(inner) : inner;
    }
    return power();
  }

  function power(): Node {
    const base = atom();
    const tk = peek();
    if (tk?.t === "op" && tk.v === "^") {
      eat();
      return pow(base, unary());
    }
    return base;
  }

  function args(): Node[] {
    const list: Node[] = [];
    if (peek()?.t === "rp") { eat(); return list; }
    for (;;) {
      list.push(expr());
      if (peek()?.t === "comma") { eat(); continue; }
      if (peek()?.t === "rp") { eat(); break; }
      throw new Error("函数参数后面缺少右括号");
    }
    return list;
  }

  function atom(): Node {
    const tk = eat();
    if (!tk) throw new Error("表达式不完整");
    if (tk.t === "num") return num(tk.v);
    if (tk.t === "lp") {
      const inner = expr();
      if (eat()?.t !== "rp") throw new Error("缺少右括号");
      return inner;
    }
    if (tk.t === "bar") {
      barDepth += 1;
      const inner = expr();
      barDepth -= 1;
      if (eat()?.t !== "bar") throw new Error("绝对值缺少配对的 |");
      return fn("abs", inner);
    }
    if (tk.t === "id") {
      const name = tk.v;
      if (peek()?.t === "lp") {
        eat();
        const list = args();
        return callFn(name, list);
      }
      if (name === "pi" || name === "π") return { k: "const", name: "pi" };
      if (name === "e") return { k: "const", name: "e" };
      return { k: "var", name };
    }
    throw new Error("表达式里有意外的符号");
  }

  function callFn(name: string, list: Node[]): Node {
    if (name === "log") {
      // log(x) 是常用对数，log(x, b) 是任意底：单独成一个节点，求导能写成 1/(x ln b)
      const inner = list[0];
      if (!inner) throw new Error("log 缺少参数");
      return { k: "logb", a: inner, b: list[1] ?? num(10) };
    }
    if (name === "nroot") {
      const [n, x] = list;
      if (!n || !x) throw new Error("nroot 需要两个参数");
      return pow(x, div(ONE, n));
    }
    if (!UNARY_FNS.has(name)) throw new Error(`不支持的函数 ${name}`);
    const inner = list[0];
    if (!inner) throw new Error(`${name} 缺少参数`);
    return fn(name, inner);
  }

  const out = expr();
  if (pos < tokens.length) throw new Error("表达式后面还有多余内容");
  return out;
}

const isNum = (n: Node): n is { k: "num"; v: number } => n.k === "num";
const isZero = (n: Node): boolean => isNum(n) && Math.abs(n.v) < 1e-12;
const isOne = (n: Node): boolean => isNum(n) && Math.abs(n.v - 1) < 1e-12;

/** 对变量 v 求导；不支持的函数直接抛错，调用方给出提示 */
export function diff(n: Node, v = "x"): Node {
  switch (n.k) {
    case "num":
    case "const":
      return ZERO;
    case "var":
      return n.name === v ? ONE : ZERO;
    case "neg":
      return neg(diff(n.a, v));
    case "add":
      return add(diff(n.a, v), diff(n.b, v));
    case "sub":
      return sub(diff(n.a, v), diff(n.b, v));
    case "mul":
      return add(mul(diff(n.a, v), n.b), mul(n.a, diff(n.b, v)));
    case "div":
      return div(sub(mul(diff(n.a, v), n.b), mul(n.a, diff(n.b, v))), pow(n.b, num(2)));
    case "pow": {
      const da = diff(n.a, v);
      const db = diff(n.b, v);
      if (isZero(db)) return mul(mul(n.b, pow(n.a, sub(n.b, ONE))), da);
      if (isZero(da)) return mul(mul(n, fn("ln", n.a)), db);
      return mul(n, add(mul(db, fn("ln", n.a)), div(mul(n.b, da), n.a)));
    }
    case "fn":
      return diffFn(n.name, n.a, v);
    case "logb": {
      const da = diff(n.a, v);
      const db = diff(n.b, v);
      const lnA = fn("ln", n.a);
      const lnB = fn("ln", n.b);
      if (isZero(db)) return div(da, mul(n.a, lnB));
      return div(sub(mul(div(da, n.a), lnB), mul(lnA, div(db, n.b))), pow(lnB, num(2)));
    }
  }
}

function diffFn(name: string, a: Node, v: string): Node {
  const da = diff(a, v);
  switch (name) {
    case "sin": return mul(fn("cos", a), da);
    case "cos": return mul(neg(fn("sin", a)), da);
    case "tan": return div(da, pow(fn("cos", a), num(2)));
    case "asin": return div(da, fn("sqrt", sub(ONE, pow(a, num(2)))));
    case "acos": return div(neg(da), fn("sqrt", sub(ONE, pow(a, num(2)))));
    case "atan": return div(da, add(ONE, pow(a, num(2))));
    case "ln": return div(da, a);
    case "exp": return mul(fn("exp", a), da);
    case "sqrt": return div(da, mul(num(2), fn("sqrt", a)));
    case "abs": return mul(fn("sign", a), da);
    case "sign": return ZERO;
    default: throw new Error(`${name} 不能求导`);
  }
}

/** 化简：常量折叠 + 常见恒等式；只做保守的改写，不追求最简 */
export function simplify(n: Node): Node {
  switch (n.k) {
    case "num":
    case "const":
    case "var":
      return n;
    case "neg": {
      const a = simplify(n.a);
      if (isNum(a)) return num(-a.v);
      if (a.k === "neg") return a.a;
      return neg(a);
    }
    case "fn": {
      const a = simplify(n.a);
      return fn(n.name, a);
    }
    case "logb":
      return { k: "logb", a: simplify(n.a), b: simplify(n.b) };
    case "pow": {
      const a = simplify(n.a);
      const b = simplify(n.b);
      if (isNum(a) && isNum(b)) {
        const v = Math.pow(a.v, b.v);
        if (Number.isFinite(v)) return num(v);
      }
      if (isZero(b)) return ONE;
      if (isOne(b)) return a;
      return pow(a, b);
    }
    case "add": {
      const a = simplify(n.a);
      const b = simplify(n.b);
      if (isNum(a) && isNum(b)) return num(a.v + b.v);
      if (isZero(a)) return b;
      if (isZero(b)) return a;
      return add(a, b);
    }
    case "sub": {
      const a = simplify(n.a);
      const b = simplify(n.b);
      if (isNum(a) && isNum(b)) return num(a.v - b.v);
      if (isZero(b)) return a;
      if (isZero(a)) return neg(b);
      return sub(a, b);
    }
    case "mul": {
      const a = simplify(n.a);
      const b = simplify(n.b);
      if (isNum(a) && isNum(b)) return num(a.v * b.v);
      if (isZero(a) || isZero(b)) return ZERO;
      if (isOne(a)) return b;
      if (isOne(b)) return a;
      if (isNum(a) && a.v === -1) return neg(b);
      if (isNum(b) && b.v === -1) return neg(a);
      return mul(a, b);
    }
    case "div": {
      const a = simplify(n.a);
      const b = simplify(n.b);
      if (isNum(a) && isNum(b) && Math.abs(b.v) > 1e-12) return num(a.v / b.v);
      if (isZero(a)) return ZERO;
      if (isOne(b)) return a;
      return div(a, b);
    }
  }
}

/** 数字写成求值器能读回来的形式（不用科学计数法） */
function numberText(v: number): string {
  if (Number.isInteger(v)) return String(v);
  const s = String(v);
  if (!s.includes("e") && !s.includes("E")) return s;
  return v.toFixed(12).replace(/0+$/, "").replace(/\.$/, "");
}

const PREC: Record<Node["k"], number> = {
  add: 1, sub: 1, mul: 2, div: 2, neg: 3, pow: 4, num: 5, const: 5, var: 5, fn: 5, logb: 5,
};

function fmt(n: Node, min: number): string {
  const p = PREC[n.k];
  let text: string;
  switch (n.k) {
    case "num": text = numberText(n.v); break;
    case "const": text = n.name; break;
    case "var": text = n.name; break;
    case "neg": text = `-${fmt(n.a, 3)}`; break;
    case "add": text = `${fmt(n.a, 1)} + ${fmt(n.b, 1)}`; break;
    case "sub": text = `${fmt(n.a, 1)} - ${fmt(n.b, 2)}`; break;
    case "mul": text = `${fmt(n.a, 2)} * ${fmt(n.b, 3)}`; break;
    case "div": text = `${fmt(n.a, 2)} / ${fmt(n.b, 3)}`; break;
    case "pow": text = `${fmt(n.a, 5)} ^ ${fmt(n.b, 4)}`; break;
    case "fn": text = `${n.name}(${fmt(n.a, 0)})`; break;
    case "logb": text = `log(${fmt(n.a, 0)}, ${fmt(n.b, 0)})`; break;
  }
  return p < min ? `(${text})` : text;
}

export function toText(n: Node): string {
  return fmt(n, 0);
}

/** 一步到位：表达式源码 → 导函数源码；解析失败或不支持时返回 null */
export function differentiate(source: string, v = "x"): string | null {
  try {
    return toText(simplify(diff(parseAst(source), v)));
  } catch {
    return null;
  }
}
