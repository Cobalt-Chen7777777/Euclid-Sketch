/**
 * LaTeX → SVG（MathJax，本地排版）。
 *
 * 输出是纯路径的 SVG 子标记，画进画布后能和图形一起导出，不依赖字体文件。
 * 整个模块按需加载：只有第一次用公式时才会拉 MathJax 的 chunk。
 */
export interface LatexResult {
  /** <svg> 内部的标记，直接放进画布的 <g> 里 */
  body: string;
  /** MathJax 的排版尺寸，单位是 1/1000 em */
  width: number;
  height: number;
}

interface Engine {
  convert: (tex: string) => string;
}

let enginePromise: Promise<Engine> | null = null;
const cache = new Map<string, LatexResult>();

async function loadEngine(): Promise<Engine> {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    const [{ mathjax }, { TeX }, { SVG }, { liteAdaptor }, { RegisterHTMLHandler }] = await Promise.all([
      import("mathjax-full/js/mathjax.js"),
      import("mathjax-full/js/input/tex.js"),
      import("mathjax-full/js/output/svg.js"),
      import("mathjax-full/js/adaptors/liteAdaptor.js"),
      import("mathjax-full/js/handlers/html.js"),
    ]);
    const adaptor = liteAdaptor();
    RegisterHTMLHandler(adaptor);
    const tex = new TeX({ packages: ["base", "ams", "newcommand", "noundefined"] });
    const svg = new SVG({ fontCache: "none" });
    const doc = mathjax.document("", { InputJax: tex, OutputJax: svg });
    return {
      convert(input: string) {
        const node = doc.convert(input, { display: false });
        return adaptor.outerHTML(node as Parameters<typeof adaptor.outerHTML>[0]);
      },
    };
  })();
  return enginePromise;
}

function attr(attrs: string, name: string): string {
  const m = attrs.match(new RegExp(`${name}="([^"]*)"`));
  return m?.[1] ?? "";
}

/** 排版一段 LaTeX；失败时抛出面向用户的错误 */
export async function typesetLatex(input: string): Promise<LatexResult> {
  const source = input.trim();
  if (!source) throw new Error("公式是空的");
  const cached = cache.get(source);
  if (cached) return cached;

  const engine = await loadEngine();
  const html = engine.convert(source);
  if (/data-mjx-error=|<merror/.test(html)) {
    const message = attr(html.match(/<svg[^>]*>/)?.[0] ?? "", "data-mjx-error") || "公式写法有误";
    throw new Error(message);
  }
  const open = html.match(/<svg([^>]*)>/);
  const body = html.match(/<svg[^>]*>([\s\S]*?)<\/svg>/)?.[1];
  const viewBox = open ? attr(open[1] ?? "", "viewBox") : "";
  if (!body || !viewBox) throw new Error("排版结果为空");
  const parts = viewBox.trim().split(/[\s,]+/).map(Number);
  const width = parts[2];
  const height = parts[3];
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) {
    throw new Error("排版尺寸异常");
  }
  const result: LatexResult = { body, width, height };
  cache.set(source, result);
  return result;
}
