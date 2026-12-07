import assert from "node:assert/strict";
import test from "node:test";

import { runDraw } from "../src/ai/drawRun";

const run = (src: string, existing = 0) => runDraw(src, existing);

test("给点命名后能作中点", () => {
  const out = run([[`point("A", 0, 0)
point("B", 4, 0)
midpoint("M", "A", "B")`]].join("\n"));
  assert.deepEqual(out.errors, []);
  const m = out.shapes.find((s) => s.id.includes("midpoint"));
  assert.ok(m, JSON.stringify(out.shapes.map((s) => s.type)));
  assert.equal(m!.def?.kind, "midpoint");
  assert.equal(m!.def?.parents.length, 2);
});

test("过三点的圆与交点都能构造", () => {
  const out = run(`point("A", 0, 0)
point("B", 4, 0)
point("C", 0, 4)
circle3("k", "A", "B", "C")
line("s", -5, 0, 5, 0)
inter("X", "s", "k")`);
  assert.deepEqual(out.errors, []);
  const types = out.shapes.map((s) => s.def?.kind).filter(Boolean);
  assert.ok(types.includes("circle3"));
  assert.ok(types.includes("intersection"));
});

test("名字没定义时报错，且整块不落图形", () => {
  const out = run(`midpoint("M", "A", "B")`);
  assert.ok(out.errors.some((e) => e.includes("找不到图形 A")));
  assert.equal(out.shapes.length, 0);
});

test("四心的参数写错会报错", () => {
  const out = run(`point("A", 0, 0)
point("B", 3, 0)
point("C", 0, 3)
center("O", "A", "B", "C", "nope")`);
  assert.ok(out.errors.length > 0);
});
