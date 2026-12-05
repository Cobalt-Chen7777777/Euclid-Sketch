/**
 * 讲题预设：学段、回答风格、自定义指令与是否注入基础提示。
 *
 * 设计对齐 Smath 的 AgentPreset：预设在一段对话开始时快照，之后改设置不影响已有对话。
 * 提示词为本项目独立撰写，不复制第三方项目的文本。
 */

export type StageId = "university" | "high" | "middle" | "primary" | "none";

export type StyleId =
  | "accessible"
  | "rigorous"
  | "elegant"
  | "symbols"
  | "explain"
  | "essence"
  | "outline"
  | "visual"
  | "multi";

export interface AgentPreset {
  id: string;
  name: string;
  stage: StageId;
  styles: StyleId[];
  customInstruction: string;
  /** 是否把通用的角色与安全约束一起注入 */
  injectBasePrompt: boolean;
  builtIn?: boolean;
}

export const STAGES: { id: StageId; label: string; prompt: string }[] = [
  {
    id: "university",
    label: "大学",
    prompt: "学段：大学。按大学水平正常回答；用到高中及以前的知识时，用一句话简要提醒。",
  },
  {
    id: "high",
    label: "高中",
    prompt: "学段：高中。不要引入超出高中课程范围的知识，除非题目本身涉及；表述要让高中生能理解。",
  },
  {
    id: "middle",
    label: "初中",
    prompt: "学段：初中。不要引入超出初中课程范围的知识，除非题目本身涉及；表述要让初中生能理解。",
  },
  {
    id: "primary",
    label: "小学",
    prompt: "学段：小学。只用小学阶段的基础知识，避免专业术语；语气耐心，多用生活化的例子。",
  },
  { id: "none", label: "不限", prompt: "" },
];

export const STYLES: { id: StyleId; label: string; prompt: string }[] = [
  { id: "accessible", label: "通俗", prompt: "尽量用通俗易懂的语言解释，必要时用类比和生活化的例子。" },
  { id: "rigorous", label: "严谨", prompt: "表述严谨，概念、条件和推理步骤要准确，避免含糊或绝对化的说法。" },
  { id: "elegant", label: "优美", prompt: "语言自然、有节奏感，在准确的前提下兼顾可读性。" },
  {
    id: "symbols",
    label: "数学符号化",
    prompt: "尽量使用规范的数学符号，重要公式独立成行；符号首次出现时说明含义。",
  },
  { id: "explain", label: "解释符号", prompt: "遇到复杂符号或记号时，说明它的含义、读法和作用。" },
  {
    id: "essence",
    label: "从本质出发",
    prompt: "优先从定义、原理或第一性原理出发回答，而不是只给结论或套公式。",
  },
  { id: "outline", label: "先思路后过程", prompt: "先用一小段说明总体思路或解题框架，再展开详细推导。" },
  {
    id: "visual",
    label: "图文并茂",
    prompt: "在关键处配合图形说明，用绘图工具画出函数图像、几何关系或示意图，让图和文字互相印证。",
  },
  {
    id: "multi",
    label: "多算一遍",
    prompt: "关键数值、方程的解、矩阵运算等容易算错的环节，主动用计算工具算一遍，以工具结果为准继续推导。",
  },
];

const byStage = new Map(STAGES.map((s) => [s.id, s]));
const byStyle = new Map(STYLES.map((s) => [s.id, s]));

export const stageLabel = (id: StageId): string => byStage.get(id)?.label ?? "不限";
export const styleLabel = (id: StyleId): string => byStyle.get(id)?.label ?? id;
export const stagePrompt = (id: StageId): string => byStage.get(id)?.prompt ?? "";
export const stylePrompt = (id: StyleId): string => byStyle.get(id)?.prompt ?? "";

const BUILTIN: AgentPreset[] = [
  {
    id: "math",
    name: "数学问题",
    stage: "high",
    styles: ["rigorous", "symbols", "explain"],
    customInstruction: "先拆解题目条件，再给出清晰的解题步骤；最后单独给出答案，并检查是否满足全部条件。",
    injectBasePrompt: true,
    builtIn: true,
  },
  {
    id: "english",
    name: "英语问题",
    stage: "university",
    styles: ["accessible", "rigorous"],
    customInstruction: "遇到英文时给出中文解释；需要时提供自然的英文表达，并说明语法或搭配。",
    injectBasePrompt: true,
    builtIn: true,
  },
  {
    id: "knowledge",
    name: "知识点整理",
    stage: "high",
    styles: ["accessible", "rigorous", "essence"],
    customInstruction: "把知识点整理成结构清晰的提纲或表格，标注定义、公式、易错点和例子。",
    injectBasePrompt: true,
    builtIn: true,
  },
  {
    id: "socratic",
    name: "苏格拉底式讲题",
    stage: "none",
    styles: ["accessible", "rigorous"],
    customInstruction:
      "不要直接给出最终答案或完整解法。通过循序渐进的提问，引导用户自己写出下一步；每次只问一个关键问题，等用户回答后再继续。必要时给最小提示，但不要代替用户推导；只有用户明确放弃或要求总结时才给出完整答案。",
    injectBasePrompt: true,
    builtIn: true,
  },
];

/** 内置预设的副本：避免调用方改到常量 */
export function builtInPresets(): AgentPreset[] {
  return BUILTIN.map((p) => ({ ...p, styles: [...p.styles] }));
}

export function clonePreset(p: AgentPreset): AgentPreset {
  return { ...p, styles: [...p.styles] };
}

export function newPreset(id: string, name = "新预设"): AgentPreset {
  return {
    id,
    name,
    stage: "high",
    styles: ["rigorous"],
    customInstruction: "",
    injectBasePrompt: true,
  };
}

/** 规范化外部数据（本机缓存 / 导入的 JSON） */
export function normalizePreset(raw: unknown): AgentPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Record<keyof AgentPreset, unknown>>;
  if (typeof r.id !== "string" || typeof r.name !== "string") return null;
  const stage = typeof r.stage === "string" && byStage.has(r.stage as StageId) ? (r.stage as StageId) : "none";
  const styles = Array.isArray(r.styles)
    ? [...new Set(r.styles.filter((s): s is StyleId => typeof s === "string" && byStyle.has(s as StyleId)))]
    : [];
  return {
    id: r.id,
    name: r.name.slice(0, 20) || "预设",
    stage,
    styles,
    customInstruction: typeof r.customInstruction === "string" ? r.customInstruction.slice(0, 2000) : "",
    injectBasePrompt: typeof r.injectBasePrompt === "boolean" ? r.injectBasePrompt : true,
    ...(r.builtIn === true ? { builtIn: true } : {}),
  };
}

/** 读预设列表：坏数据丢掉；为空时回退内置 */
export function readPresets(raw: unknown): AgentPreset[] {
  if (!Array.isArray(raw)) return builtInPresets();
  const list = raw.map(normalizePreset).filter((p): p is AgentPreset => p !== null);
  return list.length > 0 ? list : builtInPresets();
}
