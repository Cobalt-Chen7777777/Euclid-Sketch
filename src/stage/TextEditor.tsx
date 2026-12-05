/** 添加 / 编辑文字与公式的浮层：文本、公式开关、字号。 */
import { useEffect } from "react";

import { CloseIcon } from "../icons";
import type { TextEditing } from "../useTextEditing";

export interface TextDraft {
  /** 有 id 表示在改已有文字，没有表示新建 */
  id?: string;
  x: number;
  y: number;
  text: string;
  latex: boolean;
  size: number;
}

interface Props {
  draft: TextDraft;
  busy: boolean;
  error: string | null;
  onChange: (patch: Partial<TextDraft>) => void;
  onConfirm: () => void;
  onCancel: () => void;
  /** 键盘弹起/收起：上层据此暂停「高度跟随内容」 */
  onTyping?: ((typing: boolean) => void) | undefined;
}

export function TextEditor({ draft, busy, error, onChange, onConfirm, onCancel, onTyping }: Props) {
  return (
    <aside className="text-editor" aria-label={draft.id ? "编辑文字" : "添加文字"}>
      <div className="drawer-head">
        <b>{draft.id ? "编辑文字" : "添加文字"}</b>
        <button type="button" className="drawer-close" onClick={onCancel} aria-label="关闭文字编辑器">
          <CloseIcon size={14} />
        </button>
      </div>
      <div className="text-editor-body">
        <textarea
          className="text-editor-input"
          rows={3}
          value={draft.text}
          autoFocus
          placeholder={draft.latex ? String.raw`例如 \frac{1}{2}、\sqrt{3}、x^2+y^2=1` : "输入文字，回车可以换行"}
          onChange={(e) => onChange({ text: e.target.value })}
          onFocus={() => onTyping?.(true)}
          onBlur={() => onTyping?.(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onConfirm();
          }}
        />
        <div className="text-editor-row">
          <label className="text-check">
            <input
              type="checkbox"
              checked={draft.latex}
              onChange={(e) => onChange({ latex: e.target.checked })}
            />
            作为公式（LaTeX）
          </label>
          <label className="text-size">
            字号
            <input
              type="range"
              min={0.4}
              max={3}
              step={0.1}
              value={draft.size}
              onChange={(e) => onChange({ size: Number(e.target.value) })}
            />
            <span>{draft.size.toFixed(1)}</span>
          </label>
        </div>
        {draft.latex ? (
          <p className="drawer-hint">直接写 LaTeX，不用加 $ 符号。公式会和画布一起导出。</p>
        ) : null}
        {error ? <p className="ai-error">{error}</p> : null}
        <div className="text-editor-actions">
          <button type="button" className="chip" onClick={onCancel}>取消</button>
          <button type="button" className="ai-primary" onClick={onConfirm} disabled={busy}>
            {busy ? "排版中…" : "确定"}
          </button>
        </div>
      </div>
    </aside>
  );
}

/** 编辑器浮层：没有草稿时什么都不渲染，App 里只留一行 */
export function TextEditorLayer({ edit, onTyping }: { edit: TextEditing; onTyping?: (typing: boolean) => void }) {
  useEffect(() => {
    if (!edit.draft) onTyping?.(false);
  }, [edit.draft, onTyping]);
  if (!edit.draft) return null;
  return (
    <TextEditor
      draft={edit.draft}
      busy={edit.busy}
      error={edit.error}
      onChange={edit.change}
      onConfirm={edit.confirm}
      onCancel={edit.cancel}
      onTyping={onTyping}
    />
  );
}
