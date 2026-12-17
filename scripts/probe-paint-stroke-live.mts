// scripts/probe-paint-stroke-live.mts —— 无头在真页面里用画笔画一笔：一笔当中、抬手之后、Esc 之后、撤销之后各拍一张（绘制返工工单第 3 刀）。
// created 2026-12-16 by Claude Opus 5.5。用法：node scripts/probe-paint-stroke-live.mts <输出文件夹>
//   文件在 node 里照产品的命令建（一个 1 米的方块，背景白，后面再加一个还没有位置的方块：画过去要当场铺），拖进页面，进绘制模式，鼠标拖。
//   node 里的测试走的是软件的显卡接口；这里看的是浏览器里画画内核和渲染引擎共用一块显卡画面的那条路。脚本核三件：一笔当中画面就变了、Esc 和撤销之后回到画之前、页面没报错。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import path from "node:path";
import { openShot } from "./shot-kit.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import { STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "./gen-commands.mts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { documentBuild, newDocumentFile, packageBytes } from "../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import { softPaintingGraphics } from "../test/painting-kit.ts";
installDomParserShim();


const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-stroke-live.mts <输出文件夹>");
const ROOT = "00000000-0000-4000-8000-000000000001" as Guid, SCENE = "00000000-0000-4000-8000-000000000002" as Guid, IMAGE = "00000000-0000-4000-8000-000000000003" as Guid;
const GRAPHICS = softPaintingGraphics();

async function packageOf(): Promise<Uint8Array> {
  const build = documentBuild({ ...productDocumentOptions([EDITOR_SCENE_REGISTRATION], () => GRAPHICS), unstamped: STANDARD_UNSTAMPED });
  const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)) }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
  const api = new APIRegistry(d, PRODUCT_API_MODULES);
  const box = (o: [number, number, number], s: number) => ({ name: "mesh.add_primitive" as const, args: { asset: ROOT, kind: "box" as const, frame: { o, x: [1, 0, 0] as [number, number, number], y: [0, 1, 0] as [number, number, number], z: [0, 0, 1] as [number, number, number] }, size: [s, s, s] as [number, number, number] } });
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    box([0, 0, 0], 1),
  ], { label: "scene" });
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 64 } }], { label: "canvas" });
  api.runGesture([box([1.1, 0, 0], 1)], { label: "more" });
  return packageBytes(file.copy(), streamZipCodec);
}

const bytes = await packageOf(), W = 1000, H = 700;
const { page, check, st, close } = await openShot(out, { viewport: { width: W, height: H } });
/** 整页拍一张。 */
const shot = async (name: string): Promise<Buffer> => { await page.waitForTimeout(250); const b = await page.screenshot({ path: path.join(out, name) }); console.log(name, JSON.stringify((await st()).line)); return b; };
/** 两张图差得明显的像素有几个（只比模型那一块；每通道差过 24）。 */
const differ = (a: Buffer, b: Buffer): Promise<number> => page.evaluate(async ([x, y]: string[]) => {
  const load = async (s: string): Promise<Uint8ClampedArray> => { const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()), c = new OffscreenCanvas(im.width, im.height).getContext("2d")!; c.drawImage(im, 0, 0); return c.getImageData(200, 140, 640, 480).data; };
  const p = await load(x), q = await load(y); let n = 0;
  for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 24) n++;
  return n;
}, [a.toString("base64"), b.toString("base64")]);
const away = async (): Promise<void> => { await page.mouse.move(W * 0.5, H * 0.9); };
const draw = async (y0: number, up: boolean): Promise<void> => {
  await page.mouse.move(330, y0); await page.mouse.down();
  for (let i = 1; i <= 40; i++) { await page.mouse.move(330 + i * 8, y0 + 25 * Math.sin(i / 5)); if (i % 4 === 0) await page.waitForTimeout(16); }
  if (up) await page.mouse.up();
};
try {
  await page.evaluate(async (b64: string) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer();
    dt.items.add(new File([bin], "stroke.catsup"));
    window.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, Buffer.from(bytes).toString("base64"));
  await page.waitForTimeout(1500);
  await page.click(".gizmo-fit"); await page.waitForTimeout(150); await page.click(".gizmo-fit"); await page.waitForTimeout(500);
  await page.getByText("自由建模", { exact: false }).first().click(); await page.waitForTimeout(300);
  await page.getByText("绘制", { exact: true }).last().click(); await page.waitForTimeout(500);
  await away();
  // 数这一页开过几张 R16F 的图：圆笔的笔迹缓冲在显卡上才有（绘制返工工单第 4 刀，2026-12-16 Claude Opus 5.5）
  await page.evaluate(() => { const P = WebGL2RenderingContext.prototype, orig = P.texStorage2D, w = window as unknown as { __r16f: number }; w.__r16f = 0; P.texStorage2D = function (...a: Parameters<typeof orig>): void { if (a[2] === 0x822d) w.__r16f++; orig.apply(this, a); }; });
  const before = await shot("0-before.png");
  await draw(330, false); const during = await shot("1-during.png");
  check((await differ(before, during)) > 300, `一笔当中就看得见（差 ${await differ(before, during)} 个像素）`);
  check((await page.evaluate(() => (window as unknown as { __r16f: number }).__r16f)) > 0, "笔迹缓冲在显卡上（开过 R16F 的图）");
  await page.mouse.up(); await away(); const after = await shot("2-after.png");
  check((await differ(before, after)) > 300, `抬手之后留着（差 ${await differ(before, after)}）`);
  check((await differ(during, after)) < 300, `抬手前后差不多（差 ${await differ(during, after)}：收笔渐细、光标那一圈）`);
  check((await st()).canUndo, "撤销钮能按");
  await draw(420, false); await page.keyboard.press("Escape"); await page.mouse.up(); await away(); const esc = await shot("3-escape.png");
  check((await differ(after, esc)) < 20, `Esc 之后和画之前一样（差 ${await differ(after, esc)}）`);
  await page.keyboard.press("Control+z"); const undone = await shot("4-undo.png");
  check((await differ(before, undone)) < 20, `撤一步 = 画之前（差 ${await differ(before, undone)}）`);
  await page.keyboard.press("Control+Shift+z"); check((await differ(after, await shot("5-redo.png"))) < 20, "重做 = 画之后");
} finally { await close(); }
