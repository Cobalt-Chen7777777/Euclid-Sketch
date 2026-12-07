/**
 * 绘图命令的语法解析。
 *
 * 一条命令一行或分号分隔，形如 `func("sin(x)")`；字符串用双引号，数字可带负号与小数。
 * 全角括号、逗号、分号、引号先统一成半角，从网页或输入法带进来的写法也能用。
 * 只做语法层面的解析，表达式能不能画、坐标是否越界由 drawRun 负责。
 */

export type DrawArg = string | number;

export interface DrawCommand {
  name: string;
  args: DrawArg[];
  line: number;
}

export interface DrawError {
  line: number;
  message: string;
}

export interface DrawDocument {
  commands: DrawCommand[];
  errors: DrawError[];
}

export const DRAW_COMMANDS = [
  "func", "param", "polar", "point", "line", "text", "view", "clear_ai",
  // 构造类：参数是之前画好的图形名字
  "midpoint", "perp", "parallel", "foot", "circle3", "center", "inter",
] as const;

const HALF_WIDTH: Record<string, string> = {
  "（": "(",
  "）": ")",
  "，": ",",
  "；": ";",
  "：": ":",
  "“": '"',
  "”": '"',
};

function toHalfWidth(source: string): string {
  return source.replace(/[（），；：“”]/g, (ch) => HALF_WIDTH[ch] ?? ch);
}

/** 去掉块注释；保留换行，行号才不会错位 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""));
}

/** 按分号或换行切语句，引号内的不切 */
function splitStatements(source: string): string[] {
  const out: string[] = [];
  let current = "";
  let inQuote = false;
  for (const ch of source) {
    if (ch === '"') inQuote = !inQuote;
    if (!inQuote && (ch === ";" || ch === "\n")) {
      out.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current);
  return out;
}

function splitArgs(raw: string): string[] {
  const parts: string[] = [];
  let current = "";
  let inQuote = false;
  for (const ch of raw) {
    if (ch === '"') inQuote = !inQuote;
    if (!inQuote && ch === ",") {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  parts.push(current.trim());
  return parts;
}

type ParsedArg = { ok: true; value: DrawArg } | { ok: false; message: string };

function parseArg(raw: string): ParsedArg {
  if (raw.startsWith('"')) {
    if (raw.length < 2 || !raw.endsWith('"')) {
      return { ok: false, message: "参数应该是带双引号的字符串" };
    }
    return { ok: true, value: raw.slice(1, -1) };
  }
  const value = Number(raw);
  if (raw === "" || !Number.isFinite(value)) {
    return { ok: false, message: "参数应该是数字" };
  }
  return { ok: true, value };
}

export function parseDraw(source: string): DrawDocument {
  const commands: DrawCommand[] = [];
  const errors: DrawError[] = [];
  const clean = stripComments(toHalfWidth(source));
  let line = 1;
  for (const statement of splitStatements(clean)) {
    const text = statement.trim();
    if (!text) {
      line += 1;
      continue;
    }
    const open = text.indexOf("(");
    const close = text.lastIndexOf(")");
    if (open <= 0 || close !== text.length - 1) {
      errors.push({ line, message: "命令格式应为 名称(参数)" });
      line += statement.split("\n").length;
      continue;
    }
    const name = text.slice(0, open).trim().toLowerCase();
    if (!(DRAW_COMMANDS as readonly string[]).includes(name)) {
      errors.push({ line, message: `不认识的命令：${name}` });
      line += statement.split("\n").length;
      continue;
    }
    const args: DrawArg[] = [];
    let argError = "";
    for (const part of splitArgs(text.slice(open + 1, close))) {
      if (!part) continue;
      const parsed = parseArg(part);
      if (!parsed.ok) {
        argError = parsed.message;
        break;
      }
      args.push(parsed.value);
    }
    if (argError) {
      errors.push({ line, message: argError });
    } else {
      commands.push({ name, args, line });
    }
    line += statement.split("\n").length;
  }
  return { commands, errors };
}
