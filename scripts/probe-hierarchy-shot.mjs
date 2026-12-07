// scripts/probe-hierarchy-shot.mjs —— 无头看新页面的层级窗口：开窗、点一行选中、眼睛、改名、建出两层之后拖一行换父亲、撤销。
// created 2026-12-06 by Claude Fable 5.2。用法：node scripts/probe-hierarchy-shot.mjs <输出文件夹>
// edited 2026-12-07 by Claude Opus 5.5：树形列表搬进界面零件库之后类名换成 wbe-tree-*（行只画看得见的，按 data-index 排）；
//   开局只有根一行（根自己带着方块，人站在根这一层），先 Ctrl+A、Ctrl+G 做出第一个部件再往下走。
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-hierarchy-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const rows = () => page.evaluate(() => [...document.querySelectorAll('.float-win[data-win="hierarchy"] .wbe-tree-row')].sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index)).map((r) => ({ key: r.dataset.key, depth: Math.round((parseFloat(r.style.paddingLeft) - 4) / 14), name: r.querySelector(".wbe-tree-name")?.textContent ?? "", cls: r.className.replace("wbe-tree-row", "").trim(), count: r.querySelector(".wbe-tree-count")?.textContent ?? "" })));
const row = (key, sel = ".wbe-tree-name") => `.wbe-tree-row[data-key="${key}"] ${sel}`;
const show = async (what) => { const rs = await rows(); console.log(`  ${what}：`); for (const r of rs) console.log(`    ${"  ".repeat(r.depth)}${r.name} ${r.count} [${r.cls}]`); return rs; };
try {
  await page.click(".gizmo-hier");
  await page.waitForTimeout(200);
  let rs = await show("开窗");
  check(rs.length === 1 && rs[0].depth === 0 && rs[0].cls.includes("is-here"), `开局只有根一行、人在根这一层：${rs.length} 行`);
  await shot("hier-1-open.png");
  // 根这一层全选、做成组件 = 第一个部件
  const cv = await page.locator("#view, canvas").first().boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+g");
  await page.waitForTimeout(300);
  rs = await show("全选做成组件");
  check(rs.length === 2 && rs[1].depth === 1, `根底下多了一行：${(await st()).line}`);
  // 双击第二行 = 进去；单击里面那一行不选、不跳层（user 12-07）；双击根 = 出到最外面
  await page.dblclick(row(rs[1].key));
  await page.waitForTimeout(200);
  rs = await show("双击了第二行");
  check(rs[1].cls.includes("is-here"), `进到了它里面：${(await st()).line}`);
  await page.click(row(rs[1].key));
  await page.waitForTimeout(200);
  rs = await show("在里面时点了第二行");
  check(rs[1].cls.includes("is-here") && !rs[1].cls.includes("is-selected"), `没选、没跳层：${(await st()).line}`);
  await page.dblclick(row(rs[0].key));
  await page.waitForTimeout(200);
  rs = await show("双击了根");
  check(rs[0].cls.includes("is-here"), `到了最外面：${(await st()).line}`);
  // 点第二行 = 选中
  await page.click(row(rs[1].key));
  await page.waitForTimeout(200);
  rs = await show("点了第二行");
  check(rs[1].cls.includes("is-selected"), `第二行选着：${(await st()).line}`);
  // 眼睛
  await page.click(row(rs[1].key, '[data-cell="eye"]'));
  await page.waitForTimeout(200);
  rs = await show("点了眼睛");
  check(rs[1].cls.includes("is-hidden"), `藏起来了：${(await st()).line}`);
  await shot("hier-2-hidden.png");
  await page.click(row(rs[1].key, '[data-cell="eye"]'));
  await page.waitForTimeout(200);
  rs = await rows();
  check(!rs[1].cls.includes("is-hidden"), `又显示了：${(await st()).line}`);
  // 改名：先选中，再点笔
  await page.click(row(rs[1].key));
  await page.waitForTimeout(150);
  await page.click(row(rs[1].key, '[data-act="rename"]'));
  await page.keyboard.type("方块");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  rs = await show("改名");
  check(rs[1].name === "方块", `改了名：${(await st()).line}`);
  // 画布上：Shift+D 复制一份（点一下落定），再把其中一份做成组件（Ctrl+G），得到两层
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Shift+d");
  await page.mouse.move(cv.x + cv.width / 2 + 150, cv.y + cv.height / 2 + 40, { steps: 5 });
  await page.mouse.down(); await page.mouse.up();
  await page.waitForTimeout(300);
  rs = await show("复制了一份");
  check(rs.some((r) => r.count === "×2"), "同一个定义的两份合成一行 ×2");
  await shot("hier-3-copies.png");
  // 新出来的那一份会一路展开到它那里（follow），所以复制完那一组已经摊开着；没摊开才点「×2」
  if (rs.filter((r) => r.cls.includes("in-band")).length !== 3) { await page.click(".wbe-tree-count"); await page.waitForTimeout(200); }
  rs = await show("摊开");
  check(rs.filter((r) => r.cls.includes("in-band")).length === 3, "摊开 = 合起来的一行加两份，圈成一组");
  const copies = rs.filter((r) => r.key.startsWith("p:") && r.depth === 1);
  // 选第二份、做成组件（Ctrl+G）
  await page.click(row(copies[1].key));
  await page.waitForTimeout(150);
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+g");
  await page.waitForTimeout(300);
  rs = await show("第二份做成了组件");
  await shot("hier-4-parent.png");
  const parent = rs.find((r) => r.depth === 1 && r.name !== "方块"), cube = rs.find((r) => r.depth === 1 && r.name === "方块");
  check(!!parent && !!cube, "根底下：一个新的父亲、一个方块");
  // 把根底下的方块拖进新的父亲（落在那一行中间 = 放进去）
  const a = await page.locator(row(cube.key)).boundingBox(), b = await page.locator(row(parent.key)).boundingBox();
  await page.mouse.move(a.x + 20, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 26, a.y + a.height / 2 + 3, { steps: 3 });
  await page.mouse.move(b.x + 20, b.y + b.height / 2, { steps: 6 });
  await page.waitForTimeout(100);
  await shot("hier-5-dragging.png");
  await page.mouse.up();
  await page.waitForTimeout(300);
  rs = await show("拖进去之后");
  console.log("  提示行：", (await st()).line);
  check(rs.filter((r) => r.depth === 1).length === 1 && rs.some((r) => r.depth === 2), "根底下只剩那个父亲，方块到了它下面");
  await shot("hier-6-dropped.png");
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  rs = await show("撤销之后");
  check(rs.filter((r) => r.depth === 1).length === 2, "撤销：方块回到根底下");
} finally { await close(); }
