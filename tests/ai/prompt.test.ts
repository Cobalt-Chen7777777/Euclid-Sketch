import assert from "node:assert/strict";
import test from "node:test";
import { buildSystemPrompt, AI_REPORT_MARK } from "../../src/ai/prompt";
import { builtInPresets, type AgentPreset } from "../../src/ai/presets";

const preset = (patch: Partial<AgentPreset> = {}): AgentPreset => ({
  ...builtInPresets()[0]!,
  ...patch,
});

test("提示词包含三种工具块写法", () => {
  const p = buildSystemPrompt(preset());
  assert.match(p, /\[\[calc\]\]/);
  assert.match(p, /\[\[draw\]\]/);
  assert.match(p, /\[\[linalg\]\]/);
});

test("提示词说明只能写 AI 图层", () => {
  assert.match(buildSystemPrompt(preset()), /AI 图层/);
});

test("提示词包含学段与风格", () => {
  const p = buildSystemPrompt(preset({ stage: "middle", styles: ["accessible"] }));
  assert.match(p, /初中/);
  assert.match(p, /通俗/);
});

test("自定义指令会注入", () => {
  const p = buildSystemPrompt(preset({ customInstruction: "先拆条件，再给步骤。" }));
  assert.match(p, /先拆条件/);
});

test("关闭基础提示后不再出现角色句", () => {
  const p = buildSystemPrompt(preset({ injectBasePrompt: false }));
  assert.doesNotMatch(p, /你是一名数学讲题助手/);
});

test("提示词列出全部绘图命令与文字命令", () => {
  const p = buildSystemPrompt(preset());
  for (const name of ["func", "param", "polar", "point", "line", "text", "view", "clear_ai"]) {
    assert.match(p, new RegExp(name));
  }
});

test("提示词列出线代命令", () => {
  const p = buildSystemPrompt(preset());
  for (const name of ["det", "rank", "inv", "rref", "charpoly", "solve"]) {
    assert.match(p, new RegExp(name));
  }
});

test("提示词要求不编造工具结果、不替用户写卡", () => {
  const p = buildSystemPrompt(preset());
  assert.match(p, /不要编造/);
  assert.match(p, /不能替用户写入卡片/);
});

test("批注前缀与草图清单的前缀不同", () => {
  assert.ok(!AI_REPORT_MARK.startsWith("【Euclid Sketch 草图"));
});
