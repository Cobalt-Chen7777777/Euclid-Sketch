import assert from "node:assert/strict";
import test from "node:test";
import { fitWithin } from "../../src/ai/convert";

test("长边超过上限时按比例缩小", () => {
  assert.deepEqual(fitWithin(2000, 1000, 1024), { w: 1024, h: 512 });
});

test("长边不超过上限时保持原尺寸", () => {
  assert.deepEqual(fitWithin(800, 600, 1024), { w: 800, h: 600 });
});

test("竖图也按长边缩放", () => {
  assert.deepEqual(fitWithin(600, 1200, 1024), { w: 512, h: 1024 });
});

test("非法尺寸返回零", () => {
  assert.deepEqual(fitWithin(0, 0), { w: 0, h: 0 });
});
