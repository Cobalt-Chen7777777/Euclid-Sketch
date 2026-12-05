/**
 * 面板顶部：迷你条（收起态）+ 品牌行（含窗口控制）+ 主视图切换。
 *
 * 迷你模式的显隐由 CSS 负责（MN 会改 <html data-mode="mini">），
 * 这里不做状态判断，避免和宿主状态不同步。
 */
import {
  AngleIcon, BrandIcon, CircleToolIcon, CloseIcon, CopyIcon,
  ExpandIcon, GearIcon, HistoryIcon, ImageIcon, LineToolIcon, MinimizeIcon, PointToolIcon, SigmaIcon,
} from "./icons";

/**
 * 迷你条可放的动作清单（设置页勾选顺序即显示顺序）。
 * expand 是必选项：收起后只能从这里展开，删掉就再也打不开面板了。
 */
export const MINI_ACTIONS: { id: string; label: string; Icon: typeof PointToolIcon }[] = [
  { id: "point", label: "快速画点", Icon: PointToolIcon },
  { id: "line", label: "快速画线段", Icon: LineToolIcon },
  { id: "circle", label: "快速画圆", Icon: CircleToolIcon },
  { id: "angle", label: "快速画角度", Icon: AngleIcon },
  { id: "insert", label: "插入卡片图", Icon: ImageIcon },
  { id: "copy", label: "复制草图", Icon: CopyIcon },
  { id: "calc", label: "打开计算器", Icon: SigmaIcon },
  { id: "history", label: "打开历史记录", Icon: HistoryIcon },
  { id: "settings", label: "打开设置", Icon: GearIcon },
  { id: "expand", label: "展开面板", Icon: ExpandIcon },
  { id: "close", label: "关闭插件窗口", Icon: CloseIcon },
];

/** 不允许取消的迷你条按钮：少了它收起后就打不开面板 */
export const MINI_REQUIRED_ACTIONS = ["expand"];

export type PanelView = "canvas" | "ai" | "settings";

interface Props {
  view: PanelView;
  onViewChange: (view: PanelView) => void;
  /** 收起为迷你条 */
  onCollapse: () => void;
  /** 从迷你条展开 */
  onExpand: () => void;
  /** 关闭面板 */
  onClose: () => void;
  /** 迷你条上的卡片导航（收起后仍可切卡） */
  onPrev?: () => void;
  onNext?: () => void;
  hasCards?: boolean;
  /** 迷你条图形快建：传图形 id（point / line / circle / angle） */
  onQuickShape?: (kind: string) => void;
  /** 迷你条快捷：复制整张草图 */
  onQuickCopy?: () => void;
  /** 迷你条快捷：把当前目标卡插进画布 */
  onQuickInsert?: () => void;
  /** 迷你条快捷：打开计算器 */
  onQuickCalc?: () => void;
  /** 迷你条快捷：打开历史记录 */
  onQuickHistory?: () => void;
  /** 迷你条快捷：打开设置 */
  onQuickSettings?: () => void;
  /** 迷你条方向 */
  orientation?: "h" | "v";
  /** 迷你条显示的动作 id 列表（顺序即显示顺序） */
  actions?: string[];
  /** 是否显示 AI 入口（不带 AI 的构建里隐藏） */
  aiEnabled?: boolean;
}

export function PanelHeader({
  view, onViewChange, onCollapse, onExpand, onClose, onQuickShape, onQuickCopy, onQuickInsert,
  onQuickCalc, onQuickHistory, onQuickSettings,
  orientation = "h", actions = ["point", "line", "circle", "angle", "insert", "copy", "expand", "close"],
  aiEnabled = true,
}: Props) {
  return (
    <>
      <div className={`mini-bar${orientation === "v" ? " vertical" : ""}`}>
        <span className="brand-badge" aria-hidden="true"><BrandIcon size={13} /></span>
        <span className="mini-divider" aria-hidden="true" />
        {orientation === "v" ? null : <span className="mini-title">Euclid Sketch</span>}
        {MINI_ACTIONS.filter((a) => actions.includes(a.id) || MINI_REQUIRED_ACTIONS.includes(a.id)).map((a) => {
          const run = () => {
            if (a.id === "expand") return onExpand();
            if (a.id === "close") return onClose();
            if (a.id === "insert") return onQuickInsert?.();
            if (a.id === "copy") return onQuickCopy?.();
            if (a.id === "calc") return onQuickCalc?.();
            if (a.id === "history") return onQuickHistory?.();
            if (a.id === "settings") return onQuickSettings?.();
            onQuickShape?.(a.id);
          };
          return (
            <button key={a.id} type="button" className="mini-btn icon" onClick={run}
              aria-label={a.label} title={a.label}>
              <a.Icon size={16} />
            </button>
          );
        })}
      </div>

      <header className="appbar">
        <div className="brand">
          <span className="brand-badge" aria-hidden="true"><BrandIcon size={13} /></span>
          <span className="brand-text">
            <b>Euclid Sketch</b>
            <small>数学模型构图</small>
          </span>
        </div>
        <div className="wincontrols">
          <button
            type="button" className="win-btn" onClick={onCollapse}
            aria-label="收起插件窗口" title="收起为迷你条"
          ><MinimizeIcon /></button>
          <button
            type="button" className="win-btn" onClick={onClose}
            aria-label="关闭插件窗口" title="关闭面板"
          ><CloseIcon /></button>
        </div>
      </header>

      <nav className="appnav full" aria-label="主视图">
        <button className={view === "canvas" ? "on" : ""} onClick={() => onViewChange("canvas")}>画布</button>
        {aiEnabled ? (
          <button className={view === "ai" ? "on" : ""} onClick={() => onViewChange("ai")}>AI</button>
        ) : null}
        <button className={view === "settings" ? "on" : ""} onClick={() => onViewChange("settings")}>设置</button>
      </nav>
    </>
  );
}
