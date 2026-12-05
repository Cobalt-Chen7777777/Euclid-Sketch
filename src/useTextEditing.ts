/** 文字 / 公式的编辑状态：打开编辑器、确认排版、写回画布。 */
import { useCallback, useState } from "react";

import { newId, type Point2, type Shape, type TextShape } from "./model/types";
import type { TextDraft } from "./stage/TextEditor";

export interface TextEditing {
  draft: TextDraft | null;
  busy: boolean;
  error: string | null;
  openAt: (at: Point2) => void;
  openEdit: (shape: TextShape) => void;
  change: (patch: Partial<TextDraft>) => void;
  confirm: () => void;
  cancel: () => void;
}

export function useTextEditing(o: {
  color: string;
  layer: number;
  setShapes: React.Dispatch<React.SetStateAction<Shape[]>>;
  setSelectedId: (id: string | null) => void;
}): TextEditing {
  const [draft, setDraft] = useState<TextDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openAt = useCallback((at: Point2) => {
    setError(null);
    setDraft({ x: at.x, y: at.y, text: "", latex: false, size: 0.9 });
  }, []);

  const openEdit = useCallback((shape: TextShape) => {
    setError(null);
    setDraft({ id: shape.id, x: shape.x, y: shape.y, text: shape.text, latex: !!shape.latex, size: shape.size });
  }, []);

  const change = useCallback((patch: Partial<TextDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const cancel = useCallback(() => {
    setDraft(null);
    setError(null);
  }, []);

  const confirm = useCallback(async () => {
    if (!draft) return;
    const text = draft.text.trim();
    if (!text) {
      setDraft(null);
      return;
    }
    let patch: Partial<TextShape> = { text, latex: draft.latex, size: draft.size };
    if (draft.latex) {
      setBusy(true);
      setError(null);
      try {
        // 公式排版按需加载：MathJax 只在第一次用公式时下载
        const { typesetLatex } = await import("./math/latex");
        const rendered = await typesetLatex(text);
        patch = { ...patch, svg: rendered.body, svgW: rendered.width, svgH: rendered.height };
      } catch (e) {
        setError(`公式排版失败：${e instanceof Error ? e.message : "未知错误"}`);
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    if (draft.id) {
      const id = draft.id;
      o.setShapes((prev) => prev.map((s) => (s.id === id && s.type === "text" ? { ...s, ...patch } : s)));
    } else {
      const shape: TextShape = {
        ...patch,
        id: newId("tx"),
        type: "text",
        x: draft.x,
        y: draft.y,
        text,
        size: draft.size,
        color: o.color,
        align: "left",
      };
      o.setShapes((prev) => [...prev, { ...shape, layer: o.layer }]);
      o.setSelectedId(shape.id);
    }
    setDraft(null);
  }, [draft, o]);

  return {
    draft,
    busy,
    error,
    openAt,
    openEdit,
    change,
    confirm: () => {
      void confirm();
    },
    cancel,
  };
}
