/** 设置页里的 3D 相关条目：场景显示与参数面板位置（单独成文件，设置页已经很长了） */
import { GridIcon, StrokeWidthIcon, WindowIcon } from "../icons";
import { Choice, SettingRow, Toggle } from "./controls";
import type { SketchSettings } from "./model";

interface Props {
  settings: SketchSettings;
  onChange: (patch: Partial<SketchSettings>) => void;
}

export function SolidRows({ settings, onChange }: Props) {
  return (
    <>
      <SettingRow
        icon={<GridIcon />}
        title="3D 网格与坐标轴"
        subtitle="3D 场景里的参考网格和坐标轴"
        trailing={
          <Toggle
            checked={settings.solidGrid}
            label="3D 网格"
            onChange={(solidGrid) => onChange({ solidGrid, solidAxes: solidGrid })}
          />
        }
      />
      <SettingRow
        icon={<StrokeWidthIcon />}
        title="3D 棱线"
        subtitle="模型的面片轮廓线；关掉只看面"
        trailing={
          <Toggle
            checked={settings.solidEdges}
            label="3D 棱线"
            onChange={(solidEdges) => onChange({ solidEdges })}
          />
        }
      />
      <SettingRow
        icon={<WindowIcon />}
        title="3D 参数面板"
        subtitle="模型放另一侧；面板可以随时收起，只留模型"
        trailing={
          <Choice
            label="3D 参数面板位置"
            value={settings.solidPanelSide}
            options={[
              { value: "right", label: "右侧" },
              { value: "left", label: "左侧" },
            ]}
            onChange={(solidPanelSide) => onChange({ solidPanelSide })}
          />
        }
      />
    </>
  );
}
