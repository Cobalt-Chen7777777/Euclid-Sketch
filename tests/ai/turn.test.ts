import assert from "node:assert/strict";
import test from "node:test";
import { runTurn } from "../../src/ai/turn";
import type { ChatMessage } from "../../src/ai/types";

const user = (content: string, images?: string[]): ChatMessage => ({
  id: `u-${content}`,
  role: "user",
  content,
  images,
  createdAt: 1,
});

test("不带工具时一轮只请求一次并返回回答", async () => {
  let calls = 0;
  const reply = await runTurn({
    history: [user("你好")],
    system: "系统",
    config: { contextTurns: 5 },
    aiCount: () => 0,
    request: async (messages) => {
      calls += 1;
      assert.equal(messages.length, 2);
      return { content: "你好！", reasoning: "", reason: "stop" };
    },
    applyDraw: () => {},
  });
  assert.equal(calls, 1);
  assert.equal(reply.content, "你好！");
  assert.deepEqual(reply.tools, undefined);
});

test("回答里有工具块时会带着结果再请求一次", async () => {
  const sent: string[] = [];
  const reply = await runTurn({
    history: [user("算 2+2")],
    system: "系统",
    config: { contextTurns: 5 },
    aiCount: () => 0,
    request: async (messages) => {
      sent.push(messages.map((m) => String(m.content)).join("|"));
      if (sent.length === 1) return { content: "[[calc]] 2+2 [[/calc]]", reasoning: "", reason: "stop" };
      return { content: "答案是 4", reasoning: "", reason: "stop" };
    },
    applyDraw: () => {},
  });
  assert.equal(sent.length, 2);
  assert.match(sent[1] ?? "", /第 1 块（calc）：4/);
  assert.equal(reply.content, "答案是 4");
  assert.equal(reply.tools?.length, 1);
  assert.equal(reply.tools?.[0]?.kind, "calc");
});

test("工具往返最多 6 次，之后把已生成的内容返回", async () => {
  let calls = 0;
  const reply = await runTurn({
    history: [user("一直调用")],
    system: "系统",
    config: { contextTurns: 5 },
    aiCount: () => 0,
    request: async () => {
      calls += 1;
      return { content: "[[calc]] 1+1 [[/calc]]", reasoning: "", reason: "stop" };
    },
    applyDraw: () => {},
  });
  assert.equal(calls, 7);
  assert.match(reply.error ?? "", /工具调用次数过多/);
});

test("请求抛错时保留已收到的文字并记下原因", async () => {
  const reply = await runTurn({
    history: [user("讲一下")],
    system: "系统",
    config: { contextTurns: 5 },
    aiCount: () => 0,
    request: async (_messages, onEvent) => {
      onEvent({ content: "先看", reasoning: "", finishReason: null, error: null });
      throw new Error("网络断了");
    },
    applyDraw: () => {},
  });
  assert.equal(reply.content, "先看");
  assert.equal(reply.error, "网络断了");
});

test("被用户中止时不记错误", async () => {
  const controller = new AbortController();
  const reply = await runTurn({
    history: [user("讲一下")],
    system: "系统",
    config: { contextTurns: 5 },
    aiCount: () => 0,
    signal: controller.signal,
    request: async () => {
      controller.abort();
      throw new DOMException("aborted", "AbortError");
    },
    applyDraw: () => {},
  });
  assert.equal(reply.error, undefined);
  assert.equal(reply.aborted, true);
});

test("绘图结果通过 applyDraw 交给外部，图形不进消息", async () => {
  const seen: number[] = [];
  let calls = 0;
  const reply = await runTurn({
    history: [user("画个点")],
    system: "系统",
    config: { contextTurns: 5 },
    aiCount: () => 0,
    request: async () => {
      calls += 1;
      return calls === 1
        ? { content: "[[draw]] point(1,2) [[/draw]]", reasoning: "", reason: "stop" }
        : { content: "画好了", reasoning: "", reason: "stop" };
    },
    applyDraw: (r) => {
      seen.push(r.shapes.length);
    },
  });
  assert.deepEqual(seen, [1]);
  assert.equal((reply as { shapes?: unknown }).shapes, undefined);
});

test("绘图块出错时不调用 applyDraw，原因回灌给模型", async () => {
  let applied = 0;
  const sent: string[] = [];
  await runTurn({
    history: [user("画个点")],
    system: "系统",
    config: { contextTurns: 5 },
    aiCount: () => 0,
    request: async (messages) => {
      sent.push(messages.map((m) => String(m.content)).join("|"));
      return sent.length === 1
        ? { content: "[[draw]] blast(1) [[/draw]]", reasoning: "", reason: "stop" }
        : { content: "这个命令我画不了", reasoning: "", reason: "stop" };
    },
    applyDraw: () => {
      applied += 1;
    },
  });
  assert.equal(applied, 0);
  assert.match(sent[1] ?? "", /不认识的命令：blast/);
});

test("流式增量会转给界面", async () => {
  const seen: string[] = [];
  await runTurn({
    history: [user("你好")],
    system: "系统",
    config: { contextTurns: 5 },
    aiCount: () => 0,
    request: async (_messages, onEvent) => {
      onEvent({ content: "你", reasoning: "", finishReason: null, error: null });
      onEvent({ content: "好", reasoning: "", finishReason: "stop", error: null });
      return { content: "你好", reasoning: "", reason: "stop" };
    },
    applyDraw: () => {},
    onEvent: (ev) => {
      if (ev.content) seen.push(ev.content);
    },
  });
  assert.deepEqual(seen, ["你", "好"]);
});
