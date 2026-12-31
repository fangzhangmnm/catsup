// GPT-6（小版本、变体未知）· Codex · 2026-12-29
// Run after node scripts/pack-itch.mjs --fresh. All origins are served locally.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadPlaywright, LAUNCH, ready, repo, saveState } from "./deploy-fixture-kit.mjs";

const browser = await loadPlaywright().chromium.launch(LAUNCH);
try {
  const page = await browser.newPage({ locale: "en-US", viewport: { width: 1100, height: 750 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname === "outer.test") return route.fulfill({ contentType: "text/html",
      body: '<body style="margin:0"><iframe src="https://app.test/index.html" width="100%" height="100%" style="border:none;display:block"></iframe>' });
    return url.hostname === "app.test" ? route.fulfill({ path: join(repo, ".itch-build/site", url.pathname) }) : route.abort();
  });
  await page.goto("https://outer.test");
  const frame = page.frames()[1];
  await ready(frame);
  const click = text => frame.getByText(text, { exact: true }).first().click();
  async function check(text) {
    await frame.waitForFunction(t => document.body.innerText.includes(t), text);
    const visible = await frame.locator("body").innerText();
    assert.doesNotMatch(visible.replaceAll("猫.catsup", ""), /\p{Script=Han}/u);
    console.log("✓", text);
  }
  await check("Freeform");
  await click("Got it");
  for (const [width, height] of [[320, 580], [390, 760], [669, 750], [1100, 750]]) {
    await page.setViewportSize({ width, height });
    await frame.waitForFunction(w => innerWidth === w, width);
    await frame.waitForFunction(() => {
      const rect = s => document.querySelector(s).getBoundingClientRect();
      return rect(".hud-rail-tools").bottom <= rect("#hintKeys").top && rect("#hintKeys").bottom <= rect("#dashboard").top;
    });
  }
  await frame.locator("#btnMenu").click();
  await check("Open…");
  await page.keyboard.press("Escape");
  await page.mouse.click(550, 375);
  await page.keyboard.press("e");
  await page.mouse.move(550, 340);
  await check("Extrude 1 face");
  await page.mouse.click(550, 340);
  await check("Extruded 1 face");
  await frame.locator("#modeSelect").click();
  await click("Paint");
  await click("Brush");
  await page.mouse.click(550, 375);
  await check("Create canvas…");
  await click("Create canvas…");
  await check("Texel density");
  await click("OK");
  await page.mouse.move(550, 375);
  await page.mouse.down();
  await page.mouse.move(595, 395, { steps: 12 });
  await page.mouse.up();
  await check("Drag to paint");
  assert.equal(await saveState(frame), "dirty");
  await page.keyboard.press("Control+s");
  await check("Download");
  const [download] = await Promise.all([page.waitForEvent("download"), click("Download")]);
  await check("Saved a copy");
  // 模型导出（2026-12-30 Claude Code）：v0.24.5–v0.24.7 的英文界面里导出完说的是中文
  await frame.locator("#btnMenu").click();
  await click("Export…");
  const [model] = await Promise.all([page.waitForEvent("download"), click("GLB (web, Blender)")]);
  await check(`Downloaded ${model.suggestedFilename()}`);
  assert.match(download.suggestedFilename(), /\.catsup$/);
  const drop = bytes => frame.evaluate(b => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], "猫.catsup"));
    for (const type of ["dragover", "drop"]) window.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, bytes.toString("base64"));
  await drop(readFileSync(await download.path()));
  await check("Opened 猫.catsup");
  await drop(Buffer.from("bad"));
  await check("This file is not a readable .catsup package.");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
