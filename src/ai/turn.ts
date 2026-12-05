/**
 * 一轮问答的往返循环（纯逻辑，不依赖 React）。
 *
 * 模型输出工具块后本轮就结束；这里执行工具、把结果作为下一条用户消息回灌，
 * 直到没有工具块、失败、被中止，或达到往返上限。
 */
import { buildMessages, type OutgoingMessage } from "./client";
import type { SseEvent, TokenUsage } from "./sse";
import { runTools } from "./toolRun";
import type { ChatMessage, ToolEvent } from "./types";
import type { Shape } from "../model/types";

export const MAX_TOOL_ROUNDS = 6;

export interface TurnRequest {
  history: ChatMessage[];
  system: string;
  config: { contextTurns: number };
  signal?: AbortSignal;
  /** 当前 AI 图层里的图形数，用于上限检查 */
  aiCount: () => number;
  request: (
    messages: OutgoingMessage[],
    onEvent: (ev: SseEvent) => void,
  ) => Promise<{ content: string; reasoning: string; reason: string; usage?: TokenUsage }>;
  applyDraw: (r: { shapes: Shape[]; view: [number, number, number, number] | null; clearAi: boolean }) => void;
  /** 流式增量，供界面实时显示 */
  onEvent?: (ev: SseEvent) => void;
}

export interface TurnResult {
  content: string;
  reasoning: string;
  tools?: ToolEvent[];
  /** 本轮所有工具往返的 token 合计 */
  usage?: TokenUsage;
  error?: string;
  aborted?: boolean;
}

export async function runTurn(req: TurnRequest): Promise<TurnResult> {
  let content = "";
  let reasoning = "";
  let partialContent = "";
  let partialReasoning = "";
  let tools: ToolEvent[] = [];
  let usage: TokenUsage | undefined;
  let tail: string | undefined;
  let followUps = 0;

  const collect = (ev: SseEvent): void => {
    partialContent += ev.content;
    partialReasoning += ev.reasoning;
    req.onEvent?.(ev);
  };

  try {
    for (;;) {
      partialContent = "";
      partialReasoning = "";
      const messages = buildMessages(req.system, req.history, req.config.contextTurns, tail);
      const reply = await req.request(messages, collect);
      content = reply.content || partialContent;
      reasoning = reply.reasoning || partialReasoning;
      if (reply.usage) {
        usage = usage
          ? {
              prompt: usage.prompt + reply.usage.prompt,
              completion: usage.completion + reply.usage.completion,
              cached: usage.cached + reply.usage.cached,
            }
          : reply.usage;
      }

      const run = await runTools(content, req.aiCount());
      if (run.events.length === 0) {
        return { content, reasoning, ...(tools.length ? { tools } : {}), ...(usage ? { usage } : {}) };
      }
      tools = [...tools, ...run.events];
      if (run.shapes.length || run.view || run.clearAi) {
        req.applyDraw({ shapes: run.shapes, view: run.view, clearAi: run.clearAi });
      }
      if (followUps >= MAX_TOOL_ROUNDS) {
        return {
          content,
          reasoning,
          tools,
          ...(usage ? { usage } : {}),
          error: `工具调用次数过多，已停止自动作图`,
        };
      }
      followUps += 1;
      tail = run.feedback;
    }
  } catch (e) {
    const partial = partialContent || content;
    const partialThink = partialReasoning || reasoning;
    if (e instanceof DOMException && e.name === "AbortError") {
      return {
        content: partial,
        reasoning: partialThink,
        ...(tools.length ? { tools } : {}),
        ...(usage ? { usage } : {}),
        aborted: true,
      };
    }
    return {
      content: partial,
      reasoning: partialThink,
      ...(tools.length ? { tools } : {}),
      ...(usage ? { usage } : {}),
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
