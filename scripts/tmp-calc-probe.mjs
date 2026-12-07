import { chromium } from "playwright-core";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const root = "E:/插件开发";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await (await browser.newContext({ viewport: { width: 860, height: 1020 }, deviceScaleFactor: 1 })).newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.addInitScript(() => {
  window.mn = { version: 1, currentMode: "workspace", lang: "zh-Hans", locale: "zh-Hans", theme: "light",
    api: async () => ({}), call: async () => { throw new Error("no native"); },
    on: () => {}, fit: () => {}, height: () => {}, size: () => {}, mode: () => {}, close: () => {}, reload: () => {}, log: () => {} };
});
await page.route("**/pkg/assets/*", (route) => route.fulfill({ path: join(root, "dist", "assets", route.request().url().split("/").pop()) }));
await page.goto(pathToFileURL(join(root, "dist", "index.html")).href);
await page.waitForSelector(".canvas-svg");
await page.waitForTimeout(4000);
await page.locator(".seg button", { hasText: "函数" }).first().click();
await page.waitForTimeout(600);
const before = await page.locator(".fnpad .seg button").evaluateAll((els) => els.map((e) => ({ t: e.textContent, c: e.className })));
const calcBtn = page.locator(".fnpad .seg button", { hasText: "算式" }).first();
const box = await calcBtn.boundingBox();
printf();
function printf() {}
console.log("before", JSON.stringify(before), "box", JSON.stringify(box));
const at = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return el ? el.tagName + "." + el.className + " / " + (el.textContent || "").slice(0, 12) : "none"; }, [box.x + box.width / 2, box.y + box.height / 2]);
console.log("elementAt", at);
await page.evaluate(() => { const bs = [...document.querySelectorAll(".fnpad .seg button")]; const b = bs.find((e) => e.textContent === "算式"); b && b.click(); });
await page.waitForTimeout(600);
console.log("title", await page.locator(".fnpad-head b").innerText());
await page.evaluate(() => null);
console.log("after", JSON.stringify(await page.locator(".fnpad .seg button").evaluateAll((els) => els.map((e) => ({ t: e.textContent, c: e.className })))));
await browser.close();
