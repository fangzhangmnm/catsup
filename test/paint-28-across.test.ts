// test/paint-28-across.test.ts —— 绘制工单第 28 刀的验收：两张 image 之间搬 texel（整数位移 = 逐字节拷贝）、图层照名字配（best effort）、元婴的 document.asset.edit_blob 的 read。
// created 2026-12-13 by Claude Fable 5.2。Node，画画内核自带的软件的显卡接口；对照都是算出来的（照 test/paint-29-receive-repack.test.ts 的搭法）。
//   搭法：一个方块 ROOT 画在 TARGET 上；另一个方块 OTHER 画在 SOURCE 上（只为了有第二张 image）。ROOT 的面 3、4 摊回左上角 = 像从别的定义带着那边的 uv 搬来的，
//   它们的 texel 当成住在 SOURCE 里。测试自己登记一条命令 test.receive_from = remapBefore → auto_uv.receive → remapTexels(…, from)（第 30 刀接的就是这三句）。
//   · 收下之后：面 3、4 在 TARGET 里归它的每个 texel、每个配上的图层 = SOURCE 里对着的图层在（x − 位移）那一格，逐字节（落在 SOURCE 画布外面 = 空白）；
//     没配上的目的图层在这些格上是空白；别的 texel 一个字节不变；SOURCE 一个字节不变；撤销一步回到之前（uv、图层、像素）。
//   · 图层：两边都只有一层 = 并进那一层（名字不看）；多层照名字配，没配上的在目的最上面新建同名的一层（混合模式、不透明度照源），现在的那个图层不换；
//     配上了而混合模式不一样 = 照目的的，名字交回在 differing 里。
//   · 搬完把 SOURCE 和 OTHER 删掉：TARGET 照常撤销、重做、存。
//   · document.asset.edit_blob 的 read：不在这个文件里、没有内容、就是被改的那一样、写了两遍 = 拒；画的包装：read 里那一样不是画、图层 id 不对 = 拒；拒了文档不变。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, defineCommand, type ApiCommandMap, type ApiModule, type CallResult, type CommandContext, type InferArgs } from "../src/systems/api/index.ts";
import { version } from "../src/backward-compatibility/index.ts";
import { pairLayers, readyPaintImage } from "../src/systems/paint/index.ts";
import { imagesOn, remapBefore, remapShiftsOf, remapTexels } from "../src/systems/paint/remap.ts";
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

const ROOT = gid(1), TARGET = gid(2), OTHER = gid(3), SOURCE = gid(4), COL = "UVMap", DENSITY = 8;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;

// ---- 测试自己的一条命令（不进 ApiCommandMap；照 test/api-registry.test.ts 的做法自己立一张表）
const P_RECEIVE = {
  asset: { schema: { kind: "guid" } }, uv_map: { schema: { kind: "string" } }, faces: { schema: { kind: "numbers", of: "i32" } },
  image: { schema: { kind: "guid" } }, from_image: { schema: { kind: "guid" } },
} as const;
type TestCommandMap = ApiCommandMap & { "test.receive_from": InferArgs<typeof P_RECEIVE> };
const RECEIVE = defineCommand({
  name: "test.receive_from", doc: "auto_uv.receive, then the texels of the given faces come from another image.", params: P_RECEIVE,
  run(ctx: CommandContext, a) {
    const C = "test.receive_from", before = remapBefore(ctx, a.asset, a.uv_map);
    const done: CallResult = ctx.call("auto_uv.receive", { asset: a.asset, uv_map: a.uv_map, faces: a.faces });
    if (!done.done) throw new Error("auto_uv.receive did nothing");
    const faces = new Set(Array.from(a.faces));
    return remapTexels(ctx, C, a.asset, before, a.uv_map, faces, imagesOn(ctx.reader, a.asset, a.uv_map), remapShiftsOf(done.out as { readonly [k: string]: unknown }), { faces, images: new Map([[a.image, a.from_image]]) });
  },
});
const TEST: ApiModule = { prefix: "test", version: version(1, 0, 0), layer: "system", commands: [RECEIVE] };
type TestCall = { [N in keyof TestCommandMap]: { readonly name: N; readonly args?: TestCommandMap[N] } }[keyof TestCommandMap];
interface TestRegistry extends Omit<APIRegistry, "runGesture"> { runGesture(commands: readonly TestCall[]): unknown[] }
const registry = (d: Document): TestRegistry => new APIRegistry(d, [...PRODUCT_API_MODULES, TEST]) as unknown as TestRegistry;

type Scene = { d: Document; api: TestRegistry };
const run = (s: Scene, call: TestCall): unknown => s.api.runGesture([call])[0];
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");
const painting = (d: Document, image: Guid): Painting => d.reader.blob(image) as Painting;
const ownersOf = (d: Document) => { const o = texelOwnersOf(d).of(ROOT, COL); if (!o) throw new Error("no texel owners"); return o; };
const uvOf = (d: Document): Float64Array => Float64Array.from(d.reader.table(ROOT, "corner")!.column(COL) as Float64Array);
const J = (x: unknown): string => JSON.stringify(x, (_k, v) => (v instanceof Float64Array || v instanceof Int32Array || v instanceof Uint8ClampedArray ? Array.from(v) : v));

function ringOf(d: Document, f: number): number[] {
  const fc = d.reader.table(ROOT, "face")!.column("corner") as Int32Array, cn = d.reader.table(ROOT, "corner")!.column("next") as Int32Array, out: number[] = [];
  for (let c0 = fc[f], c = c0; ; ) { out.push(c); c = cn[c]; if (c === c0) break; }
  return out;
}
/** 一张 image 的每个图层（从下到上）：名字、混合模式、不透明度、整张画布的字节。 */
function layersOf(d: Document, image: Guid): { width: number; height: number; active: number | null; layers: { id: number; name: string; mode: string; opacity: number; bytes: Uint8ClampedArray }[] } {
  const p = painting(d, image), k = p.kernel!, { width, height } = p.size()!;
  return { width, height, active: k.layerTree!.view().activeId, layers: p.layers()!.map((l) => ({ id: l.id, name: l.name, mode: l.mode, opacity: l.opacity, bytes: k.layerTiles.getRegion(l.id, 0, 0, width, height).slice() })) };
}
const texel = (bytes: Uint8ClampedArray, width: number, height: number, x: number, y: number): string => (x < 0 || y < 0 || x >= width || y >= height ? "0,0,0,0" : Array.from(bytes.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)).join(","));

type LayerSpec = { name: string; mode?: string; opacity?: number; clip?: boolean; lock?: boolean };
/** 两个方块各开始画；存了、把两张图换成手搭的 ORA（各自的图层、每个 texel 的字节照坐标和层号算）、再开、解开。 */
async function scene(target: readonly LayerSpec[], source: readonly LayerSpec[]): Promise<Scene> {
  const d0 = withGeometryReadings(productDocument([], graphics)), api0 = registry(d0), box = (g: Guid, name: string): TestCall[] => [
    { name: "document.asset.add", args: { asset: g, type: "definitions", properties: { name: { value: name }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: g, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ];
  api0.runGesture([...box(ROOT, "root"), ...box(OTHER, "other")]);
  api0.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: TARGET, texel_density: DENSITY } }]);
  api0.runGesture([{ name: "paint.add_image", args: { asset: OTHER, new_image: SOURCE, texel_density: DENSITY } }]);
  const files = await savedFiles(d0);
  for (const [image, specs, salt] of [[TARGET, target, 0], [SOURCE, source, 100]] as const) {
    const { width, height } = painting(d0, image).size()!;
    const nodes = specs.map((l, i) => {
      const bytes = new Uint8ClampedArray(4 * width * height);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const o = 4 * (y * width + x); bytes[o] = (x * 7 + i * 40 + salt) & 255; bytes[o + 1] = (y * 11 + i * 90 + salt) & 255; bytes[o + 2] = (x * y + i * 13) & 255; bytes[o + 3] = 128 + ((x + y + i) & 63); }
      return { id: i + 1, name: l.name, visible: true, opacity: l.opacity ?? 1, mode: l.mode ?? "source-over", clippingMask: l.clip === true, lockAlpha: l.lock === true, pixels: { rect: { x: 0, y: 0, w: width, h: height }, bytes } };
    });
    const ora = await encodeDocToOra(paintingDataToEncodeDoc({ width, height, activeId: 1, referenceLayerId: null, nodes }), { warn: () => {}, whenNoMergedImage: "write-transparent-placeholder" } as never);
    const key = [...files.keys()].find((k) => k.includes(image) && k.endsWith(".ora"));
    if (!key) throw new Error(`no file for the image ${image}`);
    files.set(key, ora instanceof Uint8Array ? ora : new Uint8Array(await (ora as Blob).arrayBuffer()));
  }
  const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (b: Uint8Array) => new Painting(b, scriptPaintingOpts(graphics)) } });
  eq(door.blocking.length + door.droppable.length, 0, "再开：不挡");
  const d = withGeometryReadings((await door.open()).document as Document);
  await readyPaintImage(d.reader, TARGET); await readyPaintImage(d.reader, SOURCE);
  const s = { d, api: registry(d) };
  // 面 3、4 摊回左上角：和别的 chart 叠着（像带着别的定义的 uv 搬来）
  run(s, { name: "uv.unwrap", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(3, 4), method: "per_face", texel_density: DENSITY } });
  eq(said(s), "", "摊回左上角");
  return s;
}

/** 收下面 3、4，texel 从 SOURCE 来；核对照文件头那几句。交回命令交回的。 */
function receiveAndCheck(s: Scene, expectLayer: (targetLayerName: string, indexAfter: number) => string | null): { layers: { matched: number; created: number; differing: string[] }[] } {
  const uv0 = uvOf(s.d), T0 = layersOf(s.d, TARGET), S0 = layersOf(s.d, SOURCE);
  const out = run(s, { name: "test.receive_from", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(3, 4), image: TARGET, from_image: SOURCE } }) as { copied: number; resampled: number; cleared: number; layers: { matched: number; created: number; differing: string[] }[] } | undefined;
  assert(out !== undefined, `做了（${said(s)}）`);
  eq(J([out!.copied, out!.resampled, out!.cleared]), "[2,0,0]", "两张面逐字节拷贝");
  const uv1 = uvOf(s.d), T1 = layersOf(s.d, TARGET), S1 = layersOf(s.d, SOURCE), owners = ownersOf(s.d);
  eq(J(S1), J(S0), "SOURCE 一个字节不变");
  eq(T1.active, T0.active, "现在的那个图层不换");
  // 每张面的位移（整数），和归它的 texel
  const shift = new Map<number, [number, number]>();
  for (const f of [3, 4]) { const c = ringOf(s.d, f)[0], dx = uv1[2 * c] - uv0[2 * c], dy = uv1[2 * c + 1] - uv0[2 * c + 1]; assert(Number.isInteger(dx) && Number.isInteger(dy) && (dx !== 0 || dy !== 0), `面 ${f} 挪了整数格`); shift.set(f, [dx, dy]); }
  const faceAt = (x: number, y: number): number | null => { const p = owners.owner[y * owners.width + x]; if (p < 0) return null; const f = owners.blockFaces[p].find((g) => shift.has(g)); return f === undefined ? null : f; };
  let moved = 0;
  T1.layers.forEach((layer, i) => {
    const fromName = expectLayer(layer.name, i), from = fromName === null ? null : S0.layers.find((l) => l.name === fromName)!, old = T0.layers.find((l) => l.id === layer.id);
    for (let y = 0; y < T1.height; y++) for (let x = 0; x < T1.width; x++) {
      const f = x < owners.width && y < owners.height ? faceAt(x, y) : null, got = texel(layer.bytes, T1.width, T1.height, x, y);
      if (f === null) { const want = old ? texel(old.bytes, T0.width, T0.height, x, y) : "0,0,0,0"; if (got !== want) throw new Error(`图层 ${layer.name} 的 (${x}, ${y}) 不归搬来的面，却变了：${got} ≠ ${want}`); continue; }
      const [dx, dy] = shift.get(f)!, want = from ? texel(from.bytes, S0.width, S0.height, x - dx, y - dy) : "0,0,0,0";
      if (got !== want) throw new Error(`图层 ${layer.name} 的 (${x}, ${y})（面 ${f}）= ${got}，该是 ${fromName ?? "空白"} 的 (${x - dx}, ${y - dy}) = ${want}`);
      moved++;
    }
  });
  assert(moved > 0, "有 texel 搬过来");
  // 撤销一步回到之前；重做回来
  eq(s.d.undo(), true); eq(J(uvOf(s.d)), J(uv0), "撤销：uv"); eq(J(layersOf(s.d, TARGET)), J(T0), "撤销：TARGET 的图层和像素");
  eq(s.d.redo(), true); eq(J(layersOf(s.d, TARGET)), J(T1), "重做：TARGET");
  return out!;
}

describe("绘制工单第 28 刀：两张 image 之间搬 texel", () => {
  it("两边都只有一层：并进那一层（名字不看），逐字节；别的 texel、SOURCE 不变；撤销、重做", async () => {
    const s = await scene([{ name: "A" }], [{ name: "B" }]);
    const out = receiveAndCheck(s, () => "B");
    eq(J(out.layers.map((l) => [l.matched, l.created, l.differing])), J([[1, 0, []]]));
    eq(layersOf(s.d, TARGET).layers.map((l) => l.name).join(), "A");
  });

  it("多层：照名字配；没配上的在目的最上面新建同名的一层（混合模式、不透明度照源）；没配上的目的图层在这些格上清成空白；混合模式不一样的交回名字", async () => {
    const s = await scene([{ name: "base" }, { name: "ink", mode: "multiply" }], [{ name: "ink", opacity: 0.5 }, { name: "glow", mode: "screen", opacity: 0.25 }]);
    const out = receiveAndCheck(s, (name) => (name === "base" ? null : name));
    eq(J(out.layers.map((l) => [l.matched, l.created, l.differing])), J([[1, 1, ["ink"]]]));
    eq(J(layersOf(s.d, TARGET).layers.map((l) => [l.name, l.mode, l.opacity])), J([["base", "source-over", 1], ["ink", "multiply", 1], ["glow", "screen", 0.25]]), "目的现成的图层的设置不改；新建的照源");
  });

  it("搬完把源那张 image 和它的定义删掉：目的照常撤销、重做、存", async () => {
    const s = await scene([{ name: "A" }], [{ name: "B" }]);
    run(s, { name: "test.receive_from", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(3, 4), image: TARGET, from_image: SOURCE } });
    const T1 = J(layersOf(s.d, TARGET));
    run(s, { name: "document.asset.delete", args: { assets: [OTHER, SOURCE] } });
    eq(said(s), "", "删了"); assert(!s.d.reader.has(SOURCE), "源不在了");
    eq(J(layersOf(s.d, TARGET)), T1, "目的不变");
    const files = await savedFiles(s.d);
    assert([...files.keys()].some((k) => k.includes(TARGET) && k.endsWith(".ora")), "存得出去");
    eq(s.d.undo(), true); eq(s.d.undo(), true); eq(s.d.redo(), true); eq(J(layersOf(s.d, TARGET)), T1, "撤到搬之前、再重做：一样");
  });

  it("不是整格位移的面不从另一张 image 搬：整条不做", async () => {
    const s = await scene([{ name: "A" }], [{ name: "B" }]);
    const T0 = J(layersOf(s.d, TARGET)), uv0 = uvOf(s.d);
    // 测试的命令之外直接叫：before = 现在，然后把面 3 挪半格
    const HALF = defineCommand({ name: "test.half", doc: "Moves face 3 by half a texel, then asks for its texels from another image.", params: {} as const, run(ctx: CommandContext) {
      const before = remapBefore(ctx, ROOT, COL), ring = ringOf(s.d, 3);
      ctx.call("document.asset.set_attribute_values", { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from(ring), values: Float64Array.from(ring.flatMap((c) => [uv0[2 * c] + 0.5, uv0[2 * c + 1]])) });
      return remapTexels(ctx, "test.half", ROOT, before, COL, new Set([3]), [TARGET], "nearest", { faces: new Set([3]), images: new Map([[TARGET, SOURCE]]) });
    } });
    const api = new APIRegistry(s.d, [...PRODUCT_API_MODULES, { prefix: "test", version: version(1, 0, 0), layer: "system", commands: [HALF] }]) as unknown as { runGesture(c: readonly { name: string }[]): unknown[]; lastComments(): readonly { code: string }[] };
    eq(api.runGesture([{ name: "test.half" }])[0], undefined);
    eq(api.lastComments().map((c) => c.code).join(" "), "notWholeTexelsFromAnotherImage");
    eq(J(uvOf(s.d)), J(uv0), "uv 不变"); eq(J(layersOf(s.d, TARGET)), T0, "像素不变");
  });
});

describe("绘制工单第 28 刀：图层怎么配（pairLayers）", () => {
  const L = (id: number, name: string, mode = "source-over", opacity = 1) => ({ id, name, mode, opacity, visible: true, clippingMask: false, lockAlpha: false });
  it("都只有一层 = 并；重名的照先后一对一；没配上 = 新建", () => {
    eq(J(pairLayers([L(7, "x")], [L(3, "y")]).rows), J([{ from: 7, to: 3 }]));
    const p = pairLayers([L(1, "a"), L(2, "a"), L(3, "a"), L(4, "b", "screen", 0.5)], [L(10, "a"), L(11, "c"), L(12, "a", "multiply")]);
    eq(J(p.rows), J([{ from: 1, to: 10 }, { from: 2, to: 12 }, { from: 3, new: { name: "a", mode: "source-over", opacity: 1, visible: true, clipping_mask: false, lock_alpha: false } }, { from: 4, new: { name: "b", mode: "screen", opacity: 0.5, visible: true, clipping_mask: false, lock_alpha: false } }]));
    eq(J([p.matched, p.created, p.differing.map((d) => [d.from, d.to, d.name])]), J([2, 2, [[2, 12, "a"]]]));
    eq(J(pairLayers([L(1, "a")], [L(10, "x"), L(11, "y")]).rows), J([{ from: 1, new: { name: "a", mode: "source-over", opacity: 1, visible: true, clipping_mask: false, lock_alpha: false } }]), "一边一层、一边多层：照名字");
  });
  it("剪贴蒙版、锁定不透明度（第 90 刀）：新建的照抄；配上了而剪贴不一样 = 列出来，锁不一样不列", () => {
    const on = { ...L(1, "a"), clippingMask: true, lockAlpha: true };
    eq(J(pairLayers([on], [L(10, "x"), L(11, "y")]).rows), J([{ from: 1, new: { name: "a", mode: "source-over", opacity: 1, visible: true, clipping_mask: true, lock_alpha: true } }]));
    eq(pairLayers([on], [L(10, "a")]).differing.length, 1);
    eq(pairLayers([{ ...on, clippingMask: false }], [L(10, "a")]).differing.length, 0);
  });
  it("真的搬一次：新建的那一层带着剪贴蒙版和锁（第 90 刀）", async () => {
    const s = await scene([{ name: "base" }], [{ name: "base" }, { name: "ink", clip: true, lock: true }]);
    run(s, { name: "test.receive_from", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(3, 4), image: TARGET, from_image: SOURCE } });
    eq(J(painting(s.d, TARGET).layers()!.map((l) => [l.name, l.clippingMask, l.lockAlpha])), J([["base", false, false], ["ink", true, true]]));
  });
});

describe("绘制工单第 28 刀：document.asset.edit_blob 的 read", () => {
  it("read 里的东西不在、没有内容、就是被改的那一样、写了两遍 = 拒；画的包装：不是画、图层 id 不对 = 拒；拒了文档不变", async () => {
    const s = await scene([{ name: "A" }], [{ name: "B" }]);
    const T0 = J(layersOf(s.d, TARGET)), tid = painting(s.d, TARGET).layers()![0].id, sid = painting(s.d, SOURCE).layers()![0].id;
    // 大块的数走 buffers（绘制工单第 82 刀）：目的 texel (x, y) 两个一行、源坐标两个一行，类型化数组
    const edit = (layers: unknown, read = 0) => ({ op: "warp", filter: "nearest", from: { read, layers } }) as never;
    const table = () => ({ dst: new Int32Array([0, 0]), src: new Float64Array([0.5, 0.5]) });
    const refused = (what: string, args: { asset: Guid; edit: never; read?: Guid[]; buffers?: unknown }): void => {
      let threw = false;
      try { run(s, { name: "document.asset.edit_blob", args: { buffers: table(), ...args } as never }); } catch { threw = true; }
      assert(threw || said(s) !== "", `${what}：拒了`);
      eq(J(layersOf(s.d, TARGET)), T0, `${what}：TARGET 不变`);
    };
    const good = [{ from: sid, to: tid }];
    refused("不在这个文件里", { asset: TARGET, edit: edit(good), read: [gid(99)] });
    refused("没有内容", { asset: TARGET, edit: edit(good), read: [ROOT] });
    refused("就是被改的那一样", { asset: TARGET, edit: edit(good), read: [TARGET] });
    refused("写了两遍", { asset: TARGET, edit: edit(good), read: [SOURCE, SOURCE] });
    refused("没递", { asset: TARGET, edit: edit(good) });
    refused("第几样不对", { asset: TARGET, edit: edit(good, 1), read: [SOURCE] });
    refused("源的图层 id 不对", { asset: TARGET, edit: edit([{ from: 999, to: tid }]), read: [SOURCE] });
    refused("目的的图层 id 不对", { asset: TARGET, edit: edit([{ from: sid, to: 999 }]), read: [SOURCE] });
    refused("一个目的图层配了两次", { asset: TARGET, edit: edit([{ from: sid, to: tid }, { from: sid, to: tid }]), read: [SOURCE] });
    // buffers 的样子不对（绘制工单第 82 刀）：普通的数的清单、种类不对、少一个名字、多一个名字、长度对不上、texel 在画布外面
    refused("buffers 里是普通的数的清单", { asset: TARGET, edit: edit(good), read: [SOURCE], buffers: { dst: [0, 0], src: [0.5, 0.5] } });
    refused("dst 的种类不对", { asset: TARGET, edit: edit(good), read: [SOURCE], buffers: { dst: new Float64Array([0, 0]), src: new Float64Array([0.5, 0.5]) } });
    refused("少了 src", { asset: TARGET, edit: edit(good), read: [SOURCE], buffers: { dst: new Int32Array([0, 0]) } });
    refused("多了一个名字", { asset: TARGET, edit: edit(good), read: [SOURCE], buffers: { ...table(), extra: new Uint8Array(1) } });
    refused("src 的长度对不上", { asset: TARGET, edit: edit(good), read: [SOURCE], buffers: { dst: new Int32Array([0, 0]), src: new Float64Array([0.5]) } });
    refused("texel 在画布外面", { asset: TARGET, edit: edit(good), read: [SOURCE], buffers: { dst: new Int32Array([-1, 0]), src: new Float64Array([0.5, 0.5]) } });
    refused("不要 buffers 的改法给了 buffers", { asset: TARGET, edit: { op: "layer_set", layer: tid, name: "x" } as never, buffers: { extra: new Uint8Array(1) } });
    // 对的：一格搬过来
    run(s, { name: "document.asset.edit_blob", args: { asset: TARGET, edit: edit(good), read: [SOURCE], buffers: table() } });
    const S = layersOf(s.d, SOURCE), T = layersOf(s.d, TARGET);
    eq(texel(T.layers[0].bytes, T.width, T.height, 0, 0), texel(S.layers[0].bytes, S.width, S.height, 0, 0), "(0, 0) 那一格 = 源的 (0, 0)");
  });
});
