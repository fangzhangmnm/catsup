// test/paint-66-density-scale.test.ts —— 绘制工单第 66 刀：面的密度倍数，和做之前问一句 yes / no。
// created 2026-12-17 by Claude Opus 5.5。搭法抄 test/paint-89-resample.test.ts；对照都是从做之前的像素算出来的，不抄期望值。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import { openDialogModule } from "../src/user-space/interaction/dialog.ts";
import { openLastStepEdit } from "../src/user-space/interaction/last-step-edit.ts";
import type { LastStepEdit } from "../src/user-space/tools/tool.ts";
import { readyPaintImage } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../src/paint/kernel/src/backend/ora.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap", DENSITY = 32;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
type Scene = { d: Document; api: APIRegistry };
const run = (s: Scene, call: ApiCall): unknown => s.api.runGesture([call])[0];
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const ownersOf = (d: Document) => { const o = texelOwnersOf(d).of(ROOT, COL); if (!o) throw new Error("no texel owners"); return o; };
const uvOf = (d: Document): Float64Array => Float64Array.from(d.reader.table(ROOT, "corner")!.column(COL) as Float64Array);
const J = (x: unknown): string => JSON.stringify(x, (_k, v) => (v instanceof Float64Array || v instanceof Int32Array || v instanceof Uint8ClampedArray ? Array.from(v) : v));

/** 第 f 张面的角（照圈的先后）。 */
function ringOf(d: Document, f: number): number[] {
  const fc = d.reader.table(ROOT, "face")!.column("corner") as Int32Array, cn = d.reader.table(ROOT, "corner")!.column("next") as Int32Array, out: number[] = [];
  for (let c0 = fc[f], c = c0; ; ) { out.push(c); c = cn[c]; if (c === c0) break; }
  return out;
}
function layersOf(d: Document): { width: number; height: number; layers: Uint8ClampedArray[] } {
  const p = paintingOf(d), k = p.kernel!, { width, height } = p.size()!, layers: Uint8ClampedArray[] = [];
  k.layerTree!.eachLeaf((l) => { layers.push(k.layerTiles.getRegion(l.id, 0, 0, width, height).slice()); });
  return { width, height, layers };
}

/** 根 = 一个 1 米见方的方块，开始画（每张面一个 chart）。 */
function scene(): Scene {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  const s = { d, api };
  run(s, { name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: DENSITY } });
  return s;
}

/** 存了、把图换成手搭的 ORA（宽 × 高，两层，每层的字节由 fill 给）、再开、解开。 */
async function reopenWith(s: Scene, width: number, height: number, fill: (layer: number) => Uint8ClampedArray): Promise<Scene> {
  const files = await savedFiles(s.d);
  const nodes = [0, 1].map((i) => ({ id: i + 1, name: `L${i}`, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: width, h: height }, bytes: fill(i) } }));
  const ora = await encodeDocToOra(paintingDataToEncodeDoc({ width, height, activeId: 1, referenceLayerId: null, nodes }), { warn: () => {}, whenNoMergedImage: "write-transparent-placeholder" } as never);
  const bytes = ora instanceof Uint8Array ? ora : new Uint8Array(await (ora as Blob).arrayBuffer());
  const key = [...files.keys()].find((k) => k.includes(IMAGE) && k.endsWith(".ora"));
  if (!key) throw new Error(`no file for the image among ${[...files.keys()].join(", ")}`);
  files.set(key, bytes);
  const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (b: Uint8Array) => new Painting(b, scriptPaintingOpts(graphics)) } });
  eq(door.blocking.length + door.droppable.length, 0, "再开：不挡");
  const d = withGeometryReadings((await door.open()).document as Document);
  await readyPaintImage(d.reader, IMAGE as Guid);
  return { d, api: new APIRegistry(d, PRODUCT_API_MODULES) };
}
const coords = (width: number, height: number) => (layer: number): Uint8ClampedArray => {
  const b = new Uint8ClampedArray(4 * width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const o = 4 * (y * width + x); b[o] = (x * 7 + layer * 40) & 255; b[o + 1] = (y * 11 + layer * 90) & 255; b[o + 2] = (x * y + layer * 13) & 255; b[o + 3] = layer === 0 ? 255 : 128 + ((x + y) & 63); }
  return b;
};

const at = (s: { width: number; layers: Uint8ClampedArray[] }, layer: number, x: number, y: number): number[] => Array.from(s.layers[layer].subarray(4 * (y * s.width + x), 4 * (y * s.width + x) + 4));
/** 面 f 的 chart 左上角（取整到格），宽高。 */
const corner = (d: Document, f: number): [number, number, number, number] => {
  const uv = uvOf(d), r = ringOf(d, f), us = r.map((c) => uv[2 * c]), vs = r.map((c) => uv[2 * c + 1]), x = Math.round(Math.min(...us)), y = Math.round(Math.min(...vs));
  return [x, y, Math.round(Math.max(...us)) - x, Math.round(Math.max(...vs)) - y];
};
async function painted(): Promise<Scene> { const s = scene(), o = ownersOf(s.d); return reopenWith(s, o.width + 9, o.height + 7, coords(o.width + 9, o.height + 7)); }
const manual = (s: Scene): Scene => { run(s, { name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "manual" } }); return s; };

const scaleCol = (d: Document): number[] | null => { const t = d.reader.table(ROOT, "face")!; return t.columns().some((c) => c.name === "texel_density_scale") ? Array.from(t.column("texel_density_scale") as Float64Array).slice(0, 6) : null; };
const unwrapEntry = (d: Document) => (d.reader.find(ROOT, ["uv_policy", "items", COL]) as { unwrap: Record<string, unknown> }).unwrap;
const set = (s: Scene, faces: number[], o: { times?: number; texel_density_scale?: number }, filter = "nearest") => run(s, { name: "paint.set_texel_density_scale", args: { asset: ROOT, faces: Int32Array.from(faces), ...o, filter } }) as { changed: number; resampled: number } | undefined;
const state = (s: Scene): string => J([uvOf(s.d), layersOf(s.d), scaleCol(s.d), unwrapEntry(s.d)]);
const ALL = [0, 1, 2, 3, 4, 5];
/** 面 f 现在的画逐格 = 原来的画每格放大 k 倍。 */
function sameAt(before: ReturnType<typeof layersOf>, c0: [number, number, number, number], s: Scene, f: number, k: number): void {
  const now = layersOf(s.d), [x1, y1, w, h] = corner(s.d, f), [x0, y0, w0] = c0;
  eq(w, w0 * k, `面 ${f} 的 chart 多宽`);
  for (let layer = 0; layer < 2; layer++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const g = at(now, layer, x1 + x, y1 + y), want = at(before, layer, x0 + Math.floor(x / k), y0 + Math.floor(y / k)); if (J(g) !== J(want)) throw new Error(`面 ${f} 图层 ${layer} (${x}, ${y})：${g} ≠ ${want}`); }
}

describe("绘制工单第 66 刀：面的密度倍数（paint.set_texel_density_scale）", () => {
  it("×2：点名的面一格变 2 × 2，别的面逐字节不变；倍数记在面上、政策里写着读哪一列；÷2 回来；一步撤销逐字节回来", async () => {
    const s = await painted(), was = state(s), before = layersOf(s.d), c0 = ALL.map((f) => corner(s.d, f));
    eq(J(set(s, [1, 4], { times: 2 })), J({ changed: 2, resampled: 2 })); eq(said(s), "");
    eq(J(scaleCol(s.d)), J([1, 2, 1, 1, 2, 1])); eq(unwrapEntry(s.d).texel_density_scale_attribute, "texel_density_scale"); eq(unwrapEntry(s.d).texel_density, DENSITY);
    for (const f of ALL) sameAt(before, c0[f], s, f, f === 1 || f === 4 ? 2 : 1);
    set(s, [1, 4], { times: 0.5 }); eq(said(s), "paintCoarser");
    for (const f of ALL) sameAt(before, c0[f], s, f, 1);
    s.d.undo(); s.d.undo(); eq(state(s), was, "撤销");
  });
  it("还原 = 倍数回到 1；几张面各是各的；什么都没变 = 不做", async () => {
    const s = await painted(), before = layersOf(s.d), c0 = ALL.map((f) => corner(s.d, f));
    set(s, [0], { times: 2 }); set(s, [0, 1], { times: 2 }); eq(J(scaleCol(s.d)), J([4, 2, 1, 1, 1, 1]));
    sameAt(before, c0[0], s, 0, 4); sameAt(before, c0[1], s, 1, 2); sameAt(before, c0[2], s, 2, 1);
    set(s, [0, 1, 2], { texel_density_scale: 1 }); for (const f of ALL) sameAt(before, c0[f], s, f, 1);
    eq(J(set(s, [3], { texel_density_scale: 1 })), J({ changed: 0, resampled: 0 }));
  });
  it("没铺过的面只记倍数，之后铺的时候照倍数；一次铺几种倍数互不重叠", async () => {
    const s = await painted(), w = corner(s.d, 0)[2];
    run(s, { name: "uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: Int32Array.from([2, 3, 5]) } });
    eq(J(set(s, [2, 5], { times: 2 })), J({ changed: 2, resampled: 0 }));
    const uv = uvOf(s.d); for (const f of [2, 3, 5]) assert(ringOf(s.d, f).every((c) => Number.isNaN(uv[2 * c])), `面 ${f} 还是没有位置`);
    run(s, { name: "paint.unwrap_pack_remap", args: { asset: ROOT, uv_map: COL, filter: "nearest" } }); eq(said(s), "");
    eq(J(ALL.map((f) => corner(s.d, f)[2] / w)), J([1, 1, 2, 1, 1, 2]));
    const box = ALL.map((f) => corner(s.d, f));
    for (const a of ALL) for (const b of ALL) if (a < b) { const [x, y, p, q] = box[a], [u, v, g, h] = box[b]; assert(x + p <= u || u + g <= x || y + q <= v || v + h <= y, `面 ${a}、${b} 重叠`); }
  });
  it("改分辨率保留倍数", async () => {
    const s = await painted(), w = corner(s.d, 0)[2];
    set(s, [1], { times: 2 });
    run(s, { name: "paint.resample", args: { asset: ROOT, uv_map: COL, texel_density: 2 * DENSITY, filter: "area" } });
    eq(J(ALL.map((f) => corner(s.d, f)[2] / w)), J([2, 4, 2, 2, 2, 2]));
    run(s, { name: "paint.resample", args: { asset: ROOT, uv_map: COL, texel_density: DENSITY / 2, filter: "area" } });
    eq(J(ALL.map((f) => corner(s.d, f)[2] / w)), J([0.5, 1, 0.5, 0.5, 0.5, 0.5]));
  });
  it("÷8（缩小优化）：每格 = 原来那一块的平均，不漏；密度不留在政策里", async () => {
    const s = await painted(), before = layersOf(s.d), [x0, y0] = corner(s.d, 3);
    set(s, [3], { times: 1 / 8 }, "area");
    const now = layersOf(s.d), [x1, y1, w, h] = corner(s.d, 3); eq(w, DENSITY / 8); eq(unwrapEntry(s.d).texel_density, DENSITY);
    for (let layer = 0; layer < 2; layer++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let a = 0; const c = [0, 0, 0]; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const p = at(before, layer, x0 + 8 * x + i, y0 + 8 * y + j); a += p[3]; for (let k = 0; k < 3; k++) c[k] += p[k] * p[3]; }
      const g = at(now, layer, x1 + x, y1 + y); assert([...c.map((v) => v / a), a / 64].every((v, i) => Math.abs(v - g[i]) <= 3), `(${x}, ${y}) ${g}`);
    }
  });
  it("手动的、太大的、存不了的、参数不对的：不做、说一句，文档不变", async () => {
    const s = await painted(), was = state(s);
    eq(set(s, [0], { times: 200 }), undefined); eq(said(s), "canvasTooBig");
    eq(set(s, [0], { times: 2000 }), undefined); eq(said(s), "canvasCannotHold");
    for (const o of [{}, { times: 0 }, { times: 2, texel_density_scale: 2 }]) { eq(set(s, [0], o), undefined); assert(said(s).includes("densityScaleNotRight"), said(s)); }
    eq(state(s), was);
    manual(s); eq(set(s, [0], { times: 2 }), undefined); assert(said(s).includes("densityScaleManual"), said(s));
  });
  it("面搬进别的定义：倍数的列跟着，那边的政策没写读哪一列 = 补上；原来的面是 1；存了再开还在", async () => {
    const s = await painted(), OTHER = gid(7), IMG2 = gid(8);
    set(s, [1], { times: 2 });
    s.api.runGesture([
      { name: "document.asset.add", args: { asset: OTHER, type: "definitions", properties: { name: { value: "b" }, geometry_type: { value: "mesh" } } } },
      { name: "mesh.add_primitive", args: { asset: OTHER, kind: "box", frame: { o: [5, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
      { name: "paint.add_image", args: { asset: OTHER, new_image: IMG2, texel_density: 16 } },
    ]);
    const out = run(s, { name: "mesh.duplicate", args: { asset: ROOT, faces: Int32Array.of(1), dest: OTHER } }) as { faces: number[] };
    run(s, { name: "auto_uv.faces_arrived", args: { from: ROOT, dest: OTHER, faces: [...out.faces], moved: false } });
    const entry = (d: Document) => (d.reader.find(OTHER, ["uv_policy", "items", COL]) as { unwrap: Record<string, unknown> }).unwrap;
    eq(entry(s.d).texel_density_scale_attribute, "texel_density_scale"); eq(entry(s.d).texel_density, 16);
    const col = s.d.reader.table(OTHER, "face")!.column("texel_density_scale") as Float64Array; eq(J([...out.faces].map((f) => col[f])), "[2]"); eq(J(Array.from(col).slice(0, 6)), J([1, 1, 1, 1, 1, 1]));
    const again = await reopenWith(s, 200, 200, coords(200, 200)); eq(J(scaleCol(again.d)), J([1, 2, 1, 1, 1, 1])); eq(unwrapEntry(again.d).texel_density_scale_attribute, "texel_density_scale");
  });
});

describe("绘制工单第 66 刀：做之前问一句 yes / no", () => {
  it("弹窗：一句话、没有参数；继续 = 跑，取消 = 什么都没发生", async () => {
    const s = await painted(), was = state(s), dialog = openDialogModule(commandsThroughApi(s.d, s.api) as never);
    let ran = 0; const q = { title: "甲", text: "要继续吗？", yes: "继续" };
    eq(dialog.ask(q, () => { ran++; }), null); eq(J([dialog.now()!.question, dialog.now()!.note, dialog.now()!.fields]), J([q, null, []])); assert(dialog.ask(q, () => {}) !== null, "已经开着一扇");
    dialog.cancel(); eq(ran, 0); eq(dialog.now(), null);
    dialog.ask(q, () => { ran++; eq(dialog.now(), null, "先关窗再跑"); }); dialog.confirm(); eq(ran, 1); eq(state(s), was);
  });
  it("马后炮：改到要问的值 = 先不改、问；答应了才改，取消留着原来的；画布太大走同一句，答应了带着照做", () => {
    const adjusted: ApiCall[][] = []; let comments: { code: string }[] = [], big = false;
    const doc = { gestureOpen: false, topHistoryStep: () => 5, adjustLastGesture: (_: number, c: readonly ApiCall[]) => { adjusted.push([...c]); const agreed = (c[0].args as { allow_large_canvas?: boolean }).allow_large_canvas === true; comments = big && !agreed ? [{ code: "canvasTooBig", width: 5000, height: 5000, outcome: "canceled" } as never] : []; return big && !agreed ? null : 5; }, lastComments: () => comments, runGesture: () => {} };
    const asked: { q: { text: string }; run: () => string | null }[] = [], m = openLastStepEdit(doc, (q, run) => { asked.push({ q, run }); });
    const edit: LastStepEdit = { title: "乙", fields: [{ key: "n", def: { kind: "number", label: "n", def: 1, min: 0, max: 99, step: 1, scope: "session" } }], values: { n: 1 },
      changed: (v) => [{ name: "paint.resample", args: { asset: ROOT, uv_map: COL, texel_density: Number(v.n), filter: "nearest" } }], askFirst: (v) => (Number(v.n) > 10 ? { title: "乙", text: "多", yes: "继续" } : null) };
    m.offer(5, edit);
    m.change("n", 20); eq(adjusted.length, 0); eq(m.now()!.values.n, 1); asked.pop()!.run(); eq(adjusted.length, 1); eq(m.now()!.values.n, 20);
    big = true; m.change("n", 3); eq(m.now()!.values.n, 20); const a = asked.pop()!; assert(a.q.text.includes("5000 × 5000"), a.q.text); a.run(); eq(m.now()!.values.n, 3);
    m.change("n", 4); eq(asked.length, 0, "答应过这一份，不再问"); eq(m.now()!.values.n, 4);
  });
});
