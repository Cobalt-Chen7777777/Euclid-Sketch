/** 会话列表抽屉：文件夹分组、切换、新建、重命名、删除。 */
import { useState } from "react";

import type { AiFolder } from "./folders";
import type { AiSession } from "./types";

interface Props {
  open: boolean;
  sessions: AiSession[];
  folders: AiFolder[];
  activeId: string | null;
  onPick: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onMoveSession: (id: string, folderId: string | null) => void;
  onTogglePin: (id: string) => void;
  onExportAll: () => void;
  onClose: () => void;
}

type Filter = "all" | "ungrouped" | string;

export function AiSessions({
  open,
  sessions,
  folders,
  activeId,
  onPick,
  onNew,
  onRename,
  onDelete,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveSession,
  onTogglePin,
  onExportAll,
  onClose,
}: Props) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [newFolder, setNewFolder] = useState("");
  const [folderDraft, setFolderDraft] = useState("");
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null);
  const [confirmFolder, setConfirmFolder] = useState<string | null>(null);

  if (!open) return null;

  const visible = sessions.filter((s) => {
    if (filter === "all") return true;
    if (filter === "ungrouped") return !s.folderId;
    return s.folderId === filter;
  });
  const activeFolder = folders.find((f) => f.id === filter) ?? null;

  return (
    <div className="ai-drawer-mask" onClick={onClose}>
      <aside className="ai-drawer" aria-label="AI 会话列表" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <b>会话</b>
          <span className="ai-preset-actions">
            <button type="button" className="chip" onClick={onExportAll}>导出全部</button>
            <button type="button" className="chip" onClick={onNew}>新建</button>
          </span>
        </div>

        <div className="ai-folder-bar">
          <button type="button" className={`chip${filter === "all" ? " on" : ""}`} onClick={() => setFilter("all")}>
            全部
          </button>
          <button type="button" className={`chip${filter === "ungrouped" ? " on" : ""}`} onClick={() => setFilter("ungrouped")}>
            未分组
          </button>
          {folders.map((f) => (
            <button key={f.id} type="button" className={`chip${filter === f.id ? " on" : ""}`} onClick={() => setFilter(f.id)}>
              {f.name}
            </button>
          ))}
        </div>

        <div className="ai-folder-new">
          <input
            className="ai-session-input"
            value={newFolder}
            placeholder="新建文件夹"
            onChange={(e) => setNewFolder(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                onCreateFolder(newFolder);
                setNewFolder("");
                setFilter("all");
              }
            }}
          />
          <button
            type="button"
            className="chip"
            onClick={() => {
              onCreateFolder(newFolder);
              setNewFolder("");
              setFilter("all");
            }}
          >添加</button>
        </div>

        {activeFolder ? (
          <div className="ai-folder-manage">
            {renamingFolder === activeFolder.id ? (
              <input
                className="ai-session-input"
                value={folderDraft}
                autoFocus
                onChange={(e) => setFolderDraft(e.target.value)}
                onBlur={() => {
                  onRenameFolder(activeFolder.id, folderDraft);
                  setRenamingFolder(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    onRenameFolder(activeFolder.id, folderDraft);
                    setRenamingFolder(null);
                  }
                  if (e.key === "Escape") setRenamingFolder(null);
                }}
              />
            ) : (
              <>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    setFolderDraft(activeFolder.name);
                    setRenamingFolder(activeFolder.id);
                  }}
                >改名</button>
                {confirmFolder === activeFolder.id ? (
                  <button
                    type="button"
                    className="chip danger"
                    onClick={() => {
                      onDeleteFolder(activeFolder.id);
                      setConfirmFolder(null);
                      setFilter("all");
                    }}
                  >确认删除文件夹</button>
                ) : (
                  <button type="button" className="chip" onClick={() => setConfirmFolder(activeFolder.id)}>
                    删除文件夹
                  </button>
                )}
              </>
            )}
          </div>
        ) : null}

        <div className="ai-session-list">
          {visible.length === 0 ? <p className="ai-hint">这个分组里还没有会话。</p> : null}
          {visible.map((s) => (
            <div key={s.id} className={`ai-session${s.id === activeId ? " on" : ""}`}>
              {renaming === s.id ? (
                <input
                  className="ai-session-input"
                  value={draft}
                  autoFocus
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => {
                    onRename(s.id, draft);
                    setRenaming(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      onRename(s.id, draft);
                      setRenaming(null);
                    }
                    if (e.key === "Escape") setRenaming(null);
                  }}
                />
              ) : (
                <button type="button" className="ai-session-title" onClick={() => { onPick(s.id); onClose(); }}>
                  {s.title}
                  <small>{s.messages.length} 条</small>
                </button>
              )}
              <span className="ai-session-actions">
                <select
                  className="ai-session-folder"
                  value={s.folderId ?? ""}
                  title="移动到文件夹"
                  onChange={(e) => onMoveSession(s.id, e.target.value || null)}
                >
                  <option value="">未分组</option>
                  {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <button type="button" className="chip" onClick={() => onTogglePin(s.id)}>
                  {s.pinned ? "取消置顶" : "置顶"}
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    setDraft(s.title);
                    setRenaming(s.id);
                  }}
                >改名</button>
                {confirming === s.id ? (
                  <button type="button" className="chip danger" onClick={() => { onDelete(s.id); setConfirming(null); }}>
                    确认删除
                  </button>
                ) : (
                  <button type="button" className="chip" onClick={() => setConfirming(s.id)}>删除</button>
                )}
              </span>
            </div>
          ))}
        </div>
        <button type="button" className="chip ai-drawer-close" onClick={onClose}>关闭</button>
      </aside>
    </div>
  );
}
