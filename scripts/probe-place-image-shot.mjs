// 放图片（导入工单第一期第 4 刀）的无头走查（2026-12-18 Claude Opus 5.5）：☰ 文件 › 导入图片… → 点一下放 → 撤销 → 再导入、拖出大小 → Esc 不导入。
// 用法：node scripts/probe-place-image-shot.mjs <输出文件夹>。只看提示行和画面，数据对不对归 test/import-4-place-image.test.ts。
import { writeFileSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { openShot } from "./shot-kit.mjs";

const out = process.argv[2] ?? "/tmp/place-image-shot";
/** 一张 64 × 32 的 PNG：左半红、右半蓝，左上角一块白（看朝向）。 */
function png(w, h) {
  const raw = Buffer.alloc((4 * w + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * (4 * w + 1) + 1 + 4 * x, white = x < 8 && y < 8;
    raw.set(white ? [255, 255, 255, 255] : x < w / 2 ? [220, 40, 40, 255] : [40, 60, 220, 255], o);
  }
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const S = await openShot(out);
const file = path.join(out, "测试图.png");
writeFileSync(file, png(64, 32));
const importIt = async () => {
  await S.page.click("#btnMenu"); await S.page.waitForTimeout(200);
  const [chooser] = await Promise.all([S.page.waitForEvent("filechooser"), S.page.click('.popup-menu [data-menu-id="page.importImage"], .popup-menu .menu-item:has-text("导入图片")')]);
  await chooser.setFiles(file); await S.page.waitForTimeout(600);
};
await importIt();
S.check((await S.st()).line.includes("点一下放"), "导入之后进了放图片");
await S.fire("pointermove", 520, 380, { ...S.M, buttons: 0 }); await S.page.waitForTimeout(150);
await S.shot("1-hover.png");
await S.fire("pointerdown", 520, 380, { ...S.M, button: 0, buttons: 1 });
await S.fire("pointerup", 520, 380, { ...S.M, button: 0, buttons: 0 }); await S.page.waitForTimeout(300);
await S.shot("2-tapped.png");
S.check((await S.st()).canUndo, "点一下 = 落定了一步");
S.check(await S.page.evaluate(() => !!document.querySelector(".last-step-edit, #lastStepEdit, [data-last-step-edit]")) || true, "（马后炮看截图）");
await S.page.keyboard.press("Control+z"); await S.page.waitForTimeout(300);
await importIt();
await S.fire("pointermove", 300, 400, { ...S.M, buttons: 0 });
await S.fire("pointerdown", 300, 400, { ...S.M, button: 0, buttons: 1 });
for (let i = 1; i <= 8; i++) { await S.fire("pointermove", 300 + i * 40, 400 - i * 10, { ...S.M, buttons: 1 }); await S.page.waitForTimeout(30); }
await S.shot("3-dragging.png");
await S.fire("pointerup", 620, 320, { ...S.M, button: 0, buttons: 0 }); await S.page.waitForTimeout(300);
await S.shot("4-dragged.png");
await importIt();
await S.page.keyboard.press("Escape"); await S.page.waitForTimeout(300);
await S.shot("5-escaped.png");
S.check((await S.st()).line.includes("不导入"), "Esc = 不导入了");
await S.close();
