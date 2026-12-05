import assert from "node:assert/strict";
import test from "node:test";
import { sessionToMarkdown, answerToText } from "../../src/ai/export";

const session = {
  id: "s1",
  title: "二次函数",
  createdAt: 1,
  updatedAt: 2,
  messages: [
    { id: "m1", role: "user" as const, content: "y=x^2 的顶点", createdAt: 1 },
    {
      id: "m2",
      role: "assistant" as const,
      content: "顶点是 (0, 0)",
      reasoning: "想一想",
      tools: [{ kind: "calc" as const, summary: "0", ok: true, source: "0" }],
      createdAt: 2,
    },
    { id: "m3", role: "tool" as const, content: "工具执行结果：\n第 1 块（calc）：0", createdAt: 2 },
  ],
};

test("导出包含标题、提问与回答，不含思考与工具回灌", () => {
  const md = sessionToMarkdown(session);
  assert.match(md, /二次函数/);
  assert.match(md, /y=x\^2 的顶点/);
  assert.match(md, /顶点是 \(0, 0\)/);
  assert.doesNotMatch(md, /想一想/);
  assert.doesNotMatch(md, /工具执行结果/);
});

test("解答文本只含 assistant 的正文", () => {
  assert.equal(answerToText(session.messages), "顶点是 (0, 0)");
});

test("没有回答时解答文本为空", () => {
  assert.equal(answerToText([]), "");
});
