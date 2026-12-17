// experiments/20261216-texel-mapping-check/run.mts —— 自查：屏幕上看到的是不是照定义取的那一格（texel 的映射第 1–3 刀之后）。created 2026-12-16 by Claude Opus 5.5。
//   user 12-16：「不要管太细的边界情况……像素映射它是否符合我们的规程，它屏幕上看到的是否是符合我们的规程」。
// 一张每个 texel 颜色都不一样的画（texel (x, y) 从上往下数第 y 行），贴到方块的六张面上，六张面的 uv 各不一样（整格、放大带小数、转 30°、左右翻、上下翻、不是仿射的）。
//   在真的页面里打开、拍下画布，逐个屏幕像素比。对照 = 这里自己写的：屏幕像素的正中 → 射线 → 最近的三角形 → 三个角的 uv 照权重混 → floor。
//   只向产品要：存着的 uv、「最后那一份」的三角形（定义乙：切法是文件的意思的一部分）。不用 texel-range、相机类、落点的查询。
// 「平常的点」= 这个像素往四周挪十分之一个像素，取到的还是同一格、同一个三角形。
// 另外：真的用鼠标拿像素笔点、拿吸管点，看改的、取的是不是光标下看到的那一格。
// 修改器（第二轮，user 12-16：「查一下开细分和对称的时候会怎么样」）：MODS=1 = 对称、一级细分、两级细分、对称加细分各查一遍；修改器吐出来的 uv 另算一遍对照（expectedQuads）。
// 用法（先 bash scripts/build.sh）：node experiments/20261216-texel-mapping-check/run.mts <输出文件夹>
import "../../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../../src/paint/kernel/test/xml-shim.mjs";
import path from "node:path";
import { openShot } from "../../scripts/shot-kit.mjs";
import type { Guid } from "../../src/document-model/asset-workpiece/index.ts";
import { STANDARD_UNSTAMPED } from "../../src/document-model/document/index.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { EDITOR_SCENE_REGISTRATION } from "../../lib/editor-scene/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "../../scripts/gen-commands.mts";
import { APIRegistry } from "../../src/systems/api/registry.ts";
import { Painting } from "../../src/paint-blob/painting.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../../src/paint/kernel/src/backend/ora.ts";
import { decodePngToBytes } from "../../src/paint/kernel/src/backend/png-codec.ts";
import { documentBuild, newDocumentFile, packageBytes, type WriteExtras } from "../../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../../src/app/zip-codec.ts";
import { derivedAttributesOf, finalTriMeshOf } from "../../src/derived-data/of-document.ts";
import { openWorkbench } from "../../src/user-space/workbench/index.ts";
import { WORKBENCH_PLACE, exportWorkbench, workbenchClient } from "../../src/user-space/workbench/files.ts";
import { EDITOR_CAMERA, LOOK, MODE, SHOW_OVERLAYS, TOOL, WORKBENCH_KEYS } from "../../src/user-space/workbench/keys.ts";
const PAINT_PEN = "paint_pen";
installDomParserShim();
let bad = 0;
const out = process.argv[2]; if (!out) throw new Error("用法：node run.mts <输出文件夹>");
const ROOT = "00000000-0000-4000-8000-000000000001" as Guid, SCENE = "00000000-0000-4000-8000-000000000002" as Guid, IMAGE = "00000000-0000-4000-8000-000000000003" as Guid;
const TW = 120, TH = 80, FOV = 40 * Math.PI / 180, HALF = process.env.MODS ? 1.05 : 0.95, BG = "#f4f1e8";
const colorOf = (x: number, y: number): [number, number, number] => [10 + 2 * x, 10 + 3 * y, 40 + 60 * ((x + 2 * y) % 4)];
type V = [number, number, number];
const CAMS = { "前上": { yaw: -0.9, pitch: 0.55 }, "后下": { yaw: 2.1, pitch: -0.6 } };

type Mod = { mirror?: boolean; levels?: number };
type Quad = [number, number][];
/** 细分 n 级之后一张面在图上的四边形：每一级 = 角、边的中点、正中，分成四块（uv 照直线分，不跟着形状收）。 */
function split(q: Quad, n: number): Quad[] {
  if (!n) return [q];
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = mid(mid(q[0], q[1]), mid(q[2], q[3]));
  return q.flatMap((p, i) => split([p, mid(p, q[(i + 1) % 4]), c, mid(q[(i + 3) % 4], p)], n - 1));
}
/** 一圈四个角，不管从哪个角起、哪个方向。 */
const ringKey = (q: Quad): string => { const t = q.map((p) => p.map((v) => v.toFixed(6)).join(",")), all: string[] = []; for (let i = 0; i < 4; i++) for (const d of [1, 3]) all.push([0, 1, 2, 3].map((k) => t[(i + k * d) % 4]).join(" ")); return all.sort()[0]; };
async function packageOf(cam: { yaw: number; pitch: number }, pixel: number, mod: Mod): Promise<{ bytes: Uint8Array; tris: { p: V[]; uv: [number, number][] }[] }> {
  const px = new Uint8ClampedArray(TW * TH * 4);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) px.set([...colorOf(x, y), 255], 4 * (y * TW + x));
  const enc = await encodeDocToOra(paintingDataToEncodeDoc({ width: TW, height: TH, nodes: [{ id: 1, guid: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "L", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: TW, h: TH }, bytes: px } }] } as never), { wroteWith: "probe", warn: console.warn, whenNoMergedImage: "write-transparent-placeholder" } as never) as Blob | Uint8Array;
  const ora = enc instanceof Uint8Array ? enc : new Uint8Array(await enc.arrayBuffer());
  const painting = { name: "probe-painting", commands(reg: { define(x: unknown): void }): void { reg.define({ name: "probe.painting", run: (w: { setBlob(...a: unknown[]): void }, p: unknown) => { w.setBlob(p, IMAGE, new Painting(ora, { wroteWith: "probe", warn: console.warn } as never)); return null; } }); } };
  const build = documentBuild({ ...productDocumentOptions([EDITOR_SCENE_REGISTRATION, painting as never]), unstamped: STANDARD_UNSTAMPED });
  const file = newDocumentFile({ build: (c) => withGeometryReadings(build(c)), tenants: [{ place: WORKBENCH_PLACE, client: workbenchClient(WORKBENCH_KEYS) }] }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
  const api = new APIRegistry(d, [...PRODUCT_API_MODULES, { prefix: "probe", version: "1.0.0", layer: "adapter", commands: [{ name: "probe.painting", doc: "Put the probe painting into an image.", params: {} }] } as never]);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [mod.mirror ? 0.5 : 0, 0, -0.5], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: mod.mirror ? [0.8, 1, 1] : [1, 1, 1] } },
    { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" }, color_settings: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
  ]);
  const paintIt: readonly Parameters<typeof d.runGesture>[0][number][] = JSON.parse('[{ "name": "probe.painting", "args": {} }]');   // 测试自己登记、不在表里的命令
  d.runGesture(paintIt, { label: "p" });
  const c = d.reader.table(ROOT, "corner")!, next = c.column("next"), fc = d.reader.table(ROOT, "face")!.column("corner"), uv = new Float64Array(2 * c.end);
  const R = (a: number, b: number, t: number): [number, number] => [20 + (a - 20) * Math.cos(t) - (b - 20) * Math.sin(t), 20 + (a - 20) * Math.sin(t) + (b - 20) * Math.cos(t)];
  const Q: [number, number][] = [[4, 4], [36, 4], [36, 36], [4, 36]];
  const MAPS: ((a: number, b: number, i: number) => [number, number])[] = [(a, b) => [a, b], (a, b) => [1.3 + a * 0.937, 0.6 + b * 1.031], (a, b) => R(20 + (a - 20) * 0.8, 20 + (b - 20) * 0.8, Math.PI / 6), (a, b) => [40 - a, b], (a, b) => [a, 40 - b], (a, b, i) => [a + [0, -9.4, 0, 6.3][i], b + [3.7, 0, -8.2, 0][i]]];
  for (let f = 0; f < 6; f++) for (let i = 0, k = fc[f]; i < 4; i++, k = next[k]) { const [a, b] = MAPS[f](...Q[i], i); uv[2 * k] = a + 40 * (f % 3); uv[2 * k + 1] = b + 40 * Math.floor(f / 3); }
  d.runGesture([
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] }, values: [...uv] } },
    { name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: ["image_mapping"], values: [{ items: { color: { image: { own: IMAGE }, uv: "UVMap" } } }] } },
  ], { label: "uv" });
  if (mod.mirror) api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "mirror", new_modifier: "00000000-0000-4000-8000-0000000000a1", params: { axis: "x" } } }]);
  if (mod.levels) api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "subdivision", new_modifier: "00000000-0000-4000-8000-0000000000a2", params: { levels: mod.levels } } }]);
  const fuv = derivedAttributesOf(d).get(ROOT).final.column("corner", "UVMap") as ArrayLike<number>;
  const m = finalTriMeshOf(d, ROOT) as Exclude<ReturnType<typeof finalTriMeshOf>, string | null>, tris: { p: V[]; uv: [number, number][] }[] = [];
  for (let f = 0; f < m.faceRows; f++) for (let t = m.triStart[f]; t < m.triStart[f] + m.triCount[f]; t++) {
    const j = [0, 1, 2].map((k) => m.ringStart[f] + m.tri[3 * t + k]);
    tris.push({ p: j.map((x) => [0, 1, 2].map((k) => m.position[3 * m.ringPoint[x] + k]) as V), uv: j.map((x) => [fuv[2 * m.ringCorner[x]], fuv[2 * m.ringCorner[x] + 1]]) });
  }
  // 修改器吐出来的 uv 对不对：另算的四边形（镜出来的一半和原来的用同一块）和「最后那一份」的一张一张对
  const want: string[] = [], got: string[] = [];
  for (let f = 0; f < 6; f++) { const q: Quad = []; for (let i = 0, k = fc[f]; i < 4; i++, k = next[k]) q.push([uv[2 * k], uv[2 * k + 1]]); for (const s of split(q, mod.levels ?? 0)) for (let i = 0; i < (mod.mirror ? 2 : 1); i++) want.push(ringKey(s)); }
  for (let f = 0; f < m.faceRows; f++) { if (m.ringStart[f + 1] - m.ringStart[f] !== 4) continue; got.push(ringKey([0, 1, 2, 3].map((i) => { const c = m.ringCorner[m.ringStart[f] + i]; return [fuv[2 * c], fuv[2 * c + 1]]; }) as Quad)); }
  const uvOk = want.sort().join("|") === got.sort().join("|"); console.log(`\n  修改器吐出来的 uv：${got.length} 张面，和另算的${uvOk ? "一张不差" : "对不上"}`); if (!uvOk) bad++;
  const wb = openWorkbench(WORKBENCH_KEYS), extras: WriteExtras = {};
  wb.view.set(EDITOR_CAMERA, { target: [0, 0, 0], yaw: cam.yaw, pitch: cam.pitch, half_h: HALF, projection: "persp", fov_y: FOV }, SCENE);
  wb.view.set(LOOK, { preset: "sketch", render_strategy: "cutout", camera: { fov_y: FOV }, ...(pixel > 1 ? { pixel: { mode: "fill", pixel_size: pixel } } : {}) } as never, SCENE);
  wb.view.set(SHOW_OVERLAYS, false, SCENE); wb.appState.set(MODE, "paint", SCENE); wb.appState.set(TOOL, PAINT_PEN, SCENE);
  wb.config.set(PAINT_PEN, "brush", "default-brush-pixel");
  Object.assign(extras, { tenants: { catsup_workbench: exportWorkbench(wb) } });
  return { bytes: await packageBytes(file.copy(extras), streamZipCodec), tris };
}

// ───── 对照：自己写的投影和求交
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
function tracer(cam: { yaw: number; pitch: number }, tris: { p: V[]; uv: [number, number][] }[], aspect: number): (nx: number, ny: number) => { t: number; u: number; v: number; x: number; y: number } | null {
  const back: V = [Math.cos(cam.pitch) * Math.cos(cam.yaw), Math.cos(cam.pitch) * Math.sin(cam.yaw), Math.sin(cam.pitch)], dist = HALF / Math.tan(FOV / 2), eye = back.map((v) => v * dist) as V;
  const f = back.map((v) => -v) as V, r = unit(cross(f, [0, 0, 1])), u = cross(r, f), h = Math.tan(FOV / 2);
  return (nx, ny) => {   // nx、ny = −1…1，ny 往上
    const dir = [0, 1, 2].map((k) => f[k] + nx * h * aspect * r[k] + ny * h * u[k]) as V;
    let best = Infinity, hit: { t: number; u: number; v: number; x: number; y: number } | null = null;
    tris.forEach(({ p, uv }, i) => {
      const e1 = sub(p[1], p[0]), e2 = sub(p[2], p[0]), n = cross(e1, e2), det = -dot(dir, n); if (det === 0) return;
      const ao = sub(eye, p[0]), q = cross(ao, dir), w1 = dot(e2, q) / det, w2 = -dot(e1, q) / det, s = dot(ao, n) / det;
      if (w1 < 0 || w2 < 0 || w1 + w2 > 1 || s <= 0 || s >= best) return;
      const mix = (q: 0 | 1): number => uv[0][q] * (1 - w1 - w2) + uv[1][q] * w1 + uv[2][q] * w2; best = s; hit = { t: i, u: mix(0), v: mix(1), x: Math.floor(uv[0][0] * (1 - w1 - w2) + uv[1][0] * w1 + uv[2][0] * w2), y: Math.floor(uv[0][1] * (1 - w1 - w2) + uv[1][1] * w1 + uv[2][1] * w2) };
    });
    return hit;
  };
}
const CASES: [string, Mod][] = process.env.MODS ? [["对称", { mirror: true }], ["细分 1 级", { levels: 1 }], ["细分 2 级", { levels: 2 }], ["对称 + 细分 2 级", { mirror: true, levels: 2 }]] : [["没有修改器", {}]];
for (const [modName, mod] of CASES) for (const [name, cam] of Object.entries(CAMS)) for (const { pixel, dpr } of process.env.MODS ? [{ pixel: 1, dpr: 1 }, { pixel: 5, dpr: 1 }] : [{ pixel: 1, dpr: 1 }, { pixel: 1, dpr: 2 }, { pixel: 5, dpr: 1 }, { pixel: 5, dpr: 2 }]) {
  const { bytes, tris } = await packageOf(cam, pixel, mod), W = 900, H = 700, what = `${modName} · ${name} · ${pixel > 1 ? `低分辨率（${pixel} 个屏幕像素一格）` : "平常的分辨率"} · dpr ${dpr}`;
  const { page, st, close } = await openShot(out, { viewport: { width: W, height: H }, deviceScaleFactor: dpr });
  try {
    await page.evaluate((b64: string) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer(); dt.items.add(new File([bin], "t.catsup")); for (const t of ["dragover", "drop"]) window.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })); }, Buffer.from(bytes).toString("base64"));
    await page.waitForTimeout(1800);
    const box = await page.evaluate(() => { const r = document.getElementById("board")!.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
    const grab = async (file?: string): Promise<Uint8ClampedArray> => {
      const s = await page.addStyleTag({ content: "body *{visibility:hidden!important} #board{visibility:visible!important}" });
      await page.waitForTimeout(250); const png = await page.screenshot({ clip: { x: box[0], y: box[1], width: box[2], height: box[3] }, ...(file ? { path: path.join(out, file) } : {}) });
      await s.evaluate((e: Element) => e.remove()); return ((await decodePngToBytes(new Uint8Array(png))) as unknown as { data: Uint8ClampedArray }).data;
    };
    const PW = Math.round(box[2] * dpr), PH = Math.round(box[3] * dpr), k = pixel > 1 ? pixel * dpr : 1 /* 平常的画风一个渲染像素 = 一个设备像素（render3.ts 的 screenNow） */, cols = Math.ceil(PW / k), rows = Math.ceil(PH / k), trace = tracer(cam, tris, cols / rows);
    /** 屏幕像素里的一点（设备像素，左上角起）→ 那一点显示哪一格：先落到渲染像素，取渲染像素的正中（从画布左下角排）。 */
    const atCell = (c: number, r: number) => trace((2 * c) / cols - 1, (2 * r) / rows - 1);
    const seen = (X: number, Y: number) => { const c = Math.floor(X / k), r = Math.floor((PH - 1 - Y) / k); return { c, r }; };
    const cell = new Array<{ t: number; x: number; y: number; plain: boolean } | null>(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const m = atCell(c + 0.5, r + 0.5); if (!m) { cell[r * cols + c] = null; continue; }
      const plain = ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).every(([a, b]) => { const n = atCell(c + 0.5 + a * 0.1, r + 0.5 + b * 0.1), far = atCell(c + 0.5 + a, r + 0.5 + b); return n && n.x === m.x && n.y === m.y && far && far.t === m.t; });
      cell[r * cols + c] = { ...m, plain };
    }
    const img = await grab(`${modName}-${name}-${pixel}-${dpr}.png`);
    let plainN = 0, plainBad = 0, edgeN = 0, edgeBad = 0; const texels = new Set<string>(), faces = new Set<number>(), ex: string[] = [];
    for (let Y = 0; Y < PH; Y++) for (let X = 0; X < PW; X++) {
      const { c, r } = seen(X, Y), m = cell[r * cols + c]; if (!m) continue;
      const i = 4 * (Y * PW + X), want = colorOf(m.x, m.y), ok = want.every((v, q) => Math.abs(v - img[i + q]) <= 1);
      if (m.plain) { plainN++; texels.add(`${m.x},${m.y}`); faces.add(m.t); if (!ok) { plainBad++; if (ex.length < 4) ex.push(`(${X},${Y}) 定义 ${m.x},${m.y} = ${want}，屏幕 ${[...img.slice(i, i + 3)]}`); } } else { edgeN++; if (!ok) edgeBad++; }
    }
    console.log(`\n${what}\n  平常的点 ${plainN} 个，不对 ${plainBad} 个（${texels.size} 种 texel，${faces.size} 个三角形）；贴着格线、边的点 ${edgeN} 个，不对 ${edgeBad} 个`, ex.join("\n    ")); bad += plainBad; if (!plainN) bad++;
    // ── 光标：像素笔、吸管（第 4 刀起 = 光标所在的渲染像素的正中那一点的格，就是那里显示的格）。点故意挑光标自己那一点和显示的不是同一格的，也挑压在渲染像素的线上的
    const cursor = (X: number, Y: number) => trace((2 * X) / (cols * k) - 1, (2 * (PH - Y)) / (rows * k) - 1);
    let differs = 0, n = 0; for (let Y = 2; Y < PH; Y += 3) for (let X = 2; X < PW; X += 3) { const a = cursor(X + 0.5, Y + 0.5), s = seen(X, Y), b = cell[s.r * cols + s.c]; if (a && b) { n++; if (a.x !== b.x || a.y !== b.y) differs++; } }
    console.log(`  光标那一点的格 ≠ 屏幕上那里显示的格：${(100 * differs / n).toFixed(1)}%`);
    /** 光标（设备像素）那里显示的格：照屏幕像素的正中那一格找，不问产品。 */
    const shown = (X: number, Y: number) => { const q = seen(X, Y); return cell[q.r * cols + q.c]; };
    const onBoard = (X: number, Y: number): Promise<boolean> => page.evaluate(([x, y]: number[]) => document.elementFromPoint(x, y)?.id === "board", [box[0] + X / dpr, box[1] + Y / dpr]);
    const pts: [number, number][] = []; let seed = 11, hard = 0, lines = 0; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let tries = 0; pts.length < 12 && tries < 200000; tries++) {
      const X = Math.floor(rnd() * PW / dpr) * dpr, Y = Math.floor(rnd() * PH / dpr) * dpr, m = shown(X, Y), a = cursor(X, Y); if (!m?.plain || !a) continue;
      const differ = a.x !== m.x || a.y !== m.y, line = X % k === 0;
      if (pixel > 1 && pts.length < 9 && (pts.length < 5 ? !differ : !line)) continue;   // 低分辨率：先 5 个「光标自己那一点不是显示的格」的，再 4 个压在竖线上的
      if (pts.some(([x, y]) => { const b = shown(x, y)!; return b.x === m.x && b.y === m.y; }) || !(await onBoard(X, Y))) continue;
      pts.push([X, Y]); if (differ) hard++; if (line) lines++;
    }
    console.log(`  点 ${pts.length} 处：光标自己那一点的格和显示的不一样的 ${hard} 处，压在渲染像素的竖线上的 ${lines} 处`);
    let pick = 0, pen = 0, before = img;
    for (const [X, Y] of pts) {
      const a = shown(X, Y)!, hex = `#${colorOf(a.x, a.y).map((v) => v.toString(16).padStart(2, "0")).join("")}`, px = box[0] + X / dpr, py = box[1] + Y / dpr;
      await page.mouse.move(px, py); await page.keyboard.press("Shift+X"); await page.waitForTimeout(120); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(150);
      const line = (await st()).line; if (line.includes(hex)) pick++; else console.log(`  吸管 (${X},${Y}) 该是 ${a.x},${a.y} ${hex}：${line}`);
    }
    for (const [i, [X, Y]] of pts.entries()) {   // 笔现在是最后一次吸的颜色：最后一个点自己不看（颜色一样）
      if (i === pts.length - 1) break;
      const a = shown(X, Y)!, px = box[0] + X / dpr, py = box[1] + Y / dpr;
      await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(200); await page.mouse.move(box[0] + 3, box[1] + box[3] - 3);
      const now = await grab(); let wrong = 0, right = 0, all = 0;
      for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const s = seen(x, y), m = cell[s.r * cols + s.c], j = 4 * (y * PW + x), ch = Math.abs(now[j] - before[j]) + Math.abs(now[j + 1] - before[j + 1]) + Math.abs(now[j + 2] - before[j + 2]) > 3, mine = !!m && m.x === a.x && m.y === a.y; if (!m?.plain) continue; if (mine) { all++; if (ch) right++; } else if (ch) wrong++; }
      if (right === all && wrong === 0 && all > 0) pen++; else console.log(`  像素笔 (${X},${Y}) 该改 ${a.x},${a.y}：这一格 ${right}/${all} 个屏幕像素变了，别的格变了 ${wrong} 个；${(await st()).line}`);
      before = now;
    }
    console.log(`  吸管 ${pick}/${pts.length} 对；像素笔 ${pen}/${pts.length - 1} 对`); bad += pts.length - pick + pts.length - 1 - pen;
    // ── 拖着画一笔：指针停过的每一处，显示的那一格都画上了
    let from: [number, number] | null = null; const N = 24, D = 4 * dpr;
    for (let tries = 0; !from && tries < 20000; tries++) { const X = Math.floor(rnd() * PW / dpr) * dpr, Y = Math.floor(rnd() * PH / dpr) * dpr; if (Array.from({ length: N }, (_, i) => shown(X + i * D, Y + i * dpr)).every((m, _i, all) => m?.plain && m.t === all[0]!.t) && await onBoard(X, Y) && await onBoard(X + N * D, Y + N * dpr)) from = [X, Y]; }
    if (!from) console.log("  拖：没找到一条整个落在一个三角形里的线，没查"); else {
      const at = (i: number): [number, number] => [box[0] + (from![0] + i * D) / dpr, box[1] + (from![1] + i * dpr) / dpr];
      await page.mouse.move(...at(0)); await page.mouse.down(); for (let i = 1; i < N; i++) { await page.mouse.move(...at(i)); await page.waitForTimeout(20); } await page.mouse.up(); await page.waitForTimeout(250); await page.mouse.move(box[0] + 3, box[1] + box[3] - 3);
      const now = await grab(), pal = new Map<string, number>(), under: string[] = [];
      for (let i = 0; i < N; i++) { const X = from[0] + i * D, Y = from[1] + i * dpr, j = 4 * (Y * PW + X), key = [...now.slice(j, j + 3)].join(); under.push(key); pal.set(key, (pal.get(key) ?? 0) + 1); }
      const top = [...pal].sort((a, b) => b[1] - a[1])[0];
      // 像素笔沿线每隔半格落一颗：线在一格里走过的长度不到半格（擦过格角）的，可能没落到，不算不对；漏了的写出走过多长
      const within = (i: number): number => { const m = shown(from![0] + i * D, from![1] + i * dpr)!; let len = 0, p: { u: number; v: number } | null = null; for (let q = 0; q <= (N - 1) * 200; q++) { const h = cursor(from![0] + (q / 200) * D + (pixel > 1 ? 0 : 0.5), from![1] + (q / 200) * dpr + (pixel > 1 ? 0 : 0.5)); if (h && h.x === m.x && h.y === m.y) { if (p) len += Math.hypot(h.u - p.u, h.v - p.v); p = h; } else p = null; } return len; };
      const missed = under.flatMap((key, i) => (key === top[0] ? [] : [within(i)])), real = missed.filter((l) => l >= 0.5).length;
      console.log(`  拖：指针停过 ${N} 处，那里显示的格画上了 ${top[1]} 处${missed.length ? `；漏的格里线走过 ${missed.map((l) => l.toFixed(2)).join("、")} 格` : ""}`); bad += real;
    }
  } finally { await close(); }
}
console.log(bad ? `\n有不对的：${bad}` : "\n平常的点全部对"); process.exit(bad ? 1 : 0);
