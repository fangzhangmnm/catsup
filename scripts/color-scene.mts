// scripts/color-scene.mts —— 看画风用的「颜色小场景」：草地、土路、池塘、树、石头、小屋、篱笆、花，每样一整块平的颜色，没有手绘的阴影。
// created 2026-12-16 by Claude Opus 5.5（屏幕和画风工单第 83 件第三轮；user：「真正的不公平在哪里了，小红帽和熊有手绘阴影……加一个渲染实验室里面的颜色小场景」）。
// 尺寸、颜色、摆放照 Shader 实验室 assets/generators/shapes.js 的 makeScene（那边 Y 朝上，这里换成 Z 朝上：(x, y, z) → (x, −z, y)），两处不一样：
//   ① 明暗交给修改器「按角度平滑」30°，没有手标的棱：盒子、屋顶、圆柱的上下沿都大于 30°，自动就是棱。树干、松树加到 24 边（原来 8、9 边，一折 40 多度会被判成棱）；石头照旧 6 边，棱面是要的。
//   ② 三维的材质还没有颜色，所以一种颜色 = 一张 64×64 的图上 8×8 的一格，每张面的角落在那一格里。
// 用法：node scripts/color-scene.mts <输出的 .catsup>；拍图 = MODEL=<它> node scripts/probe-screen-preview.mts …
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "./gen-commands.mts";
import { APIRegistry } from "../src/systems/api/registry.ts";   // 产品的注册单照脚本的公共口拿（2026-12-11：以前自己抄一份、直接 import 自由建模，撞自由建模这个模块的边那条守卫，还少了 UV 那张）
import { Painting } from "../src/paint-blob/painting.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../src/paint/kernel/src/backend/ora.ts";
import { documentBuild, newDocumentFile, packageBytes } from "../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
installDomParserShim();

import { writeFileSync } from "node:fs";

const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/color-scene.mts <输出的 .catsup>");
const ROOT = "00000000-0000-4000-8000-000000000001", SCENE = "00000000-0000-4000-8000-000000000002", IMAGE = "00000000-0000-4000-8000-000000000003";
const S = 64, CELL = 8, OPTS = { wroteWith: "catsup color scene", warn: (m: string) => console.warn(m) };

type V3 = [number, number, number];
interface Piece { readonly color: string; readonly kind: "box" | "cylinder" | "cone" | "sphere"; readonly frame: { o: V3; x: V3; y: V3; z: V3 }; readonly size: V3; readonly segments?: number }
const pieces: Piece[] = [];
const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1];
const at = (x: number, y: number, z: number): V3 => [x, -z, y];   // 实验室的坐标 → 三维的
/** 盒子：中心、半边长（实验室的写法）；turn = 绕竖轴转多少弧度。 */
const box = (color: string, c: V3, h: V3, turn = 0): void => { const a = Math.cos(turn), b = Math.sin(turn), o = at(...c); o[2] -= h[1]; pieces.push({ color, kind: "box", frame: { o, x: [a, b, 0], y: [-b, a, 0], z: Z }, size: [2 * h[0], 2 * h[2], 2 * h[1]] }); };
const cyl = (color: string, c: V3, r: number, half: number, segments: number): void => { const o = at(...c); o[2] -= half; pieces.push({ color, kind: "cylinder", frame: { o, x: X, y: Y, z: Z }, size: [r, r, 2 * half], segments }); };
const cone = (color: string, c: V3, r: number, h: number, segments: number): void => { pieces.push({ color, kind: "cone", frame: { o: at(...c), x: X, y: Y, z: Z }, size: [r, r, h], segments }); };
/** 椭球：三个半径写进坐标架的三根轴（基本体的球只有一个半径）。 */
const ball = (color: string, c: V3, r: V3, segments: number): void => { pieces.push({ color, kind: "sphere", frame: { o: at(...c), x: [r[0], 0, 0], y: [0, r[2], 0], z: [0, 0, r[1]] }, size: [1, 1, 1], segments }); };

let seed = 3; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
box("#7fb35a", [0, -0.08, 0], [3, 0.08, 2.4]);
for (let k = 0; k < 8; k++) box("#b08a5a", [-2.6 + k * 0.7, k % 2 ? 0.003 : 0.0, -0.3 + Math.sin(k) * 0.3], [0.4, 0.012, 0.22], -Math.atan(Math.cos(k) * 0.4));
cyl("#4e8fc2", [1.6, 0.002, 1.2], 0.7, 0.006, 28);
for (let k = 0; k < 9; k++) {
  const x = -2.6 + rnd() * 5.2, z = -2.1 + rnd() * 1.4 + (k % 2) * 3.0, h = 0.6 + rnd() * 0.6;
  cyl("#7a5634", [x, h * 0.25 - 0.01, z], 0.055, h * 0.25, 24);
  if (k % 3) { const c = k % 2 ? "#2f7a45" : "#3d8a3a"; cone(c, [x, h * 0.4, z], 0.32, h * 0.9, 24); cone(c, [x, h * 0.75, z], 0.24, h * 0.6, 24); }
  else ball("#5aa043", [x, h * 0.75, z], [0.36, 0.36, 0.36], 24);
}
for (let k = 0; k < 6; k++) { const c: V3 = [-2 + rnd() * 4, 0.05, -1.5 + rnd() * 3]; ball("#8e9196", c, [0.12 + rnd() * 0.15, 0.08 + rnd() * 0.08, 0.12 + rnd() * 0.12], 6); }
box("#e9d7b5", [-1.5, 0.295, 0.9], [0.4, 0.305, 0.32]);
// 屋顶 = 三条边的圆柱躺着放：第一条棱朝上（坐标架的 x = 世界的上），正三角形压成底宽 0.96、高 0.38
pieces.push({ color: "#c0503e", kind: "cylinder", frame: { o: at(-1.5, 0.57 + 0.38 / 3, 1.3), x: [0, 0, 0.38 / 1.5], y: [0.96 / Math.sqrt(3), 0, 0], z: Y }, size: [1, 1, 0.8], segments: 3 });
box("#6b4a33", [-1.5, 0.175, 1.225], [0.08, 0.19, 0.012]);
for (let k = 0; k < 10; k++) box("#d8c7a4", [0.2 + k * 0.25, 0.11, -0.9], [0.02, 0.13, 0.02]);
box("#d8c7a4", [1.325, 0.17, -0.9], [1.15, 0.015, 0.01]);
for (let k = 0; k < 14; k++) ball(["#f2c14e", "#e86a8a", "#ffffff"][k % 3]!, [-0.6 + rnd() * 1.2, 0.05, 1.3 + rnd() * 0.7], [0.035, 0.035, 0.035], 6);

const colors = [...new Set(pieces.map((p) => p.color))];
const cellOf = (color: string): V3 => { const i = colors.indexOf(color); return [(i % (S / CELL)) * CELL + CELL / 2, Math.floor(i / (S / CELL)) * CELL + CELL / 2, 0]; };
function pixels(): Uint8ClampedArray {
  const p = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = colors[Math.floor(y / CELL) * (S / CELL) + Math.floor(x / CELL)] ?? "#ffffff", i = 4 * (y * S + x);
    for (let k = 0; k < 3; k++) p[i + k] = parseInt(c.slice(1 + 2 * k, 3 + 2 * k), 16);
    p[i + 3] = 255;
  }
  return p;
}
const enc: Blob | Uint8Array = await encodeDocToOra(paintingDataToEncodeDoc({ width: S, height: S, nodes: [{ id: 1, guid: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: S, h: S }, bytes: pixels() } }] }), { ...OPTS, whenNoMergedImage: "write-transparent-placeholder" } as never);
const ora = enc instanceof Uint8Array ? enc : new Uint8Array(await enc.arrayBuffer());
const painting = { name: "probe-painting", commands(reg: CommandRegistry<AssetWriter>): void { reg.define({ name: "probe.painting", run: (w, p, a) => { w.setBlob(p, (a as { guid: Guid }).guid, new Painting(ora, OPTS)); return null; } } as never); } };
let n = 0;
const build = documentBuild({ ...productDocumentOptions([EDITOR_SCENE_REGISTRATION, painting as never]), unstamped: STANDARD_UNSTAMPED });
const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)) }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
d.runGesture([
  { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "color scene" }, geometry_type: { value: "mesh" } } } },
  { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
  { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" }, color_settings: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
  { name: "probe.painting", args: { guid: IMAGE } },
], { label: "scene" });
// 一块一块加：记着每一块从哪张面开始，就知道每张面什么颜色
const colorOfFace: string[] = [];
for (const { color, ...a } of pieces) {
  d.runGesture([{ name: "mesh.add_primitive", args: { asset: ROOT, ...a } }], { label: color });
  const end = d.reader.table(ROOT, "face")!.end; while (colorOfFace.length < end) colorOfFace.push(color);
}
new APIRegistry(d, [...PRODUCT_API_MODULES, { prefix: "probe", version: "1.0.0", layer: "adapter", commands: [{ name: "probe.painting", doc: "Put the probe painting into an image.", params: {} }] } as never]).runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "smooth_by_angle", new_modifier: "00000000-0000-4000-8000-00000000a0a0", params: { angle: 30 } } }], { label: "smooth by angle" });
// 一张面的几个角 = 它那一格中间的一个小圈（要有面积：缩成一点 = 在图上没有位置）
const face = d.reader.table(ROOT, "face")!, corner = d.reader.table(ROOT, "corner")!, first = face.column("corner"), next = corner.column("next"), values = new Array<number>(2 * corner.end).fill(0);
for (let f = 0; f < face.end; f++) {
  const ring: number[] = []; for (let c = first[f]!; ring.length === 0 || c !== first[f]; c = next[c]!) ring.push(c);
  const [u, v] = cellOf(colorOfFace[f]!);
  ring.forEach((c, i) => { const t = 2 * Math.PI * i / ring.length; values[2 * c] = u + 2 * Math.cos(t); values[2 * c + 1] = v + 2 * Math.sin(t); });
}
d.runGesture([
  { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet" }, default_value: [null, null] }, values } },
  { name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: ["image_mapping"], values: [{ items: { color: { image: { own: IMAGE }, uv: "UVMap" } } }] } },
], { label: "uv" });
writeFileSync(out, await packageBytes(file.copy(), streamZipCodec));
console.log(`${out}：${pieces.length} 块，${face.end} 张面，${colors.length} 种颜色`);
