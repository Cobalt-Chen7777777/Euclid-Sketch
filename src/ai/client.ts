/**
 * 请求客户端：把消息拼成 OpenAI 兼容的请求，读流式响应并累加成完整回答。
 * 只负责网络与格式；重试、界面状态、工具执行都在上层。
 */
import type { AiConfig } from "./config";
import { readSse, type SseEvent, type TokenUsage } from "./sse";
import type { ChatMessage } from "./types";

export function chatEndpoint(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

export function describeHttpError(status: number): string {
  if (status === 401) return "API Key 无效或已失效，请到设置里检查";
  if (status === 402) return "账户余额不足，请到服务商处充值";
  if (status === 404) return "接口地址或模型名不对，请检查 Base URL 与模型";
  if (status === 429) return "请求过于频繁，请稍后再试";
  if (status >= 500) return `服务商暂时不可用（状态码 ${status}），请稍后再试`;
  return `请求失败（状态码 ${status}）`;
}

export type OutgoingContent =
  | string
  | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;

export interface OutgoingMessage {
  role: "system" | "user" | "assistant";
  content: OutgoingContent;
}

function toContent(m: ChatMessage): OutgoingContent {
  if (!m.images?.length) return m.content;
  const parts: Exclude<OutgoingContent, string> = [];
  if (m.content.trim()) parts.push({ type: "text", text: m.content });
  for (const url of m.images) parts.push({ type: "image_url", image_url: { url } });
  return parts;
}

/**
 * 拼出请求消息：系统提示词 + 最近若干轮 + 本轮回灌的工具结果。
 * 工具消息与思考内容不发给模型；assistant 的空回答也跳过。
 */
export function buildMessages(
  system: string,
  history: ChatMessage[],
  contextTurns: number,
  tail?: string,
): OutgoingMessage[] {
  const messages: OutgoingMessage[] = [{ role: "system", content: system }];
  const usable = history.filter((m) => m.role === "user" || m.role === "assistant");
  const keep = usable.slice(-Math.max(1, contextTurns) * 2);
  for (const m of keep) {
    if (m.role === "assistant") {
      if (m.content.trim()) messages.push({ role: "assistant", content: m.content });
      continue;
    }
    messages.push({ role: "user", content: toContent(m) });
  }
  if (tail) messages.push({ role: "user", content: tail });
  return messages;
}

export interface StreamResult {
  content: string;
  reasoning: string;
  reason: string;
  usage?: TokenUsage;
}

/** 读一条流：边回调边累加，收到结束原因就停；错误事件直接抛出 */
export async function readChatStream(
  source: ReadableStream<Uint8Array> | AsyncIterable<Uint8Array>,
  onEvent: (ev: SseEvent) => void,
): Promise<StreamResult> {
  let content = "";
  let reasoning = "";
  let reason = "";
  let usage: TokenUsage | undefined;
  let finished = false;
  for await (const event of readSse(source)) {
    if (event.error) throw new Error(event.error);
    if (event.usage) usage = event.usage;
    // 结束原因之后仍可能有 usage 块：继续读到流结束，但不再收正文，也不再交给界面
    if (finished) continue;
    onEvent(event);
    content += event.content;
    reasoning += event.reasoning;
    if (event.finishReason) {
      reason = event.finishReason;
      finished = true;
    }
  }
  return { content, reasoning, reason, ...(usage ? { usage } : {}) };
}

/** 思考强度对应的请求字段；DeepSeek 额外有 thinking 开关，普通模型只认 reasoning_effort */
export function thinkingFields(
  baseUrl: string,
  thinking: AiConfig["thinking"],
): Record<string, unknown> {
  const deepseek = /deepseek/i.test(baseUrl);
  if (thinking === "off") {
    return deepseek ? { thinking: { type: "disabled" } } : {};
  }
  const effort = thinking === "low" ? "low" : thinking === "high" ? "high" : "max";
  return deepseek
    ? { thinking: { type: "enabled" }, reasoning_effort: effort }
    : { reasoning_effort: effort };
}

export async function requestChat(o: {
  config: AiConfig;
  messages: OutgoingMessage[];
  signal: AbortSignal;
  onEvent: (ev: SseEvent) => void;
}): Promise<StreamResult> {
  const { config } = o;
  const res = await fetch(chatEndpoint(config.baseUrl), {
    method: "POST",
    signal: o.signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: config.model.trim(),
      messages: o.messages,
      stream: true,
      temperature: config.temperature,
      stream_options: { include_usage: true },
      ...thinkingFields(config.baseUrl, config.thinking),
    }),
  });
  if (!res.ok) throw new Error(describeHttpError(res.status));
  if (!res.body) throw new Error("服务商没有返回内容");
  return readChatStream(res.body, o.onEvent);
}
