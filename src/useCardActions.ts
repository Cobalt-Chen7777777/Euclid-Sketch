/** 卡片读写：同步目标卡、导出 PNG、把草图写进批注，以及导出文档的派生值。 */
import { useCallback, useMemo } from "react";

import { readComments, upsertComment } from "./bridge";
import { copyTextToClipboard, dataUrlToBlob, downloadBlob, renderExportDataUrl, type ExportBg } from "./export/image";
import { toTikz } from "./export/tikz";
import { buildSketchReport, parseSketchReport } from "./model/describe";
import { encodeSketch } from "./io/sketchCodec";
import type { Shape, SketchDocument } from "./model/types";
import type { Viewport } from "./canvas/viewport";
import { toExportDoc } from "./io/documents";

export function useCardActions(o: {
  shapes: Shape[];
  doc: SketchDocument;
  viewport: Viewport;
  gridStep: number;
  tab: string;
  captureRef: React.RefObject<(() => string) | null>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  targetCard: string;
  refreshContext: () => Promise<string | null>;
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>;
  showToast: (msg: string) => void;
  exportBg: ExportBg;
}): {
  onSyncTargetCard: () => Promise<void>;
  onExportPng: () => Promise<void>;
  onWriteToMN: (noteidArg?: string) => Promise<void>;
  onRestoreFromCard: (noteidArg?: string) => Promise<void>;
  /** 把画布导出成 TikZ 代码并复制到剪贴板 */
  onCopyTikz: () => Promise<void>;
  docToExport: SketchDocument;
} {
  const { shapes, doc, viewport, gridStep, tab, captureRef, svgRef, targetCard, refreshContext,
    setShapes, showToast, exportBg } = o;

  /** 顶栏「同步」：把目标卡对齐到 MN 里当前聚焦/点选的卡 */
  const onSyncTargetCard = useCallback(async () => {
    try {
      const fid = await refreshContext();
      showToast(fid ? "已同步：目标 = MN 当前聚焦卡" : "MN 里没有聚焦的卡片：请先在脑图/文档里点开一张卡再同步");
    } catch (e) {
      showToast(`同步失败：${e instanceof Error ? e.message : "未知错误"}`);
    }
  }, [refreshContext, showToast]);

  const onExportPng = async () => {
    try {
      const { dataUrl, name } = await renderExportDataUrl(
        tab, captureRef.current, svgRef.current, exportBg, encodeSketch(shapes),
      );
      downloadBlob(dataUrlToBlob(dataUrl), name);
      showToast("PNG 已导出；想作为子卡插图，可在 MN 里给当前卡添加子卡后插入该图");
    } catch (e) {
      showToast(`导出失败：${e instanceof Error ? e.message : "未知错误"}`);
    }
  };

  // ---- 写入 MN（降级：公式/说明写批注；noteidArg 供卡片菜单命令直接指定目标卡） ----
  const onWriteToMN = async (noteidArg?: string) => {
    const fresh = noteidArg ? null : await refreshContext();
    const nid = noteidArg ?? fresh ?? targetCard;
    if (!nid) {
      showToast("请先在 MN 里点选卡片（或在卡片菜单点「设为草图目标卡」）");
      return;
    }
    if (shapes.every((s) => s.type === "coord")) {
      showToast("画布是空的：先画点内容再写入");
      return;
    }
    try {
      // upsert：同一张卡已有草图批注时改写它，不重复堆叠
      const res = await upsertComment(nid, buildSketchReport(shapes));
      showToast(res.ok ? "已写入批注（更新上次的草图纸）" : `写入失败：${res.error ?? ""}`);
    } catch (e) {
      showToast(`写入失败：${e instanceof Error ? e.message : "未知错误"}`);
    }
  };

  const docToExport = useMemo(() => toExportDoc(doc, viewport, gridStep), [doc, viewport, gridStep]);

  /** 从目标卡批注里把草图数据读回来：换台设备、清过缓存也能接着改 */
  const onRestoreFromCard = async (noteidArg?: string) => {
    const fresh = noteidArg ? null : await refreshContext();
    const nid = noteidArg ?? fresh ?? targetCard;
    if (!nid) {
      showToast("请先在 MN 里点选卡片（或在卡片菜单点「设为草图目标卡」）");
      return;
    }
    const texts = await readComments(nid);
    let restored: Shape[] | null = null;
    for (const t of texts) {
      restored = parseSketchReport(t);
      if (restored) break;
    }
    if (!restored) {
      showToast("这张卡的批注里没有可还原的草图数据");
      return;
    }
    setShapes((prev) => [...prev, ...restored!]);
    showToast(`已从批注还原 ${restored.length} 个图形`);
  };

  const onCopyTikz = async () => {
    const { code, skipped } = toTikz(shapes, viewport);
    if (await copyTextToClipboard(code)) {
      showToast(skipped.length > 0 ? `TikZ 已复制（${skipped.join("、")} 没有导出）` : "TikZ 代码已复制，粘进 LaTeX 就能编译");
    } else {
      showToast("复制失败：当前环境不允许写剪贴板");
    }
  };

  return { onSyncTargetCard, onExportPng, onWriteToMN, onRestoreFromCard, onCopyTikz, docToExport };
}
