import { chromium } from "playwright-core";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const root = "E:/插件开发";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await (await browser.newContext({ viewport: { width: 860, height: 1020 }, deviceScaleFactor: 1.5 })).newPage();
await page.addInitScript(() => {
  window.mn = { version: 1, currentMode: "workspace", lang: "zh-Hans", locale: "zh-Hans", theme: "light",
    api: async () => ({}), call: async () => { throw new Error("no native"); },
    on: () => {}, fit: () => {}, height: () => {}, size: () => {}, mode: () => {}, close: () => {}, reload: () => {}, log: () => {} };
  localStorage.setItem("mathsketch.doc.v2", JSON.stringify({
    version: 2,
    shapes: [{ id: "coord", type: "coord", xRange: [-7, 7], yRange: [-5, 5], grid: 1, axes: true },
             { id: "p0", type: "point", x: 0, y: 0, color: "#000" }],
    view: { xRange: [-7, 7], yRange: [-5, 5], grid: 1 },
  }));
});
await page.route("**/pkg/assets/*", (route) => route.fulfill({ path: join(root, "dist", "assets", route.request().url().split("/").pop()) }));
await page.goto(pathToFileURL(join(root, "dist", "index.html")).href);
await page.waitForSelector(".canvas-svg");
await page.waitForTimeout(1200);
const info = await page.evaluate(() => {
  const svg = document.querySelector(".canvas-svg");
  const box = svg.getBoundingClientRect();
  const texts = [...svg.querySelectorAll("text")].map((t) => {
    const r = t.getBoundingClientRect();
    return { t: t.textContent, x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const one = texts.find((q) => q.t === "1" && q.y > box.y + box.height / 2);
  const two = texts.find((q) => q.t === "2" && q.y > box.y + box.height / 2);
  return { box: { x: box.x, y: box.y, w: box.width, h: box.height }, one, two, count: texts.length };
});
console.log(JSON.stringify(info));
await browser.close();
