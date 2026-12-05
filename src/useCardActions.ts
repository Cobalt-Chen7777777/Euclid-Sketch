/** 卡片读写：同步目标卡、导出 PNG、把草图写进批注，以及导出文档的派生值。 */
import { useCallback, useMemo } from "react";

import { upsertComment } from "./bridge";
import { dataUrlToBlob, downloadBlob, renderExportDataUrl, type ExportBg } from "./export/image";
import { buildSketchReport } from "./model/describe";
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
  showToast: (msg: string) => void;
  exportBg: ExportBg;
}): {
  onSyncTargetCard: () => Promise<void>;
  onExportPng: () => Promise<void>;
  onWriteToMN: (noteidArg?: string) => Promise<void>;
  docToExport: SketchDocument;
} {
  const { shapes, doc, viewport, gridStep, tab, captureRef, svgRef, targetCard, refreshContext, showToast, exportBg } = o;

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
      const { dataUrl, name } = await renderExportDataUrl(tab, captureRef.current, svgRef.current, exportBg);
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

  return { onSyncTargetCard, onExportPng, onWriteToMN, docToExport };
}
