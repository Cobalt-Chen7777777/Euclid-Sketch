/**
 * AI 讲题的配置：服务商、接口地址、模型、Key 与几个默认项。
 *
 * 刻意不放进 SketchSettings：那份设置会被备份进卡片插件字段，
 * 而 API Key 不能跟着笔记一起走。这里单独存一个键，也只在本机。
 */

import { builtInPresets, readPresets, type AgentPreset, type StageId, type StyleId } from "./presets";

export interface AiConfig {
  enabled: boolean;
  presetId: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  /** 发给模型的采样温度，0 到 2 */
  temperature: number;
  /** 带进上下文的历史轮数，1 到 20 */
  contextTurns: number;
  attachCard: boolean;
  attachCanvas: boolean;
  /** 联网搜索：资料作为上下文注入，需要 DeepSeek 官方 Key */
  searchEnabled: boolean;
  /** 搜索专用 Key；留空时用上面的 API Key */
  searchKey: string;
  /** 思考强度：关闭 / 低 / 高 / 最高；只有部分模型支持 */
  thinking: "off" | "low" | "high" | "max";
  /** 讲题预设：内置 + 用户自建 */
  presets: AgentPreset[];
  /** 新会话默认用哪一个预设 */
  activePresetId: string;
}

export interface AiPreset {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
}

export const AI_STORAGE_KEY = "mathsketch.ai.v1";

/** 存取只需要这三个方法；页面里传 localStorage，测试里传内存实现 */
export type AiStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const AI_PRESETS: AiPreset[] = [
  { id: "deepseek", name: "DeepSeek", baseUrl: "https://api.deepseek.com", model: "deepseek-chat" },
  {
    id: "dashscope",
    name: "通义千问（DashScope）",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus",
  },
];

export function defaultAiConfig(): AiConfig {
  const first = AI_PRESETS[0];
  return {
    enabled: false,
    presetId: first?.id ?? "",
    baseUrl: first?.baseUrl ?? "",
    model: first?.model ?? "",
    apiKey: "",
    temperature: 0.3,
    contextTurns: 6,
    attachCard: false,
    attachCanvas: false,
    searchEnabled: false,
    searchKey: "",
    thinking: "off",
    presets: builtInPresets(),
    activePresetId: "math",
  };
}

/** 去掉首尾空白、末尾斜杠，以及误填进来的完整 completions 路径 */
export function normalizeBaseUrl(raw: string): string {
  let url = raw.trim();
  while (url.endsWith("/")) url = url.slice(0, -1);
  if (url.endsWith("/chat/completions")) {
    url = url.slice(0, -"/chat/completions".length);
    while (url.endsWith("/")) url = url.slice(0, -1);
  }
  return url;
}

/** 允许 https，或本机回环地址上的 http */
function isAllowedUrl(url: string): boolean {
  if (url.startsWith("https://")) return true;
  if (url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost")) return true;
  return false;
}

/** 成功返回 null；失败返回面向用户的中文原因 */
export function validateConfig(c: { baseUrl: string; model: string; apiKey: string }): string | null {
  const url = normalizeBaseUrl(c.baseUrl);
  if (!url) return "请填写接口地址";
  if (!isAllowedUrl(url)) return "接口地址必须是 https";
  try {
    new URL(url);
  } catch {
    return "接口地址格式不对";
  }
  if (!c.model.trim()) return "请填写模型名称";
  if (!c.apiKey.trim()) return "还没有填写 API Key";
  return null;
}

function str(raw: unknown, fallback: string): string {
  return typeof raw === "string" ? raw : fallback;
}

function bool(raw: unknown, fallback: boolean): boolean {
  return typeof raw === "boolean" ? raw : fallback;
}

function num(raw: unknown, fallback: number, low: number, high: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
  return Math.min(high, Math.max(low, raw));
}

const LEGACY_STAGES: Record<string, StageId> = {
  小学: "primary",
  初中: "middle",
  高中: "high",
  大学: "university",
  不限: "none",
};

const LEGACY_STYLES: Record<string, StyleId> = {
  通俗: "accessible",
  严谨: "rigorous",
  图文并茂: "visual",
  优美: "elegant",
  数学符号化: "symbols",
};

/** 把任意来源（本机缓存 / 旧版本数据）规范化为完整配置 */
export function normalizeAiConfig(raw: unknown): AiConfig {
  const d = defaultAiConfig();
  const src = (raw ?? {}) as Partial<Record<keyof AiConfig, unknown>>;
  const presets = readPresets(src.presets);

  // 旧版只有 stage / style 两个字段：迁移到「数学问题」预设上，不让用户重配
  if (!Array.isArray(src.presets)) {
    const legacy = src as Record<string, unknown>;
    const math = presets.find((p) => p.id === "math");
    if (math) {
      const stage = LEGACY_STAGES[String(legacy.stage ?? "")];
      const style = LEGACY_STYLES[String(legacy.style ?? "")];
      if (stage) math.stage = stage;
      if (style) math.styles = [style];
    }
  }

  const activePresetId =
    typeof src.activePresetId === "string" && presets.some((p) => p.id === src.activePresetId)
      ? src.activePresetId
      : presets[0]?.id ?? "math";

  return {
    enabled: bool(src.enabled, d.enabled),
    presetId: str(src.presetId, d.presetId),
    baseUrl: str(src.baseUrl, d.baseUrl),
    model: str(src.model, d.model),
    apiKey: str(src.apiKey, ""),
    temperature: num(src.temperature, d.temperature, 0, 2),
    contextTurns: Math.round(num(src.contextTurns, d.contextTurns, 1, 20)),
    attachCard: bool(src.attachCard, d.attachCard),
    attachCanvas: bool(src.attachCanvas, d.attachCanvas),
    searchEnabled: bool(src.searchEnabled, d.searchEnabled),
    searchKey: str(src.searchKey, ""),
    thinking: (["off", "low", "high", "max"] as const).includes(src.thinking as never)
      ? (src.thinking as AiConfig["thinking"])
      : d.thinking,
    presets,
    activePresetId,
  };
}

export function loadAiConfig(storage: AiStorage): AiConfig {
  try {
    const raw = storage.getItem(AI_STORAGE_KEY);
    if (!raw) return defaultAiConfig();
    return normalizeAiConfig(JSON.parse(raw));
  } catch {
    return defaultAiConfig();
  }
}

export function saveAiConfig(c: AiConfig, storage: AiStorage): void {
  try {
    storage.setItem(AI_STORAGE_KEY, JSON.stringify(c));
  } catch {
    // 存储不可用：本次会话内仍按内存里的配置工作
  }
}

export function clearAiKey(storage: AiStorage): void {
  const next = loadAiConfig(storage);
  saveAiConfig({ ...next, apiKey: "" }, storage);
}
