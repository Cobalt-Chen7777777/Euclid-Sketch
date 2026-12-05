/**
 * 会话的本机存取。
 *
 * 存在 localStorage 的一个键下；图片体积大，只留在内存，序列化前统一去掉。
 * 存储不可用（配额满、隐私模式）时不报错：内容继续留在内存副本里，本次会话仍能用。
 */
import type { AiStorage } from "./config";
import type { AiSession, ChatMessage } from "./types";
import { normalizeSession } from "./tree";

const SESSIONS_KEY = "mathsketch.ai.sessions.v1";
const MAX_SESSIONS = 30;

export interface SessionStore {
  list(): Promise<AiSession[]>;
  get(id: string): Promise<AiSession | null>;
  save(session: AiSession): Promise<void>;
  drop(id: string): Promise<void>;
}

function isMessage(raw: unknown): raw is ChatMessage {
  if (!raw || typeof raw !== "object") return false;
  const m = raw as Partial<ChatMessage>;
  return typeof m.id === "string" && typeof m.content === "string" && typeof m.createdAt === "number";
}

function isSession(raw: unknown): raw is AiSession {
  if (!raw || typeof raw !== "object") return false;
  const s = raw as Partial<AiSession>;
  return (
    typeof s.id === "string" &&
    typeof s.title === "string" &&
    Array.isArray(s.messages) &&
    typeof s.updatedAt === "number"
  );
}

/** 图片只留在内存：写入存储前去掉 dataURL */
function stripMessage(m: ChatMessage): ChatMessage {
  if (!m.images?.length) return m;
  const { images: _images, ...rest } = m;
  return rest;
}

function stripImages(session: AiSession): AiSession {
  return {
    ...session,
    messages: session.messages.map(stripMessage),
    ...(session.nodes
      ? {
          nodes: session.nodes.map((n) => ({
            ...n,
            user: stripMessage(n.user),
            ...(n.assistant ? { assistant: stripMessage(n.assistant) } : {}),
          })),
        }
      : {}),
  };
}

export function createSessionStore(deps: { storage: AiStorage | null; idb: IDBDatabase | null }): SessionStore {
  void deps.idb;
  let memory: AiSession[] | null = null;

  const load = (): AiSession[] => {
    if (memory) return memory;
    try {
      const raw = deps.storage?.getItem(SESSIONS_KEY);
      if (!raw) {
        memory = [];
        return memory;
      }
      const parsed: unknown = JSON.parse(raw);
      memory = Array.isArray(parsed)
        ? parsed
            .filter(isSession)
            .map((s) =>
              normalizeSession({
                ...s,
                messages: s.messages.filter(isMessage),
                createdAt: typeof s.createdAt === "number" ? s.createdAt : s.updatedAt,
              }),
            )
        : [];
    } catch {
      memory = [];
    }
    return memory;
  };

  const persist = (): void => {
    try {
      deps.storage?.setItem(SESSIONS_KEY, JSON.stringify(load().map(stripImages)));
    } catch {
      // 存储不可用：内存副本仍然有效
    }
  };

  const sorted = (list: AiSession[]): AiSession[] =>
    [...list].sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    async list() {
      return sorted(load());
    },
    async get(id) {
      return load().find((s) => s.id === id) ?? null;
    },
    async save(session) {
      const list = load().filter((s) => s.id !== session.id);
      list.unshift(session);
      memory = list.slice(0, MAX_SESSIONS);
      persist();
    },
    async drop(id) {
      memory = load().filter((s) => s.id !== id);
      persist();
    },
  };
}
