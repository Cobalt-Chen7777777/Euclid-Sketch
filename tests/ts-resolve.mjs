/**
 * 单元测试的模块解析钩子。
 *
 * 仓库里的导入不带扩展名（`./config`），Vite 与 tsc 都能处理，
 * 但 Node 的 ESM 解析要求写全扩展名。这里在解析失败时依次补 `.ts`/`.tsx`/`.js`/`.mjs`，
 * 于是 `node --import ./tests/ts-resolve.mjs --test tests` 可以直接跑 TypeScript 源码，
 * 不必再引入额外的测试运行器。
 */
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.[A-Za-z0-9]+$/.test(specifier)) {
      for (const ext of [".ts", ".tsx", ".js", ".mjs"]) {
        try {
          return nextResolve(specifier + ext, context);
        } catch {
          // 该扩展名不存在，继续试下一个
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
