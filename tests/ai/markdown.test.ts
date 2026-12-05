import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";

// DOMPurify 在加载时读取 window：先准备好 DOM 环境，再动态导入被测模块
const dom = new JSDOM("<!doctype html><html><body></body></html>");
Object.assign(globalThis, { window: dom.window, document: dom.window.document });
const { renderMarkdown } = await import("../../src/ai/markdown");

test("段落与行内代码", () => {
  assert.match(renderMarkdown("先 **变形**，再 `x=1`"), /<strong>变形<\/strong>/);
  assert.match(renderMarkdown("先 **变形**，再 `x=1`"), /<code>x=1<\/code>/);
});

test("脚本被清除", () => {
  const html = renderMarkdown("hi <script>alert(1)</script>");
  assert.doesNotMatch(html, /<script/i);
});

test("事件属性被清除", () => {
  const html = renderMarkdown('x <img src="https://p.com/a.png" onerror="alert(1)">');
  assert.doesNotMatch(html, /onerror/i);
});

test("javascript 链接被清除", () => {
  const html = renderMarkdown("[点我](javascript:alert(1))");
  assert.doesNotMatch(html, /javascript:/i);
});

test("普通链接保留", () => {
  const html = renderMarkdown("[文档](https://example.com)");
  assert.match(html, /href="https:\/\/example.com"/);
});

test("表格与列表保留结构", () => {
  assert.match(renderMarkdown("| a | b |\n| - | - |\n| 1 | 2 |"), /<table>/);
  assert.match(renderMarkdown("- 一\n- 二"), /<ul>/);
});

test("style 属性与 style 标签被去掉", () => {
  const html = renderMarkdown('<span style="color:red">红</span><style>*{}</style>');
  assert.doesNotMatch(html, /style=/i);
  assert.doesNotMatch(html, /<style/i);
});

test("空输入得到空字符串", () => {
  assert.equal(renderMarkdown(""), "");
  assert.equal(renderMarkdown("   "), "");
});
