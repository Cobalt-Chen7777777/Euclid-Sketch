/**
 * v0.2.1 无头回归：本轮全部改动的关键行为验证。
 * 用法：node verify-v021.mjs（需 dist 已构建 + 本机 Chrome）
 */
import { chromium } from "playwright-core";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const indexUrl = pathToFileURL(join(root, "dist", "index.html")).href;

const results = [];
const record = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

/** mock mn 桥：记录 api 调用，卡片/树/批注/渲染图都可编程 */
async function newPage(browser) {
  const context = await browser.newContext({ viewport: { width: 520, height: 760 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const calls = [];
    window.__mnCalls = calls;
    window.mn = {
      version: 1, currentMode: "workspace", lang: "zh-Hans", locale: "zh-Hans", theme: "light",
      api: async (path, options) => {
        calls.push({ path, options });
        if (path === "/capabilities") return { routes: ["image/import"] };
        if (path === "/context") return { available: true, studySet: { id: "t-1" }, focusedNote: "n-2" };
        if (path === "/ui-state") return { state: { topicid: "t-1" } };
        if (path.startsWith("/study-sets/t-1/tree")) {
          return { nodes: [
            { noteid: "n-1", title: "题目一", docPage: 1 },
            { noteid: "n-2", title: "题目二", docPage: 2 },
          ], nextCursor: null };
        }
        if (path.endsWith("/comments") && options?.method === "POST") return { storedType: "text", storedText: options.body?.text ?? "" };
        if (path.endsWith("/focus")) return {};
        return {};
      },
      call: async () => { throw new Error("no native"); },
      on: (event, cb) => { window.__mnHandlers[event] = cb; },
      fit: () => {}, height: () => {}, size: () => {}, mode: () => {}, close: () => {}, reload: () => {}, log: () => {},
    };
    // 1x1 蓝色 PNG：卡片渲染图
    window.__cardPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    window.__renderUrls = [];
    window.__mnHandlers = {};
  });
  // MN 部署路径 /pkg/assets/* → 本地 dist/assets/*（file:// 下 pathname 含盘符，取最后一段）
  await page.route("**/pkg/assets/*", (route) => {
    const file = route.request().url().split("/").pop();
    return route.fulfill({ path: join(root, "dist", "assets", file) });
  });
  // /bridge/v1 渲染图请求 → PNG（记录 URL 验证目标卡）
  await page.route("**/bridge/v1/notes/**", (route) => {
    void page.evaluate((u) => { window.__renderUrls.push(u); }, route.request().url()).catch(() => {});
    route.fulfill({
      status: 200,
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
  });
  await page.goto(indexUrl);
  await page.waitForSelector(".canvas-svg", { timeout: 10000 });
  return { page, context };
}

const center = async (page) => {
  const box = await page.locator(".canvas-svg").boundingBox();
  return { x: box.x, y: box.y, w: box.width, h: box.height };
};

/** 画布世界坐标 → 页面坐标（世界区间约 [-8, 8]） */
const worldToPage = (box, wx, wy) => ({
  x: box.x + ((wx + 8) / 16) * box.w,
  y: box.y + ((8 - wy) / 16) * box.h,
});

async function clickRailTool(page, label) {
  await page.locator(".rail-btn").filter({ hasText: "" }).evaluateAll(() => {});
  // 按 title 找按钮
  await page.locator(`.rail-btn[title="${label}"]`).click();
}

async function svgDrag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

const countInk = (page) => page.locator(".canvas-svg path.crayon, .canvas-svg [data-kind='ink']").count();

async function main() {
  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });

  // ---------- 1. 基础界面 ----------
  {
    const { page, context } = await newPage(browser);
    await page.waitForTimeout(400);

    record("浮球已删除", (await page.locator(".quickball").count()) === 0);
    record("缩放把手已恢复", (await page.locator(".resize-handle").count()) === 1);
    record("撤销/重做按钮存在", (await page.locator(".hist-btn").count()) === 2);
    record("撤销初始禁用", await page.locator('.hist-btn[aria-label="撤销上一步"]').isDisabled());

    // ---------- 2. 计算器浮条 ----------
    await page.locator('.seg button:has-text("函数")').click();
    await page.waitForSelector(".fnpad");
    record("拖动浮条存在", (await page.locator(".fnpad-dragbar").count()) === 1);
    const before = await page.locator(".fnpad").evaluate((el) => el.style.transform || "(unset)");
    const bar = await page.locator(".fnpad-dragbar").boundingBox();
    await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width / 2 + 80, bar.y + bar.height / 2 - 40, { steps: 6 });
    await page.mouse.up();
    const after = await page.locator(".fnpad").evaluate((el) => el.style.transform || "(unset)");
    record("浮条拖动生效", before !== after, `${before} → ${after || "(set)"}`);

    // ---------- 3. 撤销/重做（画笔一笔） ----------
    await page.locator('.fnpad .drawer-close').click();
    await clickRailTool(page, "画笔");
    const box = await center(page);
    const a = worldToPage(box, -3, 2);
    const b = worldToPage(box, 3, -2);
    await svgDrag(page, a, b);
    await page.waitForTimeout(150);
    const inkCount = await page.evaluate(() => {
      const svg = document.querySelector(".canvas-svg");
      return svg.querySelectorAll("path").length;
    });
    record("画笔一笔生效", inkCount >= 1, `path=${inkCount}`);

    await page.locator('.hist-btn[aria-label="撤销上一步"]').click();
    await page.waitForTimeout(120);
    const afterUndo = await page.evaluate(() => document.querySelector(".canvas-svg").querySelectorAll("path").length);
    record("撤销生效", afterUndo === inkCount - 1, `path=${afterUndo}`);
    record("重做可用", !(await page.locator('.hist-btn[aria-label="重做下一步"]').isDisabled()));
    await page.locator('.hist-btn[aria-label="重做下一步"]').click();
    await page.waitForTimeout(120);
    const afterRedo = await page.evaluate(() => document.querySelector(".canvas-svg").querySelectorAll("path").length);
    record("重做生效", afterRedo === inkCount, `path=${afterRedo}`);

    // ---------- 4. 套索判定：只圈中一个图形 ----------
    await clickRailTool(page, "圆");
    const c1 = worldToPage(box, -4.5, 3);
    const c2 = worldToPage(box, -2.5, 1);
    await svgDrag(page, c1, c2);
    const c3 = worldToPage(box, 2, -1);
    const c4 = worldToPage(box, 4.5, -3.5);
    await svgDrag(page, c3, c4);
    await page.waitForTimeout(120);
    const circleCount = await page.evaluate(() => document.querySelectorAll(".canvas-svg circle").length);
    record("画两个圆生效", circleCount >= 2, `circle=${circleCount}`);

    await clickRailTool(page, "套索");
    // 只圈住第一个矩形的小圈
    const l1 = worldToPage(box, -5.5, 4.5);
    const l2 = worldToPage(box, -1.5, 0.5);
    await svgDrag(page, l1, l2);
    await page.waitForTimeout(120);
    const selCount = await page.evaluate(() =>
      document.querySelectorAll(".canvas-svg rect[stroke-dasharray='4 4']").length,
    );
    record("套索只选中目标图形", selCount === 1, `selected=${selCount}`);

    // ---------- 5. 框选整组拖动 ----------
    const selBoxBefore = await page.evaluate(() => {
      const r = document.querySelector(".canvas-svg rect[stroke-dasharray='4 4']");
      return r ? `${r.getAttribute("x")},${r.getAttribute("y")}` : "none";
    });
    const mid = worldToPage(box, -3.5, 2.5);
    const moved = worldToPage(box, -1.0, 0.0);
    await svgDrag(page, mid, moved);
    await page.waitForTimeout(150);
    const selBoxAfter = await page.evaluate(() => {
      const r = document.querySelector(".canvas-svg rect[stroke-dasharray='4 4']");
      return r ? `${r.getAttribute("x")},${r.getAttribute("y")}` : "none";
    });
    record("框选整组拖动生效", selBoxBefore !== selBoxAfter, `${selBoxBefore} → ${selBoxAfter}`);

    // ---------- 6. 选中图形改色 ----------
    // 橡皮 / 套索下没有「绘图选项」按钮，先切回选择工具
    // 注意：点已经是「选择」的按钮等于「按参数创建」，会把抽屉打开，所以要先看开没开
    await clickRailTool(page, "选择");
    if ((await page.locator(".drawer").count()) === 0) {
      await page.locator(".rail-btn[title^='绘图选项']").click();
    }
    await page.waitForSelector(".drawer");
    await page.locator(".swatch").nth(2).click();
    await page.waitForTimeout(120);
    const selShapeColor = await page.evaluate(() => {
      const sel = document.querySelector(".canvas-svg .shape-sel, .canvas-svg [data-selected]");
      const rects = [...document.querySelectorAll(".canvas-svg rect")].filter((r) => r.getAttribute("stroke-width") && r.getAttribute("fill") !== "none" && !r.getAttribute("stroke-dasharray"));
      return rects.length > 0 ? rects[rects.length - 1].getAttribute("stroke") || rects[rects.length - 1].getAttribute("fill") : "unknown";
    });
    record("选中图形改色生效", selShapeColor !== "#2563eb", `color=${selShapeColor}`);
    await page.locator(".drawer-close").click();

    // ---------- 7. 图片锁定 ----------
    // 通过选项抽屉导入文件图片（绕过卡片渲染走 onImportImage）
    await clickRailTool(page, "选择");
    if ((await page.locator(".drawer").count()) === 0) {
      await page.locator(".rail-btn[title^='绘图选项']").click();
    }
    await page.waitForSelector(".drawer");
    const fileChooserP = page.waitForEvent("filechooser");
    await page.locator("button:has-text('从文件导入图片')").click();
    const chooser = await fileChooserP;
    // 生成 1x1 png 文件
    const png64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    await chooser.setFiles({ name: "t.png", mimeType: "image/png", buffer: Buffer.from(png64, "base64") });
    await page.waitForTimeout(400);
    await page.locator(".drawer-close").click();
    await page.waitForTimeout(150);
    const badgeLocked = await page.evaluate(() => {
      const g = document.querySelector(".canvas-stage .img-lock-btn svg rect[fill*='37, 99, 235']");
      return Boolean(g);
    });
    record("图片导入默认锁定", badgeLocked);
    // 点锁定徽标解锁
    const lockBtn = page.locator(".canvas-stage .img-lock-btn").first();
    if (await lockBtn.count()) {
      await page.evaluate(() => document.querySelector(".canvas-stage .img-lock-btn")?.click());
      await page.waitForTimeout(200);
    const unlocked = await page.evaluate(() => {
      const g = document.querySelector(".canvas-stage .img-lock-btn svg rect[fill*='37, 99, 235']");
      return !g;
    });
      record("点击徽标解锁", unlocked);
    } else {
      record("点击徽标解锁", false, "未找到徽标");
    }

    // ---------- 8. 写入卡片（批注参数） ----------
    await page.evaluate(() => { window.__mnCalls.length = 0; });
    await page.locator(".appnav button:has-text('设置')").click();
    await page.waitForTimeout(250);
    await page.locator(".settings-chips button:has-text('导出')").click();
    await page.waitForTimeout(200);
    const settingsWrite = page.locator(":text('写入构图说明')").first();
    await settingsWrite.click();
    await page.waitForTimeout(300);
    const commentCall = await page.evaluate(() =>
      window.__mnCalls.find((c) => c.path.endsWith("/comments") && c.options?.method === "POST"),
    );
    record("批注参数合规", Boolean(commentCall) && commentCall.options.body?.confirm === true && commentCall.options.body?.format === "text",
      commentCall ? `format=${commentCall.options.body?.format} confirm=${commentCall.options.body?.confirm}` : "未调用");
    record("写入目标 = 焦点卡", Boolean(commentCall) && commentCall.path.includes("/notes/n-2/"),
      commentCall ? commentCall.path : "未调用");

    // 导出底色：透明要能选中并落盘
    await page.locator('.choice[aria-label="图片底色"] button:has-text("透明")').click();
    await page.waitForTimeout(150);
    const storedBg = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("math-sketch-addon.settings.v1") ?? "{}").exportBg);
    record("导出底色可切换并保存", storedBg === "transparent", String(storedBg));
    await page.locator('.choice[aria-label="图片底色"] button:has-text("纸色")').click();

    // ---------- 9. 卡片图导入（工具栏按钮，渲染目标 = 焦点卡） ----------
    await page.locator(".appnav button:has-text('画布')").click();
    await page.waitForTimeout(200);
    await page.evaluate(() => { window.__mnCalls.length = 0; });
    await page.locator(".rail-btn[title='插入图片']").click();
    await page.waitForTimeout(500);
    const imgShape = await page.evaluate(() => Boolean(document.querySelector(".canvas-svg image")));
    record("卡片图导入成功", imgShape);
    const renderUrls = await page.evaluate(() => window.__renderUrls);
    const hitFocus = renderUrls.some((u) => u.includes("/notes/n-2/render"));
    record("渲染目标 = 焦点卡", hitFocus, renderUrls.join(" | ") || "无请求");

    // ---------- 9b. 工具栏目录里的星形/菱形等能加进工具栏并真的画出来 ----------
    // 导入卡片图会先弹裁剪框（默认开启），这里点「整张插入」把它关掉再继续
    if (await page.locator(".crop-mask").count() > 0) {
      await page.locator('.crop-panel button:has-text("整张插入")').click();
      await page.waitForTimeout(300);
    }
    await page.locator(".appnav button:has-text('设置')").click();
    await page.waitForTimeout(200);
    await page.locator(".settings-chips button:has-text('画布')").click();
    await page.locator('.rail-customizer button.ghost:has-text("星形")').click();
    await page.waitForTimeout(150);
    await page.locator(".appnav button:has-text('画布')").click();
    await page.waitForSelector(".rail-btn[title='星形']", { timeout: 5000 });
    record("星形按钮能加进工具栏", (await page.locator(".rail-btn[title='星形']").count()) === 1);
    await page.locator(".rail-btn[title='星形']").click();
    const starBox = await page.locator(".canvas-svg").boundingBox();
    const pathsBefore = await page.evaluate(() => document.querySelectorAll(".canvas-svg path").length);
    await svgDrag(page,
      { x: starBox.x + starBox.width / 2 - 40, y: starBox.y + starBox.height / 2 - 40 },
      { x: starBox.x + starBox.width / 2 + 40, y: starBox.y + starBox.height / 2 + 40 });
    await page.waitForTimeout(200);
    const pathsAfter = await page.evaluate(() => document.querySelectorAll(".canvas-svg path").length);
    record("星形能画到画布上", pathsAfter > pathsBefore, `${pathsBefore} → ${pathsAfter}`);

    // ---------- 10. 焦点卡变化：轮询自动跟随（不再依赖 excerpt 事件） ----------
    record("不再订阅摘录事件", await page.evaluate(() => !window.__mnHandlers["excerpt"]));
    await page.evaluate(() => {
      const orig = window.mn.api;
      window.mn.api = (path, options) => path === "/context"
        ? Promise.resolve({ available: true, studySet: { id: "t-1" }, focusedNote: "n-9" })
        : orig(path, options);
    });
    await page.waitForTimeout(1100);
    const topicText = await page.locator(".stage-topic").innerText().catch(() => "");
    record("焦点卡变化后自动跟随", topicText.includes("n-9") || topicText.includes("目标"),
      topicText.slice(0, 40));

    await page.screenshot({ path: join(root, "shots", "95-v021-regression.png"), fullPage: true });
    await context.close();
  }

  // ---------- 11. 0.3.0-beta.2：曲线落形 + 缩放后仍可见 ----------
  {
    const { page, context } = await newPage(browser);
    await page.waitForTimeout(300);
    await clickRailTool(page, "曲线");
    const box = await center(page);
    const p1 = worldToPage(box, -3.5, -1.5);
    const p2 = worldToPage(box, -0.5, 3);
    const p3 = worldToPage(box, 3.5, -1.5);
    for (const p of [p1, p2, p3]) {
      await page.mouse.click(p.x, p.y);
      await page.waitForTimeout(140);
    }
    // 同一点快速再点一次 = 收尾（时间 < 260ms 且位置重合）
    await page.mouse.click(p3.x, p3.y);
    await page.waitForTimeout(60);
    await page.mouse.click(p3.x, p3.y);
    await page.waitForTimeout(250);

    const curvePaths = () => page.evaluate(() => {
      const paths = [...document.querySelectorAll(".canvas-svg path")];
      return paths.filter((p) => (p.getAttribute("d") || "").startsWith("M")).length;
    });
    const c0 = await curvePaths();
    record("曲线落形成功（不再静默丢弃）", c0 >= 1, `path=${c0}`);

    // 以画布中心放大 8 档：跨度过大时曾出现曲线整条消失
    const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    await page.mouse.move(c.x, c.y);
    for (let i = 0; i < 40; i += 1) await page.mouse.wheel(0, -160);
    await page.waitForTimeout(300);
    const nanCount = await page.evaluate(() => [...document.querySelectorAll(".canvas-svg path")]
      .filter((p) => (p.getAttribute("d") || "").includes("NaN")).length);
    const c1 = await curvePaths();
    record("缩放后曲线仍在且无 NaN", c1 >= c0 && nanCount === 0, `path=${c1} nan=${nanCount}`);

    // 再画一条：点 3 下后不收尾，直接切到「选择」工具 —— 应自动落形而不是消失
    await clickRailTool(page, "曲线");
    const q1 = worldToPage(box, -2.5, 2);
    const q2 = worldToPage(box, 0, -2.5);
    const q3 = worldToPage(box, 2.5, 2);
    for (const q of [q1, q2, q3]) {
      await page.mouse.click(q.x, q.y);
      await page.waitForTimeout(160);
    }
    await clickRailTool(page, "选择");
    await page.waitForTimeout(250);
    const c2 = await curvePaths();
    record("切工具时曲线自动落形（不再丢草稿）", c2 > c1, `path=${c1} → ${c2}`);
    await context.close();
  }

  // ---------- 12. 尺寸动画：viewBox 与容器始终一致（否则方框被拉伸畸变） ----------
  {
    const { page, context } = await newPage(browser);
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__stretch = [];
      const svg = document.querySelector(".canvas-svg");
      const sample = () => {
        const r = svg.getBoundingClientRect();
        const vb = (svg.getAttribute("viewBox") || "0 0 0 0").split(/\s+/).map(Number);
        window.__stretch.push(Math.max(Math.abs(r.width - vb[2]), Math.abs(r.height - vb[3])));
      };
      window.__ro = new ResizeObserver(sample);
      window.__ro.observe(svg);
      sample();
    });
    for (let i = 1; i <= 12; i += 1) {
      await page.setViewportSize({ width: 520 - i * 12, height: 700 - i * 16 });
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(200);
    const worst = await page.evaluate(() => {
      window.__ro.disconnect();
      return Math.max(...window.__stretch);
    });
    record("尺寸变化全程无拉伸", worst <= 0.5, `最大偏差 ${Math.round(worst * 10) / 10}px`);
    await context.close();
  }

  // ---------- 13. 收起：宿主不写 data-mode 也要正常显示迷你条 ----------
  {
    const { page, context } = await newPage(browser);
    await page.waitForTimeout(300);
    await page.locator('.appbar button[aria-label="收起插件窗口"]').click();
    await page.waitForTimeout(700);
    const state = await page.evaluate(() => {
      const bar = document.querySelector(".mini-bar");
      const cs = bar ? getComputedStyle(bar) : null;
      const r = bar ? bar.getBoundingClientRect() : null;
      return {
        display: cs?.display ?? "none",
        w: r ? Math.round(r.width) : 0,
        h: r ? Math.round(r.height) : 0,
        pad: getComputedStyle(document.body).paddingTop,
      };
    });
    record("收起后迷你条可见（不依赖宿主 data-mode）",
      state.display === "flex" && state.w >= 200 && state.h >= 40 && state.pad === "0px",
      `${state.display} ${state.w}x${state.h} padding=${state.pad}`);
    await context.close();
  }

  // ---------- 14. 0.3.0-beta.2：迷你条按按钮数撑开（不需滑动） ----------
  {
    const { page, context } = await newPage(browser);
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__mnSizes = [];
      window.mn.size = (w, h) => window.__mnSizes.push([w, h]);
      document.documentElement.setAttribute("data-mode", "mini");
    });
    await page.waitForTimeout(900);
    const sizes = await page.evaluate(() => window.__mnSizes);
    const last = sizes[sizes.length - 1];
    const barOk = last ? last[0] >= 200 && last[1] >= 46 && last[1] <= 90 : false;
    record("迷你条横排一行放全", barOk, last ? `${last[0]}×${last[1]}` : "未调用 mn.size");

    // 尺寸被宿主重置后要能自己纠回来（等去重窗口 700ms 过期再触发，符合真实时序）
    await page.evaluate(() => { window.__mnSizes.length = 0; });
    await page.waitForTimeout(800);
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    await page.waitForTimeout(300);
    const again = await page.evaluate(() => window.__mnSizes);
    record("宿主重置后自动纠回", again.length >= 1, again.length ? `${again[0][0]}×${again[0][1]}` : "未纠正");
    await context.close();
  }

  // ---------- 15. AI 讲题页：工具往返、清洗、附带卡片图、未配置引导 ----------
  // 无 AI 构建里没有这个页面，整组跳过而不是判失败
  if (await hasAiPage(browser)) await checkAiPage(browser);
  else console.log("SKIP  第 15 组（AI 讲题页）：当前 dist 是无 AI 构建");


  // ---------- 16. 文字与公式 ----------
  {
    const { page, context } = await newPage(browser);
    const box = await page.locator(".canvas-svg").boundingBox();
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    await page.locator('.rail-btn[title="文字"]').click();
    await page.mouse.click(cx, cy);
    await page.waitForSelector(".text-editor", { timeout: 8000 });
    record("文字工具点画布会打开编辑器", (await page.locator(".text-editor").count()) === 1);

    await page.locator(".text-editor-input").fill("A");
    await page.locator('.text-editor button:has-text("确定")').click();
    await page.waitForFunction(() => !document.querySelector(".text-editor"), null, { timeout: 8000 });
    record("文字落到画布上", (await page.locator(".canvas-svg text.shape-text").filter({ hasText: "A" }).count()) >= 1);

    await page.locator('.rail-btn[title="选择"]').click();
    await page.mouse.dblclick(cx, cy);
    await page.waitForSelector(".text-editor", { timeout: 8000 });
    record("双击文字能再次编辑", (await page.locator(".text-editor-input").inputValue()) === "A");
    await page.locator(".text-editor-input").fill("B");
    await page.locator('.text-editor button:has-text("确定")').click();
    await page.waitForFunction(() => !document.querySelector(".text-editor"), null, { timeout: 8000 });
    record("编辑后文字更新", (await page.locator(".canvas-svg text.shape-text").filter({ hasText: "B" }).count()) >= 1);

    await page.locator('.rail-btn[title="文字"]').click();
    await page.mouse.click(cx + 40, cy + 40);
    await page.waitForSelector(".text-editor", { timeout: 8000 });
    await page.locator(".text-check input").check();
    await page.locator(".text-editor-input").fill("x^2");
    await page.locator('.text-editor button:has-text("确定")').click();
    await page.waitForFunction(
      () => !document.querySelector(".text-editor") || document.querySelector(".text-editor .ai-error"),
      null,
      { timeout: 20000 },
    );
    const formulaError = (await page.locator(".text-editor .ai-error").count()) === 0;
    record("公式排版成矢量路径", formulaError && (await page.locator(".canvas-svg g[color] path").count()) >= 1);
    record("公式没有留下报错", formulaError);
    await context.close();
  }

  // ---------- 17. 3D 舞台按需加载：主包不含 Three.js，切过去才拉分块 ----------
  {
    const mainJs = readFileSync(join(root, "dist", "assets", "index.js"), "utf8");
    const chunks = readdirSync(join(root, "dist", "assets"));
    const solidChunk = chunks.find((f) => f.startsWith("SolidStage") && f.endsWith(".js"));
    record("主包不再打包 Three.js", !mainJs.includes("WebGLRenderer") && mainJs.length < 1_600_000, `${mainJs.length} B`);
    record("3D 拆成独立分块", Boolean(solidChunk), solidChunk ?? "未找到");

    const { page, context } = await newPage(browser);
    await page.locator('.stage-top .seg button:has-text("3D")').click();
    await page.waitForSelector(".solid-models", { timeout: 15000 });
    record("切到 3D 后分块加载完成", (await page.locator(".solid-loading").count()) === 0);
    const card = page.locator(".solid-card").first();
    record("模型库有可选项", (await page.locator(".solid-card").count()) >= 3);
    await card.click();
    await page.waitForSelector(".solid-mount, .solid-error", { timeout: 15000 });
    record("选模型后 3D 视图挂上", (await page.locator(".params .param-row").count()) >= 1);
    await page.locator('.stage-top .seg button:has-text("2D")').click();
    await page.waitForSelector(".canvas-svg", { timeout: 8000 });
    record("能切回 2D", (await page.locator(".canvas-svg").count()) === 1);
    await context.close();
  }

  // ---------- 18. 自动保存失败要留提示，不能静默丢内容 ----------
  {
    const { page, context } = await newPage(browser);
    // 只让「当前草稿」这一个键写失败，其余存储照常
    await page.addInitScript(() => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === "mathsketch.doc.v2") throw new Error("QuotaExceededError");
        return orig.call(this, k, v);
      };
    });
    await page.reload();
    await page.waitForSelector(".canvas-svg", { timeout: 10000 });
    await page.waitForSelector(".save-warning", { timeout: 8000 });
    record("自动保存失败会提示", (await page.locator(".save-warning").count()) === 1);
    record("提示里有导出出口", (await page.locator('.save-warning button:has-text("导出")').count()) === 1);
    await page.locator(".save-warning-close").click();
    record("提示可以关掉", (await page.locator(".save-warning").count()) === 0);
    await context.close();
  }

  // ---------- 19. beta.2 标注：顶点字母、数值标签、测量线、文字旋转 ----------
  {
    const { page, context } = await newPage(browser);
    const box = await page.locator(".canvas-svg").boundingBox();
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    // 点 → 自动得到字母 A；拖动点，字母跟着走
    await page.locator('.rail-btn[title="点"]').click();
    await page.mouse.click(cx - 60, cy - 40);
    await page.waitForTimeout(200);
    const letters1 = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("新图形自动标顶点字母", letters1.includes("A"), letters1.join(""));
    const labelBefore = await page.locator(".canvas-svg text.shape-text").first().boundingBox();
    await page.locator('.rail-btn[title="选择"]').click();
    await svgDrag(page, { x: cx - 60, y: cy - 40 }, { x: cx + 10, y: cy + 20 });
    await page.waitForTimeout(200);
    const labelAfter = await page.locator(".canvas-svg text.shape-text").first().boundingBox();
    record("拖动图形时字母跟着走", Boolean(labelBefore && labelAfter) && Math.abs(labelAfter.x - labelBefore.x) > 20,
      labelBefore && labelAfter ? `${Math.round(labelBefore.x)} → ${Math.round(labelAfter.x)}` : "未取到位置");

    // 选中点 → 抽屉「标注」→ 标坐标
    await page.mouse.click(cx + 10, cy + 20);
    await page.locator(".rail-btn").last().click();
    await page.waitForSelector(".drawer .drawer-sec h3:has-text('标注')", { timeout: 5000 });
    await page.locator('.drawer .chip:has-text("标坐标")').click();
    await page.waitForTimeout(200);
    const coordLabel = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("数值标签能挂上（坐标）", coordLabel.some((t) => /^\(/.test(t)), coordLabel.join(" | "));
    const onChip = await page.locator('.drawer .chip:has-text("隐藏坐标")').count();
    record("挂上后按钮变成隐藏", onChip === 1);

    // 多边形一次标出全部顶点（接着 A 往后排，不重排）
    await page.locator(".drawer-close").click();
    await page.locator('.rail-btn[title="全部图形"]').click();
    await page.locator('.shape-picker .chip:has-text("多边形")').click();
    await svgDrag(page, { x: cx + 40, y: cy - 60 }, { x: cx + 160, y: cy + 60 });
    await page.waitForTimeout(250);
    const letters2 = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("多边形顶点全部有字母且接着排", ["B", "C", "D", "E", "F"].every((l) => letters2.includes(l)), letters2.join(""));

    // 测量工具：拖出一条量线，中点挂长度
    await page.locator('.rail-btn[title="测量"]').click();
    await svgDrag(page, { x: box.x + 60, y: box.y + box.height - 80 }, { x: box.x + 200, y: box.y + box.height - 80 });
    await page.waitForTimeout(250);
    record("测量线画出来了", (await page.locator(".canvas-svg line.measure-line").count()) === 1);
    const measureText = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("测量线上有长度数字", measureText.some((t) => /^\d/.test(t)), measureText.join(" | "));

    // 文字可以转角度
    await page.locator('.rail-btn[title="文字"]').click();
    await page.mouse.click(cx - 80, cy + 90);
    await page.waitForSelector(".text-editor");
    await page.locator(".text-editor-input").fill("旋转");
    await page.locator('.text-editor button:has-text("确定")').click();
    await page.waitForFunction(() => !document.querySelector(".text-editor"), null, { timeout: 8000 });
    await page.locator('.rail-btn[title="选择"]').click();
    await page.mouse.dblclick(cx - 80, cy + 90);
    await page.waitForSelector(".text-editor");
    await page.locator('.text-editor button:has-text("确定")').click();
    await page.waitForTimeout(200);
    await page.locator(".rail-btn").last().click();
    await page.waitForSelector(".drawer .drawer-sec h3:has-text('标注')", { timeout: 5000 });
    await page.locator('.drawer .chip:has-text("顺时针 15°")').click();
    await page.waitForTimeout(200);
    record("文字可以旋转", (await page.locator('.canvas-svg g[transform^="rotate("]').count()) >= 1);
    await context.close();
  }

  // ---------- 20. beta.3：不等式区域、两曲线之间填充 ----------
  {
    const { page, context } = await newPage(browser);
    await page.locator('.stage-top .seg button:has-text("函数")').click();
    await page.waitForSelector(".fnpad");
    await page.locator(".fnbar-field").fill("y < x^2");
    await page.locator(".fnbar-draw").click();
    await page.waitForTimeout(500);
    const fills = await page.evaluate(() => document.querySelectorAll(".canvas-svg path[fill-opacity]").length);
    record("不等式能填成区域", fills >= 1, `填充路径 ${fills}`);

    // 两条曲线之间：先画两条，再套索框住它们，点「填充之间」
    await page.locator(".fnbar-field").fill("x");
    await page.locator(".fnbar-draw").click();
    await page.waitForTimeout(300);
    await page.locator(".fnbar-field").fill("x^2");
    await page.locator(".fnbar-draw").click();
    await page.waitForTimeout(300);
    await page.locator('.fnpad .drawer-close').click();
    const box = await page.locator(".canvas-svg").boundingBox();
    await page.locator('.rail-btn[title="套索"]').click();
    await svgDrag(page,
      { x: box.x + 80, y: box.y + 96 },
      { x: box.x + box.width - 14, y: box.y + box.height - 14 });
    await page.waitForSelector(".lasso-bar");
    const fillBtn = page.locator('.lasso-bar button:has-text("填充之间")');
    record("框选两条曲线后有「填充之间」", (await fillBtn.count()) === 1);
    await fillBtn.click();
    await page.waitForTimeout(400);
    const fills2 = await page.evaluate(() => document.querySelectorAll(".canvas-svg path[fill-opacity]").length);
    record("两曲线之间也能填充", fills2 > fills, `${fills} → ${fills2}`);
    await context.close();
  }

  // ---------- 21. beta.3：曲线上取点、切线、两曲线交点 ----------
  {
    const { page, context } = await newPage(browser);
    const box = await page.locator(".canvas-svg").boundingBox();
    // 视口默认 x∈[-10,10]、y∈[-6,6]：把 (1,1) 换算成屏幕坐标
    const sx = (x) => box.x + ((x + 10) / 20) * box.width;
    const sy = (y) => box.y + ((6 - y) / 12) * box.height;

    await page.locator('.stage-top .seg button:has-text("函数")').click();
    await page.waitForSelector(".fnpad");
    await page.locator(".fnbar-field").fill("x^2");
    await page.locator(".fnbar-draw").click();
    await page.waitForTimeout(300);
    await page.locator('.fnpad .drawer-close').click();
    await page.waitForTimeout(200);

    // y = x^2 一定过原点，点画布正中就能落在曲线上（视口纵向范围会跟宽高比走，别自己换算）
    const mid = async () => {
      const b = await page.locator(".canvas-svg").boundingBox();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    await page.locator('.rail-btn[title="曲线上取点"]').click();
    const c0 = await mid();
    await page.mouse.click(c0.x, c0.y);
    await page.waitForTimeout(300);
    const texts1 = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("曲线上取点并标出坐标", texts1.some((t) => /^\(-?0, -?0\)$/.test(t)), texts1.join(" | "));

    // 取点后那个点已经是选中状态，直接开抽屉
    await page.locator(".rail-btn").last().click();
    await page.waitForSelector(".drawer", { timeout: 5000 });
    const tangentBtn = page.locator('.drawer .chip:has-text("画切线")');
    record("选中曲线上的点有画切线", (await tangentBtn.count()) === 1);
    await tangentBtn.click();
    await page.waitForTimeout(300);
    const texts2 = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("切线带上斜率", texts2.some((t) => /^k = /.test(t)), texts2.join(" | "));
    await page.locator(".drawer-close").click();

    // 再加一条 y = x，框选两条曲线求交点
    await page.locator('.stage-top .seg button:has-text("函数")').click();
    await page.waitForSelector(".fnpad");
    await page.locator(".fnbar-field").fill("x");
    await page.locator(".fnbar-draw").click();
    await page.waitForTimeout(300);
    await page.locator('.fnpad .drawer-close').click();
    await page.waitForTimeout(200);
    await page.locator('.rail-btn[title="套索"]').click();
    await svgDrag(page, { x: box.x + 80, y: box.y + 96 }, { x: box.x + box.width - 14, y: box.y + box.height - 14 });
    await page.waitForSelector(".lasso-bar");
    const crossBtn = page.locator('.lasso-bar button:has-text("求交点")');
    record("框选两条曲线后有求交点", (await crossBtn.count()) === 1);
    const before = await page.locator(".canvas-svg text.shape-text").allTextContents();
    await crossBtn.click();
    await page.waitForTimeout(400);
    const after = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("求交点落出坐标标签", after.length > before.length, `${before.length} → ${after.length}`);
    await context.close();
  }

  // ---------- 22. beta.4：体积表面积、展开图 ----------
  {
    const { page, context } = await newPage(browser);
    await page.locator('.stage-top .seg button:has-text("3D")').click();
    await page.waitForSelector(".solid-models", { timeout: 15000 });
    await page.locator('.solid-card:has-text("正方体")').click();
    await page.waitForSelector(".solid-metrics", { timeout: 15000 });
    const metrics = await page.locator(".solid-metrics").textContent();
    record("立体显示体积与表面积", /V = [\d.]+ · S = [\d.]+/.test(metrics ?? ""), metrics ?? "");
    // 截面：水平 / 过轴，截面面积跟着出现
    await page.locator('.solid-section .chip:has-text("水平截面")').click();
    await page.waitForTimeout(300);
    const cutText = await page.locator(".solid-metrics").last().textContent();
    record("水平截面带出面积", /截面 S = [\d.]+/.test(cutText ?? ""), cutText ?? "");
    await page.locator('.solid-section .chip:has-text("过轴截面")').click();
    await page.waitForTimeout(200);
    record("过轴截面可用", (await page.locator('.solid-section .chip.on:has-text("过轴截面")').count()) === 1);
    await page.locator('.solid-section .chip:has-text("无截面")').click();

    const netBtn = page.locator('.solid-toolbar .chip:has-text("展开图")');
    record("正方体有展开图按钮", (await netBtn.count()) === 1);
    await netBtn.click();
    await page.waitForSelector(".canvas-svg", { timeout: 8000 });
    const rects = await page.evaluate(() => document.querySelectorAll(".canvas-svg rect").length);
    record("展开图落到 2D 画布", rects >= 6, `矩形 ${rects}`);
    await context.close();
  }

  // ---------- 23. 修复回归：3D 区域高度、旋转方向、多边形边手柄 ----------
  {
    // 3D 区域在宽面板下不能塌掉，也不能报 ResizeObserver loop
    const ctx3d = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    const page3d = await ctx3d.newPage();
    const errs = [];
    page3d.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    page3d.on("pageerror", (e) => errs.push(e.message));
    await page3d.addInitScript(() => {
      window.__mnHandlers = {};
      window.mn = {
        version: 1, currentMode: "workspace", lang: "zh-Hans", locale: "zh-Hans", theme: "light",
        api: async (p) => (p === "/context" ? { available: true, studySet: { id: "t-1" }, focusedNote: "n-2" } : {}),
        call: async () => { throw new Error("x"); }, on: (e, cb) => { window.__mnHandlers[e] = cb; },
        fit: () => {}, height: () => {}, size: () => {}, mode: () => {}, close: () => {}, reload: () => {}, log: () => {},
      };
    });
    await page3d.route("**/pkg/assets/*", (r) => r.fulfill({ path: join(root, "dist", "assets", r.request().url().split("/").pop()) }));
    await page3d.goto(indexUrl);
    await page3d.waitForSelector(".canvas-svg");
    await page3d.locator('.stage-top .seg button:has-text("3D")').click();
    await page3d.waitForSelector(".solid-models", { timeout: 15000 });
    await page3d.locator('.solid-card:has-text("正方体")').click();
    await page3d.waitForTimeout(900);
    const mount = await page3d.locator(".solid-mount").boundingBox();
    record("3D 展示区不再塌掉", Boolean(mount) && mount.height >= 240, mount ? `${Math.round(mount.width)}×${Math.round(mount.height)}` : "无");
    record("没有 ResizeObserver 报错", errs.length === 0, errs.slice(0, 2).join(" | "));
    await ctx3d.close();

    // 旋转方向：线段拖旋转钮顺时针 90°，结果应垂直于原线段
    const { page, context } = await newPage(browser);
    const box = await page.locator(".canvas-svg").boundingBox();
    await page.locator('.rail-btn[title="全部图形"]').click();
    await page.locator('.shape-picker .chip:has-text("直线")').click();
    await page.mouse.move(box.x + 160, box.y + 300);
    await page.mouse.down();
    await page.mouse.move(box.x + 360, box.y + 300, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await page.locator('.rail-btn[title="选择"]').click();
    await page.waitForTimeout(200);
    const before = await page.evaluate(() => {
      const l = document.querySelector('.canvas-svg line[stroke="#2563eb"]');
      // 旋转钮：找「自己的直接子节点是 r=11 圆」的那个 g（否则会先匹配到外层容器）
      const g = [...document.querySelectorAll(".canvas-svg g")].find((el) =>
        [...el.children].some((c) => c.tagName === "circle" && c.getAttribute("r") === "11"));
      const m = g?.getAttribute("transform")?.match(/translate\(([-\d.]+) ([-\d.]+)\)/);
      if (!l || !m) return null;
      return {
        x1: Number(l.getAttribute("x1")), y1: Number(l.getAttribute("y1")),
        x2: Number(l.getAttribute("x2")), y2: Number(l.getAttribute("y2")),
        hx: Number(m[1]), hy: Number(m[2]),
      };
    });
    record("线段有旋转钮", Boolean(before));
    if (before) {
      const cx = (before.x1 + before.x2) / 2;
      const cy = (before.y1 + before.y2) / 2;
      const vx = before.hx - cx;
      const vy = before.hy - cy;
      // 顺时针 90°（屏幕坐标 y 向下）：(x, y) → (-y, x)
      const tx = cx + -vy;
      const ty = cy + vx;
      await svgDrag(page,
        { x: box.x + before.hx, y: box.y + before.hy },
        { x: box.x + tx, y: box.y + ty });
      await page.waitForTimeout(250);
      const after = await page.evaluate(() => {
        const l = document.querySelector('.canvas-svg line[stroke="#2563eb"]');
        return l ? { x1: Number(l.getAttribute("x1")), y1: Number(l.getAttribute("y1")), x2: Number(l.getAttribute("x2")), y2: Number(l.getAttribute("y2")) } : null;
      });
      const angle = after ? Math.atan2(after.y2 - after.y1, after.x2 - after.x1) * 180 / Math.PI : 0;
      // 原本水平（0°），顺时针 90° 后应接近 ±90°
      record("旋转方向与拖动一致", Math.abs(Math.abs(angle) - 90) < 12, `${Math.round(angle)}°`);
    }
    await context.close();

    // 多边形：每条边有中点手柄，拖它改这条边的长度
    const { page: p2, context: c2 } = await newPage(browser);
    const box2 = await p2.locator(".canvas-svg").boundingBox();
    await p2.locator('.rail-btn[title="全部图形"]').click();
    await p2.locator('.shape-picker .chip:has-text("多边形")').click();
    await p2.mouse.move(box2.x + 240, box2.y + 260);
    await p2.mouse.down();
    await p2.mouse.move(box2.x + 320, box2.y + 340, { steps: 6 });
    await p2.mouse.up();
    await p2.waitForTimeout(300);
    await p2.locator('.rail-btn[title="选择"]').click();
    await p2.waitForTimeout(200);
    const edge = await p2.evaluate(() => {
      const dots = [...document.querySelectorAll('.canvas-svg circle[r="4.5"]')];
      if (dots.length === 0) return null;
      return { count: dots.length, x: Number(dots[0].getAttribute("cx")), y: Number(dots[0].getAttribute("cy")) };
    });
    record("多边形每条边都有中点手柄", Boolean(edge) && edge.count >= 3, edge ? `${edge.count} 个` : "无");
    if (edge) {
      const beforePath = await p2.evaluate(() => document.querySelector('.canvas-svg path[stroke="#2563eb"]')?.getAttribute("d") ?? "");
      await svgDrag(p2, { x: box2.x + edge.x, y: box2.y + edge.y }, { x: box2.x + edge.x + 90, y: box2.y + edge.y });
      await p2.waitForTimeout(250);
      const afterPath = await p2.evaluate(() => document.querySelector('.canvas-svg path[stroke="#2563eb"]')?.getAttribute("d") ?? "");
      record("拖边手柄能改边长", beforePath !== afterPath && afterPath.length > 0);
    }
    await c2.close();
  }

  // ---------- 24. 手写连贯性：曲线经过采样点、收笔不断、缩放后不丢点 ----------
  {
    const { page, context } = await newPage(browser);
    const box = await page.locator(".canvas-svg").boundingBox();
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.locator('.rail-btn[title="画笔"]').click();

    // 快速画一条「8」：40 段折线，检查落成的笔迹是不是平滑曲线、有没有画到最后一笔
    const pts = [];
    for (let i = 0; i <= 40; i += 1) {
      const t = (i / 40) * Math.PI * 2;
      pts.push({ x: cx + Math.sin(t) * 100, y: cy + Math.sin(2 * t) * 70 });
    }
    await page.mouse.move(pts[0].x, pts[0].y);
    await page.mouse.down();
    for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 1 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    const ink = await page.evaluate(() => {
      const path = [...document.querySelectorAll(".canvas-svg path")]
        .filter((p) => p.getAttribute("stroke-width") && p.getAttribute("fill") === "none")
        .at(-1);
      return path ? path.getAttribute("d") ?? "" : "";
    });
    record("手写落成平滑曲线（三次贝塞尔）", (ink.match(/C/g) ?? []).length >= 20, `${(ink.match(/C/g) ?? []).length} 段`);
    const last = ink.match(/(-?\d+\.\d+),(-?\d+\.\d+)\s*$/);
    const endX = last ? Number(last[1]) : Number.NaN;
    const endY = last ? Number(last[2]) : Number.NaN;
    const wantX = pts[pts.length - 1].x - box.x;
    const wantY = pts[pts.length - 1].y - box.y;
    record("收笔没有断在最后一笔之前", Math.hypot(endX - wantX, endY - wantY) < 6,
      `末点 ${Math.round(endX)},${Math.round(endY)} / 抬手 ${Math.round(wantX)},${Math.round(wantY)}`);
    await context.close();
  }

  // ---------- 25. 计算器输入框：随内容长高、超长可拖动查看、回车直接绘制 ----------
  {
    const { page, context } = await newPage(browser);
    await page.locator('.stage-top .seg button:has-text("函数")').click();
    await page.waitForSelector(".fnpad");

    await page.locator(".fnbar-field").fill("x^2");
    await page.waitForTimeout(200);
    const short = await page.evaluate(() => {
      const el = document.querySelector(".fnbar-field");
      return { h: el.clientHeight, sh: el.scrollHeight };
    });
    record("短公式不出现滚动条", short.sh <= short.h + 1, `${short.h}/${short.sh}`);

    await page.locator(".fnbar-field").fill("sin(x)".repeat(80));
    await page.waitForTimeout(250);
    const long = await page.evaluate(() => {
      const el = document.querySelector(".fnbar-field");
      const capped = el.clientHeight <= 134;
      el.scrollTop = 400;
      return { h: el.clientHeight, sh: el.scrollHeight, capped, scrolled: el.scrollTop > 0 };
    });
    record("长公式在框内长高到上限后滚动", long.capped && long.sh > long.h, `${long.h}/${long.sh}`);
    record("超长公式可以拖动查看", long.scrolled);

    await page.locator(".fnbar-field").fill("x^2-1");
    const before = await page.evaluate(() => document.querySelectorAll(".canvas-svg path").length);
    await page.locator(".fnbar-field").press("Enter");
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => document.querySelectorAll(".canvas-svg path").length);
    record("回车直接绘制", after > before && (await page.locator(".fnbar-field").inputValue()) === "", `${before} → ${after}`);
    await context.close();
  }

  // ---------- 26. 算式模式：结果区能换行、显示完整 ----------
  {
    const { page, context } = await newPage(browser);
    await page.locator('.stage-top .seg button:has-text("函数")').click();
    await page.waitForSelector(".fnpad");
    // 模式按钮在浮层里，用 DOM 点击最稳（无头环境的坐标判定会受浮层定位影响）
    await page.evaluate(() => {
      const b = [...document.querySelectorAll(".fnpad-head .seg button")].find((x) => x.textContent === "算式");
      b?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await page.waitForTimeout(200);
    record("能切到算式模式", (await page.locator(".fnpad").getAttribute("class"))?.includes("fnpad-calc") === true);
    record("提示文案跟着模式变", (await page.locator(".fnpad-empty").innerText()).includes("算式"));

    await page.locator(".fnbar-field").fill("2^100/3+sqrt(2)*1000");
    await page.evaluate(() => document.querySelector(".fnbar-draw")?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await page.waitForTimeout(250);
    const shown = await page.locator(".fnbar-result").innerText();
    record("结果区连算式一起显示", shown.includes("2^100/3") && shown.includes("="), shown.slice(0, 40));
    const box = await page.locator(".fnbar-result").boundingBox();
    record("长结果换行显示", Boolean(box) && box.height > 40, box ? `${Math.round(box.width)}×${Math.round(box.height)}` : "无");

    await page.locator(".fnbar-field").fill("1/3");
    await page.evaluate(() => document.querySelector(".fnbar-draw")?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await page.waitForTimeout(200);
    record("短算式结果是完整数字", (await page.locator(".fnbar-result").innerText()).includes("0.333333"),
      await page.locator(".fnbar-result").innerText());
    await context.close();
  }

  // ---------- 27. 立体几何：拖手柄改尺寸并实时显示数值 ----------
  {
    const ctx3 = await browser.newContext({ viewport: { width: 900, height: 800 } });
    const page3 = await ctx3.newPage();
    await page3.addInitScript(() => {
      window.__mnHandlers = {};
      window.mn = {
        version: 1, currentMode: "workspace", lang: "zh-Hans", locale: "zh-Hans", theme: "light",
        api: async (p) => (p === "/context" ? { available: true, studySet: { id: "t-1" }, focusedNote: "n-2" } : {}),
        call: async () => { throw new Error("x"); }, on: (e, cb) => { window.__mnHandlers[e] = cb; },
        fit: () => {}, height: () => {}, size: () => {}, mode: () => {}, close: () => {}, reload: () => {}, log: () => {},
      };
    });
    await page3.route("**/pkg/assets/*", (r) => r.fulfill({ path: join(root, "dist", "assets", r.request().url().split("/").pop()) }));
    await page3.goto(indexUrl);
    await page3.waitForSelector(".canvas-svg");
    await page3.locator('.stage-top .seg button:has-text("3D")').click();
    await page3.waitForSelector(".solid-models", { timeout: 15000 });
    await page3.locator('.solid-card:has-text("正方体")').click();
    await page3.waitForTimeout(900);

    // 相机是「看向原点、距离按包围球算」的，按同一套数学把棱长手柄 (1,1,1) 投到屏幕上
    const mount = await page3.locator(".solid-mount").boundingBox();
    const aspect = mount.width / mount.height;
    const dist = Math.max(2, Math.sqrt(3) * 3.1 * Math.max(1, 1.25 / aspect));
    const len = Math.hypot(5, 4, 6);
    const eye = [5 / len * dist, 4 / len * dist, 6 / len * dist];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const zAxis = norm(sub(eye, [0, 0, 0]));
    const xAxis = norm(cross([0, 1, 0], zAxis));
    const yAxis = cross(zAxis, xAxis);
    const d = sub([1, 1, 1], eye);
    const f = 1 / Math.tan((45 * Math.PI) / 180 / 2);
    const u = ((f / aspect) * (dot(d, xAxis) / -dot(d, zAxis)) + 1) / 2;
    const v = (1 - f * (dot(d, yAxis) / -dot(d, zAxis))) / 2;
    const hx = mount.x + u * mount.width;
    const hy = mount.y + v * mount.height;

    await page3.mouse.move(hx, hy);
    await page3.mouse.down();
    await page3.mouse.move(hx + 40, hy + 20, { steps: 6 });
    await page3.waitForTimeout(200);
    const hud = (await page3.locator(".solid-hud").allTextContents())[0] ?? "";
    record("拖手柄时显示实时尺寸", /棱长 = \d+\.\d+/.test(hud), hud);
    await page3.mouse.up();
    await page3.waitForTimeout(200);
    record("松手后读数收起", (await page3.locator(".solid-hud").count()) === 0);

    // 3D 区高度改成「填满舞台」后，不能反过来把页面撑高——否则又会形成
    // 「内容高度 → mn.fit 改面板高 → 舞台变高 → 3D 区变高」的抖动回路
    const pageH1 = await page3.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
    await page3.setViewportSize({ width: 900, height: 620 });
    await page3.waitForTimeout(400);
    const pageH2 = await page3.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
    record("3D 区不会把页面撑出滚动条", pageH2[0] <= pageH2[1] + 1, `${pageH1[0]}/${pageH1[1]} → ${pageH2[0]}/${pageH2[1]}`);
    await ctx3.close();
  }

  // ---------- 28. 压感采集：设备给压感时要能收进笔迹，并在调试日志里体现 ----------
  {
    const ctxP = await browser.newContext({ viewport: { width: 520, height: 800 } });
    const pageP = await ctxP.newPage();
    await pageP.addInitScript(() => {
      window.__mnHandlers = {};
      window.mn = {
        version: 1, currentMode: "workspace", lang: "zh-Hans", locale: "zh-Hans", theme: "light",
        api: async (p) => (p === "/context" ? { available: true, studySet: { id: "t-1" }, focusedNote: "n-2" } : {}),
        call: async () => { throw new Error("x"); }, on: (e, cb) => { window.__mnHandlers[e] = cb; },
        fit: () => {}, height: () => {}, size: () => {}, mode: () => {}, close: () => {}, reload: () => {}, log: () => {},
      };
      localStorage.setItem("math-sketch-addon.settings.v1", JSON.stringify({ debug: true }));
      window.__pen = (type, x, y, pressure) => {
        const svg = document.querySelector(".canvas-svg");
        svg.dispatchEvent(new PointerEvent(type, {
          clientX: x, clientY: y, pointerType: "pen", pointerId: 7, pressure, isPrimary: true, bubbles: true, cancelable: true,
        }));
      };
    });
    await pageP.route("**/pkg/assets/*", (r) => r.fulfill({ path: join(root, "dist", "assets", r.request().url().split("/").pop()) }));
    await pageP.goto(indexUrl);
    await pageP.waitForSelector(".canvas-svg");
    const b = await pageP.locator(".canvas-svg").boundingBox();
    await pageP.locator('.rail-btn[title="画笔"]').click();
    const x0 = b.x + 150, y0 = b.y + 200;
    await pageP.evaluate(([x, y]) => window.__pen("pointerdown", x, y, 0.2), [x0, y0]);
    await pageP.waitForTimeout(80);
    for (let i = 1; i <= 6; i += 1) {
      await pageP.evaluate(([x, y, p]) => window.__pen("pointermove", x, y, p), [x0 + i * 14, y0 + i * 5, 0.2 + i * 0.1]);
      await pageP.waitForTimeout(60);
    }
    await pageP.evaluate(([x, y]) => window.__pen("pointerup", x, y, 0.9), [x0 + 90, y0 + 32]);
    await pageP.waitForTimeout(400);
    await pageP.locator('.appnav button:has-text("设置")').click();
    await pageP.waitForTimeout(300);
    await pageP.locator('.settings-chips button:has-text("窗口与关于")').click();
    await pageP.waitForTimeout(300);
    const logText = await pageP.locator(".debug-recent").first().innerText();
    record("笔压被采到并写进诊断日志", /\[ink\][^｜]*有压感/.test(logText), (logText.match(/\[ink\][^｜]*/) ?? ["无 ink 行"])[0]);
    await ctxP.close();
  }

  // ---------- 29. 3D 布局：参数面板在侧边、可收起、可换边 ----------
  {
    const { page, context } = await newPage(browser);
    await page.locator('.stage-top .seg button:has-text("3D")').click();
    await page.waitForSelector(".solid-models", { timeout: 15000 });
    await page.locator('.solid-card:has-text("正方体")').click();
    await page.waitForTimeout(600);
    const boxOf = async (sel) => page.locator(sel).boundingBox();
    const panel = await boxOf(".solid-panel");
    const canvas = await boxOf(".solid-canvas-area");
    const stage = await boxOf(".solid-stage");
    record("参数面板贴在右侧", Boolean(panel && stage) && panel.x > stage.x + stage.width / 2, panel ? `panel x=${Math.round(panel.x)}` : "无");
    record("画布给面板让出位置", Boolean(panel && canvas) && canvas.x + canvas.width <= panel.x + 2,
      canvas && panel ? `${Math.round(canvas.x + canvas.width)} / ${Math.round(panel.x)}` : "无");
    const wide = canvas?.width ?? 0;
    await page.locator(".solid-panel-tab").click();
    await page.waitForTimeout(400);
    record("面板可以收起", (await page.locator(".solid-panel.closed").count()) === 1);
    const wideAfter = (await boxOf(".solid-canvas-area"))?.width ?? 0;
    record("收起后画布变宽", wideAfter > wide + 50, `${Math.round(wide)} → ${Math.round(wideAfter)}`);
    await page.locator(".solid-panel-tab").click();
    await page.waitForTimeout(400);
    record("能再展开", (await page.locator(".solid-panel.closed").count()) === 0);
    await context.close();

    // 换到左侧
    const { page: p2, context: c2 } = await newPage(browser);
    await p2.evaluate(() => {
      const key = "math-sketch-addon.settings.v1";
      const cur = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...cur, solidPanelSide: "left" }));
    });
    await p2.reload();
    await p2.waitForSelector(".canvas-svg");
    await p2.locator('.stage-top .seg button:has-text("3D")').click();
    await p2.waitForSelector(".solid-models", { timeout: 15000 });
    await p2.locator('.solid-card:has-text("正方体")').click();
    await p2.waitForTimeout(500);
    const st2 = await p2.locator(".solid-stage").boundingBox();
    const pan2 = await p2.locator(".solid-panel").boundingBox();
    record("可以把面板换到左侧", Boolean(st2 && pan2) && pan2.x < st2.x + st2.width / 2, pan2 ? `panel x=${Math.round(pan2.x)}` : "无");

    // 旋转与不透明度是模型自己的参数：拖滑块要能改
    await p2.locator(".solid-panel .param-row").filter({ hasText: "旋转" }).locator('input[type="range"]').fill("90");
    await p2.waitForTimeout(300);
    const rotOut = await p2.locator(".solid-panel .param-row").filter({ hasText: "旋转" }).locator("output").innerText();
    record("模型旋转参数可调", rotOut.includes("90"), rotOut);
    await p2.locator(".solid-panel .param-row").filter({ hasText: "不透明度" }).locator('input[type="range"]').fill("0.8");
    await p2.waitForTimeout(300);
    const opOut = await p2.locator(".solid-panel .param-row").filter({ hasText: "不透明度" }).locator("output").innerText();
    record("不透明度可调", opOut.includes("80"), opOut);

    // 关掉网格与坐标轴：场景重建但不能报错
    const errs2 = [];
    p2.on("pageerror", (e) => errs2.push(e.message.slice(0, 80)));
    await p2.locator('.appnav button:has-text("设置")').click();
    await p2.waitForTimeout(250);
    await p2.locator('.settings-chips button:has-text("图元")').click();
    await p2.waitForTimeout(200);
    await p2.locator('.set-row:has-text("3D 网格与坐标轴") button[role="switch"]').click();
    await p2.waitForTimeout(300);
    await p2.locator('.appnav button:has-text("画布")').click();
    await p2.waitForTimeout(300);
    record("关闭网格后 3D 仍正常", errs2.length === 0, errs2.join(" | "));
    await c2.close();
  }

  // ---------- 30. 要素字母：2D 圆心/端点，3D 模型顶点 ----------
  {
    const { page, context } = await newPage(browser);
    const box = await page.locator(".canvas-svg").boundingBox();
    // 画一个圆：圆心应自动标上字母
    await page.locator('.rail-btn[title="全部图形"]').click();
    await page.locator('.shape-picker .chip:has-text("圆")').first().click();
    await page.mouse.move(box.x + 180, box.y + 260);
    await page.mouse.down();
    await page.mouse.move(box.x + 260, box.y + 260, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const letters = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("圆的圆心自动标字母", letters.includes("A"), letters.join(""));
    // 再画一条线段：端点接着往后标
    await page.locator('.rail-btn[title="全部图形"]').click();
    await page.locator('.shape-picker .chip:has-text("直线")').click();
    await page.mouse.move(box.x + 120, box.y + 420);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + 420, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const more = await page.locator(".canvas-svg text.shape-text").allTextContents();
    record("线段两端也标字母", more.includes("B") && more.includes("C"), more.join(""));
    await context.close();

    // 3D：正方体 8 个顶点字母
    const { page: p3, context: c3 } = await newPage(browser);
    await p3.locator('.stage-top .seg button:has-text("3D")').click();
    await p3.waitForSelector(".solid-models", { timeout: 15000 });
    await p3.locator('.solid-card:has-text("正方体")').click();
    await p3.waitForTimeout(800);
    const v3 = await p3.locator(".solid-mount .solid-label").allTextContents();
    record("正方体标出 8 个顶点字母", v3.length === 8 && v3[0] === "A" && v3[7] === "H", v3.join(""));
    await p3.locator('.solid-card:has-text("球")').first().click();
    await p3.waitForTimeout(500);
    record("球不标顶点（没有确定的顶点）", (await p3.locator(".solid-mount .solid-label").count()) === 0);
    await c3.close();
  }

  // ---------- 31. 函数面板：区间与颜色、省略括号的写法 ----------
  {
    const { page, context } = await newPage(browser);
    await page.locator('.stage-top .seg button:has-text("函数")').click();
    await page.waitForSelector(".fnpad");

    await page.locator('.fnbar-range-input').first().fill("0");
    await page.locator('.fnbar-range-input').nth(1).fill("3");
    await page.locator(".fn-swatches .fn-swatch").nth(7).click();
    await page.locator(".fnbar-field").fill("sin(x)");
    await page.locator(".fnbar-draw").click();
    await page.waitForTimeout(400);
    const curve = await page.evaluate(() => {
      const p = [...document.querySelectorAll('.canvas-svg path[fill="none"]')].at(-1);
      const d = p?.getAttribute("d") ?? "";
      const nums = [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map(Number);
      const xs = nums.filter((_, i) => i % 2 === 0);
      return { stroke: p?.getAttribute("stroke"), w: Math.round(Math.max(...xs) - Math.min(...xs)), len: d.length };
    });
    record("画函数时能指定颜色", curve.stroke === "#dc2626", curve.stroke ?? "无");
    record("画函数时能指定区间", curve.w > 10 && curve.w < 140, `x 跨度 ${curve.w}px`);

    // 省略括号：sin x 应画出曲线，而不是一条空路径
    await page.locator('.fnbar-range-input').first().fill("");
    await page.locator('.fnbar-range-input').nth(1).fill("");
    await page.locator(".fnbar-field").fill("sin x");
    await page.locator(".fnbar-draw").click();
    await page.waitForTimeout(350);
    const len2 = await page.evaluate(() => (([...document.querySelectorAll('.canvas-svg path[fill="none"]')].at(-1)?.getAttribute("d")) ?? "").length);
    record("sin x 这种写法能画出来", len2 > 100, `路径 ${len2} 字节`);

    // 真正写错时给提示
    await page.locator(".fnbar-field").fill("sinx");
    await page.locator(".fnbar-draw").click();
    await page.waitForTimeout(300);
    const msg = await page.locator(".fnpad-error").innerText().catch(() => "");
    record("写错时提示函数写法", msg.includes("sin(x)"), msg.slice(0, 40));
    await context.close();
  }

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n== ${results.length - failed.length}/${results.length} 通过 ==`);
  process.exit(failed.length > 0 ? 1 : 0);
}

/** 构建里有没有 AI 页（-noai 包没有） */
async function hasAiPage(browser) {
  const { page, context } = await newPage(browser);
  const n = await page.locator('.appnav button:has-text("AI")').count();
  await context.close();
  return n === 1;
}

async function checkAiPage(browser) {
  const { page, context } = await newPage(browser);
  await page.evaluate(() => {
    localStorage.setItem("mathsketch.ai.v1", JSON.stringify({
      enabled: true, presetId: "deepseek", baseUrl: "https://p.com/v1", model: "m",
      apiKey: "k", temperature: 0.3, contextTurns: 6, attachCard: false, attachCanvas: false,
      stage: "高中", style: "图文并茂",
    }));
  });
  const requests = [];
  await page.route("**/chat/completions", async (route) => {
    requests.push(route.request().postDataJSON());
    const n = requests.length;
    const reply = `版本${n} **4**`;
    const body = n === 1
      ? 'data: {"choices":[{"delta":{"reasoning_content":"先算一下"}}]}\n\ndata: {"choices":[{"delta":{"content":"[[calc]] 2+2 [[/calc]]\\n[[linalg]] det: 1,2;3,4\\nfactor: x^2-1 [[/linalg]]"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'
      : `data: {"choices":[{"delta":{"content":"${reply}"}}]}\n\ndata: {"choices":[{"delta":{"content":"<script>alert(1)</script>"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":123,"completion_tokens":45,"prompt_tokens_details":{"cached_tokens":20}}}\n\ndata: [DONE]\n\n`;
    await route.fulfill({ status: 200, contentType: "text/event-stream", body });
  });
  await page.reload();
  await page.waitForSelector(".canvas-svg", { timeout: 10000 });

  record("导航有 AI 页", (await page.locator('.appnav button:has-text("AI")').count()) === 1);
  await page.locator('.appnav button:has-text("AI")').click();
  await page.waitForSelector(".ai-page", { timeout: 10000 });
  record("AI 页可打开", (await page.locator(".ai-page").count()) === 1);
  record("预设选择器有内置预设", (await page.locator(".ai-preset-select option").count()) >= 4);

  await page.locator(".ai-input").fill("2 加 2 等于几");
  await page.locator(".ai-send").click();
  await page.waitForSelector(".ai-msg.assistant", { timeout: 15000 });
  await page.waitForFunction(() => !document.querySelector(".ai-stop"), null, { timeout: 15000 });
  record("工具往返：共发出两次请求", requests.length === 2, `requests=${requests.length}`);
  record("第二次请求带上了工具结果", JSON.stringify(requests[1] ?? {}).includes("第 1 块（calc）：4"));
  record("回答里的脚本被清除", (await page.locator(".ai-page script").count()) === 0);
  record("工具卡片显示了计算结果", (await page.locator(".ai-tool").filter({ hasText: "4" }).count()) >= 1);
  record("线代工具算出结果", (await page.locator(".ai-tool").filter({ hasText: "det = -2" }).count()) >= 1);
  record("符号因式分解可用", (await page.locator(".ai-tool").filter({ hasText: "factor = (x-1)*(x+1)" }).count()) >= 1);
  record("显示 token 用量", (await page.locator(".ai-usage").filter({ hasText: "123" }).count()) >= 1);
  record("有联网搜索开关", (await page.locator(".ai-search").count()) === 1);
  record("思考内容默认折叠", (await page.locator(".ai-reasoning[open]").count()) === 0);

  await page.locator(".ai-attach-card").click();
  await page.locator(".ai-input").fill("看这道题");
  await page.locator(".ai-send").click();
  await page.waitForFunction(() => !document.querySelector(".ai-stop"), null, { timeout: 15000 });
  record("附带卡片图时请求里有图片", JSON.stringify(requests.at(-1) ?? {}).includes("image_url"));

  // 画布快照在切到 AI 页之前抓取：关掉卡片图、打开画布，请求里仍应有图片
  await page.locator(".ai-attach-card").click();
  await page.locator(".ai-attach-canvas").click();
  await page.locator(".ai-input").fill("看画布");
  await page.locator(".ai-send").click();
  await page.waitForFunction(() => !document.querySelector(".ai-stop"), null, { timeout: 15000 });
  record("附带画布时请求里有图片", JSON.stringify(requests.at(-1) ?? {}).includes("image_url"));

  await page.locator('.ai-composer button:has-text("重新生成")').click();
  await page.waitForFunction(() => !document.querySelector(".ai-stop"), null, { timeout: 15000 });
  record("重新生成产生分支", (await page.locator(".ai-branch").count()) >= 1);
  const beforeSwitch = await page.locator(".ai-msg.assistant").last().innerText();
  await page.locator('.ai-branch button[aria-label="上一个分支"]').last().click();
  await page.waitForTimeout(300);
  const afterSwitch = await page.locator(".ai-msg.assistant").last().innerText();
  record("可以切换分支", afterSwitch !== beforeSwitch && afterSwitch.includes("版本"));

  await page.locator('.ai-head button:has-text("会话")').click();
  await page.waitForSelector(".ai-drawer");
  await page.locator(".ai-folder-new input").fill("函数");
  await page.locator('.ai-folder-new button:has-text("添加")').click();
  record("可以新建会话文件夹", (await page.locator('.ai-folder-bar .chip:has-text("函数")').count()) === 1);
  await page.locator(".ai-drawer-close").click();

  await page.locator('.appnav button:has-text("设置")').click();
  await page.locator('.settings-chips button:has-text("AI")').click();
  await page.waitForSelector(".ai-presets", { timeout: 8000 });
  record("设置页有预设编辑器", (await page.locator(".ai-presets").count()) === 1);
  await context.close();

  // 未配置 Key：显示配置引导，不能是一屏报错
  const fresh = await newPage(browser);
  await fresh.page.evaluate(() => localStorage.removeItem("mathsketch.ai.v1"));
  await fresh.page.reload();
  await fresh.page.waitForSelector(".canvas-svg", { timeout: 10000 });
  await fresh.page.locator('.appnav button:has-text("AI")').click();
  await fresh.page.waitForSelector(".ai-setup", { timeout: 10000 });
  record("未配置时显示配置引导", (await fresh.page.locator(".ai-setup").count()) === 1);
  await fresh.context.close();
}

main().catch((e) => { console.error("FATAL", e); process.exit(2); });
