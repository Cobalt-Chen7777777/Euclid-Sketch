/* eslint-disable no-restricted-globals, no-restricted-syntax -- 图片压缩需要创建 Image 与 canvas */
/** 附图压缩：模型看图片按长边计费，先把长边压到 1024，再转 JPEG。 */

export const IMAGE_MAX_EDGE = 1024;

/** 纯计算：按长边等比缩小，结果取整；长边不超过上限时原样返回 */
export function fitWithin(w: number, h: number, maxEdge = IMAGE_MAX_EDGE): { w: number; h: number } {
  const long = Math.max(w, h);
  if (!Number.isFinite(long) || long <= 0) return { w: 0, h: 0 };
  if (long <= maxEdge) return { w: Math.round(w), h: Math.round(h) };
  const scale = maxEdge / long;
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** dataURL → 压缩后的 dataURL；解码失败时原样返回，让请求照常发出 */
export function shrinkDataUrl(dataUrl: string, maxEdge = IMAGE_MAX_EDGE): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const { w, h } = fitWithin(img.naturalWidth || img.width, img.naturalHeight || img.height, maxEdge);
        if (w === 0 || h === 0) {
          resolve(dataUrl);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
