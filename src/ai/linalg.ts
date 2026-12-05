/**
 * 线代工具：精确分数矩阵的行列式、秩、逆、行最简形、转置、迹、
 * 特征多项式、矩阵乘与线性方程组。只支持数值（整数/分数/有限小数）。
 */
import { Frac, formatFrac, fr, parseFrac } from "./fraction";
import { runSymbolic } from "./symbolic";

type Matrix = Frac[][];

export interface LinalgResult {
  lines: string[];
  errors: string[];
}

function zeros(rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => fr(0)));
}

function identity(n: number): Matrix {
  const m = zeros(n, n);
  for (let i = 0; i < n; i += 1) m[i]![i] = fr(1);
  return m;
}

function clone(m: Matrix): Matrix {
  return m.map((row) => [...row]);
}

function parseMatrix(raw: string): Matrix {
  const text = raw.trim().replace(/^[A-Za-z]\s*=\s*/, "");
  if (!text) throw new Error("矩阵是空的");
  const rows = text.split(";").map((r) => r.trim()).filter(Boolean);
  if (rows.length === 0) throw new Error("矩阵是空的");
  const matrix = rows.map((row) => {
    const cells = row.split(",").map((c) => c.trim());
    if (cells.some((c) => c === "")) throw new Error("矩阵元素不能为空");
    return cells.map((cell) => {
      const value = parseFrac(cell);
      if (!value) throw new Error(`矩阵元素不是数值：${cell}`);
      return value;
    });
  });
  const cols = matrix[0]?.length ?? 0;
  if (cols === 0 || matrix.some((row) => row.length !== cols)) {
    throw new Error("矩阵每一行的元素个数必须一致");
  }
  return matrix;
}

function formatMatrix(m: Matrix): string {
  return `[${m.map((row) => row.map(formatFrac).join(",")).join(";")}]`;
}

function square(m: Matrix, name: string): void {
  if (m.length !== (m[0]?.length ?? 0)) throw new Error(`${name} 需要方阵`);
}

function det(m0: Matrix): Frac {
  square(m0, "行列式");
  const m = clone(m0);
  const n = m.length;
  let out = fr(1);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    while (pivot < n && m[pivot]![col]!.isZero()) pivot += 1;
    if (pivot === n) return fr(0);
    if (pivot !== col) {
      [m[pivot], m[col]] = [m[col]!, m[pivot]!];
      out = out.neg();
    }
    const p = m[col]![col]!;
    out = out.mul(p);
    for (let row = col + 1; row < n; row += 1) {
      const factor = m[row]![col]!.div(p);
      for (let k = col; k < n; k += 1) {
        m[row]![k] = m[row]![k]!.sub(factor.mul(m[col]![k]!));
      }
    }
  }
  return out;
}

function rref(m0: Matrix): Matrix {
  const m = clone(m0);
  const rows = m.length;
  const cols = m[0]?.length ?? 0;
  let lead = 0;
  for (let r = 0; r < rows && lead < cols; r += 1) {
    let i = r;
    while (i < rows && m[i]![lead]!.isZero()) i += 1;
    if (i === rows) {
      lead += 1;
      r -= 1;
      continue;
    }
    [m[i], m[r]] = [m[r]!, m[i]!];
    const pivot = m[r]![lead]!;
    m[r] = m[r]!.map((v) => v.div(pivot));
    for (let k = 0; k < rows; k += 1) {
      if (k === r) continue;
      const factor = m[k]![lead]!;
      if (factor.isZero()) continue;
      for (let c = 0; c < cols; c += 1) {
        m[k]![c] = m[k]![c]!.sub(factor.mul(m[r]![c]!));
      }
    }
    lead += 1;
  }
  return m;
}

function rank(m: Matrix): number {
  return rref(m).filter((row) => row.some((v) => !v.isZero())).length;
}

function inv(m: Matrix): Matrix {
  square(m, "逆矩阵");
  const n = m.length;
  const aug = clone(m).map((row, i) => [...row, ...identity(n)[i]!]);
  const reduced = rref(aug);
  for (let i = 0; i < n; i += 1) {
    if (reduced[i]![i]!.isZero()) throw new Error("矩阵不可逆");
  }
  return reduced.map((row) => row.slice(n));
}

function mul(a: Matrix, b: Matrix): Matrix {
  if ((a[0]?.length ?? 0) !== b.length) throw new Error("矩阵维度不匹配，无法相乘");
  const out = zeros(a.length, b[0]?.length ?? 0);
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < (b[0]?.length ?? 0); j += 1) {
      let sum = fr(0);
      for (let k = 0; k < b.length; k += 1) sum = sum.add(a[i]![k]!.mul(b[k]![j]!));
      out[i]![j] = sum;
    }
  }
  return out;
}

function trace(m: Matrix): Frac {
  square(m, "迹");
  let sum = fr(0);
  for (let i = 0; i < m.length; i += 1) sum = sum.add(m[i]![i]!);
  return sum;
}

function charpoly(m: Matrix): string {
  square(m, "特征多项式");
  const n = m.length;
  let b = identity(n);
  const coeffs: Frac[] = [fr(1)]; // λ^n 的系数
  for (let k = 1; k <= n; k += 1) {
    const ab = mul(m, b);
    let tr = fr(0);
    for (let i = 0; i < n; i += 1) tr = tr.add(ab[i]![i]!);
    const c = tr.neg().div(fr(k));
    coeffs.push(c);
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) ab[i]![j] = ab[i]![j]!.add(i === j ? c : fr(0));
    }
    b = ab;
  }
  const parts: string[] = [];
  for (let i = 0; i < coeffs.length; i += 1) {
    const c = coeffs[i]!;
    if (c.isZero()) continue;
    const power = n - i;
    const abs = c.n < 0n ? `-${formatFrac(c.neg())}` : formatFrac(c);
    const term = power === 0 ? abs : `${abs === "1" ? "" : abs === "-1" ? "-" : abs}λ${power > 1 ? `^${power}` : ""}`;
    if (parts.length === 0) parts.push(term);
    else parts.push(c.n < 0n ? ` - ${term.replace(/^-/, "")}` : ` + ${term}`);
  }
  return parts.join("") || "0";
}

function splitArgs(raw: string): { left: string; right: string } {
  const parts = raw.split("|").map((p) => p.trim());
  if (parts.length !== 2) throw new Error("这条命令需要 A=... | b=... 两段");
  return { left: parts[0]!, right: parts[1]! };
}

function runOne(name: string, body: string): string {
  const cmd = name.trim().toLowerCase();
  const raw = body.trim();
  switch (cmd) {
    case "det": return `det = ${formatFrac(det(parseMatrix(raw)))}`;
    case "rank": return `rank = ${rank(parseMatrix(raw))}`;
    case "trace": return `trace = ${formatFrac(trace(parseMatrix(raw)))}`;
    case "transpose": {
      const m = parseMatrix(raw);
      return `transpose = ${formatMatrix(m[0]!.map((_, j) => m.map((row) => row[j]!)))}`;
    }
    case "rref": return `rref = ${formatMatrix(rref(parseMatrix(raw)))}`;
    case "inv": return `inv = ${formatMatrix(inv(parseMatrix(raw)))}`;
    case "charpoly": return `charpoly = ${charpoly(parseMatrix(raw))}`;
    case "mul": {
      const { left, right } = splitArgs(raw);
      return `mul = ${formatMatrix(mul(parseMatrix(left), parseMatrix(right)))}`;
    }
    case "solve": {
      const { left, right } = splitArgs(raw);
      const a = parseMatrix(left);
      const b = parseMatrix(right);
      const x = mul(inv(a), b);
      return `solve = ${formatMatrix(x)}`;
    }
    default:
      throw new Error(`不认识的命令：${cmd}`);
  }
}

/** 逐行执行；一条出错只跳过这一条（数值命令） */
export function runLinalg(source: string): LinalgResult {
  const lines: string[] = [];
  const errors: string[] = [];
  for (const line of source.split("\n")) {
    const text = line.trim();
    if (!text) continue;
    const colon = text.indexOf(":");
    if (colon <= 0) {
      errors.push(`格式应为 命令: 参数：${text}`);
      continue;
    }
    const name = text.slice(0, colon);
    const body = text.slice(colon + 1);
    try {
      lines.push(runOne(name, body));
    } catch (e) {
      errors.push(`${name.trim()}：${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { lines, errors };
}

const SYMBOLIC = new Set(["factor", "expand", "simplify", "subst"]);

/** 含符号命令的完整入口；数值命令走同步实现，符号命令按需加载 Algebrite */
export async function runLinalgAsync(source: string): Promise<LinalgResult> {
  const lines: string[] = [];
  const errors: string[] = [];
  for (const line of source.split("\n")) {
    const text = line.trim();
    if (!text) continue;
    const colon = text.indexOf(":");
    if (colon <= 0) {
      errors.push(`格式应为 命令: 参数：${text}`);
      continue;
    }
    const name = text.slice(0, colon).trim().toLowerCase();
    const body = text.slice(colon + 1);
    try {
      const out = SYMBOLIC.has(name)
        ? `${name} = ${await runSymbolic(name, body.trim())}`
        : runOne(name, body);
      lines.push(out);
    } catch (e) {
      errors.push(`${name}：${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { lines, errors };
}
