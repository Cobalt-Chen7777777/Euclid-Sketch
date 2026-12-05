/**
 * 自动保存 + 失败提示。
 * 它自己挂着 useDocAutosave（所以必须常驻渲染），失败时在面板底部贴一条常驻提示，
 * 带「导出」出口。不用 toast —— toast 只活 2 秒，说不清「内容可能丢」这件事。
 */
import { useCallback, useState } from "react";

import type { SaveFailure } from "../io/autosave";
import type { SketchDocument } from "../model/types";
import { useDocAutosave } from "../useDocAutosave";

export function saveFailureMessage(failure: SaveFailure): string {
  return failure === "too-large"
    ? "草图太大，自动保存没有写入（上限约 1.6MB）：请用「导出」存成文件，并减少图片"
    : "存储空间不足，自动保存失败：请用「导出」把草图存成文件";
}

interface Props {
  doc: SketchDocument;
  onExport: () => void;
}

export function AutosaveNotice({ doc, onExport }: Props) {
  const [warning, setWarning] = useState("");
  const onFail = useCallback((failure: SaveFailure | null) => {
    setWarning(failure ? saveFailureMessage(failure) : "");
  }, []);
  useDocAutosave(doc, onFail);

  if (!warning) return null;
  return (
    <div className="save-warning" role="alert">
      <span className="save-warning-text">{warning}</span>
      <button type="button" className="chip" onClick={onExport}>导出</button>
      <button type="button" className="save-warning-close" aria-label="关闭提醒" onClick={() => setWarning("")}>×</button>
    </div>
  );
}
