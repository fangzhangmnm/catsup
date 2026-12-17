// experiments/20261216-ux-tier-mockups/model.mts —— 模拟图用的小屋（墙、屋顶、烟囱、门、木桶，一张 64 × 64 的贴图）。created 2026-12-16 by Claude Opus 5.5（照 scripts/probe-screen-preview.mts 抄）。
// 用法：node …/model.mts <输出.catsup>
import "../../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../../src/paint/kernel/test/xml-shim.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AssetWriter, Guid } from "../../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../../src/document-model/command-registry/index.ts";
import { STANDARD_UNSTAMPED } from "../../src/document-model/document/index.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { EDITOR_SCENE_REGISTRATION } from "../../lib/editor-scene/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions } from "../../scripts/gen-commands.mts";
import { APIRegistry } from "../../src/systems/api/registry.ts";   // 产品的注册单照脚本的公共口拿（2026-12-11：以前自己抄一份、直接 import 自由建模，撞自由建模这个模块的边那条守卫，还少了 UV 那张）
import { Painting } from "../../src/paint-blob/painting.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../../src/paint/kernel/src/backend/ora.ts";
import { documentBuild, newDocumentFile, packageBytes } from "../../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../../src/app/zip-codec.ts";
import { POINT_POSITION_UNIT, unitEntry } from "../../src/utilities/units/index.ts";
import { areaCalls } from "../../src/systems/select/index.ts";
installDomParserShim();

const out = process.argv[2];
if (!out) throw new Error("用法：node scripts/probe-screen-preview.mts <输出文件夹> <画风名>[#模拟屏幕名][@full][=文件名] ...");
const ROOT = "00000000-0000-4000-8000-000000000001", SCENE = "00000000-0000-4000-8000-000000000002", IMAGE = "00000000-0000-4000-8000-000000000003";
const S = 64, OPTS = { wroteWith: "catsup paint-display probe", warn: (m: string) => console.warn(m) };

/** 八种颜色一格 16 × 16 像素（4 × 4 格里用前 8 格），每格有一点花纹：墙 = 横木板、瓦 = 错开的短格、砖、木桶竖板。 */
const COLORS = process.env.LIGHT ? [[255, 255, 255], [255, 255, 255], [255, 255, 255], [60, 50, 40], [255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255]] : [[232, 208, 160], [196, 84, 60], [150, 92, 70], [120, 80, 52], [176, 124, 72], [96, 160, 88], [210, 210, 216], [90, 60, 44]];   // LIGHT=1 = 两色的屏用：白面、只有门是深的
function pixels(): Uint8ClampedArray {
  const p = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = (x >> 4) + 4 * (y >> 4), c = COLORS[n] ?? [255, 255, 255], u = x & 15, v = y & 15, i = 4 * (y * S + x);
    const dark = process.env.LIGHT ? false : n === 0 ? v % 5 === 4 : n === 1 ? v % 4 === 3 || (u + ((v >> 2) % 2) * 3) % 6 === 5 : n === 2 ? v % 4 === 3 || (u + ((v >> 2) % 2) * 3) % 6 === 5 : n === 4 ? u % 4 === 3 : false, k = dark ? 0.8 : 1;
    p[i] = c[0]! * k; p[i + 1] = c[1]! * k; p[i + 2] = c[2]! * k; p[i + 3] = 255;
  }
  return p;
}
/** 小屋：墙、四坡屋顶、烟囱、门、木桶、草地。 */
const PRIMS: readonly (readonly [string, readonly number[], readonly number[], number | undefined, boolean])[] = [
  ["box", [0, 0, 0], [2.2, 1.8, 1.3], undefined, false], ["cone", [0, 0, 1.3], [1.95, 1.95, 1.15], 4, true],
  ["box", [0.5, 0.35, 1.6], [0.36, 0.36, 0.95], undefined, false], ["box", [0.5, -0.94, 0], [0.5, 0.08, 0.9], undefined, false],
  ["cylinder", [-1.0, -1.35, 0], [0.3, 0.3, 0.62], 10, false],
  ...(process.env.FLOOR ? [["box", [0, 0, -0.1], [5, 4, 0.1], undefined, false] as const] : []),   // FLOOR=1 = 顶面正好在高度 0 的地板（和网格、坐标轴一样深）
];
const colorOf = (m: readonly [number, number, number]): number => {
  if (m[1] < -1.0 && m[2] < 1) return m[0] < 0 ? 4 : 3;                   // 木桶（门的正面在 y = −0.98，归下一条）
  if (Math.abs(m[0] - 0.5) < 0.19 && Math.abs(m[1] - 0.35) < 0.19 && m[2] > 1.55) return 2;   // 烟囱
  if (m[2] > 1.31) return 1;                                              // 瓦
  if (Math.abs(m[0] - 0.5) < 0.26 && m[1] < -0.89 && m[2] < 0.95) return 3;   // 门
  return 0;
};
async function packageOf(): Promise<Uint8Array> {
  const enc: Blob | Uint8Array = await encodeDocToOra(paintingDataToEncodeDoc({ width: S, height: S, nodes: [{ id: 1, guid: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: S, h: S }, bytes: pixels() } }] }), { ...OPTS, whenNoMergedImage: "write-transparent-placeholder" } as never);
  const ora = enc instanceof Uint8Array ? enc : new Uint8Array(await enc.arrayBuffer());
  const painting = { name: "probe-painting", commands(reg: CommandRegistry<AssetWriter>): void { reg.define({ name: "probe.painting", run: (w, p, a) => { w.setBlob(p, (a as { guid: Guid }).guid, new Painting(ora, OPTS)); return null; } } as never); } };
  let n = 0;
  const build = documentBuild({ ...productDocumentOptions([EDITOR_SCENE_REGISTRATION, painting as never]), unstamped: STANDARD_UNSTAMPED });
  const file = newDocumentFile({ build: (contents) => withGeometryReadings(build(contents)) }, { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: "probe" }), d = file.document;
  const prims = PRIMS.map(([kind, o, size, segments, turn]) => ({ name: "mesh.add_primitive", args: { asset: ROOT, kind, frame: { o, x: [Math.SQRT1_2 ** (turn ? 1 : 0), turn ? Math.SQRT1_2 : 0, 0], y: [turn ? -Math.SQRT1_2 : 0, Math.SQRT1_2 ** (turn ? 1 : 0), 0], z: [0, 0, 1] }, size, ...(segments ? { segments } : {}) } }) as never);
  d.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    ...prims,
    { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" }, color_settings: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
    { name: "probe.painting", args: { guid: IMAGE } },
  ], { label: "scene" });
  new APIRegistry(d, [...PRODUCT_API_MODULES, { prefix: "probe", version: "1.0.0", layer: "adapter", commands: [{ name: "probe.painting", doc: "Put the probe painting into an image.", params: {} }] } as never]).runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "smooth_by_angle", new_modifier: "00000000-0000-4000-8000-00000000a0a0", params: { angle: 30 } } }], { label: "smooth by angle" });
  // 每张面照自己的朝向投平，整张面装进它那一色的格子里
  const r = d.reader, corner = r.table(ROOT, "corner")!, cp = corner.column("point"), cn = corner.column("next"), fc = r.table(ROOT, "face")!.column("corner"), pos = r.table(ROOT, "point")!.column("position"), per = unitEntry(POINT_POSITION_UNIT)!.perSI, values: number[] = new Array(2 * corner.end).fill(0);
  const at = (p: number) => [pos[3 * p]! / per, pos[3 * p + 1]! / per, pos[3 * p + 2]! / per] as const;
  for (let f = 0; f < fc.length; f++) {
    const cs: number[] = []; let c = fc[f]!; do { cs.push(c); c = cn[c]!; } while (c !== fc[f] && cs.length < 99);
    const P = cs.map((k) => at(cp[k]!)), m = P.reduce((a, q) => [a[0]! + q[0] / P.length, a[1]! + q[1] / P.length, a[2]! + q[2] / P.length], [0, 0, 0]);
    const n = [0, 0, 0]; P.forEach((q, i) => { const w = P[(i + 1) % P.length]!; n[0]! += (q[1] - w[1]) * (q[2] + w[2]); n[1]! += (q[2] - w[2]) * (q[0] + w[0]); n[2]! += (q[0] - w[0]) * (q[1] + w[1]); });
    const flat = Math.abs(n[2]!) > 1.5 * Math.hypot(n[0]!, n[1]!), side = Math.abs(n[0]!) > Math.abs(n[1]!) ? 1 : 0, U = P.map((q) => (flat ? q[0] : q[side]!)), V = P.map((q) => (flat ? q[1] : q[2]));
    const cell = colorOf(m as never), x0 = 16 * (cell % 4), y0 = 16 * (cell >> 2), u0 = Math.min(...U), v0 = Math.min(...V), s = 15 / Math.max(Math.max(...U) - u0, Math.max(...V) - v0, 1e-6);
    cs.forEach((k, i) => { values[2 * k] = x0 + 0.5 + (U[i]! - u0) * s; values[2 * k + 1] = y0 + 0.5 + (V[i]! - v0) * s; });
  }
  d.runGesture([
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet" }, default_value: [null, null] }, values } },
    { name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: ["image_mapping"], values: [{ items: { color: { image: { own: IMAGE }, uv: "UVMap" } } }] } },
  ], { label: "uv" });
  if (process.env.DUMP) {   // DUMP=1 = 打印点、边、面各在哪（挑选区用）
    const P = d.reader.table(ROOT, "point")!, pp = P.column("position"), ep = d.reader.table(ROOT, "edge")!.column("point"), C = d.reader.table(ROOT, "corner")!, qp = C.column("point"), qn = C.column("next"), F = d.reader.table(ROOT, "face")!.column("corner");
    const xyz = (i: number): string => [0, 1, 2].map((k) => (Number(pp[3 * i + k]) / per).toFixed(2)).join(",");
    for (let i = 0; i < pp.length / 3; i++) console.log("P", i, xyz(i));
    for (let i = 0; i < ep.length / 2; i++) console.log("E", i, ep[2 * i], ep[2 * i + 1], "|", xyz(Number(ep[2 * i])), "|", xyz(Number(ep[2 * i + 1])));
    for (let f = 0; f < F.length; f++) { const l: number[] = []; let c = F[f]!; do { l.push(qp[c]!); c = qn[c]!; } while (c !== F[f] && l.length < 50); console.log("F", f, l.join(" ")); }
  }
  const picked = areaCalls(d.reader, SCENE, [], { face: (process.env.FACES ?? "2").split(",").filter(Boolean).map(Number), edge: (process.env.EDGES ?? "12,18,19").split(",").filter(Boolean).map(Number), point: (process.env.POINTS ?? "18").split(",").filter(Boolean).map(Number) }, "replace");
  if (process.env.SELECT) d.runGesture(picked, { label: "select" });   // SELECT=1 = 存着选区（第 9 刀的截图用）
  return packageBytes(file.copy(), streamZipCodec);
}

writeFileSync(out, await packageOf());
