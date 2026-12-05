import assert from "node:assert/strict";
import test from "node:test";
import {
  chatEndpoint,
  describeHttpError,
  buildMessages,
  readChatStream,
  thinkingFields,
} from "../../src/ai/client";
import type { ChatMessage } from "../../src/ai/types";

test("接口地址拼上 completions 路径", () => {
  assert.equal(chatEndpoint("https://p.com/v1"), "https://p.com/v1/chat/completions");
  assert.equal(chatEndpoint("https://p.com/v1/"), "https://p.com/v1/chat/completions");
});

test("401 的提示指向 Key", () => {
  assert.match(describeHttpError(401), /API Key/);
});

test("402 与 429 的提示各不相同", () => {
  assert.match(describeHttpError(402), /余额/);
  assert.match(describeHttpError(429), /频繁/);
  assert.notEqual(describeHttpError(402), describeHttpError(429));
});

test("未知状态码保留原始码", () => {
  assert.match(describeHttpError(599), /599/);
});

test("请求体：系统提示词、最近若干轮、当前输入", () => {
  const history: ChatMessage[] = [
    { id: "1", role: "user", content: "第一问", createdAt: 1 },
    { id: "2", role: "assistant", content: "第一答", createdAt: 2 },
    { id: "3", role: "user", content: "第二问", createdAt: 3 },
    { id: "4", role: "assistant", content: "第二答", createdAt: 4 },
  ];
  const msgs = buildMessages("系统", history, 1);
  assert.deepEqual(msgs.map((m) => m.role), ["system", "user", "assistant"]);
  assert.equal(msgs[1]?.content, "第二问");
});

test("工具回灌消息以 user 角色发出", () => {
  const msgs = buildMessages("系统", [], 5, "工具执行结果：\n第 1 块（calc）：4");
  assert.equal(msgs.at(-1)?.role, "user");
  assert.match(String(msgs.at(-1)?.content), /工具执行结果/);
});

test("带图的消息使用图片内容格式", () => {
  const msgs = buildMessages(
    "系统",
    [{ id: "1", role: "user", content: "看图", images: ["data:image/jpeg;base64,AA"], createdAt: 1 }],
    5,
  );
  const content = msgs[1]?.content;
  assert.ok(Array.isArray(content));
  assert.equal((content as { type: string }[])[1]?.type, "image_url");
});

test("思考内容不发给模型", () => {
  const msgs = buildMessages(
    "系统",
    [{ id: "1", role: "assistant", content: "答案", reasoning: "想一想", createdAt: 1 }],
    5,
  );
  assert.equal(msgs.length, 2);
  assert.equal(JSON.stringify(msgs).includes("想一想"), false);
});

test("流：拼接内容增量并在结束原因处停下", async () => {
  const bytes = new TextEncoder();
  async function* src() {
    yield bytes.encode('data: {"choices":[{"delta":{"reasoning_content":"想一下"}}]}\n\n');
    yield bytes.encode('data: {"choices":[{"delta":{"content":"你"}}]}\n\n');
    yield bytes.encode('data: {"choices":[{"delta":{"content":"好"},"finish_reason":"stop"}]}\n\n');
    yield bytes.encode('data: {"choices":[{"delta":{"content":"不该出现"}}]}\n\n');
    yield bytes.encode("data: [DONE]\n\n");
  }
  const out: string[] = [];
  const done = await readChatStream(src(), (ev) => {
    if (ev.content) out.push(ev.content);
  });
  assert.deepEqual(out, ["你", "好"]);
  assert.equal(done.reason, "stop");
  assert.equal(done.content, "你好");
  assert.equal(done.reasoning, "想一下");
});

test("结束原因之后的 usage 仍会被收集", async () => {
  const bytes = new TextEncoder();
  async function* src() {
    yield bytes.encode('data: {"choices":[{"delta":{"content":"答"}}]}\n\n');
    yield bytes.encode('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n');
    yield bytes.encode('data: {"choices":[],"usage":{"prompt_tokens":9,"completion_tokens":2,"prompt_tokens_details":{"cached_tokens":1}}}\n\n');
    yield bytes.encode("data: [DONE]\n\n");
  }
  const done = await readChatStream(src(), () => {});
  assert.equal(done.content, "答");
  assert.deepEqual(done.usage, { prompt: 9, completion: 2, cached: 1 });
});

test("思考强度：DeepSeek 用 thinking + effort", () => {
  assert.deepEqual(thinkingFields("https://api.deepseek.com", "off"), { thinking: { type: "disabled" } });
  assert.deepEqual(thinkingFields("https://api.deepseek.com", "high"), {
    thinking: { type: "enabled" },
    reasoning_effort: "high",
  });
});

test("思考强度：其他服务商只发 reasoning_effort", () => {
  assert.deepEqual(thinkingFields("https://p.com/v1", "low"), { reasoning_effort: "low" });
  assert.deepEqual(thinkingFields("https://p.com/v1", "off"), {});
});
