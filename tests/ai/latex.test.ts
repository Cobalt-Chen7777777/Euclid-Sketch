import assert from "node:assert/strict";
import test from "node:test";
import { typesetLatex } from "../../src/math/latex";

test("公式排版输出矢量路径与尺寸", async () => {
  const r = await typesetLatex("x^2");
  assert.match(r.body, /<path/);
  assert.ok(r.width > 0);
  assert.ok(r.height > 0);
});

test("分式与根号也能排版", async () => {
  const r = await typesetLatex(String.raw`\frac{1}{2}+\sqrt{3}`);
  assert.match(r.body, /<path/);
});

test("同一公式重复排版命中缓存", async () => {
  const a = await typesetLatex("y=2x+1");
  const b = await typesetLatex("y=2x+1");
  assert.equal(a.body, b.body);
});

test("空公式直接报错", async () => {
  await assert.rejects(() => typesetLatex("   "), /公式是空的/);
});
