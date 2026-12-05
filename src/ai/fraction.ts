/** 精确分数：线代工具用 BigInt 表示，避免浮点误差。 */

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export class Frac {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d = 1n) {
    if (d === 0n) throw new Error("分母不能为 0");
    const sign = d < 0n ? -1n : 1n;
    const g = gcd(n, d);
    this.n = (n * sign) / g;
    this.d = (d * sign) / g;
  }

  static of(n: number): Frac {
    return new Frac(BigInt(n));
  }

  add(o: Frac): Frac {
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Frac): Frac {
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Frac): Frac {
    return new Frac(this.n * o.n, this.d * o.d);
  }
  div(o: Frac): Frac {
    if (o.n === 0n) throw new Error("不能除以 0");
    return new Frac(this.n * o.d, this.d * o.n);
  }
  neg(): Frac {
    return new Frac(-this.n, this.d);
  }
  isZero(): boolean {
    return this.n === 0n;
  }
  eq(o: Frac): boolean {
    return this.n === o.n && this.d === o.d;
  }
}

/** 整数的快捷构造 */
export const fr = (n: number): Frac => Frac.of(n);

/** 解析整数、分数（1/2）与有限小数（0.25）；失败返回 null */
export function parseFrac(raw: string): Frac | null {
  const s = raw.trim();
  if (!s) return null;
  const fraction = s.match(/^([+-]?\d+)\/(\d+)$/);
  if (fraction) {
    const d = BigInt(fraction[2]!);
    if (d === 0n) return null;
    return new Frac(BigInt(fraction[1]!), d);
  }
  const decimal = s.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!decimal) return null;
  const sign = decimal[1] === "-" ? -1n : 1n;
  const whole = decimal[2]!;
  const digits = decimal[3] ?? "";
  const denom = 10n ** BigInt(digits.length);
  const numer = BigInt(whole + digits) * sign;
  return new Frac(numer, denom);
}

/** 输出为「整数」或「分子/分母」 */
export function formatFrac(f: Frac): string {
  return f.d === 1n ? String(f.n) : `${f.n}/${f.d}`;
}
