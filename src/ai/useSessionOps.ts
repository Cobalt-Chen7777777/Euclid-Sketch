/** 会话层面的操作：新建、改名、删除、清空、分支与重答。 */
import { useCallback, useState } from "react";
import type { MutableRefObject } from "react";

import { newId } from "../model/types";
import type { AiConfig } from "./config";
import { loadFolders, saveFolders, type AiFolder } from "./folders";
import { pageStorage } from "./pageStorage";
import { clonePreset } from "./presets";
import { activePresetOf } from "./sessionMeta";
import { branchFromMessage, regenerateBranch, selectBranch } from "./tree";
import type { AiSession, ChatMessage } from "./types";

interface Options {
  sessionsRef: MutableRefObject<AiSession[]>;
  activeIdRef: MutableRefObject<string | null>;
  controllerRef: MutableRefObject<AbortController | null>;
  generatingRef: MutableRefObject<boolean>;
  configRef: MutableRefObject<AiConfig>;
  replaceSession: (session: AiSession) => void;
  /** 同步写回会话列表（ref + state） */
  setSessionList: (list: AiSession[]) => void;
  selectSession: (id: string | null) => void;
  setInput: (value: string) => void;
  store: { drop(id: string): Promise<void> };
  runReply: (session: AiSession, history: ChatMessage[], nodeId: string) => Promise<void>;
  finish: () => void;
}

export function useSessionOps(o: Options) {
  const [folders, setFolders] = useState<AiFolder[]>(() => loadFolders(pageStorage));

  const createFolder = useCallback((name: string) => {
    const clean = name.trim().slice(0, 20);
    if (!clean) return;
    setFolders((prev) => {
      if (prev.some((f) => f.name === clean)) return prev;
      const next = [...prev, { id: newId("folder"), name: clean }];
      saveFolders(next, pageStorage);
      return next;
    });
  }, []);

  const renameFolder = useCallback((id: string, name: string) => {
    const clean = name.trim().slice(0, 20);
    if (!clean) return;
    setFolders((prev) => {
      const next = prev.map((f) => (f.id === id ? { ...f, name: clean } : f));
      saveFolders(next, pageStorage);
      return next;
    });
  }, []);

  const deleteFolder = useCallback(
    (id: string) => {
      setFolders((prev) => {
        const next = prev.filter((f) => f.id !== id);
        saveFolders(next, pageStorage);
        return next;
      });
      const changed = o.sessionsRef.current.filter((s) => s.folderId === id);
      for (const s of changed) {
        const { folderId: _folderId, ...rest } = s;
        o.replaceSession(rest);
      }
    },
    [o],
  );

  const moveSession = useCallback(
    (sessionId: string, folderId: string | null) => {
      const session = o.sessionsRef.current.find((s) => s.id === sessionId);
      if (!session) return;
      if (folderId) {
        o.replaceSession({ ...session, folderId });
        return;
      }
      const { folderId: _folderId, ...rest } = session;
      o.replaceSession(rest);
    },
    [o],
  );

  const togglePin = useCallback(
    (sessionId: string) => {
      const session = o.sessionsRef.current.find((s) => s.id === sessionId);
      if (!session) return;
      o.replaceSession({ ...session, pinned: !session.pinned });
    },
    [o],
  );

  const regenerate = useCallback(() => {
    const id = o.activeIdRef.current;
    if (!id || o.generatingRef.current) return;
    const session = o.sessionsRef.current.find((s) => s.id === id);
    if (!session) return;
    const nodes = session.nodes ?? [];
    const leaf = session.activeLeafId ?? [...nodes].reverse().find((n) => n.assistant)?.id ?? null;
    if (!leaf) return;
    const branch = regenerateBranch(session, leaf);
    if (!branch) return;
    o.replaceSession(branch.session);
    void o.runReply(branch.session, branch.session.messages, branch.nodeId).finally(o.finish);
  }, [o]);

  const newSession = useCallback(() => {
    const now = Date.now();
    const session: AiSession = {
      id: newId("ais"),
      title: "新对话",
      messages: [],
      createdAt: now,
      updatedAt: now,
      preset: clonePreset(activePresetOf(o.configRef.current)),
    };
    o.replaceSession(session);
    o.selectSession(session.id);
    o.setInput("");
  }, [o]);

  const renameSession = useCallback(
    (id: string, title: string) => {
      const session = o.sessionsRef.current.find((s) => s.id === id);
      if (!session) return;
      o.replaceSession({ ...session, title: title.trim().slice(0, 30) || "新对话", updatedAt: Date.now() });
    },
    [o],
  );

  const deleteSession = useCallback(
    (id: string) => {
      if (o.generatingRef.current && o.activeIdRef.current === id) o.controllerRef.current?.abort();
      const next = o.sessionsRef.current.filter((s) => s.id !== id);
      o.setSessionList(next);
      void o.store.drop(id);
      if (o.activeIdRef.current === id) o.selectSession(next[0]?.id ?? null);
    },
    [o],
  );

  const clearSessions = useCallback(() => {
    o.controllerRef.current?.abort();
    for (const s of o.sessionsRef.current) void o.store.drop(s.id);
    o.setSessionList([]);
    o.selectSession(null);
  }, [o]);

  const branchFrom = useCallback(
    (messageId: string) => {
      const source = o.activeIdRef.current
        ? o.sessionsRef.current.find((s) => s.id === o.activeIdRef.current) ?? null
        : null;
      if (!source) return;
      const next = branchFromMessage(source, messageId);
      if (next === source) return;
      o.replaceSession(next);
      o.setInput("");
    },
    [o],
  );

  const selectBranchById = useCallback(
    (nodeId: string) => {
      const source = o.activeIdRef.current
        ? o.sessionsRef.current.find((s) => s.id === o.activeIdRef.current) ?? null
        : null;
      if (!source) return;
      o.replaceSession(selectBranch(source, nodeId));
    },
    [o],
  );

  return {
    folders,
    createFolder,
    renameFolder,
    deleteFolder,
    moveSession,
    togglePin,
    regenerate,
    newSession,
    renameSession,
    deleteSession,
    clearSessions,
    branchFrom,
    selectBranchById,
  };
}
