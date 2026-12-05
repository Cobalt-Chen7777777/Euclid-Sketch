/**
 * 页面里唯一的 localStorage 入口。
 * 其它模块都通过参数接收存储，这样纯逻辑能在 Node 里测试。
 */
import type { AiStorage } from "./config";

export const pageStorage: AiStorage = localStorage;
