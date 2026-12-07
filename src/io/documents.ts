/**
 * 文档文件解析与导出构造。
 * 抛出的错误信息直接面向用户（导入失败的 toast）。
 */
import type { Viewport } from "../canvas/viewport";
import type { SketchDocument } from "../model/types";

/**
 * 读进来的文档统一升到 v2：
 * - v1（0.4.0 及以前）没有 def 字段，原样就是「全是自由图形」
 * - v2 带构造式定义
 * 缺 version 的旧文件按 v1 处理。
 */
export function normalizeDocument(parsed: unknown): SketchDocument {
  if (!parsed || typeof parsed !== "object") throw new Error("格式不正确");
  const doc = parsed as Partial<SketchDocument>;
  if (!Array.isArray(doc.shapes)) throw new Error("格式不正确");
  if (doc.version !== undefined && doc.version !== 1 && doc.version !== 2) {
    throw new Error("文件版本比插件新，请先升级插件");
  }
  return { ...(doc as SketchDocument), version: 2 };
}

export function readDocumentFile(file: File): Promise<SketchDocument> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(normalizeDocument(JSON.parse(String(reader.result))));
      } catch (e) {
        reject(e instanceof Error ? e : new Error("无法解析该文件"));
      }
    };
    reader.onerror = () => reject(new Error("文件读取失败"));
    reader.readAsText(file);
  });
}

/** 导出前合成文档：坐标系网格用当前设置，视图区间用画布实际区间 */
export function toExportDoc(doc: SketchDocument, viewport: Viewport, gridStep: number): SketchDocument {
  return {
    ...doc,
    shapes: doc.shapes.map((s) => (s.type === "coord" ? { ...s, grid: gridStep } : s)),
    view: {
      xRange: viewport.xRange,
      yRange: viewport.yRange,
      grid: gridStep,
    },
  };
}
