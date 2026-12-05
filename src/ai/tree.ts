/**
 * 会话分支树：一轮问答是一个节点，parentId 指向上一轮。
 * messages 始终是「当前末端节点」的祖先路径，供 UI 与导出使用。
 */
import { newId } from "../model/types";
import type { AiNode, AiSession, ChatMessage } from "./types";

function isNode(n: unknown): n is AiNode {
  if (!n || typeof n !== "object") return false;
  const v = n as Partial<AiNode>;
  return typeof v.id === "string" && (v.parentId === null || typeof v.parentId === "string") && !!v.user;
}

/** 旧会话迁移：messages 里相邻的 user + assistant 合成一个节点 */
function migrate(messages: ChatMessage[]): AiNode[] {
  const nodes: AiNode[] = [];
  let parent: string | null = null;
  for (let i = 0; i < messages.length; i += 1) {
    const m = messages[i]!;
    if (m.role !== "user" && m.role !== "assistant") continue;
    const assistant = m.role === "user" && messages[i + 1]?.role === "assistant" ? messages[i + 1] : undefined;
    const user = m.role === "user" ? m : { ...m, id: newId("ai"), role: "user" as const, content: "" };
    const node: AiNode = {
      id: newId("node"),
      parentId: parent,
      user,
      createdAt: m.createdAt,
      ...(assistant ? { assistant } : {}),
    };
    nodes.push(node);
    parent = node.id;
    if (assistant) i += 1;
  }
  return nodes;
}

export function pathTo(session: AiSession, leafId: string | null | undefined): AiNode[] {
  const nodes = session.nodes ?? [];
  if (!leafId) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const path: AiNode[] = [];
  let current = byId.get(leafId);
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.push(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path.reverse();
}

export function messagesOf(nodes: AiNode[]): ChatMessage[] {
  return nodes.flatMap((n) => (n.assistant ? [n.user, n.assistant] : [n.user]));
}

export function withLeaf(session: AiSession, leafId: string | null): AiSession {
  const path = pathTo(session, leafId);
  return { ...session, activeLeafId: leafId, messages: messagesOf(path) };
}

/** 读入时规范化：补 nodes、修 activeLeaf、重算 messages */
export function normalizeSession(session: AiSession): AiSession {
  const given = Array.isArray(session.nodes) ? session.nodes.filter(isNode) : [];
  const nodes = given.length > 0 ? given : migrate(session.messages);
  const leaf =
    session.activeLeafId && nodes.some((n) => n.id === session.activeLeafId)
      ? session.activeLeafId
      : nodes[nodes.length - 1]?.id ?? null;
  return withLeaf({ ...session, nodes }, leaf);
}

/** 追加一条提问，成为当前末端的子节点 */
export function appendQuestion(session: AiSession, user: ChatMessage): { session: AiSession; nodeId: string } {
  const node: AiNode = {
    id: newId("node"),
    parentId: session.activeLeafId ?? null,
    user,
    createdAt: user.createdAt,
  };
  const next = { ...session, nodes: [...(session.nodes ?? []), node], updatedAt: user.createdAt };
  return { session: withLeaf(next, node.id), nodeId: node.id };
}

/** 给某个节点补上回答 */
export function attachAnswer(session: AiSession, nodeId: string, assistant: ChatMessage): AiSession {
  const nodes = (session.nodes ?? []).map((n) => (n.id === nodeId ? { ...n, assistant } : n));
  return {
    ...withLeaf({ ...session, nodes }, session.activeLeafId ?? nodeId),
    updatedAt: assistant.createdAt,
  };
}

export function findNodeByMessage(session: AiSession, messageId: string): AiNode | null {
  return (
    (session.nodes ?? []).find((n) => n.user.id === messageId || n.assistant?.id === messageId) ?? null
  );
}

/** 同一个父节点下的兄弟节点（分支） */
export function siblingsOf(session: AiSession, nodeId: string): AiNode[] {
  const node = (session.nodes ?? []).find((n) => n.id === nodeId);
  if (!node) return [];
  return (session.nodes ?? []).filter((n) => n.parentId === node.parentId);
}

export interface BranchInfo {
  index: number;
  count: number;
  ids: string[];
}

export function branchInfo(session: AiSession, messageId: string): BranchInfo | null {
  const node = findNodeByMessage(session, messageId);
  if (!node) return null;
  const siblings = siblingsOf(session, node.id);
  if (siblings.length <= 1) return null;
  const index = siblings.findIndex((n) => n.id === node.id);
  return { index, count: siblings.length, ids: siblings.map((n) => n.id) };
}

/** 从某条消息所在节点切换分支（该节点就是新的末端） */
export function selectBranch(session: AiSession, nodeId: string): AiSession {
  if (!(session.nodes ?? []).some((n) => n.id === nodeId)) return session;
  return withLeaf({ ...session, updatedAt: Date.now() }, nodeId);
}

/** 重新生成：保留原节点，新建一个同父、同问题的兄弟节点 */
export function regenerateBranch(
  session: AiSession,
  nodeId: string,
): { session: AiSession; nodeId: string } | null {
  const node = (session.nodes ?? []).find((n) => n.id === nodeId);
  if (!node) return null;
  const sibling: AiNode = {
    id: newId("node"),
    parentId: node.parentId,
    user: { ...node.user, id: newId("ai") },
    createdAt: Date.now(),
  };
  const next = {
    ...session,
    nodes: [...(session.nodes ?? []), sibling],
    updatedAt: Date.now(),
  };
  return { session: withLeaf(next, sibling.id), nodeId: sibling.id };
}

/** 从某条消息继续提问：把末端设到该节点 */
export function branchFromMessage(session: AiSession, messageId: string): AiSession {
  const node = findNodeByMessage(session, messageId);
  return node ? withLeaf({ ...session, updatedAt: Date.now() }, node.id) : session;
}
