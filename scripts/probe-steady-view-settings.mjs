// scripts/probe-steady-view-settings.mjs —— 无头查视图设置窗「点了一下之后别的钮不跟着挪」（家族根 CLAUDE.md「快毕业的界面位置要稳」）：
//   每一节都展开，各节的选择器把每一页的每一项挨个点一遍，每点一下核：每一行的高低没变、开着的弹层没挪、弹层里的行没跳。
// created 2026-12-16 by Claude Opus 5.5。用法：node scripts/probe-steady-view-settings.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-steady-view-settings.mjs <输出文件夹>");
const { page, check, close, errors } = await openShot(out, { viewport: { width: 1100, height: 1500 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="viewSettings"]', POP = ".wbe-tree-select.popup-menu", wait = (ms) => page.waitForTimeout(ms);
const winShot = (name) => page.locator(WIN).screenshot({ path: path.join(out, name) });
/** 窗里每一节、每一行的上边（「没照着画的」在最底下，不算）。 */
const rows = () => page.evaluate((w) => [...document.querySelectorAll(`${w} [data-section]:not([data-section="gaps"]), ${w} [data-section]:not([data-section="gaps"]) .inspector-row`)]
  .map((e, i) => `${e.dataset.section ?? "行"}#${i}:${Math.round(e.getBoundingClientRect().top)}`), WIN);
const diff = (a, b) => a.length !== b.length ? `行数 ${a.length} → ${b.length}` : a.map((x, i) => x === b[i] ? null : `${x} → ${b[i]}`).filter(Boolean).slice(0, 4).join("，");
const pop = () => page.evaluate((s) => { const p = document.querySelector(s); if (!p) return "没开"; const r = p.getBoundingClientRect(); return [Math.round(r.top), ...[...p.querySelectorAll(".wbe-tree-select-row")].map((x) => Math.round(x.getBoundingClientRect().top))].join(","); }, POP);
try {
  await page.click(".gizmo-menu"); await wait(300);
  for (const id of ["environment", "render", "display-transform", "screen", "save"]) { await page.click(`${WIN} [data-section="${id}"] .view-fold`); await wait(120); }
  for (const id of ["render-line", "screen-save-pixel", "screen-color", "screen-shell", "screen-effects"]) { await page.click(`${WIN} [data-section="${id}"] .view-fold`); await wait(120); }
  await winShot("1-all-open.png");
  console.log(`${(await rows()).length} 行`);
  for (const id of ["look", "environment", "render", "screen", "theme"]) {
    if (id === "theme") { await page.click(`${WIN} [role="tab"]:has-text("编辑视图")`); await wait(200); await winShot("2-edit-view.png"); }   // 主题色在编辑视图页（2026-12-16）
    await page.click(`${WIN} [data-section="${id}"] .view-settings-picker`); await wait(200);
    const tabs = page.locator(`${POP} .wbe-tab`), pages = Math.max(1, await tabs.count()); let picked = 0; const bad = [], base = await rows();   // 开弹层的那一下可能把窗滚了一段，所以每一节重新量
    for (let t = 0; t < pages; t++) {
      if (await tabs.count()) { await tabs.nth(t).click(); await wait(80); }
      for (let i = 0; i < 20 && await page.locator(`${POP} .wbe-tree-select-category[aria-expanded="false"]`).count(); i++) { await page.locator(`${POP} .wbe-tree-select-category[aria-expanded="false"]`).first().click(); await wait(60); }
      const items = page.locator(`${POP} .wbe-tree-select-leaf:not([disabled])`), names = await items.locator(".menu-item-label").allTextContents();
      for (const [i, name] of names.entries()) {
        if (name.startsWith("都跟") || name.startsWith("去掉")) continue;
        const p0 = await pop(); await page.evaluate(([s, k]) => [...document.querySelectorAll(`${s} .wbe-tree-select-leaf:not([disabled])`)].filter((x) => !/^(都跟|去掉)/.test(x.querySelector(".menu-item-label").textContent))[k].click(), [POP, names.slice(0, i).filter((n) => !/^(都跟|去掉)/.test(n)).length]);
        await wait(110); picked++;
        const d = diff(base, await rows()), p1 = await pop();
        if (d) bad.push(`${name}：${d}`); if (p0 !== p1) bad.push(`${name}：弹层 ${p0.slice(0, 60)} → ${p1.slice(0, 60)}`);
        if (id === "screen" && picked === 12) await winShot("2-some-screen.png");
      }
    }
    check(bad.length === 0, `${id}：点了 ${picked} 项，都没挪${bad.length ? `——不对的 ${bad.length} 处：\n      ${bad.slice(0, 6).join("\n      ")}` : ""}`);
    await page.keyboard.press("Escape"); await wait(150);
  }
  await winShot("3-end.png");
  check(errors.length === 0, `没有报错：${errors.join(" | ")}`);
} finally { await close(); }
