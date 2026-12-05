/** 预设编辑器：内置 + 自建，支持导入导出；改动只影响新会话。 */
import { useRef, useState } from "react";

import { downloadBlob } from "../export/image";
import { Toggle } from "../settings/controls";
import { STAGES, STYLES, clonePreset, newPreset, normalizePreset, type AgentPreset, type StageId, type StyleId } from "./presets";

interface Props {
  presets: AgentPreset[];
  activeId: string;
  onChange: (presets: AgentPreset[], activeId: string) => void;
  onToast: (msg: string) => void;
}

function summary(p: AgentPreset): string {
  const stage = STAGES.find((s) => s.id === p.stage)?.label ?? "不限";
  const styles = p.styles.map((s) => STYLES.find((x) => x.id === s)?.label ?? s).join(" / ") || "无风格";
  return `${stage} · ${styles}`;
}

export function AiPresetEditor({ presets, activeId, onChange, onToast }: Props) {
  const [editing, setEditing] = useState<AgentPreset | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = (list: AgentPreset[]) => {
    const active = list.some((p) => p.id === activeId) ? activeId : list[0]?.id ?? "";
    onChange(list, active);
  };

  const commit = () => {
    if (!editing) return;
    const name = editing.name.trim() || "预设";
    const next = { ...editing, name };
    const exists = presets.some((p) => p.id === next.id);
    save(exists ? presets.map((p) => (p.id === next.id ? next : p)) : [...presets, next]);
    setEditing(null);
  };

  const duplicate = (p: AgentPreset) => {
    const copy: AgentPreset = {
      ...clonePreset(p),
      id: `preset-${Date.now().toString(36)}`,
      name: `${p.name} 副本`.slice(0, 20),
      builtIn: false,
    };
    save([...presets, copy]);
    setEditing(copy);
  };

  const remove = (p: AgentPreset) => {
    if (p.builtIn) {
      onToast("内置预设不能删除，可以复制一份再改");
      return;
    }
    save(presets.filter((x) => x.id !== p.id));
  };

  const onExport = () => {
    const data = JSON.stringify({ version: 1, presets }, null, 2);
    downloadBlob(new Blob([data], { type: "application/json" }), "AI 预设.json");
    onToast("预设已导出");
  };

  const onImport = async (file: File) => {
    try {
      const raw = JSON.parse(await file.text()) as unknown;
      const list = Array.isArray(raw) ? raw : (raw as { presets?: unknown }).presets;
      const incoming = (Array.isArray(list) ? list : [])
        .map(normalizePreset)
        .filter((p): p is AgentPreset => p !== null)
        .map((p) => ({ ...p, id: `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, builtIn: false }));
      if (incoming.length === 0) {
        onToast("文件里没有可用的预设");
        return;
      }
      save([...presets, ...incoming]);
      onToast(`已导入 ${incoming.length} 个预设`);
    } catch {
      onToast("预设文件格式不对");
    }
  };

  const toggleStyle = (id: StyleId) => {
    if (!editing) return;
    const has = editing.styles.includes(id);
    setEditing({ ...editing, styles: has ? editing.styles.filter((s) => s !== id) : [...editing.styles, id] });
  };

  return (
    <div className="ai-presets">
      <div className="ai-preset-head">
        <b>讲题预设</b>
        <span className="ai-preset-actions">
          <button type="button" className="chip" onClick={() => setEditing(newPreset(`preset-${Date.now().toString(36)}`))}>
            新建
          </button>
          <button type="button" className="chip" onClick={() => fileRef.current?.click()}>导入</button>
          <button type="button" className="chip" onClick={onExport}>导出</button>
        </span>
      </div>
      <p className="ai-hint">预设在一段对话开始时生效；之后改设置不会改变已经开始的对话。</p>

      {editing ? (
        <div className="ai-preset-form">
          <label className="ai-field">
            <span>名称</span>
            <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          </label>
          <label className="ai-field">
            <span>学段</span>
            <select
              value={editing.stage}
              onChange={(e) => setEditing({ ...editing, stage: e.target.value as StageId })}
            >
              {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <div className="ai-field">
            <span>回答风格（可多选）</span>
            <div className="ai-style-chips">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`chip${editing.styles.includes(s.id) ? " on" : ""}`}
                  onClick={() => toggleStyle(s.id)}
                >{s.label}</button>
              ))}
            </div>
          </div>
          <label className="ai-field">
            <span>自定义指令</span>
            <textarea
              rows={3}
              value={editing.customInstruction}
              placeholder="例如：先拆条件，再给步骤，最后单独给出答案并检查。"
              onChange={(e) => setEditing({ ...editing, customInstruction: e.target.value })}
            />
          </label>
          <div className="ai-preset-toggle">
            <span>注入基础角色与安全约束</span>
            <Toggle
              checked={editing.injectBasePrompt}
              label="注入基础提示"
              onChange={(injectBasePrompt) => setEditing({ ...editing, injectBasePrompt })}
            />
          </div>
          <div className="ai-setup-actions">
            <button type="button" className="chip" onClick={() => setEditing(null)}>取消</button>
            <button type="button" className="ai-primary" onClick={commit}>保存预设</button>
          </div>
        </div>
      ) : null}

      <div className="ai-preset-list">
        {presets.map((p) => (
          <div key={p.id} className={`ai-preset-row${p.id === activeId ? " on" : ""}`}>
            <button
              type="button"
              className="ai-preset-pick"
              onClick={() => onChange(presets, p.id)}
              aria-pressed={p.id === activeId}
            >
              <b>{p.name}</b>
              <small>{summary(p)}</small>
            </button>
            <span className="ai-preset-actions">
              <button type="button" className="chip" onClick={() => setEditing(clonePreset(p))}>编辑</button>
              <button type="button" className="chip" onClick={() => duplicate(p)}>复制</button>
              <button type="button" className="chip" onClick={() => remove(p)}>删除</button>
            </span>
          </div>
        ))}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden-file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onImport(file);
        }}
      />
    </div>
  );
}
