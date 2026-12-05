import assert from "node:assert/strict";
import test from "node:test";
import { parseSseChunk, readSse } from "../../src/ai/sse";

test("一个数据块解析出内容与结束原因", () => {
  const ev = parseSseChunk(
    'data: {"choices":[{"delta":{"content":"你好"},"finish_reason":null}]}\n\n',
  );
  assert.equal(ev?.content, "你好");
  assert.equal(ev?.finishReason, null);
});

test("思考内容单独给出", () => {
  const ev = parseSseChunk('data: {"choices":[{"delta":{"reasoning_content":"想一下"}}]}\n\n');
  assert.equal(ev?.reasoning, "想一下");
  assert.equal(ev?.content, "");
});

test("DONE 标记返回结束事件", () => {
  assert.deepEqual(parseSseChunk("data: [DONE]\n\n"), {
    content: "",
    reasoning: "",
    finishReason: "done",
    error: null,
  });
});

test("错误负载被识别", () => {
  const ev = parseSseChunk('data: {"error":{"message":"余额不足","code":"invalid_request_error"}}\n\n');
  assert.equal(ev?.error, "余额不足");
});

test("损坏的 JSON 被跳过", () => {
  assert.equal(parseSseChunk("data: {not json\n\n"), null);
});

test("注释与空行不产生事件", () => {
  assert.equal(parseSseChunk(": keep-alive\n\n"), null);
  assert.equal(parseSseChunk("\n\n"), null);
});

test("字节流按空行切块，跨块的半截数据会等下一块", async () => {
  const bytes = new TextEncoder();
  async function* src() {
    yield bytes.encode('data: {"choices":[{"delta":{"content":"a"}}]}\n\n');
    yield bytes.encode('data: {"choices":[{"delta":{"con');
    yield bytes.encode('tent":"b"}}]}\n\n');
  }
  const out: string[] = [];
  for await (const ev of readSse(src())) out.push(ev.content);
  assert.deepEqual(out, ["a", "b"]);
});

test("流末尾没有空行的事件也会被解析", async () => {
  const bytes = new TextEncoder();
  async function* src() {
    yield bytes.encode('data: {"choices":[{"delta":{"content":"尾"}}]}');
  }
  const out: string[] = [];
  for await (const ev of readSse(src())) out.push(ev.content);
  assert.deepEqual(out, ["尾"]);
});

test("usage 块单独解析", () => {
  const ev = parseSseChunk(
    'data: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":4,"prompt_tokens_details":{"cached_tokens":3}}}\n\n',
  );
  assert.deepEqual(ev?.usage, { prompt: 10, completion: 4, cached: 3 });
});

test("兼容 prompt_cache_hit_tokens", () => {
  const ev = parseSseChunk('data: {"usage":{"prompt_tokens":5,"completion_tokens":1,"prompt_cache_hit_tokens":2}}\n\n');
  assert.equal(ev?.usage?.cached, 2);
});
