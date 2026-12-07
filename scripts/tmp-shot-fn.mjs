import { chromium } from "playwright-core";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";
const root = "E:/插件开发";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const out = "C:/Users/陈佳齐/AppData/Roaming/baocode/workspaces/hoiekfwtb4/shots-beta3";
mkdirSync(out, { recursive: true });

const f = "x^3/3 - 2x + 1";
const df = "x^2 - 2";
const doc = {
  version: 2,
  shapes: [
    { id: "coord", type: "coord", xRange: [-6, 6], yRange: [-6, 6], grid: 1, axes: true },
    { id: "r1", type: "region", mode: "between", upper: f, lower: "0", xRange: [-2, 2], color: "#2563eb", opacity: 0.16 },
    { id: "fn", type: "function", expr: f, xRange: [-4.6, 4.6], color: "#2563eb", source: f },
    { id: "dfn", type: "function", expr: df, xRange: [-4.6, 4.6], color: "#f59e0b", source: df },
    { id: "z1", type: "point", x: -1.4142135623730951, y: 0, color: "#dc2626" },
    { id: "z2", type: "point", x: 1.4142135623730951, y: 0, color: "#dc2626" },
    { id: "e1", type: "point", x: -1.4142135623730951, y: 1 - (4 * Math.SQRT2) / 3, color: "#dc2626" },
    { id: "e2", type: "point", x: 1.4142135623730951, y: 1 + (4 * Math.SQRT2) / 3, color: "#dc2626" },
    { id: "l1", type: "text", x: 0, y: 0, text: "(-√2, 0)", size: 0.52, color: "#dc2626", align: "center", anchor: { shapeId: "z1", role: "value:coord", dx: -0.5, dy: 0.55 } },
    { id: "l2", type: "text", x: 0, y: 0, text: "(√2, 0)", size: 0.52, color: "#dc2626", align: "center", anchor: { shapeId: "z2", role: "value:coord", dx: 0.6, dy: 0.55 } },
    { id: "t1", type: "text", x: -5.8, y: 5.0, text: "f(x) = x³/3 − 2x + 1", size: 0.58, color: "#2563eb" },
    { id: "t2", type: "text", x: -5.8, y: 4.1, text: "f′(x) = x² − 2", size: 0.58, color: "#f59e0b" },
    { id: "t3", type: "text", x: -5.8, y: 3.2, text: "零点 ±√2 · 极值点 x = ±√2", size: 0.5, color: "#8a8377" },
    { id: "t4", type: "text", x: 0.6, y: -3.6, text: "∫(-2→2) f = 4", size: 0.66, color: "#2563eb" },
  ],
  view: { xRange: [-6, 6], yRange: [-6, 6], grid: 1 },
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await (await browser.newContext({ viewport: { width: 860, height: 1020 }, deviceScaleFactor: 1.5 })).newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.addInitScript((d) => {
  window.mn = { version: 1, currentMode: "workspace", lang: "zh-Hans", locale: "zh-Hans", theme: "light",
    api: async () => ({}), call: async () => { throw new Error("no native"); },
    on: () => {}, fit: () => {}, height: () => {}, size: () => {}, mode: () => {}, close: () => {}, reload: () => {}, log: () => {} };
  localStorage.setItem("mathsketch.doc.v2", JSON.stringify(d));
}, doc);
await page.route("**/pkg/assets/*", (route) => route.fulfill({ path: join(root, "dist", "assets", route.request().url().split("/").pop()) }));
await page.goto(pathToFileURL(join(root, "dist", "index.html")).href);
await page.waitForSelector(".canvas-svg");
await page.waitForTimeout(4200);
await page.locator(".panel").screenshot({ path: join(out, "05-analyze.png") });
await browser.close();
console.log("shot done");
