/**
 * 设置页「导出」分组：模型文件、写入卡片、图片底色。
 * 单独成文件，设置页本身已经很长了。
 */
import { ExportIcon, ImportIcon, WriteIcon } from "../icons";
import { Choice, SettingRow, SettingsGroup } from "./controls";
import type { SketchSettings } from "./model";

/** 数据与导出相关的能力（画布页不再放这些按钮，避免挤占绘图区） */
export interface DataActions {
  topic: string | null;
  cards: { noteid: string; title: string }[];
  targetCard: string;
  onTargetCard: (id: string) => void;
  canWriteImage: boolean;
  onImport: () => void;
  onExport: () => void;
  onExportPng: () => void;
  onWrite: () => void;
  onRestore: () => void;
}

interface Props {
  settings: SketchSettings;
  onChange: (patch: Partial<SketchSettings>) => void;
  data: DataActions;
}

export function DataSection({ settings, onChange, data }: Props) {
  return (
  <>
    <SettingsGroup title="模型文件" accent="blue">
      <SettingRow
        icon={<ImportIcon />}
        title="导入模型 JSON"
        subtitle="从「文件」App 选择之前导出的 .json"
        onClick={data.onImport}
      />
      <SettingRow
        icon={<ExportIcon />}
        title="导出模型 JSON"
        subtitle="图形、笔迹与视图范围，可再次导入"
        onClick={data.onExport}
      />
      <SettingRow
        icon={<ExportIcon />}
        title="图片底色"
        subtitle={
          settings.exportBg === "transparent"
            ? "透明底：贴到深色卡片上不留白块"
            : settings.exportBg === "white"
              ? "纯白底：打印，或贴到白底文档里"
              : "纸色底：与画布同色"
        }
        trailing={
          <Choice
            label="图片底色"
            value={settings.exportBg}
            options={[
              { value: "paper", label: "纸色" },
              { value: "white", label: "纯白" },
              { value: "transparent", label: "透明" },
            ]}
            onChange={(exportBg) => onChange({ exportBg })}
          />
        }
      />
    </SettingsGroup>

    <SettingsGroup title="写入卡片" accent="teal">
      <SettingRow
        icon={<WriteIcon />}
        title="写入到卡片"
        subtitle={
          data.cards.length === 0
            ? "当前学习集里没有可用卡片"
            : data.canWriteImage
              ? "已检测到图片写入能力"
              : "以「批注 + 手动插入 PNG」方式落地"
        }
        trailing={
          <select
            className="set-select"
            value={data.targetCard}
            aria-label="目标卡片"
            onChange={(e) => data.onTargetCard(e.target.value)}
          >
            {data.cards.length === 0 ? <option value="">（无可用卡片）</option> : null}
            {data.cards.map((c) => (
              <option key={c.noteid} value={c.noteid}>{c.title}</option>
            ))}
          </select>
        }
      />
      <SettingRow
        icon={<WriteIcon />}
        title="写入构图说明"
        subtitle="把画布图形清单写进目标卡片批注；图片用「导出 PNG」手动插入（MN 未开放图片直写接口）"
        onClick={data.onWrite}
      />
      <SettingRow
        icon={<ImportIcon />}
        title="从批注恢复草图"
        subtitle="读取目标卡片批注里带的图形数据，还原成可编辑的图形（换设备、清过缓存时用）"
        onClick={data.onRestore}
      />
    </SettingsGroup>
  </>
  );
}
