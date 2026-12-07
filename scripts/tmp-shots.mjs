import { chromium } from "playwright-core";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";
const root = "E:/插件开发";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const out = "C:/Users/陈佳齐/AppData/Roaming/baocode/workspaces/hoiekfwtb4/shots-beta3";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function open(doc) {
  const page = await (await browser.newContext({ viewport: { width: 860, height: 1020 }, deviceScaleFactor: 1.5 })).newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await page.addInitScript((d) => {
    window.mn = { version: 1, currentMode: "workspace", lang: "zh-Hans", locale: "zh-Hans", theme: "light",
      api: async () => ({}), call: async () => { throw new Error("no native"); },
      on: () => {}, fit: () => {}, height: () => {}, size: () => {}, mode: () => {}, close: () => {}, reload: () => {}, log: () => {} };
    if (d) localStorage.setItem("mathsketch.doc.v2", JSON.stringify(d));
  }, doc);
  await page.route("**/pkg/assets/*", (route) => route.fulfill({ path: join(root, "dist", "assets", route.request().url().split("/").pop()) }));
  await page.goto(pathToFileURL(join(root, "dist", "index.html")).href);
  await page.waitForSelector(".canvas-svg");
  await page.waitForTimeout(4200);   // 等顶部提示条自动收起
  return page;
}

const label = (id, text, shapeId, role, dx, dy, color = "#2a2723") => ({
  id, type: "text", x: 0, y: 0, text, size: 0.9, color, align: "center",
  anchor: { shapeId, role, dx, dy },
});
const COORD = { id: "coord", type: "coord", xRange: [-6, 6], yRange: [-6, 6], grid: 1, axes: true };
const DOC_VIEW = { xRange: [-6, 6], yRange: [-6, 6], grid: 1 };

const docA = {
  version: 2,
  shapes: [
    COORD,
    { id: "f1", type: "function", expr: "sin(x) + x/3", xRange: [-10.5, 10.5], color: "#2563eb" },
    { id: "r1", type: "region", mode: "between", upper: "sin(x) + x/3", lower: "sin(x) + x/3 - 1.2", xRange: [-9.5, 8], color: "#2563eb", opacity: 0.16 },
    { id: "pa", type: "point", x: -6, y: -4.4, color: "#111111" },
    { id: "pb", type: "point", x: 5.4, y: -3.4, color: "#111111" },
    { id: "pc", type: "point", x: -0.6, y: 4.6, color: "#111111" },
    label("la", "A", "pa", "vertex:0", -0.8, -0.7),
    label("lb", "B", "pb", "vertex:0", 0.8, -0.7),
    label("lc", "C", "pc", "vertex:0", -1.0, 0.4),
    { id: "s1", type: "line", x1: -6, y1: -4.4, x2: 5.4, y2: -3.4, color: "#111111" },
    { id: "s2", type: "line", x1: 5.4, y1: -3.4, x2: -0.6, y2: 4.6, color: "#111111" },
    { id: "s3", type: "line", x1: -0.6, y1: 4.6, x2: -6, y2: -4.4, color: "#111111" },
    { id: "k1", type: "circle", cx: 6.2, cy: 3.2, r: 1.8, color: "#111111" },
    label("lr", "r = 1.8", "k1", "value:radius", 1.1, -0.2, "#8a8377"),
    { id: "t1", type: "text", x: -9.6, y: 7.4, text: "f(x) = sin x + x / 3", size: 0.86, color: "#2563eb" },
  ],
  view: DOC_VIEW,
};

const docB = {
  version: 2,
  shapes: [
    COORD,
    { id: "a", type: "point", x: 2.6, y: -5.6, color: "#111111" },
    { id: "b", type: "point", x: 9.4, y: -5.2, color: "#111111" },
    { id: "c", type: "point", x: 5.8, y: 0.8, color: "#111111" },
    label("la", "A", "a", "vertex:0", -0.8, -0.7),
    label("lb", "B", "b", "vertex:0", 0.8, -0.7),
    label("lc", "C", "c", "vertex:0", -0.8, 0.5),
    { id: "ab", type: "line", x1: 2.6, y1: -5.6, x2: 9.4, y2: -5.2, color: "#111111" },
    { id: "bc", type: "line", x1: 9.4, y1: -5.2, x2: 5.8, y2: 0.8, color: "#111111" },
    { id: "ca", type: "line", x1: 5.8, y1: 0.8, x2: 2.6, y2: -5.6, color: "#111111" },
    { id: "circ", type: "circle", cx: 5.7, cy: -2.4, r: 3.4, color: "#2563eb", def: { kind: "circle3", parents: ["a", "b", "c"] } },
    { id: "m", type: "point", x: 6, y: -5.4, color: "#f59e0b", def: { kind: "midpoint", parents: ["a", "b"] } },
    label("lm", "M", "m", "vertex:0", 0, -0.8, "#f59e0b"),
    { id: "fp", type: "line", x1: 5.1, y1: -7.6, x2: 6.5, y2: 2.4, color: "#f59e0b", def: { kind: "perpendicular", parents: ["a", "b", "c"] } },
  ],
  view: DOC_VIEW,
};

{
  const page = await open(docA);
  await page.locator(".panel").screenshot({ path: join(out, "01-canvas.png") });
  await page.close();
}
{
  const page = await open(docB);
  await page.locator(".rail-btn[title^='绘图选项']").click();
  await page.waitForSelector(".drawer");
  await page.waitForTimeout(300);
  await page.locator(".drawer").evaluate((el) => { el.scrollTop = el.scrollHeight * 0.34; });
  await page.waitForTimeout(200);
  await page.locator(".panel").screenshot({ path: join(out, "02-construct.png") });
  await page.close();
}
{
  const page = await open(null);
  await page.locator(".seg button", { hasText: "3D" }).first().click();
  await page.waitForTimeout(500);
  await page.locator(".solid-card", { hasText: "正方体" }).first().click();
  await page.waitForTimeout(1200);
  await page.locator(".solid-panel button", { hasText: "过三点" }).first().click();
  await page.waitForTimeout(400);
  const selects = page.locator(".solid-panel select");
  await selects.nth(0).selectOption("0");   // A
  await selects.nth(1).selectOption("5");   // F
  await selects.nth(2).selectOption("7");   // H
  await page.waitForTimeout(600);
  await page.locator(".solid-panel button", { hasText: "棱上" }).first().click();
  await page.waitForTimeout(800);
  await page.locator(".solid-panel select[aria-label='I 所在的棱']").selectOption({ label: "E–F" });
  await page.waitForTimeout(1200);
  await page.locator(".panel").screenshot({ path: join(out, "03-solid.png") });
  await page.close();
}
{
  const page = await open(null);
  await page.locator(".seg button", { hasText: "函数" }).first().click();
  await page.waitForTimeout(500);
  // 面板顶部的分段按钮被宿主手势层吞掉真实点击，这里用 JS 触发
  await page.evaluate(() => {
    const b = [...document.querySelectorAll(".fnpad .seg button")].find((e) => e.textContent === "算式");
    b && b.click();
  });
  await page.waitForTimeout(500);
  console.log("pad title:", await page.locator(".fnpad-head b").innerText());
  const field = page.locator(".fnbar-field");
  const runBtn = page.locator(".fnbar-draw");
  const run = async (expr) => {
    await field.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(expr);
    await page.waitForTimeout(150);
    await runBtn.click();
    await page.waitForTimeout(400);
  };
  await run("2+3*4");
  await run("sqrt(2)*100");
  console.log("result:", await page.locator(".fnbar-result-text").innerText());
  await page.locator(".panel").screenshot({ path: join(out, "04-calc.png") });
  await page.close();
}

await browser.close();
console.log("shots done");
