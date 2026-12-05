/** 无 AI 构建的替身：不加载 AI 状态机、配置、请求与存储。 */
import type { UseAiApi, UseAiOptions } from "../ai/useAi";

export function useAi(_o: UseAiOptions): UseAiApi {
  return {
    config: {} as UseAiApi["config"],
    reloadConfig: () => {},
    setActivePreset: () => {},
    setSearchEnabled: () => {},
    chat: { clearSessions: () => {} } as UseAiApi["chat"],
    aiCount: 0,
    writeToCard: async () => {},
  };
}
