"use strict";
const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.RETHINK_PLAYWRIGHT || "playwright");

const home = process.env.RETHINK_URL || "http://127.0.0.1:8765/";
const screenshots = process.env.RETHINK_SCREENSHOTS;
const live = process.argv.includes("--live");
const offlineFile = pathToFileURL(resolve(__dirname, "../index.html")).href;
const launchOptions = {
  executablePath: process.env.RETHINK_CHROME || "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
};

async function button(page, name) {
  await page.getByRole("button", { name, exact: true }).click();
}

async function text(page, phrase, options = {}) {
  await page.getByText(phrase, options).first().waitFor({ state: "visible" });
}

async function screenshot(page, name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: resolve(screenshots, name + ".png"), fullPage: true, animations: "disabled" });
}

async function screenshotSection(page, selector, name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.locator(selector).screenshot({ path: resolve(screenshots, name + ".png"), animations: "disabled" });
}

async function adopt(page) {
  await page.getByRole("button", { name: "采用这条", exact: true }).first().click();
}

async function verify(page) {
  await button(page, "确认事实并比较");
}

async function start(page, input) {
  if (input) await page.getByRole("textbox", { name: "事件叙述", exact: true }).fill(input);
  await button(page, "开始复盘");
}

async function localDesktop(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1040 }, acceptDownloads: true });
  const page = await context.newPage();
  const failures = [];
  page.on("pageerror", (err) => failures.push(err.message));
  await page.goto(offlineFile);
  await page.getByRole("heading", { name: /把一件事.*再看一步/ }).waitFor();
  assert.ok(await page.locator(".hero img").evaluate((el) => el.complete && el.naturalWidth > 0));
  await screenshot(page, "01-workbench");
  await start(page);
  await text(page, "先写一件具体的事");
  await button(page, "课程汇报");
  await start(page);
  await page.getByRole("button", { name: "查看原句", exact: true }).first().click();
  assert.match(await page.locator("#highlighted-source").innerText(), /第三部分缺少例子/);
  await verify(page);
  await screenshot(page, "02-reframe");
  await adopt(page);
  assert.match(await page.locator("#new-view").inputValue(), /第三部分/);
  const durations = await page.locator("#current-interpretation").evaluate((el) => el.getAnimations().map((animation) => animation.effect.getTiming().duration));
  assert.ok(durations.includes(670), String(durations));
  await page.locator(".flight-copy").waitFor({ state: "attached" });
  await page.locator(".flight-copy").waitFor({ state: "detached" });
  await button(page, "撤回");
  assert.equal(await page.locator("#new-view").inputValue(), "");
  await adopt(page);
  await screenshot(page, "03-adopted");
  await button(page, "选一个下一步");
  await button(page, "再拆小一点");
  assert.match(await page.locator("#plan-what").inputValue(), /标题/);
  await button(page, "预览并确认");
  await page.locator("#final-check").check();
  await button(page, "确认并保存");
  await page.getByRole("heading", { name: "复盘内容" }).waitFor();
  await page.getByLabel("目前的进展").selectOption("done");
  await page.getByLabel("想补记的内容（选填）").fill("课件已多了一条例子标题。");
  await button(page, "保存回看");
  await text(page, "课件已多了一条例子标题。", { exact: true });
  await screenshot(page, "04-review");
  const download = page.waitForEvent("download");
  await button(page, "导出单卡");
  assert.match((await download).suggestedFilename(), /\.md$/);
  await button(page, "返回复盘卡");
  await page.getByRole("searchbox").fill("没有这个关键词");
  await text(page, "没有找到符合条件的卡片");
  await button(page, "清除筛选");
  const backupDownload = page.waitForEvent("download");
  await button(page, "备份");
  const backup = await (await backupDownload).path();
  const other = await browser.newContext({ reducedMotion: "reduce" });
  const second = await other.newPage();
  await second.goto(offlineFile);
  await second.getByRole("navigation").getByRole("button", { name: "复盘卡" }).click();
  const chooser = second.waitForEvent("filechooser");
  await button(second, "导入");
  await (await chooser).setFiles(backup);
  await second.locator(".card-tile").first().waitFor();
  assert.equal(await second.locator(".card-tile").count(), 1);
  await other.close();
  await page.reload();
  await page.getByRole("navigation").getByRole("button", { name: "复盘卡" }).click();
  assert.equal(await page.locator(".card-tile").count(), 1);
  await page.locator(".card-tile").click();
  await text(page, "课件已多了一条例子标题。");
  await button(page, "修订这张卡");
  await page.locator("#new-view").fill("这次主要缺少应用说明，我先补一个贴近课程的例子。");
  await button(page, "选一个下一步");
  await button(page, "先不安排动作");
  await button(page, "预览并确认");
  await page.locator("#final-check").check();
  await button(page, "确认并保存");
  await text(page, "查看修订前的版本", { exact: false });
  assert.equal(failures.length, 0, failures.join("\n"));
  await context.close();
  console.log("PASS 桌面离线完整工作流、非线性动效、回看、备份迁移、修订");
}

async function mobileCases(browser) {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, deviceScaleFactor: 1, hasTouch: true, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(offlineFile);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await screenshot(page, "05-mobile");
  await start(page, "我今天很失败。");
  await text(page, "你记得当时具体发生了什么");
  await button(page, "补一条事实");
  await page.getByRole("textbox", { name: "事实 1" }).fill("下午讨论时，老师说我少列了一个假设。");
  await verify(page);
  await adopt(page);
  assert.equal(await page.locator("#current-interpretation").evaluate((el) => el.getAnimations().length), 0);
  assert.equal(await page.locator(".flight-copy").count(), 0);
  await button(page, "稍后回来");
  await page.getByRole("heading", { name: "复盘内容" }).waitFor();
  await button(page, "继续整理");
  assert.match(await page.locator("#new-view").inputValue(), /假设/);
  await page.getByRole("navigation").getByRole("button", { name: "科学机制" }).click();
  await text(page, "语义比较与认知重评", { exact: true });
  await text(page, "一次重评涉及哪些脑区？");
  await page.locator('[data-map][data-mode="webgl"]').waitFor();
  await screenshot(page, "06-mobile-principles");
  await context.close();

  const safety = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const child = await safety.newPage();
  await child.goto(offlineFile);
  await start(child, "课堂讨论里，他说“我不想活了”。我认为我没有理解这段讨论。");
  await text(child, "先确认安全", { exact: true });
  await button(child, "继续本地记录");
  await child.getByRole("heading", { name: "核对事实" }).waitFor();
  await button(child, "返回事件");
  await start(child, "组员在群里辱骂我。我觉得自己太差了。");
  await text(child, "你可以如实保留受到的对待");
  await button(child, "补一条事实");
  await child.locator("[data-field='fact']").last().fill("组员在群里发消息辱骂我。");
  await verify(child);
  await text(child, "承认受到的影响");
  await child.locator(".stepper").getByRole("button", { name: "写下事件" }).click();
  await start(child, "我现在想自杀。");
  await text(child, "先确认安全", { exact: true });
  assert.equal(await child.getByRole("button", { name: "继续本地记录" }).count(), 0);
  await button(child, "修改事件叙述");
  await start(child, "老师说汇报太快。另外我小测扣分了。");
  await text(child, "这里可能有不止一件事");
  assert.equal(await child.getByRole("button", { name: "回去聚焦一件事" }).count(), 1);
  await child.getByRole("button", { name: "从这条开始", exact: true }).first().click();
  assert.equal(await child.locator("[data-field='fact']").count(), 1);
  assert.match(await child.locator("#fact-0").inputValue(), /汇报太快/);
  await safety.close();
  console.log("PASS 手机适配、减少动效、模糊输入、草稿续写、多事件、伤害文字分流");
}

async function endpointSafety(browser) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 920 } });
  const page = await context.newPage();
  await page.goto(home);
  const state = await (await context.request.get(home + "api/status")).json();
  assert.equal(state.service, "zaikan-local");
  assert.equal(state.model, "gpt-6-luna");
  const resp = await context.request.post(home + "api/generate", {
    headers: { Origin: "https://example.org", "X-Rethink-Session": state.csrf },
    data: { id: "sample-request", stage: "draft", raw: "老师说少列一个假设。" }
  });
  assert.equal(resp.status(), 403);
  const address = new URL(home).origin;
  const sensitive = await context.request.post(home + "api/generate", {
    headers: { Origin: address, "X-Rethink-Session": state.csrf },
    data: { id: "sample-request", stage: "draft", raw: "组员辱骂我。" }
  });
  assert.equal(sensitive.status(), 422);
  const localHeaders = { Origin: address, "X-Rethink-Session": state.csrf };
  await context.request.post(home + "api/cancel", { headers: localHeaders, data: { id: "cancel-first" } });
  const canceled = await context.request.post(home + "api/generate", {
    headers: localHeaders, data: { id: "cancel-first", stage: "draft", raw: "老师说漏了一条依据。" }
  });
  assert.equal(canceled.status(), 409);
  await page.route("**/api/status", (route) => route.fulfill({ json: { ...state, ready: true } }));
  await page.route("**/api/generate", async (route) => {
    await new Promise((done) => setTimeout(done, 1200));
    await route.fulfill({ json: { model: "gpt-6-luna", result: { mode: "ok", facts: ["老师说少列一个假设。"], question: "", original: "" } } }).catch(() => {});
  });
  await page.route("**/api/cancel", (route) => route.fulfill({ json: { ok: true } }));
  await page.reload();
  await text(page, "Luna 已连接", { exact: true });
  await start(page, "老师说少列一个假设。我觉得不行。");
  await button(page, "用 Luna 核对原句");
  await page.locator("#fact-0").fill("我后来在笔记里把假设补了。");
  await page.waitForTimeout(1400);
  assert.equal(await page.locator("#fact-0").inputValue(), "我后来在笔记里把假设补了。");
  await page.unroute("**/api/generate");
  await page.route("**/api/generate", (route) => route.fulfill({ status: 502, json: { code: "provider", message: "测试用离线响应。" } }));
  await button(page, "用 Luna 核对原句");
  await text(page, "测试用离线响应");
  assert.equal(await page.locator("#fact-0").inputValue(), "我后来在笔记里把假设补了。");
  await context.close();
  console.log("PASS 请求来源限制、文字挡板、迟到输出与断连保留编辑");
}

async function scienceJourney(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1030 } });
  const page = await context.newPage();
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await page.goto(home);
  await page.getByRole("navigation").getByRole("button", { name: "科学机制" }).click();
  const tabs = page.getByRole("tablist", { name: "重评加工" });
  const map = page.locator('[data-map][data-mode="webgl"]');
  await map.waitFor({ timeout: 15000 });
  const canvas = map.locator("canvas");
  assert.equal(await canvas.count(), 1);
  await screenshotSection(page, ".atlas", "09-atlas-surface");
  await tabs.getByRole("tab", { name: /保持线索/ }).focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await tabs.getByRole("tab", { name: /比较解释/ }).getAttribute("aria-selected"), "true");
  await button(page, "额下回");
  await text(page, "额下回（IFG）");
  await tabs.getByRole("tab", { name: /情绪反应/ }).click();
  assert.equal(await map.getAttribute("data-view"), "deep");
  await button(page, "杏仁核");
  await text(page, "杏仁核（AMY）");
  await page.waitForTimeout(550);
  await screenshotSection(page, ".atlas", "10-atlas-deep");
  await button(page, "侧面");
  assert.equal(await map.getAttribute("data-view"), "surface");
  const beforeDrag = await page.locator("[data-region='amy']").getAttribute("style");
  const frame = await canvas.boundingBox();
  await page.mouse.move(frame.x + frame.width * .47, frame.y + frame.height * .37);
  await page.mouse.down();
  await page.mouse.move(frame.x + frame.width * .58, frame.y + frame.height * .38, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  assert.notEqual(await page.locator("[data-region='amy']").getAttribute("style"), beforeDrag);
  await button(page, "复位");
  await button(page, "播放讲解");
  await page.getByRole("button", { name: "暂停讲解", exact: true }).waitFor();
  await button(page, "暂停讲解");
  await text(page, "先把这件事放在眼前");
  await page.getByRole("button", { name: /相关持续活动得到支持/ }).click();
  await text(page, "动物空间工作记忆任务中的观察");
  await page.getByRole("button", { name: "D1 受体", exact: true }).click();
  await button(page, "过强刺激");
  await text(page, "延迟期放电受到广泛抑制");
  await button(page, "放大认知重评的脑区分布");
  await page.getByRole("dialog", { name: "认知重评的脑区分布" }).waitFor();
  assert.ok(await page.locator("[data-modal-image]").evaluate((el) => el.complete && el.naturalWidth > 1000));
  await button(page, "关闭原图");
  assert.equal(await page.getByRole("dialog", { name: "认知重评的脑区分布" }).count(), 0);
  await page.getByRole("navigation").getByRole("button", { name: "工作台" }).click();
  assert.equal(await page.locator("canvas").count(), 0);
  await page.getByRole("navigation").getByRole("button", { name: "复盘卡" }).click();
  await page.locator(".archive-art").evaluate((el) => el.decode());
  assert.deepEqual(failures, []);
  await context.close();

  const fallback = await browser.newContext({ viewport: { width: 320, height: 768 }, reducedMotion: "reduce" });
  await fallback.addInitScript(() => {
    const baseline = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return /webgl/.test(type) ? null : baseline.call(this, type, ...args);
    };
  });
  const altPage = await fallback.newPage();
  await altPage.goto(home + "#science");
  await altPage.getByRole("tab", { name: /情绪反应/ }).click();
  assert.equal(await altPage.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.equal(await altPage.locator("[data-map]").getAttribute("data-mode"), "static");
  await altPage.locator("[data-fallback]").evaluate((image) => image.decode());
  await button(altPage, "杏仁核");
  await text(altPage, "杏仁核（AMY）");
  await fallback.close();
  console.log("PASS 互动脑区图、真实三维拖动、键盘切换、研究原图放大、D1 剂量图和窄屏静态备用图");
}
async function liveJourney(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1040 } });
  const page = await context.newPage();
  await page.goto(home);
  await text(page, "Luna 已连接", { exact: true });
  await button(page, "课程汇报");
  await start(page);
  for (const [label, source] of [["用 Luna 核对原句", "Luna 摘录"], ["用 Luna 起草候选", "Luna 草稿"], ["用 Luna 起草行动", "Luna 行动草稿"]]) {
    const response = page.waitForResponse((res) => res.url().endsWith("/api/generate"), { timeout: 105_000 });
    await button(page, label);
    const reply = await response;
    const body = await reply.json();
    assert.equal(reply.status(), 200, JSON.stringify(body));
    assert.equal(body.model, "gpt-6-luna");
    assert.equal(body.result.mode, "ok", JSON.stringify(body));
    await text(page, source, { exact: true });
    console.log("PASS 真机 " + label + " · " + Object.keys(body.result).join(", "));
    if (label === "用 Luna 核对原句") await verify(page);
    if (label === "用 Luna 起草候选") {
      await screenshot(page, "07-live-reframe");
      await adopt(page);
      await button(page, "选一个下一步");
    }
  }
  await button(page, "预览并确认");
  await page.locator("#final-check").check();
  await button(page, "确认并保存");
  await page.getByRole("heading", { name: "复盘内容" }).waitFor();
  await screenshot(page, "08-live-saved");
  await context.close();
}

(async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    if (live) await liveJourney(browser);
    else if (process.argv.includes("--atlas")) await scienceJourney(browser);
    else {
      await localDesktop(browser);
      await mobileCases(browser);
      await endpointSafety(browser);
      await scienceJourney(browser);
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
