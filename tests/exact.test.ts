import assert from "node:assert/strict";
import test from "node:test";

import { exactDegrees, exactValue } from "../src/model/exact";

const text = (v: number): string | null => exactValue(v)?.text ?? null;

test("常数与它们的倍数", () => {
  assert.equal(text(Math.PI), "π");
  assert.equal(text(Math.PI / 6), "π/6");
  assert.equal(text((3 * Math.PI) / 4), "3π/4");
  assert.equal(text(-Math.PI / 4), "-π/4");
  assert.equal(text(Math.SQRT2), "√2");
  assert.equal(text(3 * Math.SQRT2), "3√2");
  assert.equal(text(Math.sqrt(7) / 3), "√7/3");
  assert.equal(text(Math.log(2)), "ln 2");
});

test("常数加分数", () => {
  assert.equal(text(Math.E * Math.E - 1), "e²-1");
  assert.equal(text(Math.PI + 2), "2+π");
  assert.equal(text(1 - Math.E), "1-e");
});

test("纯分数", () => {
  assert.equal(text(1 / 3), "1/3");
  assert.equal(text(-7 / 9), "-7/9");
});

test("普通小数与整数不参与识别", () => {
  assert.equal(text(5), null);
  assert.equal(text(3.5), null);
  assert.equal(text(0.75), null);
  assert.equal(text(12345.678), null);
  assert.equal(text(0), null);
  assert.equal(text(Number.NaN), null);
});

test("随手拖出来的长度不会被认成漂亮数", () => {
  for (const v of [2.7181, 3.1409, 1.4146, 5.2367, 0.9871]) {
    assert.equal(text(v), null, `${v} 不该被识别`);
  }
});

test("LaTeX 形式与文本一致", () => {
  assert.equal(exactValue((3 * Math.PI) / 4)?.latex, "\\frac{3\\pi}{4}");
  assert.equal(exactValue(Math.sqrt(7) / 3)?.latex, "\\frac{\\sqrt{7}}{3}");
  assert.equal(exactValue(Math.E * Math.E - 1)?.latex, "e^{2}-1");
});

test("角度识别", () => {
  assert.equal(exactDegrees(Math.PI / 6), "30°");
  assert.equal(exactDegrees(Math.PI / 4), "45°");
  assert.equal(exactDegrees((2 * Math.PI) / 3), "120°");
  assert.equal(exactDegrees(0.7), null);
});
