/** 画布光标：每个工具给一个符合直觉的指针样式。 */
import type { Tool } from "./Canvas2D";

export function cursorFor(tool: Tool): string {
  if (tool === "lasso") return "crosshair";
  if (tool === "eraser") return "cell";
  if (tool === "pen") return "crosshair";
  if (tool === "text") return "text";
  if (tool === "place" || tool === "angle" || tool === "measure" || tool === "pick") return "crosshair";
  return "default";
}
