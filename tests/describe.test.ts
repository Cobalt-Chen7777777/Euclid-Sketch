import assert from "node:assert/strict";
import test from "node:test";

import { buildSketchReport, parseSketchReport } from "../src/model/describe";
import { decodeBase64, encodeBase64 } from "../src/io/base64";
import type { Shape } from "../src/model/types";

const shapes: Shape[] = [
  { id: "p1", type: "point", x: 2, y: -3, color: "#000" },
  { id: "f1", type: "function", expr: "sin(x)", xRange: [-6, 6], color: "#f00" },
];

test("base64：中文和换行都能来回", () => {
  const text = "第一行\n第二行 π √2 \"引号\"";
  assert.equal(decodeBase64(encodeBase64(text)), text);
});

test("base64：坏数据返回 null", () => {
  assert.equal(decodeBase64("!!!!"), null);
});

test("批注里带的数据能还原成图形", () => {
  const report = buildSketchReport(shapes);
  assert.ok(report.startsWith("【Euclid Sketch 草图"));
  assert.ok(report.includes("〔草图数据〕"));
  const back = parseSketchReport(report);
  assert.ok(back);
  assert.equal(back!.length, 2);
  assert.equal((back!.find((s) => s.type === "point") as { x: number }).x, 2);
});

test("没有数据行的批注读不出图形", () => {
  assert.equal(parseSketchReport("【Euclid Sketch 草图 · 共 1 项】\n\n〔几何图形〕\n1. 点 (1, 2)"), null);
});

test("数据被改坏时返回 null，不抛错", () => {
  const report = buildSketchReport(shapes);
  const broken = report.replace(/〔草图数据〕.*/, "〔草图数据〕@@@@");
  assert.equal(parseSketchReport(broken), null);
});
