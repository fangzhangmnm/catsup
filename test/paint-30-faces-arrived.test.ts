// test/paint-30-faces-arrived.test.ts —— 绘制工单第 30 刀的验收：face 到了另一个定义之后画跟过去（合并、炸开、做成组件），从统筹的命令这一层走。
// created 2026-12-13 by Claude Fable 5.2。Node，画画内核自带的软件的显卡接口；对照都是算出来的：
//   一张 face 搬到另一个定义之后，归它的每个 texel、每个配上的图层 = 源那张 image 里对着的图层在（x − 位移）那一格的字节，位移 = 这张 face 前后两份 uv 的差（整数）。
//   搭法：方块的每个顶点上各涂一笔不同的颜色（paint.stroke），所以每张 face 上的 texel 各不一样；face 的对应 = 管几何的命令抄的先后（存着的行号从小到大 → 新行从小到大）。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, type ApiCall } from "../src/systems/api/index.ts";
import { arrivalLayerDifferences, arrivalNewImages, pairLayers, paintLayers, paintReferenceLayer, readImageMapping } from "../src/systems/paint/index.ts";
import { readUvPolicyEntry } from "../src/systems/auto-uv/index.ts";
import { readModifiers } from "../src/systems/modifiers/index.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
import { areaCalls } from "../src/systems/select/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";

const ROOT = gid(1), SCENE = gid(2), A = gid(3), B = gid(4), IMG_A = gid(5), IMG_B = gid(6), NEW_IMG = gid(7), NEW_IMG2 = gid(8), NEW = gid(9), CHILD = gid(10), M1 = gid(11), M2 = gid(12);
const PA = gid(21), PB = gid(22), PN = gid(23), PC = gid(24), COL = "UVMap", DENSITY = 8;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;

type S = { d: Document; api: APIRegistry };
const run = (s: S, ...calls: ApiCall[]): unknown[] => s.api.runGesture(calls);
const said = (s: S): string => s.api.lastComments().map((c) => c.code).join(" ");
const alive = (d: Document, g: Guid, dom: string): number[] => { const t = d.reader.table(g, dom); const out: number[] = []; if (t) for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r); return out; };
const painting = (d: Document, image: Guid): Painting => d.reader.blob(image) as Painting;
const rowsOf = (d: Document, g: Guid) => readImageMapping((d.reader.find(g, []) as { image_mapping?: unknown } | undefined)?.image_mapping);
const imageOf = (d: Document, g: Guid): Guid | null => (rowsOf(d, g).find((x) => x.name === "color")?.image as Guid | undefined) ?? null;

/** 一个方块，摆在根里；paint = 开始画、每个顶点上涂一笔（颜色照顶点的行号和 salt）。 */
function box(s: S, asset: Guid, part: string, at: number, image: Guid | null, salt: number): void {
  run(s, { name: "part.add_child", args: { owner: ROOT, geometry_type: "mesh", new_asset: asset, new_part: part, placement: { position: [at, 0, 0] } } });
  run(s, { name: "mesh.add_primitive", args: { asset, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });
  if (image === null) return;
  run(s, { name: "paint.add_image", args: { asset, new_image: image, texel_density: DENSITY } });
  const P = s.d.reader.table(asset, "point")!.column("position");
  for (const p of alive(s.d, asset, "point")) {
    const color: [number, number, number] = [((p * 37 + salt) % 256) / 255, ((p * 91 + salt * 3) % 256) / 255, ((p * 53 + 17 + salt * 7) % 256) / 255];
    run(s, { name: "paint.stroke", args: { asset, tips: [P[3 * p] / 1e6, P[3 * p + 1] / 1e6, P[3 * p + 2] / 1e6, 0.45, 1], brush: { color, hardness: 1, accumulate: "max" } } });
  }
}
function fresh(): S {
  const d = withGeometryReadings(productDocument([], graphics)), s = { d, api: new APIRegistry(d, PRODUCT_API_MODULES) };
  run(s,
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } });
  return s;
}

/** 一个定义的这一列、每张活着的 face 的一圈角（拷贝）。 */
interface Uvs { readonly uv: Float64Array; readonly ring: Map<number, number[]>; /** 角 → 它的点的位置（当钥匙用）。 */ readonly at: Map<number, string> }
function uvsOf(d: Document, g: Guid): Uvs {
  const fc = d.reader.table(g, "face")!.column("corner") as Int32Array, cn = d.reader.table(g, "corner")!.column("next") as Int32Array, ring = new Map<number, number[]>();
  for (const f of alive(d, g, "face")) { const out: number[] = []; for (let c0 = fc[f], c = c0; ; ) { out.push(c); c = cn[c]; if (c === c0) break; } ring.set(f, out); }
  const cp = d.reader.table(g, "corner")!.column("point") as Int32Array, P = d.reader.table(g, "point")!.column("position"), at = new Map<number, string>();
  for (const r of ring.values()) for (const c of r) at.set(c, `${P[3 * cp[c]]},${P[3 * cp[c] + 1]},${P[3 * cp[c] + 2]}`);
  return { uv: Float64Array.from(d.reader.table(g, "corner")!.column(COL) as Float64Array), ring, at };
}
/** after 里的面 g 是 before 里的哪一张（照角的点的位置认；两份坐标一样的时候用）和位移。 */
function sameFace(before: Uvs, among: readonly number[], after: Uvs, g: number): [number, number] {
  const want = after.ring.get(g)!.map((c) => after.at.get(c)!).sort().join(";");
  const f = among.find((x) => before.ring.get(x)!.map((c) => before.at.get(c)!).sort().join(";") === want);
  if (f === undefined) throw new Error(`面 ${g} 在原来那一份里找不到位置一样的面`);
  const a = before.ring.get(f)!, b = after.ring.get(g)!, c0 = a.find((c) => before.at.get(c) === after.at.get(b[0]))!;
  const dx = after.uv[2 * b[0]] - before.uv[2 * c0], dy = after.uv[2 * b[0] + 1] - before.uv[2 * c0 + 1];
  assert(Number.isInteger(dx) && Number.isInteger(dy), `面 ${f} → ${g}：位移是整数（${dx}, ${dy}）`);
  for (const c of b) { const o = a.find((x) => before.at.get(x) === after.at.get(c))!; assert(Math.abs(after.uv[2 * c] - before.uv[2 * o] - dx) < 1e-9 && Math.abs(after.uv[2 * c + 1] - before.uv[2 * o + 1] - dy) < 1e-9, `面 ${f} → ${g}：每个角位移一样`); }
  return [dx, dy];
}
/** 一张 image 的每个图层（从下到上）的字节。 */
interface Pixels { readonly width: number; readonly height: number; readonly layers: { readonly id: number; readonly name: string; readonly bytes: Uint8ClampedArray }[] }
function pixelsOf(d: Document, image: Guid): Pixels {
  const p = painting(d, image), k = p.kernel!, { width, height } = p.size()!;
  return { width, height, layers: p.layers()!.map((l) => ({ id: l.id, name: l.name, bytes: k.layerTiles.getRegion(l.id, 0, 0, width, height).slice() })) };
}
const texel = (px: Pixels, layer: number, x: number, y: number): string => (x < 0 || y < 0 || x >= px.width || y >= px.height ? "0,0,0,0" : Array.from(px.layers[layer].bytes.subarray(4 * (y * px.width + x), 4 * (y * px.width + x) + 4)).join(","));
const J = (x: unknown): string => JSON.stringify(x, (_k, v) => (ArrayBuffer.isView(v) ? Array.from(v as unknown as ArrayLike<number>) : v));

/** 面 f（在 before 那一份里）到面 g（在 after 那一份里）的位移：每个角都差同一个整数。 */
function shiftOf(before: Uvs, f: number, after: Uvs, g: number): [number, number] {
  const a = before.ring.get(f)!, b = after.ring.get(g)!;
  eq(b.length, a.length, `面 ${f} → ${g}：一圈角一样多`);
  const dx = after.uv[2 * b[0]] - before.uv[2 * a[0]], dy = after.uv[2 * b[0] + 1] - before.uv[2 * a[0] + 1];
  assert(Number.isInteger(dx) && Number.isInteger(dy), `面 ${f} → ${g}：位移是整数（${dx}, ${dy}）`);
  a.forEach((c, i) => assert(Math.abs(after.uv[2 * b[i]] - before.uv[2 * c] - dx) < 1e-9 && Math.abs(after.uv[2 * b[i] + 1] - before.uv[2 * c + 1] - dy) < 1e-9, `面 ${f} → ${g}：每个角位移一样`));
  return [dx, dy];
}
/** dest 这个定义里，faces（dest 的面 → [源的面在源 image 里的位移 dx, dy]）归它们的每个 texel：image 的 layer 那一层 = source 的 sourceLayer 那一层在（x − dx, y − dy）的字节
 *  （sourceLayer = null：空白）。交回对过几个 texel。 */
function checkFaces(d: Document, dest: Guid, now: Pixels, layer: number, source: Pixels | null, sourceLayer: number | null, faces: ReadonlyMap<number, [number, number]>): number {
  const owners = texelOwnersOf(d).of(dest, COL)!;
  let n = 0, colored = 0;
  for (let y = 0; y < owners.height; y++) for (let x = 0; x < owners.width; x++) {
    const p = owners.blockAt(x, y);
    if (p < 0) continue;
    const f = owners.blockFaces[p].find((g) => faces.has(g));
    if (f === undefined) continue;
    const [dx, dy] = faces.get(f)!, got = texel(now, layer, x, y), want = source && sourceLayer !== null ? texel(source, sourceLayer, x - dx, y - dy) : "0,0,0,0";
    if (got !== want) throw new Error(`${dest} 的面 ${f} 的 texel (${x}, ${y})，图层 ${now.layers[layer].name} = ${got}，该是 (${x - dx}, ${y - dy}) 的 ${want}`);
    n++; if (got !== "0,0,0,0") colored++;
  }
  assert(n > 0, "对过 texel");
  if (source && sourceLayer !== null) assert(colored > 0, "搬过来的 texel 里有画");
  return n;
}
const undoRedo = (s: S, back: () => string): void => {
  const after = back();
  assert(s.api.undo(), "能撤销");
  const before = back();
  assert(before !== after, "撤销之后不一样");
  assert(s.api.redo(), "能重做");
  eq(back(), after, "重做回来一样");
};

describe("face 到了另一个定义之后画跟过去（绘制工单第 30 刀）", () => {
  it("合并进这个（part.join），两边都画过：搬来的 face 的 texel 逐字节进了留下那一个的 image；原来的 face 一个 texel 不变；源不变；撤销重做", () => {
    const s = fresh(); box(s, A, PA, 0, IMG_A, 0); box(s, B, PB, 3, IMG_B, 100);
    eq(arrivalNewImages(s.d.reader, B, A), 0, "两边都画过：不用新建 image");
    eq(J(arrivalLayerDifferences(s.d.reader, B, A)), "[]", "图层设置一样：不用问");
    const a0 = uvsOf(s.d, A), b0 = uvsOf(s.d, B), pa0 = pixelsOf(s.d, IMG_A), pb0 = pixelsOf(s.d, IMG_B), old = alive(s.d, A, "face"), src = alive(s.d, B, "face");
    run(s, { name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [] } });
    assert(said(s).includes("paintCarried"), `说了画跟过去了（${said(s)}）`);
    const a1 = uvsOf(s.d, A), pa1 = pixelsOf(s.d, IMG_A), came = alive(s.d, A, "face").filter((f) => !old.includes(f));
    eq(came.length, src.length, "B 的每张面都到了 A");
    eq(painting(s.d, IMG_A).layers()!.length, 1, "两边各一层 = 并进那一层");
    // 原来的面：位置没动、texel 没变
    const stay = new Map<number, [number, number]>();
    for (const f of old) { eq(J(shiftOf(a0, f, a1, f)), "[0,0]", `A 原来的面 ${f} 没挪`); stay.set(f, [0, 0]); }
    checkFaces(s.d, A, pa1, 0, pa0, 0, stay);
    // 搬来的面：整格位移、逐字节
    const moved = new Map<number, [number, number]>();
    came.forEach((f, i) => moved.set(f, shiftOf(b0, src[i], a1, f)));
    checkFaces(s.d, A, pa1, 0, pb0, 0, moved);
    eq(J(pixelsOf(s.d, IMG_B)), J(pb0), "B 的 image 一个字节不变");
    undoRedo(s, () => J([uvsOf(s.d, A).uv, pixelsOf(s.d, IMG_A)]));
    // 手势工单（2026-12-15）：画过的物体上合并之后，马后炮换参数重做照样能用——元婴不留命令、不重跑，那一步撤掉、照新的一串做一遍
    const joined = J([uvsOf(s.d, A).uv, pixelsOf(s.d, IMG_A)]), top = s.api.topHistoryStep()!;
    const next = s.api.adjustLastGesture(top, [{ name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [], weld: 0.001 } }]);
    assert(next !== null && next !== top, "换了参数重做 = 新的一步顶替");
    assert(said(s).includes("paintCarried"), `重做的那一遍画也跟过去了（${said(s)}）`);
    eq(J([uvsOf(s.d, A).uv, pixelsOf(s.d, IMG_A)]), joined, "两个方块隔着 3、焊不上：uv 和画和头一遍一样");
    eq(J(pixelsOf(s.d, IMG_B)), J(pb0), "B 的 image 一个字节不变");
    assert(s.api.undo(), "能撤销"); eq(J(pixelsOf(s.d, IMG_A)), J(pa0), "撤一步 = 合并之前（历史没有多出一步）");
    assert(s.api.redo(), "能重做"); eq(J([uvsOf(s.d, A).uv, pixelsOf(s.d, IMG_A)]), joined);
  });

  it("留下的那一个没画过：照语义新建一张 image（GUID 从 new_images 取）、uv_policy 的条目跟着 UV map 抄过来；不给 GUID = 整条不做", () => {
    const s = fresh(); box(s, A, PA, 0, null, 0); box(s, B, PB, 3, IMG_B, 100);
    eq(arrivalNewImages(s.d.reader, B, A), 1, "要新建一张");
    const b0 = uvsOf(s.d, B), pb0 = pixelsOf(s.d, IMG_B), old = alive(s.d, A, "face"), src = alive(s.d, B, "face");
    run(s, { name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [] } });
    assert(said(s).includes("needImageGuids"), `没给 GUID：说了 needImageGuids（${said(s)}）`);
    eq(alive(s.d, A, "face").length, old.length, "整条没做");
    run(s, { name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [], arrival_options: { paint: { new_images: [NEW_IMG, NEW_IMG2] } } } });
    eq(imageOf(s.d, A), NEW_IMG, "A 的 color 那一行带着新的 image");
    assert(!s.d.reader.has(NEW_IMG2), "多给的 GUID 没用");
    const entry = readUvPolicyEntry((s.d.reader.find(A, []) as { uv_policy?: unknown }).uv_policy, COL);
    assert(entry !== "unreadable" && entry.entry?.method === "per_face" && entry.entry.density === DENSITY, "uv_policy 的条目抄过来了");
    const a1 = uvsOf(s.d, A), pa1 = pixelsOf(s.d, NEW_IMG), came = alive(s.d, A, "face").filter((f) => !old.includes(f));
    const moved = new Map<number, [number, number]>();
    came.forEach((f, i) => moved.set(f, shiftOf(b0, src[i], a1, f)));
    checkFaces(s.d, A, pa1, 0, pb0, 0, moved);
    for (const f of old) assert(a1.ring.get(f)!.every((c) => Number.isNaN(a1.uv[2 * c])), `A 原来没画过的面 ${f} 照旧没有 uv（尽量懒）`);
  });

  it("参考层：那边新建的画照源的设上（配到哪一层就是哪一层）；并进已经画过的 = 照那一张自己的，不动（绘制工单第 94 刀重新打开的第 1 处）", () => {
    const s = fresh(); box(s, A, PA, 0, null, 0); box(s, B, PB, 3, IMG_B, 100);
    const line = (run(s, { name: "paint.add_layer", args: { asset: B, name: "线" } })[0] as { layer: number }).layer;
    run(s, { name: "paint.set_reference_layer", args: { asset: B, layer: line } }); eq(paintReferenceLayer(s.d.reader, B), line);
    run(s, { name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [], arrival_options: { paint: { new_images: [NEW_IMG] } } } });
    eq(imageOf(s.d, A), NEW_IMG, `新建了（${said(s)}）`);
    const ref = paintReferenceLayer(s.d.reader, A);
    eq(paintLayers(s.d.reader, A)!.find((l) => l.id === ref)?.name, "线", "新建的画的参考层 = 配到「线」的那一层");
    assert(s.api.undo()); eq(paintReferenceLayer(s.d.reader, B), line, "撤销：源的照旧");
    // 并进已经画过的：A 自己没设参考层，进来之后照旧没有
    const t = fresh(); box(t, A, PA, 0, IMG_A, 0); box(t, B, PB, 3, IMG_B, 100);
    const l2 = (run(t, { name: "paint.add_layer", args: { asset: B, name: "线" } })[0] as { layer: number }).layer;
    run(t, { name: "paint.set_reference_layer", args: { asset: B, layer: l2 } });
    run(t, { name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [] } });
    eq(imageOf(t.d, A), IMG_A); eq(paintReferenceLayer(t.d.reader, A), null, "并进已有的画：照它自己的（没设）");
  });

  it("炸开进放不下几何的一层（根是 empty）：几何进新建的子物体，画进它的新 image", () => {
    const s = fresh(); box(s, B, PB, 3, IMG_B, 100);
    const b0 = uvsOf(s.d, B), pb0 = pixelsOf(s.d, IMG_B), src = alive(s.d, B, "face");
    run(s, { name: "part.explode", args: { owner: ROOT, parts: [PB], new_parts: [], new_child_assets: [CHILD], new_child_parts: [PC], arrival_options: { paint: { new_images: [NEW_IMG] } } } });
    assert(s.d.reader.has(CHILD) && imageOf(s.d, CHILD) === NEW_IMG, `子物体带着新的 image（${said(s)}）`);
    const c1 = uvsOf(s.d, CHILD), came = alive(s.d, CHILD, "face"), moved = new Map<number, [number, number]>();
    came.forEach((f, i) => moved.set(f, shiftOf(b0, src[i], c1, f)));
    checkFaces(s.d, CHILD, pixelsOf(s.d, NEW_IMG), 0, pb0, 0, moved);
  });

  it("做成组件（selection.create_parent，选着三张面）：分出来的一块带着自己的画；原来那一个重排压紧、画跟着；修改器照旧跟着", () => {
    const s = fresh(); box(s, A, PA, 0, IMG_A, 0);
    run(s, ...addModifierCalls(A, "mirror", M1, { axis: "x" }, "positive"));
    const faces = alive(s.d, A, "face"), go = faces.slice(0, 3);
    run(s, ...areaCalls(s.d.reader, SCENE, [PA], { point: [], edge: [], face: go }, "replace"));
    const a0 = uvsOf(s.d, A), pa0 = pixelsOf(s.d, IMG_A);
    run(s, { name: "selection.create_parent", args: { scene: SCENE, active_path: [PA], new_asset: NEW, new_part: PN, arrival_options: { paint: { new_images: [NEW_IMG] }, modifier: { new_modifiers: [M2] } } } });
    assert(s.d.reader.has(NEW), `做成了（${said(s)}）`);
    eq(imageOf(s.d, NEW), NEW_IMG, "新的定义带着新的 image");
    const mods = readModifiers((s.d.reader.find(NEW, []) as { modifiers?: never }).modifiers);
    assert(mods !== "unreadable" && mods.length === 1, "修改器抄过去了（经同一套声明）");
    // 新的那一块：三张面的 texel 来自原来的 image
    const n1 = uvsOf(s.d, NEW), came = alive(s.d, NEW, "face"), moved = new Map<number, [number, number]>();
    eq(came.length, go.length, "三张面到了新的定义");
    for (const f of came) moved.set(f, sameFace(a0, go, n1, f));
    checkFaces(s.d, NEW, pixelsOf(s.d, NEW_IMG), 0, pa0, 0, moved);
    // 原来那一个：剩下的面重排过、画跟着、画布不比原来大
    const a1 = uvsOf(s.d, A), pa1 = pixelsOf(s.d, IMG_A), stay = new Map<number, [number, number]>(), left = alive(s.d, A, "face");
    eq(left.length, faces.length - go.length, "原来那一个少了三张面");
    for (const f of left) stay.set(f, sameFace(a0, faces.filter((x) => !go.includes(x)), a1, f));   // 删面之后行号会变：照位置认
    checkFaces(s.d, A, pa1, 0, pa0, 0, stay);
    assert(pa1.width * pa1.height < pa0.width * pa0.height, `原来的 image 裁小了（${pa0.width}×${pa0.height} → ${pa1.width}×${pa1.height}）`);
    const owners = texelOwnersOf(s.d).of(A, COL)!;
    eq(J([pa1.width, pa1.height]), J([owners.width, owners.height]), "画布 = 重排之后的范围");
    undoRedo(s, () => J([s.d.reader.has(NEW), uvsOf(s.d, A).uv, pixelsOf(s.d, IMG_A)]));
  });

  it("图层「全部新建图层」：搬来的画进了新建的一层，现成的那一层在这些格上是空白", () => {
    const s = fresh(); box(s, A, PA, 0, IMG_A, 0); box(s, B, PB, 3, IMG_B, 100);
    const b0 = uvsOf(s.d, B), pb0 = pixelsOf(s.d, IMG_B), old = alive(s.d, A, "face"), src = alive(s.d, B, "face");
    eq(pairLayers(painting(s.d, IMG_B).layers()!, painting(s.d, IMG_A).layers()!, "all_new").created, 1, "配对表：全部新建");
    run(s, { name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [], arrival_options: { paint: { layers: "all_new" } } } });
    const a1 = uvsOf(s.d, A), pa1 = pixelsOf(s.d, IMG_A), came = alive(s.d, A, "face").filter((f) => !old.includes(f)), moved = new Map<number, [number, number]>();
    eq(pa1.layers.length, 2, `多了一层（${said(s)}）`);
    came.forEach((f, i) => moved.set(f, shiftOf(b0, src[i], a1, f)));
    checkFaces(s.d, A, pa1, 1, pb0, 0, moved);
    checkFaces(s.d, A, pa1, 0, null, null, moved);
  });

  it("arrival_options 的键不是声明了的模块 = 整条不做", () => {
    const s = fresh(); box(s, A, PA, 0, null, 0); box(s, B, PB, 3, null, 0);
    const n = alive(s.d, A, "face").length;
    run(s, { name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [], arrival_options: { pain: {} } } });
    assert(said(s).includes("badArgs"), `说了 badArgs（${said(s)}）`);
    eq(alive(s.d, A, "face").length, n, "没做");
    run(s, { name: "part.join", args: { owner: ROOT, into: PA, parts: [PB], new_parts: [] } });
    eq(alive(s.d, A, "face").length, 2 * n, "两边都没画过：照常合并");
  });
});
