// test/paint-89-resample.test.ts —— 绘制工单第 89 刀：改分辨率（paint.resample、paint.scale_atlas、uv.scale、画的底座的 scale）和它的弹窗。
// created 2026-12-17 by Claude Opus 5.5。搭法照 test/paint-29-receive-repack.test.ts；对照都是从做之前的像素算出来的，不抄期望值。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import { canvasGrewTooBig } from "../src/user-space/tools/paint/brush.ts";
import { openDialogModule } from "../src/user-space/interaction/dialog.ts";
import type { LastStepEdit } from "../src/user-space/tools/tool.ts";
import { resampleEdit, type ResampleChoices } from "../src/user-space/interaction/object-sections/resample.ts";
import { readyPaintImage, RESAMPLE_FILTERS } from "../src/systems/paint/index.ts";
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
const entry = (d: Document) => (d.reader.find(ROOT, ["uv_policy", "items", COL]) as { unwrap: { texel_density: number } }).unwrap.texel_density;
const resample = (s: Scene, texel_density: number, filter: string) => run(s, { name: "paint.resample", args: { asset: ROOT, uv_map: COL, texel_density, filter } }) as { faces: number; width: number; height: number } | undefined;
const scaleAtlas = (s: Scene, width: number, filter: string) => run(s, { name: "paint.scale_atlas", args: { asset: ROOT, uv_map: COL, width, filter } }) as { width: number; height: number } | undefined;
/** 面 f 的 chart 左上角（取整到格），宽高。 */
const corner = (d: Document, f: number): [number, number, number, number] => {
  const uv = uvOf(d), r = ringOf(d, f), us = r.map((c) => uv[2 * c]), vs = r.map((c) => uv[2 * c + 1]), x = Math.round(Math.min(...us)), y = Math.round(Math.min(...vs));
  return [x, y, Math.round(Math.max(...us)) - x, Math.round(Math.max(...vs)) - y];
};
/** 现在每一格归谁，抄下来；画布外面 = −1。 */
const snapOwner = (d: Document): ((x: number, y: number) => number) => { const o = ownersOf(d), w = o.width, h = o.height, a = Int32Array.from(o.owner, (b) => (b === o.nobody ? -1 : b)); return (x, y) => (x < w && y < h ? a[y * w + x] : -1); };
/** 几个 texel 照 alpha 加权平均。 */
function mean(px: number[][]): number[] {
  const a = px.reduce((s, p) => s + p[3], 0);
  return a === 0 ? [0, 0, 0, 0] : [...[0, 1, 2].map((c) => px.reduce((s, p) => s + p[c] * p[3], 0) / a), a / px.length];
}
const near = (a: number[], b: number[], by: number): boolean => a.every((v, i) => Math.abs(v - b[i]) <= by);
async function painted(): Promise<Scene> { const s = scene(), o = ownersOf(s.d); return reopenWith(s, o.width + 9, o.height + 7, coords(o.width + 9, o.height + 7)); }
const manual = (s: Scene): Scene => { run(s, { name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "manual" } }); return s; };

describe("绘制工单第 89 刀：改分辨率，自动的 UV map（paint.resample）", () => {
  it("放大两倍（像素）再缩回来：每张面的画逐字节回来；密度记进政策；画布 = 占着的范围，chart 外面是空的；一步撤销逐字节回来", async () => {
    const s = await painted(), before = layersOf(s.d), uv0 = uvOf(s.d), c0 = [0, 1, 2, 3, 4, 5].map((f) => corner(s.d, f));
    const up = resample(s, 2 * DENSITY, "nearest");
    assert(up !== undefined, `做了（${said(s)}）`);
    eq(up!.faces, 6); eq(entry(s.d), 2 * DENSITY);
    const big = layersOf(s.d), o = ownersOf(s.d);
    eq(J([big.width, big.height, up!.width, up!.height]), J([o.width, o.height, o.width, o.height]));
    big.layers.forEach((_, layer) => {
      for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) if (o.blockAt(x, y) < 0) eq(J(at(big, layer, x, y)), "[0,0,0,0]", `没人占的 (${x}, ${y})`);
      for (let f = 0; f < 6; f++) { const [x1, y1, w, h] = corner(s.d, f), [x0, y0] = c0[f]; eq(w, 2 * DENSITY); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) eq(J(at(big, layer, x1 + x, y1 + y)), J(at(before, layer, x0 + (x >> 1), y0 + (y >> 1))), `面 ${f} (${x}, ${y})`); }
    });
    s.d.undo();
    const back = layersOf(s.d);
    eq(J([back.width, back.height]), J([before.width, before.height])); eq(J(uvOf(s.d)), J(uv0)); eq(entry(s.d), DENSITY);
    back.layers.forEach((L, i) => assert(J(L) === J(before.layers[i]), `撤销：图层 ${i}`));
    s.d.redo();
    resample(s, DENSITY, "nearest");
    const small = layersOf(s.d);
    for (let f = 0; f < 6; f++) { const [x1, y1, w, h] = corner(s.d, f), [x0, y0] = c0[f]; for (let layer = 0; layer < 2; layer++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) eq(J(at(small, layer, x1 + x, y1 + y)), J(at(before, layer, x0 + x, y0 + y)), `缩回来：面 ${f} (${x}, ${y})`); }
  });
  it("平滑缩到四分之一、八分之一：每一格 = 原来那一块 texel 的平均（不漏）", async () => {
    for (const n of [4, 8]) {
      const s = await painted(), before = layersOf(s.d), c0 = [0, 1, 2, 3, 4, 5].map((f) => corner(s.d, f));
      resample(s, DENSITY / n, "area");
      const now = layersOf(s.d);
      for (let f = 0; f < 6; f++) { const [x1, y1, w, h] = corner(s.d, f), [x0, y0] = c0[f]; eq(w, DENSITY / n); for (let layer = 0; layer < 2; layer++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const px: number[][] = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) px.push(at(before, layer, x0 + n * x + i, y0 + n * y + j));
        const got = at(now, layer, x1 + x, y1 + y), want = mean(px); assert(near(got, want, 2.5), `÷${n} 面 ${f} (${x}, ${y})：${got} ≠ ${want}`);
      } }
    }
  });
  it("没有位置的面照旧没有位置；一张都没有 = 不做、说一句", async () => {
    const s = await painted();
    run(s, { name: "uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(2, 5) } });
    eq(resample(s, 2 * DENSITY, "linear")!.faces, 4);
    const uv = uvOf(s.d); for (const f of [2, 5]) assert(ringOf(s.d, f).every((c) => Number.isNaN(uv[2 * c])), `面 ${f}`);
    run(s, { name: "uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(0, 1, 3, 4) } });
    eq(resample(s, DENSITY, "linear"), undefined); eq(said(s), "noFacesWithUvs");
  });
  it("太大、手动的 UV map：不做、说一句，文档不变", async () => {
    const s = await painted(), was = J([uvOf(s.d), paintingOf(s.d).size(), entry(s.d)]);
    eq(resample(s, 4000, "area"), undefined); eq(said(s), "canvasTooBig"); eq(J([uvOf(s.d), paintingOf(s.d).size(), entry(s.d)]), was);
    manual(s); eq(resample(s, 64, "area"), undefined); assert(said(s).includes("uvPolicyManual"), said(s));
  });
});

describe("绘制工单第 89 刀：改分辨率，手动的 UV map（paint.scale_atlas）", () => {
  it("uv 只乘倍数；像素放大 = 一格变几格，面外面的清空，画布照给的宽；再缩回来面里逐字节一样；一步撤销逐字节回来", async () => {
    const W = 300, H = 270, s = manual(await reopenWith(scene(), W, H, coords(W, H))), before = layersOf(s.d), uv0 = uvOf(s.d), o0 = snapOwner(s.d);
    eq(J(scaleAtlas(s, 2 * W, "nearest")), J({ faces: 6, width: 2 * W, height: 2 * H }));
    uvOf(s.d).forEach((v, i) => eq(v, 2 * uv0[i]));
    const big = layersOf(s.d); eq(J([big.width, big.height]), J([2 * W, 2 * H]));
    for (let layer = 0; layer < 2; layer++) for (let y = 0; y < 2 * H; y++) for (let x = 0; x < 2 * W; x++) { const g = at(big, layer, x, y), want = o0(x >> 1, y >> 1) < 0 ? [0, 0, 0, 0] : at(before, layer, x >> 1, y >> 1); if (J(g) !== J(want)) throw new Error(`放大：(${x}, ${y}) ${g} ≠ ${want}`); }
    scaleAtlas(s, W, "nearest");
    const back = layersOf(s.d); eq(J([back.width, back.height]), J([W, H])); eq(J(uvOf(s.d)), J(uv0));
    for (let layer = 0; layer < 2; layer++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (o0(x, y) >= 0 && J(at(back, layer, x, y)) !== J(at(before, layer, x, y))) throw new Error(`缩回来：(${x}, ${y})`);
    s.d.undo(); s.d.undo();
    const b0 = layersOf(s.d); eq(b0.width, W); assert(J(b0.layers) === J(before.layers), "撤销放大"); eq(J(uvOf(s.d)), J(uv0));
    eq(scaleAtlas(s, W, "bicubic"), undefined); eq(said(s), "sameSize");
  });
});

describe("绘制工单第 89 刀：每种取样、两种 UV 都一样", () => {
  it("一张面一个颜色（半透明）、有斜边、转过的 chart：放大缩小之后归它的每一格还是那个颜色——边上不掺空白、不掺旁边的", async () => {
    for (const hand of [false, true]) for (const filter of RESAMPLE_FILTERS) for (const k of [0.25, 0.4, 0.5, 1.5, 2]) {
      const s0 = scene();
      // 四个角的点挪歪：六张面都成了斜边的四边形
      run(s0, { name: "mesh.move_points", args: { asset: ROOT, points: Int32Array.of(0, 2, 5, 7), new_positions: Float64Array.of(0.2, 0.1, 0, 0.8, 1.3, 0.1, 0.7, 0.2, 1.4, -0.3, 0.9, 1.1) } });
      eq(said(s0), "", "挪歪");
      run(s0, { name: "paint.unwrap_pack_remap", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(0, 1, 2, 3, 4, 5), filter: "nearest" } });
      const o0 = ownersOf(s0.d), colors = o0.blockFaces.map((_, p) => [40 * p + 10, 250 - 30 * p, 17 * p, 128]), faceOf = o0.blockFaces.map((f) => f[0]), owner = Int32Array.from(o0.owner, (b) => (b === o0.nobody ? -1 : b)), w0 = o0.width, h0 = o0.height;
      const s = await reopenWith(s0, w0, h0, () => { const b = new Uint8ClampedArray(4 * w0 * h0); owner.forEach((p, i) => { if (p >= 0) b.set(colors[p], 4 * i); }); return b; });
      if (hand) manual(s);
      const out = hand ? scaleAtlas(s, Math.round(w0 * k), filter) : resample(s, DENSITY * k, filter);
      assert(out !== undefined, said(s));
      const L = layersOf(s.d), o = ownersOf(s.d); let bad = 0, n = 0, first = "";
      for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) { const p = o.blockAt(x, y); if (p < 0) continue; n++; const g = at(L, 0, x, y), want = colors[faceOf.indexOf(o.blockFaces[p][0])]; if (!near(g, want, 1.01)) { bad++; first ||= `(${x}, ${y}) ${g} ≠ ${want}`; } }
      eq(bad, 0, `${hand ? "手动" : "自动"} ${filter} ×${k}：${bad} / ${n} 格不对，${first}`);
    }
  });
});

describe("绘制工单第 89 刀：弹窗", () => {
  const choices = (): ResampleChoices => ({ filter: RESAMPLE_FILTERS[0] });
  it("改一格从原来的样子重做、确定是一步、取消像没做过；命令说做不了 = 弹窗里写为什么、按确定不收", async () => {
    const s = await painted(), was = J([uvOf(s.d), paintingOf(s.d).size()]), dialog = openDialogModule(commandsThroughApi(s.d, s.api) as never), open = () => { const e = resampleEdit(s.d.reader, ROOT, COL, choices()); if (typeof e === "string") throw new Error(e); eq(dialog.open(e), null); };
    open(); dialog.change("times", "4"); dialog.change("times", "2");
    eq(entry(s.d), 2 * DENSITY); eq(dialog.now()!.note, null);
    const { width, height } = paintingOf(s.d).size()!; assert(String(dialog.now()!.computed[0].value).endsWith(`→ ${width} × ${height}`), String(dialog.now()!.computed[0].value));
    dialog.change("size", 1700); eq(dialog.now()!.note, null); assert(dialog.now()!.question?.text.includes("要继续吗") === true, "太大 = 问一句"); dialog.change("size", 900000); assert(dialog.now()!.note?.includes("存不了") === true, String(dialog.now()!.note)); eq(dialog.confirm().closed, false);
    dialog.cancel(); eq(J([uvOf(s.d), paintingOf(s.d).size()]), was);
    open(); dialog.change("times", "2"); eq(dialog.confirm().closed, true); s.d.undo(); eq(J([uvOf(s.d), paintingOf(s.d).size()]), was);
    eq(resampleEdit(s.d.reader, ROOT, COL, choices()) instanceof Object && (resampleEdit(s.d.reader, ROOT, COL, choices()) as LastStepEdit).values.filter, "bicubic", "自动的默认");
    manual(s); open(); eq(dialog.now()!.values.filter, "bicubic", "手动的默认 = 画画软件的默认"); assert(dialog.now()!.note !== null, "手动、没改 = 没有要做的"); dialog.change("times", "2"); eq(dialog.now()!.note, null);
    const W = paintingOf(s.d).size()!.width; dialog.cancel(); eq(W, 2 * paintingOf(s.d).size()!.width);
  });
});

describe("绘制工单第 89 刀：画一笔把画布撑过上限，提示一句", () => {
  it("只在长过去的那一下说", async () => {
    const s = await painted(), ask = () => canvasGrewTooBig({ reader: s.d.reader } as never, ROOT, "color"), grow = (width: number, height: number) => run(s, { name: "document.asset.edit_blob", args: { asset: IMAGE, edit: { op: "resize", width, height } } });
    let after = ask(); grow(4096, 4096); eq(after(), undefined, "正好到上限");
    after = ask(); grow(4096, 4100); assert(after()?.includes("4096 × 4100") === true, String(after()));
    after = ask(); grow(4096, 4200); eq(after(), undefined, "已经过了，不再说");
  });
});
