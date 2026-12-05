/** 会话导出：Markdown 文件与「只要解答」的纯文本。 */
import type { AiSession, ChatMessage } from "./types";

export function sessionToMarkdown(s: AiSession): string {
  const lines: string[] = [`# ${s.title}`, ""];
  for (const m of s.messages) {
    if (m.role === "user") {
      lines.push(`**问：**${m.content}`, "");
    } else if (m.role === "assistant") {
      lines.push(`**答：**${m.content}`, "");
    }
  }
  return lines.join("\n").trimEnd();
}

export function answerToText(messages: ChatMessage[]): string {
  return messages
    .filter((m) => m.role === "assistant" && m.content.trim())
    .map((m) => m.content.trim())
    .join("\n\n");
}
