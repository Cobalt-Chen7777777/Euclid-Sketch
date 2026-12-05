import assert from "node:assert/strict";
import test from "node:test";

import { vertexLetters, modelVertices } from "../src/solid/vertexLabels";
import type { SolidShape } from "../src/model/types";

const solid = (kind: SolidShape["kind"], params: Record<string, number>): SolidShape => ({
  id: "s", type: "solid", kind, params, color: "#000",
});

test("正方体 8 个顶点、棱锥 n+1 个", () => {
  assert.equal(modelVertices(solid("cube", { a: 2 })).length, 8);
  assert.equal(modelVertices(solid("box", { w: 3, h: 2, d: 1.6 })).length, 8);
  assert.equal(modelVertices(solid("pyramid", { sides: 4, r: 2, h: 3 })).length, 5);
  assert.equal(modelVertices(solid("pyramid", { sides: 6, r: 2, h: 3 })).length, 7);
});

test("圆锥、圆柱、球这些圆底模型不标顶点", () => {
  assert.equal(modelVertices(solid("cone", { r: 2, h: 3 })).length, 0);
  assert.equal(modelVertices(solid("cylinder", { r: 2, h: 3 })).length, 0);
  assert.equal(modelVertices(solid("sphere", { r: 2 })).length, 0);
});

test("顶点字母按 A–H 排，超过一轮带下标", () => {
  assert.deepEqual(vertexLetters(3), ["A", "B", "C"]);
  assert.equal(vertexLetters(17)[16], "A1");
});
