// test/asset-pack.test.ts —— 筑基第一刀：存储 + 一份文件之内的定义图（定义第三稿第十一节第 1、3、4、5 条）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 例子一读进来、存出去、再读进来；改过的版本加一、没改的不变。专戳一（没见过的 property / 图元 / 列）、专戳二（打开不读几何和图片；例子三一份文件之内的捣乱）。
// 第四节每一行一条。最后是边界守卫（谁能 import 谁；不碰随机数、时钟、界面。查名字的那一行 user 定了删掉，edited by Claude Opus 5.5 2026-11-19）。
import { describe, it, eq, assert, todo } from "./runner.mjs";
import { writeSafetensors, type Tensor } from "../lib/binary-layout/index.ts";
import { AssetStore, MemorySlot, ZipFile, type Json, type PackFile } from "../lib/asset-pack/index.ts";
import { FileActions, expand, objectProperty, summarize, type Summary } from "../lib/asset-graph/index.ts";
import { nodeZipCodec, unzip, zipOf } from "./file-format/kit.ts";

/** 按 JSON 比（runner 的 eq 是 ===）。 */
const eqj = (a: unknown, b: unknown, m?: string): void => eq(JSON.stringify(a), JSON.stringify(b), m);
const enc = new TextEncoder(), dec = new TextDecoder();
const J = (v: unknown): Uint8Array => enc.encode(JSON.stringify(v, null, 2) + "\n");
let n = 0;
const mint = (): string => `m${String(++n).padStart(6, "0")}`;
const OPTS = { mint, summarize, writtenBy: "CatsUp test" };
const W = "workpiece/";
const f64 = (shape: number[], xs: number[]): Tensor => ({ dtype: "F64", shape, data: Float64Array.from(xs) });
const i32 = (shape: number[], xs: number[]): Tensor => ({ dtype: "I32", shape, data: Int32Array.from(xs) });

/** 例子一：房子是场景，两把椅子；椅子用木头，木头用木纹；右边那把转 90 度、换红漆。 */
function chairGeometry(extra?: (t: Map<string, Tensor>, meta: Record<string, string>) => void): Uint8Array {
  const t = new Map<string, Tensor>([
    ["point.position", f64([4, 3], [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0])],
    ["corner.point", i32([4], [0, 1, 2, 3])],
    ["corner.uv", f64([4, 2], [0, 0, 1, 0, 1, 1, 0, 1])],
    ["face.corner_end", i32([1], [4])],
    ["face.material_slot", i32([1], [0])],
  ]);
  const meta: Record<string, string> = { geometry: JSON.stringify({ kind: "freeform" }), "corner.point": JSON.stringify({ index_of: "point" }), "point.position": JSON.stringify({ unit: "m" }) };
  extra?.(t, meta);
  return writeSafetensors(t, meta);
}
function example1(): Map<string, Uint8Array> {
  return new Map<string, Uint8Array>([
    ["manifest.json", J({ contract: 6, written_by: "CatsUp 2.0.0", conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" } })],
    [`${W}definitions/HOUSE/properties.json`, J({ version: 4, etag: "k3f9", name: "房子", scene: {}, parts: [
      { guid: "LEFT", of: { ref: "CHAIR" }, override: { transform: { position: [1.2, 0, 0] }, name: "主人的椅子" } },
      { guid: "RIGHT", of: { ref: "CHAIR" }, override: { transform: { position: [-1.2, 0, 0], rotation: { axis: [0, 0, 1], angle: 90 } }, material_slots: [{ code: 0, material: { ref: "RED" } }] } }] })],
    [`${W}definitions/CHAIR/properties.json`, J({ version: 7, etag: "x81b", name: "椅子", material_slots: [{ code: 0, material: { ref: "WOOD" } }], 价格: { 元: 199 } })],
    [`${W}definitions/CHAIR/geometry.safetensors`, chairGeometry()],
    [`${W}materials/WOOD/material.json`, J({ version: 2, etag: "p0q2", name: "木头", color: [0.6, 0.4, 0.2], color_texture: { ref: "GRAIN" } })],
    [`${W}materials/RED/material.json`, J({ version: 1, etag: "r1", name: "红漆", color: [0.8, 0.1, 0.1] })],
    [`${W}textures/GRAIN/texture.json`, J({ version: 1, etag: "m7d4", name: "木纹", size: [0.5, 0.5], uv: "corner.uv" })],
    [`${W}textures/GRAIN/image.ora`, Uint8Array.from([0x50, 0x4b, 1, 2, 3])],
  ]);
}
/** 记下读过哪些路径的包。 */
class Spy implements PackFile {
  readonly reads: string[] = [];
  private readonly p: PackFile;
  constructor(p: PackFile) { this.p = p; }
  paths(): readonly string[] { return this.p.paths(); }
  read(path: string): Promise<Uint8Array> { this.reads.push(path); return this.p.read(path); }
  replace(changed: ReadonlyMap<string, Uint8Array | null>): Promise<void> { return this.p.replace(changed); }
}
/** 每个 store 背后那一份（内存里的）文件。 */
const slots = new WeakMap<AssetStore, MemorySlot>();
async function openMap(m: ReadonlyMap<string, Uint8Array>): Promise<{ s: AssetStore; spy: Spy; slot: MemorySlot }> {
  const slot = new MemorySlot(await zipOf(m));
  const spy = new Spy(await ZipFile.open(slot, nodeZipCodec));
  const s = await AssetStore.open(spy, OPTS);
  slots.set(s, slot);
  return { s, spy, slot };
}
/** 存盘 = 把那一份文件换成新的；bytes = 换完之后的那一份。 */
async function save(s: AssetStore): Promise<{ bytes: Uint8Array; written: readonly string[] }> {
  const r = await s.save();
  return { bytes: slots.get(s)!.value!, written: r.written };
}
async function reopen(bytes: Uint8Array): Promise<AssetStore> {
  const slot = new MemorySlot(bytes), s = await AssetStore.open(await ZipFile.open(slot, nodeZipCodec), OPTS);
  slots.set(s, slot);
  return s;
}
const jsonAt = (m: Map<string, Uint8Array>, p: string): Json => JSON.parse(dec.decode(m.get(p)!));
async function loadAll(s: AssetStore): Promise<void> { for (const a of s.all()) if (!a.bad) await s.load(a.guid); }
function contentOf(s: AssetStore): string {
  const out: Record<string, unknown> = {};
  for (const a of s.all().sort((x, y) => (x.guid < y.guid ? -1 : 1))) {
    const o: Record<string, unknown> = { type: a.type };
    if (s.isLoaded(a.guid)) for (const k of s.propertyNames(a.guid)) o[k] = s.property(a.guid, k);
    out[a.guid] = o;
  }
  return JSON.stringify(out);
}

describe("存储 · 例子一", () => {
  it("读进来、存出去、再读进来，内容一样；没改的版本和字节都不变", async () => {
    const { s, slot } = await openMap(example1());
    const file0 = slot.value;
    eqj(s.problems().length, 0, JSON.stringify(s.problems()));
    eqj(s.ofType("definitions"), ["CHAIR", "HOUSE"]);
    eqj(s.withProperty("scene"), ["HOUSE"]);
    eqj(s.referrers("CHAIR"), ["HOUSE"]);
    eqj(s.referrers("GRAIN"), ["WOOD"]);
    eqj((s.asset("HOUSE")!.summary as Summary).children, ["CHAIR", "CHAIR"]);
    eqj((s.asset("CHAIR")!.summary as Summary).name, "椅子");
    await loadAll(s);
    const before = contentOf(s);
    const a = await save(s);
    eqj(a.written, [], "nothing changed, nothing rewritten");
    assert(slot.value === file0, "nothing changed: the file is not replaced, the manifest not rewritten (补刀第 7 条)");
    const m0 = example1(), m1 = await unzip(a.bytes);
    for (const [p, b] of m0) if (p !== "manifest.json") assert(dec.decode(m1.get(p)!) === dec.decode(b), `${p} changed`);
    const s2 = await reopen(a.bytes); await loadAll(s2);
    eqj(contentOf(s2), before);
  });
  it("改过的那一样版本加一、戳换新，别的不变；存两次第二次不重写", async () => {
    const { s } = await openMap(example1());
    await s.load("CHAIR");
    const r = s.edit("price", (e) => e.setProperty("CHAIR", "价格", { 元: 249 }));
    assert(r.ok);
    const a = await save(s);
    eqj(a.written, ["CHAIR"]);
    const m = await unzip(a.bytes);
    const c = jsonAt(m, `${W}definitions/CHAIR/properties.json`) as Record<string, Json>;
    eqj(c.version, 8); assert(c.etag !== "x81b", "etag renewed");
    eqj((jsonAt(m, `${W}definitions/HOUSE/properties.json`) as Record<string, Json>).version, 4);
    eqj(Object.keys(c).slice(0, 2), ["version", "etag"]);
    const b = await save(s);
    eqj(b.written, []);
    eqj((jsonAt(await unzip(b.bytes), `${W}definitions/CHAIR/properties.json`) as Record<string, Json>).version, 8, "second save keeps the first save's bytes");
    // 改了又撤销 = 没改
    await s.load("WOOD");
    s.edit("tint", (e) => e.setProperty("WOOD", "color", [1, 1, 1])); s.undo();
    eqj((await save(s)).written, []);
  });
});

describe("存储 · 专戳一：没见过的 property / 图元 / 列", () => {
  it("存、重开、撤销、重做之后都在；删掉被指着的东西之后显示成找不到", async () => {
    const m = example1();
    m.set(`${W}definitions/CHAIR/geometry.safetensors`, chairGeometry((t, meta) => {
      t.set("spray.position", f64([2, 3], [0, 0, 1, 0, 0, 2])); t.set("spray.size", f64([2], [0.1, 0.2]));
      t.set("face.朝阳", f64([1], [0.5])); meta["spray.size"] = JSON.stringify({ unit: "m" });
    }));
    const { s } = await openMap(m);
    await s.load("CHAIR");
    const lamp = { 光: { 颜色: { ref: "RED" }, 强度: 3 } };
    assert(s.edit("lamp", (e) => e.setProperty("CHAIR", "灯光", lamp)).ok);
    eqj(s.referrers("RED"), ["CHAIR", "HOUSE"]);
    const g = await s.loadGeometry("CHAIR"); assert(g.ok, JSON.stringify(g));
    eqj(s.kinds("CHAIR"), ["corner", "face", "point", "spray"]);
    eqj(s.count("CHAIR", "spray"), 2);
    const s2 = await reopen((await save(s)).bytes);
    await s2.load("CHAIR"); assert((await s2.loadGeometry("CHAIR")).ok);
    eqj(s2.property("CHAIR", "灯光"), lamp);
    eqj([...s2.column("CHAIR", "face.朝阳")!.data], [0.5]);
    eqj(s2.columnMeta("CHAIR", "spray.size"), JSON.stringify({ unit: "m" }));
    assert(s2.edit("more spray", (e) => e.addElements("CHAIR", "spray", 1)).ok);
    eqj(s2.count("CHAIR", "spray"), 3);
    s2.undo(); eqj(s2.count("CHAIR", "spray"), 2); s2.redo(); eqj(s2.count("CHAIR", "spray"), 3); s2.undo();
    assert(s2.edit("drop lamp", (e) => e.removeProperty("CHAIR", "灯光")).ok);
    s2.undo(); eqj(s2.property("CHAIR", "灯光"), lamp);
    s2.redo(); eqj(s2.property("CHAIR", "灯光"), undefined); s2.undo();
    // 删掉被指着的红漆
    assert(s2.edit("delete red", (e) => e.remove("RED")).ok);
    eqj(s2.asset("RED"), null);
    await s2.load("HOUSE");
    const mat = objectProperty(s2, "HOUSE", "RIGHT", "material_slots") as { material: { ref: string } }[];
    eqj(mat[0].material.ref, "RED"); eqj(s2.asset(mat[0].material.ref), null, "the reference stays, the thing is not found");
    const saved = await unzip((await save(s2)).bytes);
    assert(![...saved.keys()].some((p) => p.includes("/RED/")), "the folder is gone");
    s2.undo(); assert(s2.asset("RED") !== null, "undo brings it back");
    const back = await unzip((await save(s2)).bytes);
    eqj(dec.decode(back.get(`${W}materials/RED/material.json`)!), dec.decode(example1().get(`${W}materials/RED/material.json`)!), "saved again after the undo: the folder is back as it was");
  });
});

describe("存储 · 专戳二：打开不读几何和图片；一份文件之内的捣乱", () => {
  it("打开只读 JSON，几何和图片用到才取", async () => {
    const { s, spy } = await openMap(example1());
    assert(!spy.reads.some((p) => /\.(safetensors|ora|png)$/.test(p)), spy.reads.join(","));
    await s.load("CHAIR"); assert(!spy.reads.some((p) => p.endsWith(".safetensors")));
    await s.loadGeometry("CHAIR"); assert(spy.reads.some((p) => p.endsWith(".safetensors")));
  });
  it("例子三那几种：各坏各的，文件照常打开", async () => {
    const m = example1();
    m.set(`${W}materials/BROKEN/material.json`, enc.encode("{ not json"));
    m.set(`${W}materials/MISPLACED/properties.json`, J({ version: 1, etag: "e", name: "放错了" }));
    m.set(`${W}definitions/TWIN/properties.json`, J({ version: 1, etag: "a" }));
    m.set(`${W}materials/TWIN/material.json`, J({ version: 1, etag: "b" }));
    m.set(`${W}definitions/ODD/properties.json`, J({ version: 1, etag: "o", parts: [
      { guid: "P1", of: { ref: "NOWHERE" } }, { guid: "P2", of: { ref: "WOOD" } }, { guid: "P3", of: { ref: "BROKEN" } },
      { guid: "DUP", of: { ref: "CHAIR" } }, { guid: "DUP", of: { ref: "CHAIR" } }, { guid: "P4", of: { ref: "BADGEO" } }] }));
    m.set(`${W}definitions/BADGEO/properties.json`, J({ version: 1, etag: "g", name: "几何坏了" }));
    m.set(`${W}definitions/BADGEO/geometry.safetensors`, writeSafetensors(new Map([["point.position", f64([2, 3], [0, 0, 0, 1, 1, 1])], ["point.weight", f64([3], [1, 2, 3])]]), {}));
    const { s } = await openMap(m);
    eqj(s.asset("BROKEN")!.bad !== null, true);
    eqj(s.asset("MISPLACED")!.bad !== null, true);
    eqj(s.asset("TWIN"), null); eqj(s.quarantine().map((q) => q.type).sort(), ["definitions", "materials"]);
    const { objects, problems } = await expand(s, "ODD");
    eqj(objects.slice(1).map((o) => `${o.path.join("/")}:${o.status}`), ["P1:not-found", "P2:wrong-type", "P3:unreadable", "DUP:duplicate-part", "DUP:duplicate-part", "P4:ok"]);
    assert(problems.some((p) => p.includes("DUP")), "dup reported");
    const g = await s.loadGeometry("BADGEO"); eqj(g.ok, false);
    eqj(s.property("BADGEO", "name"), "几何坏了", "properties still read");
    const out = await unzip((await save(s)).bytes);
    eqj(dec.decode(out.get(`${W}materials/BROKEN/material.json`)!), "{ not json", "bytes kept as they were");
    assert(out.has(`${W}definitions/TWIN/properties.json`) && out.has(`${W}materials/TWIN/material.json`), "twins kept");
    // 读不懂的，人来删
    assert(s.edit("delete broken", (e) => e.remove("BROKEN")).ok, "delete broken ok");
    assert(!(await unzip((await save(s)).bytes)).has(`${W}materials/BROKEN/material.json`), "broken gone");
    // 被隔离的，人来删：按类型文件夹 + GUID 指定（补刀第 2 条）
    assert(!s.edit("drop a twin", (e) => e.removeQuarantined("materials", "NOPE")).ok, "not quarantined = refused");
    assert(s.edit("drop a twin", (e) => e.removeQuarantined("materials", "TWIN")).ok);
    eqj(s.quarantine().map((q) => q.type), ["definitions"]);
    const after = await unzip((await save(s)).bytes);
    assert(!after.has(`${W}materials/TWIN/material.json`) && after.has(`${W}definitions/TWIN/properties.json`), "only that one is gone");
    s.undo(); eqj(s.quarantine().map((q) => q.type).sort(), ["definitions", "materials"]);
    assert((await unzip((await save(s)).bytes)).has(`${W}materials/TWIN/material.json`), "undo + save brings its bytes back");
  });
  it("文件头的号比程序新：不开；文件头没了：照现行的读、说一句", async () => {
    const m = example1(); m.set("manifest.json", J({ contract: 7 }));
    let threw = false; try { await openMap(m); } catch { threw = true; } assert(threw);
    m.delete("manifest.json");
    const { s } = await openMap(m);
    assert(s.problems().some((p) => p.what.includes("manifest")));
  });
});

describe("定义图 · 展开和一个物体的 property", () => {
  it("例子一展开：两把椅子；部件盖了用盖的，没盖用定义的", async () => {
    const { s } = await openMap(example1());
    const { objects } = await expand(s, "HOUSE");
    eqj(objects.map((o) => `${o.path.join("/")}:${o.of}:${o.status}`), [":HOUSE:ok", "LEFT:CHAIR:ok", "RIGHT:CHAIR:ok"]);
    eqj(objectProperty(s, "HOUSE", "LEFT", "name"), "主人的椅子");
    eqj(objectProperty(s, "HOUSE", "RIGHT", "name"), "椅子");
    eqj((objectProperty(s, "HOUSE", "LEFT", "material_slots") as { material: { ref: string } }[])[0].material.ref, "WOOD");
    eqj((objectProperty(s, "HOUSE", "RIGHT", "material_slots") as { material: { ref: string } }[])[0].material.ref, "RED");
  });
});

describe("定义图 · 第四节每一行", () => {
  it("复制粘贴一个部件：parts 多一项，同一个定义，盖的一起抄；能撤销", async () => {
    const { s } = await openMap(example1());
    const a = new FileActions(s);
    const r = await a.copyPart("HOUSE", "RIGHT", "HOUSE"); assert(r.ok);
    const parts = s.property("HOUSE", "parts") as { guid: string; of: Json; override: Json }[];
    eqj(parts.length, 3); eqj(parts[2].of, { ref: "CHAIR" }); eqj(parts[2].override, parts[1].override);
    assert(r.ok && parts[2].guid === r.value && r.value !== "RIGHT");
    eqj(s.ofType("definitions"), ["CHAIR", "HOUSE"], "no definition copied");
    s.undo(); eqj((s.property("HOUSE", "parts") as Json[]).length, 2);
  });
  it("剪切粘贴一个部件：挪到另一个定义里，GUID 不换", async () => {
    const m = example1();
    m.set(`${W}definitions/SHED/properties.json`, J({ version: 1, etag: "s", name: "小屋" }));
    const { s } = await openMap(m);
    const a = new FileActions(s);
    assert((await a.cutPart("HOUSE", "LEFT", "SHED")).ok);
    eqj((s.property("HOUSE", "parts") as { guid: string }[]).map((p) => p.guid), ["RIGHT"]);
    eqj((s.property("SHED", "parts") as { guid: string }[]).map((p) => p.guid), ["LEFT"]);
    s.undo();
    eqj((s.property("HOUSE", "parts") as { guid: string }[]).map((p) => p.guid), ["LEFT", "RIGHT"]);
    eqj(s.property("SHED", "parts"), undefined);
  });
  it("洗白：抄一份，选中的改指新的，只抄一层，版本从头算", async () => {
    const { s } = await openMap(example1());
    const a = new FileActions(s);
    const r = await a.makeUnique("HOUSE", ["RIGHT"]); assert(r.ok, JSON.stringify(r));
    const fresh = r.ok ? r.value : "";
    const parts = s.property("HOUSE", "parts") as { guid: string; of: { ref: string } }[];
    eqj(parts.map((p) => p.of.ref), ["CHAIR", fresh]);
    eqj(s.property(fresh, "material_slots"), s.property("CHAIR", "material_slots"), "material slots still point at the original (one level)");
    eqj(s.ofType("materials"), ["RED", "WOOD"]);
    eqj([...s.column(fresh, "point.position")!.data], [...s.column("CHAIR", "point.position")!.data]);
    const out = await save(s);
    eqj(out.written, ["HOUSE", fresh].sort());
    const um = await unzip(out.bytes);
    eqj((jsonAt(um, `${W}definitions/${fresh}/properties.json`) as Record<string, Json>).version, 1);
    assert(um.has(`${W}definitions/${fresh}/geometry.safetensors`));
    s.undo(); eqj(s.asset(fresh), null);
  });
  todo("在 geometry 里复制面（列跟着走、材质槽号照 material_slots 对上）：补刀也没做到");
  it("粘贴之后变成自己摆自己：落定时拒，什么都没写", async () => {
    const m = example1();
    m.set(`${W}definitions/SHED/properties.json`, J({ version: 1, etag: "s", parts: [{ guid: "H", of: { ref: "HOUSE" } }] }));
    const { s } = await openMap(m);
    const a = new FileActions(s);
    const r = await a.cutPart("SHED", "H", "CHAIR");
    // CHAIR 摆 HOUSE，HOUSE 摆 CHAIR：绕回自己
    eqj(r.ok, false);
    eqj((s.property("SHED", "parts") as Json[]).length, 1);
    eqj(s.property("CHAIR", "parts"), undefined);
    eqj(s.canUndo(), false);
  });
});

describe("存储 · 边界", () => {
  it("两层各自只 import 该 import 的；不碰随机数、时钟、界面", async () => {
    const nfs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: "utf8"): string };
    const code = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
    const root = decodeURIComponent(new URL("../", import.meta.url).pathname);
    for (const [dir, allowed] of [["lib/asset-pack/", ["../binary-layout/index.ts", "./pack-io.ts", "./store.ts"]], ["lib/asset-graph/", ["../asset-pack/index.ts", "./graph.ts"]]] as const) {
      for (const f of nfs.readdirSync(root + dir)) {
        const src = code(nfs.readFileSync(root + dir + f, "utf8"));
        for (const m of src.matchAll(/\bfrom\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']/g)) assert((allowed as readonly string[]).includes(m[1] ?? m[2]), `${dir}${f} imports ${m[1] ?? m[2]}`);
        for (const bad of [/\bMath\.random\b/, /\bDate\.now\b/, /\bnew Date\b/, /\bcrypto\b/, /\bdocument\b/, /\bwindow\b/]) assert(!bad.test(src), `${dir}${f}: ${bad}`);
      }
    }
  });
});
