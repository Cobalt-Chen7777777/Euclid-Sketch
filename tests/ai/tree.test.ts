import assert from "node:assert/strict";
import test from "node:test";
import { appendQuestion, attachAnswer, branchFromMessage, branchInfo, messagesOf, normalizeSession, pathTo, regenerateBranch, selectBranch } from "../../src/ai/tree";
import type { AiSession, ChatMessage } from "../../src/ai/types";

const msg = (id: string, role: "user" | "assistant", content: string): ChatMessage => ({ id, role, content, createdAt: 1 });

const empty = (): AiSession => ({
  id: "s1", title: "t", messages: [], createdAt: 1, updatedAt: 1,
});

test("旧会话按 user + assistant 迁移成节点链", () => {
  const session = normalizeSession({
    ...empty(),
    messages: [msg("u1", "user", "问1"), msg("a1", "assistant", "答1"), msg("u2", "user", "问2"), msg("a2", "assistant", "答2")],
  });
  assert.equal(session.nodes?.length, 2);
  assert.equal(session.nodes?.[1]?.parentId, session.nodes?.[0]?.id);
  assert.equal(session.messages.length, 4);
  assert.equal(session.activeLeafId, session.nodes?.[1]?.id);
});

test("追加提问与回答", () => {
  const { session: s1, nodeId } = appendQuestion(normalizeSession(empty()), msg("u1", "user", "问"));
  assert.equal(pathTo(s1, nodeId).length, 1);
  const s2 = attachAnswer(s1, nodeId, msg("a1", "assistant", "答"));
  assert.deepEqual(messagesOf(pathTo(s2, nodeId)).map((m) => m.content), ["问", "答"]);
});

test("重答产生兄弟节点，可以切换分支", () => {
  let s = normalizeSession(empty());
  const q = appendQuestion(s, msg("u1", "user", "问"));
  s = attachAnswer(q.session, q.nodeId, msg("a1", "assistant", "旧答"));
  const r = regenerateBranch(s, s.activeLeafId!)!;
  s = attachAnswer(r.session, r.nodeId, msg("a2", "assistant", "新答"));
  const info = branchInfo(s, "a2");
  assert.equal(info?.count, 2);
  assert.equal(info?.ids.length, 2);
  const other = selectBranch(s, info!.ids.find((id) => id !== s.activeLeafId)!);
  assert.deepEqual(other.messages.map((m) => m.content), ["问", "旧答"]);
});

test("从某条消息继续提问会挂在该节点下", () => {
  let s = normalizeSession(empty());
  const q1 = appendQuestion(s, msg("u1", "user", "问1"));
  s = attachAnswer(q1.session, q1.nodeId, msg("a1", "assistant", "答1"));
  const q2 = appendQuestion(s, msg("u2", "user", "问2"));
  s = attachAnswer(q2.session, q2.nodeId, msg("a2", "assistant", "答2"));
  const back = branchFromMessage(s, "a1");
  assert.deepEqual(back.messages.map((m) => m.content), ["问1", "答1"]);
  const q3 = appendQuestion(back, msg("u3", "user", "问3"));
  assert.equal(q3.session.nodes?.length, 3);
  assert.equal(q3.session.messages.at(-1)?.content, "问3");
});
