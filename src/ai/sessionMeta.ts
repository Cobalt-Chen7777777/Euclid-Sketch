/** 会话的派生信息：标题与当前预设。 */
import type { AiConfig } from "./config";
import { builtInPresets, type AgentPreset } from "./presets";

export function titleOf(text: string): string {
  const first = text.split("\n")[0]?.trim() ?? "";
  return first.slice(0, 20) || "新对话";
}

/** 当前选中的预设；配置损坏时退回内置的第一条 */
export function activePresetOf(cfg: AiConfig): AgentPreset {
  return cfg.presets.find((p) => p.id === cfg.activePresetId) ?? cfg.presets[0] ?? builtInPresets()[0]!;
}
