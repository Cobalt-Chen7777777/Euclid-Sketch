/** AI 讲题页：与画布、设置并列的一级页面。 */
import { useEffect, useRef, useState } from "react";

import { downloadBlob } from "../export/image";
import { AiMessage, MarkdownText } from "./AiMessage";
import { AiSessions } from "./AiSessions";
import { AiSetup } from "./AiSetup";
import { requestChat } from "./client";
import { validateConfig, type AiConfig, type AiStorage } from "./config";
import { sessionToMarkdown } from "./export";
import { branchInfo } from "./tree";
import type { AiChatApi } from "./useAiChat";
import type { ChatMessage } from "./types";

interface Props {
  chat: AiChatApi;
  config: AiConfig;
  /** 本机存储，透传给 AiSetup；AiPage 自己不用它读写 */
  storage: AiStorage;
  /** AiSetup 保存成功后通知上层重新读取配置 */
  onConfigSaved: () => void;
  dark: boolean;
  /** 回到画布 */
  onToCanvas: () => void;
  /** 当前 AI 图层里的图形数 */
  aiShapeCount: number;
  /** 把当前会话的解答写进卡片批注 */
  onWriteCard: () => void;
  cardTitle: string | null;
  onToast: (msg: string) => void;
  /** 选择新会话使用的预设 */
  onPresetChange: (id: string) => void;
  /** 联网搜索开关 */
  onSearchChange: (on: boolean) => void;
}

const SUGGESTIONS = ["这道题怎么做？", "帮我画一下这个函数", "检查我的解题步骤"];

export function AiPage({
  chat,
  config,
  storage,
  onConfigSaved,
  onToCanvas,
  aiShapeCount,
  onWriteCard,
  cardTitle,
  onToast,
  onPresetChange,
  onSearchChange,
}: Props) {
  const [draft, setDraft] = useState<AiConfig>(config);
  const [editing, setEditing] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const streamRef = useRef<HTMLDivElement>(null);

  const ready = config.enabled && validateConfig(config) === null;
  const messages = chat.active?.messages ?? [];
  const hasAnswer = messages.some((m) => m.role === "assistant" && m.content.trim());

  useEffect(() => {
    const el = streamRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, chat.streaming?.content, chat.streaming?.reasoning]);

  const onCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast("已复制");
    } catch {
      onToast("复制失败，请长按选择文字");
    }
  };

  const onExport = () => {
    if (!chat.active) return;
    const md = sessionToMarkdown(chat.active);
    downloadBlob(new Blob([md], { type: "text/markdown" }), "AI 讲题.md");
    onToast("会话已导出");
  };

  const onTest = async (): Promise<string | null> => {
    const reason = validateConfig(draft);
    if (reason) return reason;
    const controller = new AbortController();
    try {
      await requestChat({
        config: draft,
        messages: [{ role: "user", content: "ping，只回复 ok" }],
        signal: controller.signal,
        onEvent: () => {},
      });
      return "连接正常";
    } catch (e) {
      return e instanceof Error ? e.message : "连接失败";
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void chat.send();
  };

  if (!ready || editing) {
    return (
      <div className="scroll ai-page">
        <div className="ai-head">
          <b className="ai-title">AI 讲题</b>
          {ready ? (
            <button type="button" className="chip" onClick={() => setEditing(false)}>返回对话</button>
          ) : null}
        </div>
        <div className="ai-setup-scroll">
          <AiSetup
            config={draft}
            storage={storage}
            onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
            onTest={onTest}
            onSaved={() => {
              setEditing(false);
              onConfigSaved();
            }}
          />
        </div>
      </div>
    );
  }

  const streaming = chat.streaming;

  return (
    <div className="scroll ai-page">
      <div className="ai-head">
        <button type="button" className="chip" onClick={() => setSessionsOpen(true)}>会话</button>
        <b className="ai-title">{chat.active?.title ?? "新对话"}</b>
        {cardTitle ? <small className="ai-target">{cardTitle}</small> : null}
        <span className="ai-head-actions">
          <button type="button" className="chip" onClick={() => setEditing(true)}>设置</button>
          <button type="button" className="chip" onClick={onExport} disabled={!chat.active}>导出</button>
          <button type="button" className="chip" onClick={onWriteCard} disabled={!hasAnswer}>写入批注</button>
        </span>
      </div>

      <div className="ai-stream" ref={streamRef}>
        {messages.length === 0 && !streaming ? (
          <div className="ai-empty">
            <p>把这道题交给它，让它讲思路、帮你画图。</p>
            <div className="ai-suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => chat.setInput(s)}>{s}</button>
              ))}
            </div>
            <p className="ai-hint">文字与勾选的图片会发送给 {config.model || "所选模型"}。</p>
          </div>
        ) : null}

        {messages.map((m: ChatMessage) => {
          const info = chat.active ? branchInfo(chat.active, m.id) : null;
          const branch = info
            ? {
                index: info.index + 1,
                count: info.count,
                onPrev: () => chat.selectBranch(info.ids[(info.index + info.count - 1) % info.count]!),
                onNext: () => chat.selectBranch(info.ids[(info.index + 1) % info.count]!),
              }
            : undefined;
          return (
            <AiMessage
              key={m.id}
              message={m}
              onCopy={(t) => void onCopy(t)}
              onBranch={chat.branchFrom}
              branch={branch}
            />
          );
        })}

        {streaming ? (
          <div className="ai-msg assistant streaming">
            {streaming.reasoning ? (
              <details className="ai-reasoning" open>
                <summary>正在思考</summary>
                <div className="ai-reasoning-body">{streaming.reasoning}</div>
              </details>
            ) : null}
            <MarkdownText text={streaming.content} />
            <span className="ai-caret" aria-hidden="true" />
          </div>
        ) : null}
      </div>

      {aiShapeCount > 0 ? (
        <div className="ai-layer-bar">
          <span>AI 图层有 {aiShapeCount} 个图形</span>
          <button type="button" className="chip" onClick={onToCanvas}>查看画布</button>
        </div>
      ) : null}

      <div className="ai-composer">
        <div className="ai-preset-bar">
          <span>预设</span>
          {messages.length === 0 ? (
            <select
              className="ai-preset-select"
              value={config.activePresetId}
              title="这个预设用于新会话"
              onChange={(e) => onPresetChange(e.target.value)}
            >
              {config.presets.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          ) : (
            <>
              <b className="ai-preset-label">{chat.active?.preset?.name ?? "当前预设"}</b>
              <small>只在新会话生效</small>
            </>
          )}
        </div>
        <div className="ai-attach">
          <label>
            <input
              type="checkbox"
              className="ai-attach-card"
              checked={chat.attachCard}
              onChange={(e) => chat.setAttachCard(e.target.checked)}
            />
            附带卡片图
          </label>
          <label>
            <input
              type="checkbox"
              className="ai-attach-canvas"
              checked={chat.attachCanvas}
              onChange={(e) => chat.setAttachCanvas(e.target.checked)}
            />
            附带画布
          </label>
          <label>
            <input
              type="checkbox"
              className="ai-search"
              checked={config.searchEnabled}
              onChange={(e) => onSearchChange(e.target.checked)}
            />
            联网搜索
          </label>
        </div>
        <textarea
          className="ai-input"
          value={chat.input}
          placeholder="问一道题，或让它画个图…"
          rows={2}
          onChange={(e) => chat.setInput(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className="ai-actions">
          <button type="button" className="chip" onClick={chat.regenerate} disabled={chat.generating || !hasAnswer}>
            重新生成
          </button>
          {chat.generating ? (
            <button type="button" className="ai-stop" onClick={chat.stop}>停止</button>
          ) : (
            <button
              type="button"
              className="ai-send"
              onClick={() => void chat.send()}
              disabled={!chat.input.trim()}
            >发送</button>
          )}
        </div>
      </div>

      <AiSessions
        open={sessionsOpen}
        sessions={chat.sessions}
        folders={chat.folders}
        activeId={chat.activeId}
        onPick={chat.selectSession}
        onNew={chat.newSession}
        onRename={chat.renameSession}
        onDelete={chat.deleteSession}
        onCreateFolder={chat.createFolder}
        onRenameFolder={chat.renameFolder}
        onDeleteFolder={chat.deleteFolder}
        onMoveSession={chat.moveSession}
        onTogglePin={chat.togglePin}
        onExportAll={() => {
          downloadBlob(
            new Blob([JSON.stringify(chat.sessions, null, 2)], { type: "application/json" }),
            "AI 会话.json",
          );
          onToast("会话已导出");
        }}
        onClose={() => setSessionsOpen(false)}
      />
    </div>
  );
}
