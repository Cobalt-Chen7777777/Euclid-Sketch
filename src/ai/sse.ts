/**
 * SSE 解析：把 OpenAI 兼容接口的字节流切成一个个事件。
 * 只处理 `data:` 行；注释行（以冒号开头）与空行忽略。
 */

export interface TokenUsage {
  prompt: number;
  completion: number;
  cached: number;
}

export interface SseEvent {
  content: string;
  reasoning: string;
  finishReason: string | null;
  error: string | null;
  usage?: TokenUsage;
}

function pickText(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function pickUsage(raw: unknown): TokenUsage | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const u = raw as {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    prompt_tokens_details?: { cached_tokens?: unknown };
    prompt_cache_hit_tokens?: unknown;
  };
  const prompt = typeof u.prompt_tokens === "number" ? u.prompt_tokens : 0;
  const completion = typeof u.completion_tokens === "number" ? u.completion_tokens : 0;
  const cached =
    typeof u.prompt_tokens_details?.cached_tokens === "number"
      ? u.prompt_tokens_details.cached_tokens
      : typeof u.prompt_cache_hit_tokens === "number"
        ? u.prompt_cache_hit_tokens
        : 0;
  if (prompt === 0 && completion === 0 && cached === 0) return undefined;
  return { prompt, completion, cached };
}

/** 解析一个事件文本（事件之间以空行分隔，调用方已切好） */
export function parseSseChunk(chunk: string): SseEvent | null {
  const data = chunk
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).replace(/^ /, ""))
    .join("\n")
    .trim();
  if (!data) return null;
  if (data === "[DONE]") {
    return { content: "", reasoning: "", finishReason: "done", error: null };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as {
    error?: { message?: unknown };
    usage?: unknown;
    choices?: { delta?: { content?: unknown; reasoning_content?: unknown }; finish_reason?: unknown }[];
  };
  if (obj.error) {
    return {
      content: "",
      reasoning: "",
      finishReason: null,
      error: pickText(obj.error.message) || "请求失败",
    };
  }
  const choice = obj.choices?.[0];
  const delta = choice?.delta ?? {};
  const usage = pickUsage(obj.usage);
  return {
    content: pickText(delta.content),
    reasoning: pickText(delta.reasoning_content),
    finishReason: pickText(choice?.finish_reason) || null,
    error: null,
    ...(usage ? { usage } : {}),
  };
}

/** 按空行切分字节流；跨块的半截事件留到下一块 */
export async function* readSse(
  source: ReadableStream<Uint8Array> | AsyncIterable<Uint8Array>,
): AsyncGenerator<SseEvent> {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const value of source as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let index = buffer.indexOf("\n\n");
    while (index >= 0) {
      const chunk = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      const event = parseSseChunk(chunk);
      if (event) yield event;
      index = buffer.indexOf("\n\n");
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) {
    const event = parseSseChunk(buffer);
    if (event) yield event;
  }
}
