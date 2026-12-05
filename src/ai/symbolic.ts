/**
 * 符号运算：展开、化简、数值代入与二次因式分解。
 * 自研多项式引擎，不依赖 eval 或外部 CAS；复杂超越函数不在范围内。
 */
import { Frac, parseFrac } from "./fraction";
import { factorQuadratic, formatPoly, parsePoly, substitute } from "./poly";

export async function runSymbolic(name: string, body: string): Promise<string> {
  switch (name) {
    case "expand":
    case "simplify":
      return formatPoly(parsePoly(body));
    case "factor": {
      const poly = parsePoly(body);
      return factorQuadratic(poly) ?? formatPoly(poly);
    }
    case "subst": {
      const [expr, assignments] = body.split("|").map((s) => s.trim());
      if (!expr || !assignments) throw new Error("subst 需要 表达式 | x=值, y=值");
      const values: Record<string, Frac> = {};
      for (const pair of assignments.split(",")) {
        const [variable, raw] = pair.split("=").map((s) => s.trim());
        const value = raw ? parseFrac(raw) : null;
        if (!variable || !value) throw new Error("代入格式应为 x=值（数值）");
        values[variable] = value;
      }
      return formatPoly(substitute(parsePoly(expr), values));
    }
    default:
      throw new Error(`不认识的符号命令：${name}`);
  }
}
