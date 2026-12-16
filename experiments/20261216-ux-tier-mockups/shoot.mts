// experiments/20261216-ux-tier-mockups/shoot.mts —— 接口工单第 12 刀的模拟图：把手、点线面三档画法，单色的屏开几种颜色。一次性。
// created 2026-12-16 by Claude Opus 5.5。要配同一个文件夹的 engine.patch（给渲染引擎加的假路，不进产品）。
// 用法：node experiments/20261216-ux-tier-mockups/shoot.mts <输出文件夹> <job.json>
//   job = { model, shots: [{ look, name, mock, cam, rows }] }；look = 画风下拉里的名字；rows = { face, edge, point } 选着哪几行；DUMP=1 = 只打印面、边、点的位置。
import { readFileSync } from "node:fs";
import path from "node:path";
import { openShot } from "../../scripts/shot-kit.mjs";
const out = process.argv[2]!, job = JSON.parse(readFileSync(process.argv[3]!, "utf8"));
const { page, check, st, close } = await openShot(out, { viewport: { width: job.w ?? 1000, height: job.h ?? 700 }, deviceScaleFactor: 2 });
const WIN = '.float-win[data-win="viewSettings"]';
const pick = async (label: string): Promise<void> => {
  await page.click(`${WIN} [data-field="look"] button`); await page.waitForTimeout(200);
  const item = page.locator(".wbe-tree-select-leaf", { has: page.getByText(label, { exact: true }) }), tabs = page.locator(".wbe-tree-select--tabs .wbe-tab"), pages = Math.max(1, await tabs.count());
  for (let t = 0; t < pages && (await item.count()) === 0; t++) {
    if (pages > 1) { await tabs.nth(t).click(); await page.waitForTimeout(120); }
    for (let i = 0; (await item.count()) === 0 && i < 20; i++) { const c = page.locator('.wbe-tree-select-category[aria-expanded="false"]'); if (!(await c.count())) break; await c.first().click(); await page.waitForTimeout(120); }
  }
  check((await item.count()) > 0, `画风「${label}」找到了`);
  await item.first().click(); await page.waitForTimeout(500);
  if (await page.locator(".popup-menu").filter({ visible: true }).count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(200); }
};
try {
  await page.evaluate(async (b64: string) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer(); dt.items.add(new File([bin], "mock.catsup"));
    for (const t of ["dragover", "drop"]) window.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, readFileSync(job.model).toString("base64"));
  await page.waitForTimeout(1500); console.log((await st()).line);
  if (process.env.DUMP) {
    console.log(await page.evaluate(() => { const k = (globalThis as any).__kit, r = k.doc.reader, P = r.table(k.root, "point"), p = P.column("position"), E = r.table(k.root, "edge"), ep = E.column("point"), C = r.table(k.root, "corner"), cp = C.column("point"), cn = C.column("next"), F = r.table(k.root, "face"), fc = F.column("corner");
      const pt = (i: number) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]].map((x) => +x.toFixed(3)), o: any = { points: [], edges: [], faces: [] };
      for (let i = 0; i < P.end; i++) o.points.push(pt(i)); for (let i = 0; i < E.end; i++) o.edges.push([ep[2 * i], ep[2 * i + 1]]);
      for (let f = 0; f < F.end; f++) { const l = []; let c = fc[f]; do { l.push(cp[c]); c = cn[c]; } while (c !== fc[f] && l.length < 50); o.faces.push(l); } return JSON.stringify(o); }));
  } else {
    await page.locator('#toolbar .tb-btn', { hasText: '变换' }).first().click(); await page.waitForTimeout(300);
    let look = "";
    for (const s of job.shots) {
      if (s.look !== look) { await page.evaluate(() => { (globalThis as any).__mock = undefined; }); await page.click(".gizmo-menu"); await page.waitForTimeout(250); await pick(s.look); await page.click(".gizmo-menu"); await page.waitForTimeout(250); look = s.look; }
      await page.evaluate(([m, c, r]: any) => { const g = globalThis as any; g.__mock = m; g.__kit.cam(c); g.__kit.select(r); }, [s.mock ?? null, s.cam, s.rows]);
      // 键里带着模拟图的档：视图的值没变时画风的函数不重建，换一下相机逼它重来
      await page.mouse.move(5, 400); await page.waitForTimeout(400);
      await page.evaluate(() => (globalThis as any).__kit.redraw()); await page.waitForTimeout(900);
      const hide = await page.addStyleTag({ content: "body *:not(:has(#board)):not(#board) { visibility: hidden !important; } #board { visibility: visible !important; }" });
      await page.screenshot({ path: path.join(out, `${s.name}.png`) }); await hide.evaluate((e: any) => e.remove()); console.log("shot", s.name);
    }
  }
} finally { await close(); }
