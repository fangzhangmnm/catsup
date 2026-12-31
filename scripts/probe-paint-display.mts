// scripts/probe-paint-display.mts —— 无头看：打开一份带贴图的文件，画面上有没有贴图；刚打开就导出，出去的模型和副本的封面有没有贴图。
// created 2026-12-09 by Claude Fable 5.2（绘制工单第 4 刀）。用法：node scripts/probe-paint-display.mts <输出文件夹>
// 2026-12-30 Claude Code 重写：原来手写列和 image_mapping 的那份文件早就建不出来了，而且图要人看，所以 v0.24.7 开局没有贴图时没有东西红。
//   现在文件照产品的命令建（方块、一张画、一层红的），存成包拖进页面；有没有贴图照颜色数（红的像素占多少），图照样留着给人看。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Download } from "playwright";
import { openShot } from "./shot-kit.mjs";
import { PRODUCT_API_MODULES, productDocumentOptions } from "./gen-commands.mts";
import { APIRegistry } from "../src/systems/api/index.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import type { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { documentBuild, newDocumentFile, packageBytes } from "../src/systems/document-lifecycle/document-file.ts";
import { memorySource, zipFiles } from "../src/catsup-file/index.ts";
import { readModel } from "../src/model-exchange/index.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import { decodePngToBytes } from "../src/paint/kernel/src/backend/png-codec.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { softPaintingGraphics } from "../test/painting-kit.ts";
installDomParserShim();

const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-paint-display.mts <输出文件夹>");
const ROOT = "00000000-0000-4000-8000-000000000001", SCENE = "00000000-0000-4000-8000-000000000002", IMAGE = "00000000-0000-4000-8000-000000000003", NAME = "paint-display-probe";

/** 一个方块，一张画：最上面一层整张是深浅不一的红（不是一片纯色：解码要花一会儿，刚打开的那一下它还在解开）。 */
async function packageOf(): Promise<Uint8Array> {
  const graphics = softPaintingGraphics(), build = documentBuild(productDocumentOptions([EDITOR_SCENE_REGISTRATION], () => graphics));
  const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)) }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document, api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
  ]);
  api.runGesture([{ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 512 } }]);
  const { width: w, height: h } = (d.reader.blob(IMAGE) as Painting).size()!, pixels = new Uint8Array(4 * w * h);
  for (let i = 0, x = 1; i < w * h; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; pixels.set([190 + ((x >> 8) & 63), (x >> 14) & 31, (x >> 20) & 31, 255], 4 * i); }
  api.runGesture([{ name: "paint.add_layer", args: { asset: ROOT, name: "red", pixels, rect: { x: 0, y: 0, w, h } } }]);
  if (paintLayers(d.reader, ROOT, "color")?.length !== 2) throw new Error("the red layer was not made");
  console.log(`画布 ${w} × ${h}`);
  return packageBytes(file.copy(), streamZipCodec);
}
/** 红的像素占几成。画风改深浅、选中的面盖一层淡蓝，还是红的一边多。 */
const redPart = (p: { readonly data: ArrayLike<number> }): number => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i] > p.data[i + 1] + 40 && p.data[i] > p.data[i + 2] + 20) n++; return (4 * n) / p.data.length; };
const percent = (x: number): string => `${(100 * x).toFixed(1)}%`;

const b64 = Buffer.from(await packageOf()).toString("base64");
const { page, check, st, shot, close } = await openShot(out, { viewport: { width: 900, height: 650 } });
/** 把文件拖进页面；开起来了（菜单钮那一行写着它的名字）就回来，不多等。then = 开起来的同一刻在页面里点的菜单项，一级一级。 */
const drop = (then: readonly string[] = []): Promise<void> => page.evaluate(async ([b64, name, then]) => {
  const bin = Uint8Array.from(atob(b64 as string), (c) => c.charCodeAt(0)), dt = new DataTransfer(), frame = () => new Promise((ok) => requestAnimationFrame(ok));
  dt.items.add(new File([bin], `${name}.catsup`));
  window.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }));
  window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  const until = async <T,>(what: string, get: () => T | null | undefined | false): Promise<T> => { for (let i = 0; i < 600; i++) { const x = get(); if (x) return x; await frame(); } throw new Error(`no ${what}`); };
  await until("opened document", () => document.body.innerText.includes(name as string));
  if (then.length) (await until("menu button", () => document.getElementById("btnMenu"))).click();
  for (const label of then as string[]) (await until(label, () => [...document.querySelectorAll<HTMLElement>(".popup-menu .menu-item")].find((e) => e.innerText.includes(label)))).click();
}, [b64, NAME, then] as const);
const fresh = async (): Promise<void> => { await page.reload({ waitUntil: "load" }); await page.waitForSelector("#toolbar .tb-btn.active"); };
const exported = async (label: string): Promise<{ readonly name: string; readonly bytes: Uint8Array }> => {
  const [d] = await Promise.all([page.waitForEvent("download") as Promise<Download>, drop(["导出…", label])]), name = d.suggestedFilename(), at = path.join(out, name);
  await d.saveAs(at);
  return { name, bytes: new Uint8Array(readFileSync(at)) };
};
try {
  await drop();
  await page.waitForTimeout(1500);
  const line = (await st()).line;
  check(!/读不懂|打不开|没打开|不认识/.test(line), `开起来了，提示行：${line}`);
  await shot("paint-1-opened.png");
  const seen = redPart(await decodePngToBytes(new Uint8Array(readFileSync(path.join(out, "paint-1-opened.png")))));
  check(seen > 0.03, `打开之后什么都不点，画面上有贴图：红的 ${percent(seen)}`);

  await fresh();
  const glb = await exported("GLB"), model = await readModel([glb], { codec: streamZipCodec });
  const images = model.scene.images, png = images[0], inModel = png ? redPart(await decodePngToBytes(png.bytes)) : 0;
  check(inModel > 0.9, `刚打开就导出 GLB，里面带着贴图：${images.length} 张，红的 ${percent(inModel)}`);

  await fresh();
  const copy = await exported("一份副本"), jpg = await (await zipFiles(memorySource(copy.bytes), streamZipCodec)).read("thumbnail.jpg");
  const cover = await page.evaluate(async (bytes) => {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: "image/jpeg" })), c = new OffscreenCanvas(bmp.width, bmp.height).getContext("2d")!;
    c.drawImage(bmp, 0, 0);
    return [...c.getImageData(0, 0, bmp.width, bmp.height).data];
  }, [...jpg]);
  check(redPart({ data: cover }) > 0.1, `刚打开就导出一份副本，封面上有贴图：红的 ${percent(redPart({ data: cover }))}`);
} finally { await close(); }
