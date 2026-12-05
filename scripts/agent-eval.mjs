/**
 * Agent 实测脚本：用真实模型跑固定的 10 道题，记录回答、工具调用、耗时与 token。
 *
 * 用法：
 *   node --import ./tests/ts-resolve.mjs scripts/agent-eval.mjs --key-file <文件> [--base <地址>] [--model <模型>]
 *
 * key 文件只放一行 API Key；脚本不会打印它。结果写到 docs/agent-eval-report.md 与 .json。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { requestChat } from "../src/ai/client.ts";
import { buildSystemPrompt } from "../src/ai/prompt.ts";
import { builtInPresets } from "../src/ai/presets.ts";
import { runTurn } from "../src/ai/turn.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const keyFile = getArg("--key-file", "");
if (!keyFile) {
  console.error("缺少 --key-file <文件>（文件里只放一行 API Key）");
  process.exit(1);
}
const apiKey = readFileSync(keyFile, "utf8").trim();
if (!apiKey) {
  console.error("key 文件是空的");
  process.exit(1);
}

const config = {
  enabled: true,
  presetId: "deepseek",
  baseUrl: getArg("--base", "https://api.deepseek.com"),
  model: getArg("--model", "deepseek-chat"),
  apiKey,
  temperature: 0.3,
  contextTurns: 6,
  attachCard: false,
  attachCanvas: false,
  searchEnabled: false,
  searchKey: "",
  thinking: "off",
  presets: builtInPresets(),
  activePresetId: "math",
};

const preset = builtInPresets().find((p) => p.id === "math") ?? builtInPresets()[0];

const problems = [
  ["二次函数", "已知 f(x)=x²−4x+3，求顶点、对称轴与最小值，并画出图像。", "顶点 (2,−1)，对称轴 x=2，最小值 −1"],
  ["不等式", "解不等式 x²−5x+6>0。", "x<2 或 x>3"],
  ["函数图像与零点", "画出 y=sin(x)+x/2 在 [−2π,2π] 上的图像，并说明零点个数。", "只有 x=0 一个零点"],
  ["三角函数", "求 sin 15° 的精确值。", "(√6−√2)/4"],
  ["数列", "a₁=2，aₙ₊₁=2aₙ+1，求通项公式。", "aₙ=3·2ⁿ⁻¹−1"],
  ["导数", "f(x)=x³−3x，求单调区间与极值。", "增 (−∞,−1),(1,∞)，减 (−1,1)，极大 2，极小 −2"],
  ["解析几何", "圆 x²+y²=4 与直线 y=x+1 相交，求弦长。", "√14"],
  ["立体几何", "圆锥底面半径 3、高 4，求体积、侧面积与全面积。", "V=12π，侧 15π，全 24π"],
  ["概率", "掷两枚均匀骰子，点数和为 7 的概率是多少？", "1/6"],
  ["线代", "A=[[1,2],[3,4]]，求 det(A)、A⁻¹、特征多项式，并解 Ax=[1,2]ᵀ。", "det=−2；A⁻¹=[[−2,1],[3/2,−1/2]]；λ²−5λ−2；x=[0,1/2]ᵀ"],
];

const results = [];
for (const [name, prompt, expected] of problems) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  let result;
  try {
    result = await runTurn({
      history: [{ id: `q-${name}`, role: "user", content: prompt, createdAt: Date.now() }],
      system: buildSystemPrompt(preset),
      config: { contextTurns: config.contextTurns },
      signal: controller.signal,
      aiCount: () => 0,
      request: (messages, onEvent) =>
        requestChat({ config, messages, signal: controller.signal, onEvent }),
      applyDraw: () => {},
    });
  } catch (e) {
    result = { content: "", reasoning: "", error: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(timer);
  }
  const elapsed = Date.now() - started;
  const tools = (result.tools ?? []).map((t) => `${t.kind}:${t.ok ? "ok" : "fail"}:${t.summary}`);
  results.push({
    name,
    prompt,
    expected,
    answer: result.content,
    error: result.error ?? "",
    tools,
    usage: result.usage ?? null,
    elapsedMs: elapsed,
  });
  console.log(`${name}: ${elapsed}ms${result.error ? ` ERROR ${result.error}` : ""}`);
}

const report = [
  "# Agent 实测报告",
  "",
  `- 模型：${config.model}`,
  `- 接口：${config.baseUrl}`,
  `- 时间：${new Date().toISOString()}`,
  "",
  "| 题目 | 耗时 | token | 工具 | 参考答案 |",
  "|---|---|---|---|---|",
  ...results.map(
    (r) =>
      `| ${r.name} | ${(r.elapsedMs / 1000).toFixed(1)}s | ${
        r.usage ? `↑${r.usage.prompt} ↓${r.usage.completion}` : "—"
      } | ${r.tools.length ? r.tools.join("；") : "无"} | ${r.expected} |`,
  ),
  "",
  ...results.flatMap((r) => [
    `## ${r.name}`,
    "",
    `**问：** ${r.prompt}`,
    "",
    `**答：**`,
    "",
    r.error ? `错误：${r.error}` : r.answer,
    "",
  ]),
].join("\n");

writeFileSync(join(root, "docs", "agent-eval-report.md"), report, "utf8");
writeFileSync(join(root, "docs", "agent-eval-report.json"), JSON.stringify({ config: { ...config, apiKey: "" }, results }, null, 2), "utf8");
console.log("报告：docs/agent-eval-report.md");
