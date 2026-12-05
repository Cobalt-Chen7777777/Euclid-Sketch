/* eslint-disable no-restricted-syntax, no-unsanitized/property -- 清洗后的 Markdown 只能写进 innerHTML；内容已经过 DOMPurify */
/** 一条消息：用户气泡、AI 回答（含思考、工具卡片、错误）与配图。 */
import { useEffect, useRef } from "react";

import { renderMarkdown } from "./markdown";
import type { ChatMessage } from "./types";

export function MarkdownText({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.innerHTML = renderMarkdown(text);
  }, [text]);
  return <div className="ai-md" ref={ref} />;
}

function ToolCard({ tool }: { tool: NonNullable<ChatMessage["tools"]>[number] }) {
  return (
    <details className={`ai-tool${tool.ok ? "" : " failed"}`}>
      <summary>
        <span className="ai-tool-kind">
          {tool.kind === "calc" ? "计算" : tool.kind === "draw" ? "绘图" : "线代"}
        </span>
        <span className="ai-tool-summary">{tool.summary}</span>
      </summary>
      <pre>{tool.source}</pre>
    </details>
  );
}

export function AiMessage({
  message,
  onCopy,
  onBranch,
  branch,
}: {
  message: ChatMessage;
  onCopy: (text: string) => void;
  onBranch?: (messageId: string) => void;
  branch?: { index: number; count: number; onPrev: () => void; onNext: () => void } | undefined;
}) {
  if (message.role === "user") {
    return (
      <div className="ai-msg user">
        <div className="ai-bubble">{message.content}</div>
        {message.images?.length ? (
          <div className="ai-images">
            {message.images.map((src, i) => (
              <img key={i} src={src} alt={`附图 ${i + 1}`} />
            ))}
          </div>
        ) : null}
        {message.note ? <p className="ai-note">{message.note}</p> : null}
      </div>
    );
  }
  if (message.role === "tool") return null;
  return (
    <div className="ai-msg assistant">
      {message.reasoning ? (
        <details className="ai-reasoning">
          <summary>思考过程</summary>
          <div className="ai-reasoning-body">{message.reasoning}</div>
        </details>
      ) : null}
      <MarkdownText text={message.content} />
      {message.tools?.map((tool, i) => <ToolCard key={i} tool={tool} />)}
      {message.error ? <p className="ai-error">{message.error}</p> : null}
      {message.usage ? (
        <p className="ai-usage">
          ↑{message.usage.prompt} ↓{message.usage.completion}
          {message.usage.cached > 0 ? ` · 缓存 ${message.usage.cached}` : ""} tokens
        </p>
      ) : null}
      {message.citations?.length ? (
        <ol className="ai-cites">
          {message.citations.map((c, i) => (
            <li key={c.url}>
              <a href={c.url} target="_blank" rel="noreferrer">{c.title || c.site || `来源 ${i + 1}`}</a>
            </li>
          ))}
        </ol>
      ) : null}
      {branch ? (
        <span className="ai-branch">
          <button type="button" className="ai-copy" onClick={branch.onPrev} aria-label="上一个分支">‹</button>
          <span>{branch.index}/{branch.count}</span>
          <button type="button" className="ai-copy" onClick={branch.onNext} aria-label="下一个分支">›</button>
        </span>
      ) : null}
      {message.content ? (
        <span className="ai-msg-actions">
          <button type="button" className="ai-copy" onClick={() => onCopy(message.content)}>
            复制
          </button>
          {onBranch ? (
            <button type="button" className="ai-copy" onClick={() => onBranch(message.id)}>
              从这里分支
            </button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}
