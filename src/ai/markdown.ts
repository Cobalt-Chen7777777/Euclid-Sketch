/**
 * 模型输出的 Markdown → 安全 HTML。
 *
 * 模型返回的内容一律当作不可信：先把 Markdown 渲染成 HTML，再交 DOMPurify 清洗。
 * 只保留文字排版需要的标签与属性，`style`、表单、内嵌框架、音视频与对象标签都去掉；
 * 链接只允许 http(s) 与 mailto，避免 `javascript:` 之类的东西。
 */
import DOMPurify from "dompurify";
import { marked } from "marked";

const ALLOWED_ATTR = ["href", "title", "alt", "colspan", "rowspan", "align", "start"];

const FORBID_TAGS = ["style", "form", "input", "button", "iframe", "video", "audio", "object", "embed"];

export function renderMarkdown(src: string): string {
  if (!src.trim()) return "";
  const html = marked.parse(src, { async: false, breaks: true, gfm: true }) as string;
  return DOMPurify.sanitize(html, {
    FORBID_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):)/i,
  });
}
