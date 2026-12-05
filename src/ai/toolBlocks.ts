/** 找出回答里已经闭合的工具块；未闭合或开闭不配对的块一律不执行。 */

export type ToolKind = "calc" | "draw" | "linalg";

export interface ToolBlock {
  kind: ToolKind;
  body: string;
  /** 相对整段文本的起止下标 */
  start: number;
  end: number;
}

const BLOCK_RE = /\[\[(calc|draw|linalg)\]\]([\s\S]*?)\[\[\/\1\]\]/g;

/** 代码块范围：模型偶尔把示例写进围栏里，那里面的块不当命令执行 */
function fencedRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const match of text.matchAll(/```[\s\S]*?```/g)) {
    const start = match.index ?? 0;
    ranges.push([start, start + match[0].length]);
  }
  return ranges;
}

export function findToolBlocks(text: string, fromIndex = 0): ToolBlock[] {
  if (fromIndex >= text.length) return [];
  const region = text.slice(Math.max(0, fromIndex));
  const fenced = fencedRanges(text);
  const blocks: ToolBlock[] = [];
  BLOCK_RE.lastIndex = 0;
  for (const match of region.matchAll(BLOCK_RE)) {
    const kind = match[1] as ToolKind;
    const body = (match[2] ?? "").trim();
    if (!body) continue;
    const start = Math.max(0, fromIndex) + (match.index ?? 0);
    if (fenced.some(([a, b]) => start >= a && start < b)) continue;
    blocks.push({ kind, body, start, end: start + match[0].length });
  }
  return blocks;
}
