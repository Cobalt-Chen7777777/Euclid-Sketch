import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { mnRails } from "mn-rails/vite";

const aiEnabled = process.env.VITE_AI !== "0";
const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  // 面板里的资源只能走 MarginNote 提供的 /pkg/ 路径。
  base: "/pkg/",
  resolve: {
    // 无 AI 构建直接替换掉 AI 的接线、设置组件与存储入口，避免把整套模块打进包
    alias: aiEnabled
      ? []
      : [
          { find: /^\.{1,2}\/ai\/useAi$/, replacement: local("./src/noai/useAi.ts") },
          { find: /^\.{1,2}\/ai\/AiSettings$/, replacement: local("./src/noai/AiSettings.tsx") },
          { find: /^\.{1,2}\/ai\/pageStorage$/, replacement: local("./src/noai/pageStorage.ts") },
          { find: /^\.{1,2}\/ai\/ai\.css$/, replacement: local("./src/noai/empty.css") },
        ],
  },
  define: {
    __MN_NATIVE_BRIDGE__: false,
    // 构建变体：VITE_AI=0 时生成不带 AI 的版本（导航与设置里都没有 AI 入口）
    __AI_ENABLED__: JSON.stringify(process.env.VITE_AI !== "0"),
    // 打一次包写一次时间：设置页显示出来，方便确认装的是不是最新这一版
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [react(), mnRails({ mode: "panel" })],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "safari17",
    minify: false,
    sourcemap: false,
    manifest: true,
    modulePreload: false,
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
});
