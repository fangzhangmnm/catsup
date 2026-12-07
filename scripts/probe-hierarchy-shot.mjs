// scripts/probe-hierarchy-shot.mjs —— 无头看新页面的层级窗口：开窗、点一行选中、眼睛、改名、建出两层之后拖一行换父亲、撤销。
// created 2026-12-06 by Claude Fable 5.2。用法：node scripts/probe-hierarchy-shot.mjs <输出文件夹>
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-hierarchy-shot.mjs <输出文件夹>");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 1000, height: 700 } });
const rows = () => page.evaluate(() => [...document.querySelectorAll('.float-win[data-win="hierarchy"] .tree-row')].map((r) => ({ key: r.dataset.key, depth: Math.round((parseFloat(r.style.paddingLeft) - 4) / 14), name: r.querySelector(".tree-name")?.textContent ?? "", cls: r.className.replace("tree-row", "").trim(), count: r.querySelector(".tree-count")?.textContent ?? "" })));
const show = async (what) => { const rs = await rows(); console.log(`  ${what}：`); for (const r of rs) console.log(`    ${"  ".repeat(r.depth)}${r.name} ${r.count} [${r.cls}]`); return rs; };
try {
  await page.click(".gizmo-hier");
  await page.waitForTimeout(200);
  let rs = await show("开窗");
  check(rs.length >= 2 && rs[0].depth === 0 && rs[1].depth === 1, `有根和它下面的一行：${rs.length} 行`);
  await shot("hier-1-open.png");
  // 单击不跳层（user 12-07）：开场人在第二行那个物体里面，单击它不选、不跳；双击根 = 出到最外面
  await page.click(`.tree-row[data-key="${rs[1].key}"] .tree-name`);
  await page.waitForTimeout(200);
  rs = await show("在里面时点了第二行");
  check(rs[1].cls.includes("is-here") && !rs[1].cls.includes("is-selected"), `没选、没跳层：${(await st()).line}`);
  await page.dblclick(`.tree-row[data-key="${rs[0].key}"] .tree-name`);
  await page.waitForTimeout(200);
  rs = await show("双击了根");
  check(rs[0].cls.includes("is-here"), `到了最外面：${(await st()).line}`);
  // 点第二行 = 选中
  await page.click(`.tree-row[data-key="${rs[1].key}"] .tree-name`);
  await page.waitForTimeout(200);
  rs = await show("点了第二行");
  check(rs[1].cls.includes("is-selected"), `第二行选着：${(await st()).line}`);
  // 眼睛
  await page.click(`.tree-row[data-key="${rs[1].key}"] .tree-eye[data-act="cell"]`);
  await page.waitForTimeout(200);
  rs = await show("点了眼睛");
  check(rs[1].cls.includes("is-hidden"), `藏起来了：${(await st()).line}`);
  await shot("hier-2-hidden.png");
  await page.click(`.tree-row[data-key="${rs[1].key}"] .tree-eye[data-act="cell"]`);
  await page.waitForTimeout(200);
  rs = await rows();
  check(!rs[1].cls.includes("is-hidden"), `又显示了：${(await st()).line}`);
  // 改名：先选中，再点笔
  await page.click(`.tree-row[data-key="${rs[1].key}"] .tree-name`);
  await page.waitForTimeout(150);
  await page.click(`.tree-row[data-key="${rs[1].key}"] [data-act="rename"]`);
  await page.keyboard.type("方块");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  rs = await show("改名");
  check(rs[1].name === "方块", `改了名：${(await st()).line}`);
  // 画布上：Shift+D 复制一份（点一下落定），再把其中一份做成组件（Ctrl+G），得到两层
  const cv = await page.locator("#view, canvas").first().boundingBox();
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Shift+d");
  await page.mouse.move(cv.x + cv.width / 2 + 150, cv.y + cv.height / 2 + 40, { steps: 5 });
  await page.mouse.down(); await page.mouse.up();
  await page.waitForTimeout(300);
  rs = await show("复制了一份");
  check(rs.some((r) => r.count === "×2"), "同一个定义的两份合成一行 ×2");
  await shot("hier-3-copies.png");
  await page.click(".tree-count");
  await page.waitForTimeout(200);
  rs = await show("摊开");
  check(rs.filter((r) => r.cls.includes("in-band")).length === 3, "摊开 = 合起来的一行加两份，圈成一组");
  const copies = rs.filter((r) => r.key.startsWith("p:") && r.depth === 1);
  // 选第二份、做成组件（Ctrl+G）
  await page.click(`.tree-row[data-key="${copies[1].key}"] .tree-name`);
  await page.waitForTimeout(150);
  await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await page.keyboard.press("Control+g");
  await page.waitForTimeout(300);
  rs = await show("第二份做成了组件");
  await shot("hier-4-parent.png");
  const parent = rs.find((r) => r.depth === 1 && r.name !== "方块"), cube = rs.find((r) => r.depth === 1 && r.name === "方块");
  check(!!parent && !!cube, "根底下：一个新的父亲、一个方块");
  // 把根底下的方块拖进新的父亲（落在那一行中间 = 放进去）
  const a = await page.locator(`.tree-row[data-key="${cube.key}"] .tree-name`).boundingBox(), b = await page.locator(`.tree-row[data-key="${parent.key}"] .tree-name`).boundingBox();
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
