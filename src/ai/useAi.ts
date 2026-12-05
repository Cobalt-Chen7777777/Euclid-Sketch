/** 把 App 与 AI 模块接起来：配置、图层、对话状态与写入批注。 */
import { useCallback, useMemo, useState } from "react";

import { renderCardImage, upsertComment } from "../bridge";
import type { Viewport } from "../canvas/viewport";
import type { Shape } from "../model/types";
import { loadAiConfig, saveAiConfig, type AiConfig } from "./config";
import { shrinkDataUrl } from "./convert";
import { answerToText } from "./export";
import { pageStorage } from "./pageStorage";
import { AI_REPORT_MARK } from "./prompt";
import { useAiChat, type AiChatApi } from "./useAiChat";

export interface UseAiOptions {
  shapes: Shape[];
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>;
  viewport: Viewport;
  setViewport: React.Dispatch<React.SetStateAction<Viewport>>;
  /** 当前目标卡；为空字符串表示没有目标卡 */
  targetCard: string;
  showToast: (msg: string) => void;
  /** 切到 AI 页之前抓的画布快照（dataURL）；AI 页打开时画布已卸载 */
  canvasShot: string | null;
}

export interface UseAiApi {
  config: AiConfig;
  reloadConfig: () => void;
  /** 选择新会话使用的预设 */
  setActivePreset: (id: string) => void;
  /** 联网搜索开关 */
  setSearchEnabled: (on: boolean) => void;
  chat: AiChatApi;
  aiCount: number;
  writeToCard: () => Promise<void>;
}

export function useAi(o: UseAiOptions): UseAiApi {
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig(pageStorage));
  const reloadConfig = useCallback(() => setConfig(loadAiConfig(pageStorage)), []);
  const setActivePreset = useCallback((id: string) => {
    setConfig((prev) => {
      const next = { ...prev, activePresetId: id };
      saveAiConfig(next, pageStorage);
      return next;
    });
  }, []);
  const setSearchEnabled = useCallback((on: boolean) => {
    setConfig((prev) => {
      const next = { ...prev, searchEnabled: on };
      saveAiConfig(next, pageStorage);
      return next;
    });
  }, []);

  const aiCount = useMemo(() => o.shapes.filter((s) => s.ai === true).length, [o.shapes]);

  const addAiShapes = useCallback(
    (list: Shape[]) => o.setShapes((prev) => [...prev, ...list]),
    [o],
  );
  const clearAiLayer = useCallback(() => o.setShapes((prev) => prev.filter((s) => !s.ai)), [o]);
  const setView = useCallback(
    (view: [number, number, number, number]) =>
      o.setViewport((vp) => ({
        ...vp,
        xRange: [view[0], view[1]],
        yRange: [view[2], view[3]],
      })),
    [o],
  );

  const getCardImage = useCallback(async (): Promise<string | null> => {
    if (!o.targetCard) return null;
    const img = await renderCardImage(o.targetCard, 1200);
    if (!img) return null;
    return shrinkDataUrl(img.src);
  }, [o.targetCard]);

  const getCanvasImage = useCallback(async (): Promise<string | null> => {
    if (!o.canvasShot) return null;
    return shrinkDataUrl(o.canvasShot);
  }, [o.canvasShot]);

  const chat = useAiChat({
    config,
    aiCount: () => aiCount,
    addAiShapes,
    setView,
    clearAiLayer,
    getCardImage,
    getCanvasImage,
  });

  const writeToCard = useCallback(async () => {
    const text = chat.active ? answerToText(chat.active.messages) : "";
    if (!text) {
      o.showToast("还没有可写入的解答");
      return;
    }
    if (!o.targetCard) {
      o.showToast("请先在 MN 里点选卡片");
      return;
    }
    const res = await upsertComment(o.targetCard, text, AI_REPORT_MARK);
    o.showToast(res.ok ? "解答已写入批注" : `写入失败：${res.error ?? ""}`);
  }, [chat.active, o]);

  return { config, reloadConfig, setActivePreset, setSearchEnabled, chat, aiCount, writeToCard };
}
