/**
 * 对话状态机。
 *
 * 负责：当前会话、消息、流式显示、发送 / 停止 / 重新生成、会话的增删改名。
 * 网络与工具执行不在这里：请求交给 client，往返交给 turn，本文件只保存结果。
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { validateConfig, type AiConfig } from "./config";
import { requestChat } from "./client";
import { pageStorage } from "./pageStorage";
import { buildSystemPrompt } from "./prompt";
import { clonePreset } from "./presets";
import { createSessionStore } from "./store";
import { activePresetOf, titleOf } from "./sessionMeta";
import { appendQuestion, attachAnswer } from "./tree";
import { useSessionOps } from "./useSessionOps";
import type { AiFolder } from "./folders";
import { buildSearchContext, searchWeb, type Citation } from "./search";
import { recordUsage } from "./usage";
import { runTurn } from "./turn";
import { newId, type Shape } from "../model/types";
import type { AiSession, ChatMessage } from "./types";

export interface UseAiChatOptions {
  config: AiConfig;
  /** 当前 AI 图层里的图形数 */
  aiCount: () => number;
  /** 把 AI 画的图形加进画布 */
  addAiShapes: (shapes: Shape[]) => void;
  /** 改变画布视口 */
  setView: (view: [number, number, number, number]) => void;
  /** 清空 AI 图层 */
  clearAiLayer: () => void;
  /** 取卡片图（dataURL），没有目标卡时返回 null */
  getCardImage: () => Promise<string | null>;
  /** 取画布快照（dataURL） */
  getCanvasImage: () => Promise<string | null>;
}

export interface AiChatApi {
  sessions: AiSession[];
  activeId: string | null;
  active: AiSession | null;
  streaming: { content: string; reasoning: string } | null;
  generating: boolean;
  input: string;
  setInput: (v: string) => void;
  attachCard: boolean;
  attachCanvas: boolean;
  setAttachCard: (v: boolean) => void;
  setAttachCanvas: (v: boolean) => void;
  selectSession: (id: string | null) => void;
  newSession: () => void;
  renameSession: (id: string, title: string) => void;
  deleteSession: (id: string) => void;
  clearSessions: () => void;
  /** 从某条消息复制出一个分支会话 */
  branchFrom: (messageId: string) => void;
  /** 切换到某个分支节点 */
  selectBranch: (nodeId: string) => void;
  /** 会话文件夹 */
  folders: AiFolder[];
  createFolder: (name: string) => void;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  moveSession: (sessionId: string, folderId: string | null) => void;
  /** 置顶 / 取消置顶 */
  togglePin: (sessionId: string) => void;
  send: () => Promise<void>;
  stop: () => void;
  regenerate: () => void;
}

export function useAiChat(o: UseAiChatOptions): AiChatApi {
  const [store] = useState(() => createSessionStore({ storage: pageStorage, idb: null }));

  const [sessions, setSessions] = useState<AiSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState<{ content: string; reasoning: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [input, setInput] = useState("");
  const [attachCard, setAttachCardState] = useState(o.config.attachCard);
  const [attachCanvas, setAttachCanvasState] = useState(o.config.attachCanvas);

  const sessionsRef = useRef<AiSession[]>([]);
  const activeIdRef = useRef<string | null>(null);
  const generatingRef = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);
  const configRef = useRef(o.config);
  const latest = useRef(o);
  useEffect(() => {
    configRef.current = o.config;
    latest.current = o;
  });

  useEffect(() => {
    void store.list().then((list) => {
      sessionsRef.current = list;
      setSessions(list);
      const first = list[0]?.id ?? null;
      activeIdRef.current = first;
      setActiveId(first);
    });
  }, [store]);

  const replaceSession = useCallback((session: AiSession) => {
    const next = [session, ...sessionsRef.current.filter((s) => s.id !== session.id)].sort(
      (a, b) => (a.pinned === b.pinned ? b.updatedAt - a.updatedAt : a.pinned ? -1 : 1),
    );
    sessionsRef.current = next;
    setSessions(next);
    void store.save(session);
  }, [store]);

  const selectSession = useCallback((id: string | null) => {
    activeIdRef.current = id;
    setActiveId(id);
  }, []);

  const setSessionList = useCallback((list: AiSession[]) => {
    sessionsRef.current = list;
    setSessions(list);
  }, []);

  const runReply = useCallback(
    async (
      session: AiSession,
      history: ChatMessage[],
      nodeId: string,
      searchContext?: string,
      citations?: Citation[],
    ): Promise<void> => {
      const cfg = configRef.current;
      const controller = new AbortController();
      controllerRef.current = controller;
      generatingRef.current = true;
      setGenerating(true);
      setStreaming(null);

      const streamed = { content: "", reasoning: "" };
      const preset = session.preset ?? activePresetOf(cfg);
      const result = await runTurn({
        history,
        system: searchContext
          ? `${buildSystemPrompt(preset)}\n\n${searchContext}`
          : buildSystemPrompt(preset),
        config: { contextTurns: cfg.contextTurns },
        signal: controller.signal,
        aiCount: latest.current.aiCount,
        request: (messages, onEvent) =>
          requestChat({ config: cfg, messages, signal: controller.signal, onEvent }),
        applyDraw: (r) => {
          if (r.clearAi) latest.current.clearAiLayer();
          if (r.shapes.length > 0) latest.current.addAiShapes(r.shapes);
          if (r.view) latest.current.setView(r.view);
        },
        onEvent: (ev) => {
          streamed.content += ev.content;
          streamed.reasoning += ev.reasoning;
          setStreaming({ ...streamed });
        },
      });

      // 生成期间这个会话可能已被删除：结果不再写回
      if (!sessionsRef.current.some((s) => s.id === session.id)) return;
      if (!result.content.trim() && !result.error) return;
      if (result.usage) {
        recordUsage(pageStorage, `${cfg.presetId}/${cfg.model}`, result.usage);
      }
      const answer: ChatMessage = {
        id: newId("ai"),
        role: "assistant",
        content: result.content,
        createdAt: Date.now(),
        ...(result.reasoning ? { reasoning: result.reasoning } : {}),
        ...(result.tools?.length ? { tools: result.tools } : {}),
        ...(result.usage ? { usage: result.usage } : {}),
        ...(citations?.length ? { citations } : {}),
        ...(result.error ? { error: result.error } : {}),
      };
      replaceSession(attachAnswer(sessionsRef.current.find((s) => s.id === session.id) ?? session, nodeId, answer));
    },
    [replaceSession],
  );

  const finish = useCallback(() => {
    generatingRef.current = false;
    setGenerating(false);
    setStreaming(null);
    controllerRef.current = null;
  }, []);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || generatingRef.current) return;
    const cfg = configRef.current;
    if (validateConfig(cfg)) return;

    generatingRef.current = true;
    setGenerating(true);
    const images: string[] = [];
    const notes: string[] = [];
    if (attachCard) {
      try {
        const src = await latest.current.getCardImage();
        if (src) images.push(src);
        else notes.push("卡片图没能附上");
      } catch {
        notes.push("卡片图没能附上");
      }
    }
    if (attachCanvas) {
      try {
        const src = await latest.current.getCanvasImage();
        if (src) images.push(src);
        else notes.push("画布图没能附上");
      } catch {
        notes.push("画布图没能附上");
      }
    }

    const now = Date.now();
    let searchContext: string | undefined;
    let citations: Citation[] = [];
    if (cfg.searchEnabled) {
      try {
        citations = await searchWeb(text, cfg.searchKey.trim() || cfg.apiKey);
        searchContext = buildSearchContext(citations, text);
      } catch (e) {
        notes.push(`联网搜索失败：${e instanceof Error ? e.message : "未知错误"}`);
      }
    }
    const userMessage: ChatMessage = {
      id: newId("ai"),
      role: "user",
      content: text,
      createdAt: now,
      ...(images.length ? { images } : {}),
      ...(notes.length ? { note: notes.join("；") } : {}),
    };

    const current = activeIdRef.current
      ? sessionsRef.current.find((s) => s.id === activeIdRef.current) ?? null
      : null;
    const base: AiSession =
      current ?? {
        id: newId("ais"),
        title: titleOf(text),
        messages: [],
        createdAt: now,
        updatedAt: now,
        preset: clonePreset(activePresetOf(configRef.current)),
      };
    const { session: withQuestion, nodeId } = appendQuestion(base, userMessage);
    replaceSession(withQuestion);
    selectSession(withQuestion.id);
    setInput("");
    try {
      await runReply(withQuestion, withQuestion.messages, nodeId, searchContext, citations);
    } finally {
      finish();
    }
  }, [input, attachCard, attachCanvas, replaceSession, selectSession, runReply, finish]);

  const stop = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  const ops = useSessionOps({
    sessionsRef,
    activeIdRef,
    controllerRef,
    generatingRef,
    configRef,
    replaceSession,
    setSessionList,
    selectSession,
    setInput,
    store,
    runReply,
    finish,
  });
  return {
    sessions,
    activeId,
    active: sessions.find((s) => s.id === activeId) ?? null,
    streaming,
    generating,
    input,
    setInput,
    attachCard,
    attachCanvas,
    setAttachCard: setAttachCardState,
    setAttachCanvas: setAttachCanvasState,
    selectSession,
    newSession: ops.newSession,
    renameSession: ops.renameSession,
    deleteSession: ops.deleteSession,
    clearSessions: ops.clearSessions,
    branchFrom: ops.branchFrom,
    selectBranch: ops.selectBranchById,
    folders: ops.folders,
    createFolder: ops.createFolder,
    renameFolder: ops.renameFolder,
    deleteFolder: ops.deleteFolder,
    moveSession: ops.moveSession,
    togglePin: ops.togglePin,
    send,
    stop,
    regenerate: ops.regenerate,
  };
}
