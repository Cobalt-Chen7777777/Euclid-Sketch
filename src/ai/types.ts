/** AI 讲题模块的公共类型。
 * 这里不放实现，避免出现循环引用。
 */
import type { AgentPreset } from "./presets";
import type { Citation } from "./search";
import type { TokenUsage } from "./sse";

export type ChatRole = "user" | "assistant" | "system" | "tool";

/** 一轮里执行过的工具，显示在回答下方 */
export interface ToolEvent {
  kind: "calc" | "draw" | "linalg";
  /** 面向用户的短摘要，例如「12」或「已画 3 个图形」 */
  summary: string;
  ok: boolean;
  /** 模型写下的原始命令 */
  source: string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  /** 模型的思考内容，仅 assistant 消息有 */
  reasoning?: string;
  /** 本条消息附带的图片，dataURL 形式；只留在内存，不写入存储 */
  images?: string[];
  /** 本轮执行过的工具事件，仅 assistant 消息有 */
  tools?: ToolEvent[];
  /** 生成被中断或失败时面向用户的原因 */
  error?: string;
  /** 附在消息下方的提示，例如「卡片图没能附上」 */
  note?: string;
  /** 本轮（含工具往返）的 token 用量 */
  usage?: TokenUsage;
  /** 本轮联网搜索的引用 */
  citations?: Citation[];
  createdAt: number;
}

/** 一轮问答 = 一个节点；parentId 形成分支树 */
export interface AiNode {
  id: string;
  parentId: string | null;
  user: ChatMessage;
  assistant?: ChatMessage;
  createdAt: number;
}

export interface AiSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  /** 分支树：旧会话没有该字段时按 messages 迁移 */
  nodes?: AiNode[];
  /** 当前分支的末端节点 */
  activeLeafId?: string | null;
  /** 所属文件夹；不设表示未分组 */
  folderId?: string;
  /** 置顶 */
  pinned?: boolean;
  /** 会话开始时快照的预设：之后改设置不影响已开始的对话 */
  preset?: AgentPreset;
}
