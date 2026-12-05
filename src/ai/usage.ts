/** 用量统计：按服务商/模型累计 token，只存本机。 */
import type { AiStorage } from "./config";
import type { TokenUsage } from "./sse";

const USAGE_KEY = "mathsketch.ai.usage.v1";

export interface UsageTotals extends TokenUsage {
  calls: number;
}

export type UsageTable = Record<string, UsageTotals>;

/** 纯函数：往表里累加一次用量 */
export function addUsage(table: UsageTable, key: string, usage: TokenUsage): UsageTable {
  const old = table[key] ?? { prompt: 0, completion: 0, cached: 0, calls: 0 };
  return {
    ...table,
    [key]: {
      prompt: old.prompt + usage.prompt,
      completion: old.completion + usage.completion,
      cached: old.cached + usage.cached,
      calls: old.calls + 1,
    },
  };
}

export function loadUsage(storage: AiStorage): UsageTable {
  try {
    const raw = storage.getItem(USAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: UsageTable = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const v = value as Partial<UsageTotals>;
      if (
        typeof v?.prompt === "number" &&
        typeof v.completion === "number" &&
        typeof v.cached === "number" &&
        typeof v.calls === "number"
      ) {
        out[key] = { prompt: v.prompt, completion: v.completion, cached: v.cached, calls: v.calls };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveUsage(table: UsageTable, storage: AiStorage): void {
  try {
    storage.setItem(USAGE_KEY, JSON.stringify(table));
  } catch {
    // 存储不可用：本次会话内不统计
  }
}

export function clearUsage(storage: AiStorage): void {
  try {
    storage.removeItem(USAGE_KEY);
  } catch {
    // 忽略
  }
}

/** 读表 → 累加 → 写回，调用方只关心“记一次” */
export function recordUsage(storage: AiStorage, key: string, usage: TokenUsage): void {
  saveUsage(addUsage(loadUsage(storage), key, usage), storage);
}
