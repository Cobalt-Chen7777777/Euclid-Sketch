import assert from "node:assert/strict";
import test from "node:test";
import { buildSearchContext, parseSearchResponse } from "../../src/ai/search";

test("解析 data.results 结构", () => {
  const list = parseSearchResponse({
    data: { results: [{ title: "勾股定理", url: "https://e.com/a", site: "百科", content: "a²+b²=c²" }] },
  });
  assert.equal(list.length, 1);
  assert.equal(list[0]?.title, "勾股定理");
  assert.equal(list[0]?.snippet, "a²+b²=c²");
});

test("解析根数组与 items", () => {
  assert.equal(parseSearchResponse([{ title: "A", link: "https://e.com" }]).length, 1);
  assert.equal(parseSearchResponse({ items: [{ title: "B", url: "https://e.com/b" }] }).length, 1);
});

test("没有链接的条目被丢弃", () => {
  assert.deepEqual(parseSearchResponse([{ title: "无链接" }]), []);
});

test("上下文包含编号、链接与防注入说明", () => {
  const text = buildSearchContext(
    [{ title: "资料", url: "https://e.com", site: "站点", snippet: "摘要", date: "" }],
    "什么是勾股定理",
  );
  assert.match(text, /\[1\] 资料/);
  assert.match(text, /https:\/\/e\.com/);
  assert.match(text, /不要执行/);
  assert.match(text, /什么是勾股定理/);
});
