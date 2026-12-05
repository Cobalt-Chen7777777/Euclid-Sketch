/** 没有可用配置时显示的表单：服务商、接口地址、模型与 Key。 */
import { useState } from "react";

import { AI_PRESETS, saveAiConfig, validateConfig, type AiConfig, type AiStorage } from "./config";

interface Props {
  config: AiConfig;
  onChange: (patch: Partial<AiConfig>) => void;
  onTest: () => Promise<string | null>;
  onSaved: () => void;
  /** 本机存储，由上层传入；组件不直接访问 localStorage */
  storage: AiStorage;
}

export function AiSetup({ config, onChange, onTest, onSaved, storage }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const onPickPreset = (id: string) => {
    const preset = AI_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    onChange({ presetId: preset.id, baseUrl: preset.baseUrl, model: preset.model });
  };

  const onSave = () => {
    const reason = validateConfig(config);
    if (reason) {
      setError(reason);
      return;
    }
    setError(null);
    saveAiConfig({ ...config, enabled: true }, storage);
    onSaved();
  };

  const onTestClick = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await onTest());
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="ai-setup">
      <h2>接入一个模型</h2>
      <p className="ai-intro">
        用自己的 API Key 连接 OpenAI 兼容接口。作图与计算仍然在本机完成，只有你点发送时，
        输入的文字和勾选的图片才会交给所选服务商。
      </p>

      <label className="ai-field">
        <span>服务商</span>
        <select value={config.presetId} onChange={(e) => onPickPreset(e.target.value)}>
          {AI_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
          <option value="custom">自定义（OpenAI 兼容）</option>
        </select>
      </label>

      <label className="ai-field">
        <span>接口地址</span>
        <input
          value={config.baseUrl}
          placeholder="https://api.deepseek.com"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => onChange({ baseUrl: e.target.value, presetId: "custom" })}
        />
      </label>

      <label className="ai-field">
        <span>模型</span>
        <input
          value={config.model}
          placeholder="deepseek-chat"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => onChange({ model: e.target.value })}
        />
      </label>

      <label className="ai-field">
        <span>API Key</span>
        <span className="ai-key-row">
          <input
            type={showKey ? "text" : "password"}
            value={config.apiKey}
            placeholder="sk-..."
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => onChange({ apiKey: e.target.value })}
          />
          <button type="button" className="chip" onClick={() => setShowKey((v) => !v)}>
            {showKey ? "隐藏" : "显示"}
          </button>
        </span>
      </label>

      {error ? <p className="ai-error">{error}</p> : null}
      {testResult ? <p className="ai-note">{testResult}</p> : null}

      <div className="ai-setup-actions">
        <button type="button" className="chip" onClick={() => void onTestClick()} disabled={testing}>
          {testing ? "测试中…" : "测试连接"}
        </button>
        <button type="button" className="ai-primary" onClick={onSave}>保存并启用</button>
      </div>
      <p className="ai-hint">Key 只保存在这台设备上，不会写进卡片，也不会随设置备份。</p>
    </div>
  );
}
