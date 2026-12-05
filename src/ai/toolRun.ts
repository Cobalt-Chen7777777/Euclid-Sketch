/**
 * 执行回答里已经闭合的工具块，并把结果整理成一条回灌消息。
 * 只扫描传入的正文：思考内容由调用方过滤掉，不会走到这里。
 */
import { compileExpr } from "../model/expr";
import type { Shape } from "../model/types";
import { runDraw } from "./drawRun";
import { runLinalgAsync } from "./linalg";
import { findToolBlocks } from "./toolBlocks";
import type { ToolEvent } from "./types";

export interface ToolRunResult {
  events: ToolEvent[];
  shapes: Shape[];
  /** 没有工具块时为空字符串 */
  feedback: string;
  view: [number, number, number, number] | null;
  clearAi: boolean;
}

function runCalc(body: string): ToolEvent {
  try {
    const fn = compileExpr(body);
    const value = fn({});
    if (!Number.isFinite(value)) throw new Error("结果不是有限数");
    return { kind: "calc", summary: String(value), ok: true, source: body };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { kind: "calc", summary: `无法计算：${message}`, ok: false, source: body };
  }
}

export async function runTools(content: string, existingAiCount: number): Promise<ToolRunResult> {
  const blocks = findToolBlocks(content);
  const events: ToolEvent[] = [];
  const shapes: Shape[] = [];
  const lines: string[] = [];
  let view: [number, number, number, number] | null = null;
  let clearAi = false;

  for (const [index, block] of blocks.entries()) {
    const order = index + 1;
    if (block.kind === "calc") {
      const event = runCalc(block.body);
      events.push(event);
      lines.push(`第 ${order} 块（calc）：${event.summary}`);
      continue;
    }
    if (block.kind === "linalg") {
      const result = await runLinalgAsync(block.body);
      const ok = result.errors.length === 0 && result.lines.length > 0;
      const summary = [...result.lines, ...result.errors].join("；") || "没有可执行的命令";
      events.push({ kind: "linalg", summary, ok, source: block.body });
      lines.push(`第 ${order} 块（linalg）：${summary}`);
      continue;
    }
    const result = runDraw(block.body, existingAiCount + shapes.length);
    shapes.push(...result.shapes);
    if (result.view) view = result.view;
    if (result.clearAi) clearAi = true;
    const ok = result.errors.length === 0;
    const summary = ok ? `已画 ${result.shapes.length} 个图形` : result.errors.join("；");
    events.push({ kind: "draw", summary, ok, source: block.body });
    lines.push(`第 ${order} 块（draw）：${summary}`);
  }

  const feedback = events.length > 0 ? `工具执行结果：\n${lines.join("\n")}` : "";
  return { events, shapes, feedback, view, clearAi };
}
