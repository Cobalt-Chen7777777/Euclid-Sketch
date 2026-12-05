/** 设置页的 AI 分组：开关、服务商、讲解默认项与本机数据清理。 */
import { useState } from "react";

import { SigmaIcon, DeleteIcon, SlidersIcon } from "../icons";
import { SettingRow, SettingsGroup, SliderRow, Toggle, Choice } from "../settings/controls";
import { clearAiKey, loadAiConfig, saveAiConfig, validateConfig, type AiConfig } from "./config";
import { pageStorage } from "./pageStorage";
import { AiPresetEditor } from "./AiPresetEditor";
import { clearUsage, loadUsage } from "./usage";

interface Props {
  onToast: (msg: string) => void;
  onClearSessions: () => void;
}

export function AiSettings({ onToast, onClearSessions }: Props) {
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig(pageStorage));
  const [confirmClear, setConfirmClear] = useState(false);
  const [usage, setUsage] = useState(() => loadUsage(pageStorage));
  const reason = validateConfig(config);

  const update = (patch: Partial<AiConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    saveAiConfig(next, pageStorage);
  };

  return (
    <>
      <SettingsGroup title="AI 讲题" accent="violet">
        <SettingRow
          icon={<SigmaIcon />}
          title="启用 AI 讲题"
          subtitle="在「AI」页里对话、讲题、自动作图"
          trailing={
            <Toggle
              checked={config.enabled}
              label="启用 AI 讲题"
              onChange={(on) => {
                if (on && reason) {
                  onToast(`先填好下面的配置：${reason}`);
                  return;
                }
                update({ enabled: on });
              }}
            />
          }
        />
        <div className="ai-field-row">
          <label className="ai-field">
            <span>接口地址</span>
            <input
              value={config.baseUrl}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => update({ baseUrl: e.target.value, presetId: "custom" })}
            />
          </label>
          <label className="ai-field">
            <span>模型</span>
            <input
              value={config.model}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => update({ model: e.target.value })}
            />
          </label>
          <label className="ai-field">
            <span>API Key</span>
            <input
              type="password"
              value={config.apiKey}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => update({ apiKey: e.target.value })}
            />
          </label>
          {reason ? <p className="ai-hint">还没配好：{reason}</p> : null}
        </div>
        <SliderRow
          icon={<SlidersIcon />}
          title="带多少轮历史"
          value={config.contextTurns}
          min={1}
          max={20}
          unit=" 轮"
          onChange={(contextTurns) => update({ contextTurns })}
        />
        <SettingRow
          icon={<SlidersIcon />}
          title="思考强度"
          subtitle="部分模型支持；关闭可省 token"
          trailing={
            <Choice
              value={config.thinking}
              options={[
                { value: "off", label: "关" },
                { value: "low", label: "低" },
                { value: "high", label: "高" },
                { value: "max", label: "最高" },
              ]}
              label="思考强度"
              onChange={(thinking) => update({ thinking })}
            />
          }
        />
        <SettingRow
          icon={<SigmaIcon />}
          title="联网搜索"
          subtitle="用 DeepSeek 搜索补充资料，回答会附引用"
          trailing={<Toggle checked={config.searchEnabled} label="联网搜索" onChange={(searchEnabled) => update({ searchEnabled })} />}
        />
        <div className="ai-field-row">
          <label className="ai-field">
            <span>搜索 Key（留空时用上面的 API Key）</span>
            <input
              type="password"
              value={config.searchKey}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => update({ searchKey: e.target.value })}
            />
          </label>
        </div>
      </SettingsGroup>

      <SettingsGroup title="讲题预设" accent="violet">
        <AiPresetEditor
          presets={config.presets}
          activeId={config.activePresetId}
          onChange={(presets, activePresetId) => update({ presets, activePresetId })}
          onToast={onToast}
        />
      </SettingsGroup>

      <SettingsGroup title="用量" accent="teal">
        {Object.entries(usage).length === 0 ? (
          <SettingRow icon={<SigmaIcon />} title="还没有用量" subtitle="完成一次回答后，这里按模型累计 token" />
        ) : (
          Object.entries(usage).map(([key, v]) => (
            <SettingRow
              key={key}
              icon={<SigmaIcon />}
              title={key}
              subtitle={`${v.calls} 次 · ↑${v.prompt} ↓${v.completion}${v.cached > 0 ? ` · 缓存 ${v.cached}` : ""}`}
            />
          ))
        )}
        <SettingRow
          icon={<DeleteIcon />}
          title="清除用量"
          subtitle="只清统计，不影响对话"
          danger
          onClick={() => {
            clearUsage(pageStorage);
            setUsage({});
            onToast("用量已清除");
          }}
        />
      </SettingsGroup>

      <SettingsGroup title="本机数据" accent="teal">
        <SettingRow
          icon={<DeleteIcon />}
          title="清除 API Key"
          subtitle="只清空 Key，其它 AI 设置保留"
          danger
          onClick={() => {
            clearAiKey(pageStorage);
            setConfig(loadAiConfig(pageStorage));
            onToast("已清除 API Key");
          }}
        />
        <SettingRow
          icon={<DeleteIcon />}
          title="清除全部 AI 会话"
          subtitle="会话只存在这台设备上，清除后无法恢复"
          danger
          onClick={() => {
            if (!confirmClear) {
              setConfirmClear(true);
              onToast("再点一次确认清除");
              return;
            }
            onClearSessions();
            setConfirmClear(false);
            onToast("已清除全部 AI 会话");
          }}
        />
      </SettingsGroup>
    </>
  );
}
