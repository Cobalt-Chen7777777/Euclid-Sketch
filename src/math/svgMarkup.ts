/**
 * 把 MathJax 输出的 SVG 子标记转成 React 元素。
 *
 * 画布本身是 SVG，公式必须作为真正的 SVG 节点参与渲染与导出，不能塞 HTML。
 * 这里用 DOMParser 解析标记，再逐节点建 React 元素；不使用 innerHTML。
 * 同一个公式的标记只转换一次，之后的渲染直接复用。
 */
import { createElement, type ReactNode } from "react";

const cache = new Map<string, ReactNode>();

const ATTR_MAP: Record<string, string> = {
  class: "className",
  "xlink:href": "href",
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-dasharray": "strokeDasharray",
  "stroke-miterlimit": "strokeMiterlimit",
  "fill-rule": "fillRule",
  "clip-rule": "clipRule",
  "clip-path": "clipPath",
  "font-size": "fontSize",
  "font-family": "fontFamily",
  "text-anchor": "textAnchor",
  "dominant-baseline": "dominantBaseline",
  "stop-color": "stopColor",
  "stop-opacity": "stopOpacity",
  "xmlns:xlink": "",
};

function convert(node: Element, key: number): ReactNode {
  const props: Record<string, unknown> = { key };
  for (const attr of Array.from(node.attributes)) {
    const mapped = ATTR_MAP[attr.name];
    if (mapped === "") continue;
    if (attr.name === "xmlns" || attr.name === "style") continue;
    props[mapped ?? attr.name] = attr.value;
  }
  const children: ReactNode[] = [];
  Array.from(node.childNodes).forEach((child, index) => {
    if (child.nodeType === 1) children.push(convert(child as Element, index));
    else if (child.nodeType === 3 && child.textContent) children.push(child.textContent);
  });
  return createElement(node.tagName, props, ...children);
}

/** 输入 `<g>…</g>` 内部或 `<svg>` 内部的一段标记，返回可直接放进画布的 React 节点 */
export function svgBodyToReact(body: string): ReactNode {
  const hit = cache.get(body);
  if (hit) return hit;
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`,
    "image/svg+xml",
  );
  const root = doc.documentElement;
  const nodes: ReactNode[] = [];
  Array.from(root.childNodes).forEach((child, index) => {
    if (child.nodeType === 1) nodes.push(convert(child as Element, index));
  });
  const out = createElement("g", null, ...nodes);
  cache.set(body, out);
  return out;
}
