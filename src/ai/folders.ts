/** 会话文件夹：只存本机，用于分组。 */
import type { AiStorage } from "./config";

const KEY = "mathsketch.ai.folders.v1";

export interface AiFolder {
  id: string;
  name: string;
}

export function loadFolders(storage: AiStorage): AiFolder[] {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (f): f is AiFolder =>
          !!f && typeof f === "object" && typeof (f as AiFolder).id === "string" && typeof (f as AiFolder).name === "string",
      )
      .map((f) => ({ id: f.id, name: f.name.slice(0, 20) }));
  } catch {
    return [];
  }
}

export function saveFolders(folders: AiFolder[], storage: AiStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(folders));
  } catch {
    // 存储不可用：本次会话内仍生效
  }
}
