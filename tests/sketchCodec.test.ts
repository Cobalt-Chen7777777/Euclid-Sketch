import assert from "node:assert/strict";
import test from "node:test";

import { decodeSketch, encodeSketch, remapIds } from "../src/io/sketchCodec";
import type { Shape } from "../src/model/types";

const point = (id: string, x = 1, y = 2): Shape => ({ id, type: "point", x, y, color: "#000" });

test("坐标系不进内嵌数据，空画布不内嵌", () => {
  const coord: Shape = { id: "c", type: "coord", xRange: [-5, 5], yRange: [-5, 5], grid: 1, axes: true };
  assert.equal(encodeSketch([coord]), null);
  const text = encodeSketch([coord, point("p")]);
  assert.ok(text);
  assert.ok(!text!.includes('"coord"'));
});

test("编码再解码：坐标不变、id 换新", () => {
  const text = encodeSketch([point("a", 3, -4)])!;
  const back = decodeSketch(text)!;
  assert.equal(back.length, 1);
  assert.equal(back[0]!.id === "a", false);
  assert.equal((back[0] as { x: number }).x, 3);
  assert.equal((back[0] as { y: number }).y, -4);
});

test("解码坏数据返回 null", () => {
  assert.equal(decodeSketch("不是 JSON"), null);
  assert.equal(decodeSketch('{"v":1}'), null);
  assert.equal(decodeSketch('{"v":1,"s":[{"id":"x","type":"外星图形"}]}'), null);
  assert.equal(decodeSketch('{"v":1,"s":[]}'), null);
});

test("重映射会同步 on 与标签锚点", () => {
  const curve: Shape = {
    id: "f", type: "function", expr: "x^2", xRange: [-5, 5], color: "#000",
  };
  const onCurve: Shape = { id: "p", type: "point", x: 1, y: 1, color: "#000", on: "f" };
  const label: Shape = {
    id: "t", type: "text", x: 1, y: 1, text: "A", size: 1, color: "#000",
    anchor: { shapeId: "p", role: "vertex:0", dx: 0, dy: 0 },
  };
  const out = remapIds([curve, onCurve, label]);
  const ids = new Set(out.map((s) => s.id));
  const p = out.find((s) => s.type === "point") as { on?: string };
  const t = out.find((s) => s.type === "text") as { anchor: { shapeId: string } };
  assert.ok(ids.has(p.on!), "点的 on 要指向新 id");
  assert.ok(ids.has(t.anchor.shapeId), "标签锚点要指向新 id");
});
