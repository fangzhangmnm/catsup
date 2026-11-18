// 数据层 lib/file-format：人的东西（自定义属性块）那一条综合的攻击测试（第 2 集刀 3 第三段；施工单第三十六节「做的时候」、第三十七、三十八节）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 往一棵树的块里塞各种类型和形状的人的数组、人的表、不认识的说明，几何的块里也塞，再加不认识的条目和清单的键：
// 打开没有毛病、装得进来、增删实体之后存得回去、几种各照规矩带着、名单点了每一个的名、删一个再存就没了、撤销回得来。
// 再加容器不合法的几种：只有那一块读不懂。第三十五节并过来的三处也在这里（数据段的洞和叠只在容器层判、0 和 1 只对程序的数组查、程序的数组又写又省）。
// 第三十九节两处各一条：删一个只剩人的引用指着的实体 = 变成占位的、引用断了数得出来（第 4 处）；程序要写的名字撞上人带着的 = 落定就拒（第 5 处）。
// 常跑，1 秒以内。
// 刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：样本换成定义 + 部件（scene 那一块里 parts[0]、parts[1] 带位置，parts[1] 带缩放，parts[2] 藏着）；
// 人的引用只许指着有 GUID 的那张表（entity），指着人的表 = 不跟着、名单里说一句（施工单第四十节）。
import { describe, it, eq, assert } from "./runner.mjs";
import { NAMES_FIRST, PADDING, ProjectFile, defaultBlockPath, sourceOrder, type CustomItem } from "../lib/file-format/index.ts";
import { parseHeader, rawAt, writeSafetensors, type RawTensor } from "../lib/binary-layout/index.ts";
import type { Step } from "../lib/undo-tables/index.ts";
import { addPart, geoBlock, openBytes, partsBlock, rawEntries, rezip, rowOf, sameBytes, sample, saveBytes, saved, unzip } from "./file-format/kit.ts";

const TP = (id: string): string => defaultBlockPath("parts", id);
const GP = (id: string): string => defaultBlockPath("geometry", id);
const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array): string => new TextDecoder().decode(b);
const i32 = (...v: number[]): Uint8Array => new Uint8Array(new Int32Array(v).buffer);
const f32 = (...v: number[]): Uint8Array => new Uint8Array(new Float32Array(v).buffer);
const u16 = (...v: number[]): Uint8Array => new Uint8Array(new Uint16Array(v).buffer);
const i16 = (...v: number[]): Uint8Array => new Uint8Array(new Int16Array(v).buffer);
const raw = (dtype: RawTensor["dtype"], shape: readonly number[], bytes: Uint8Array): RawTensor => ({ dtype, shape, raw: bytes });
function step(c: ProjectFile, name: string, fn: (s: Step) => void): void { const s = c.doc.begin({ name }); fn(s); s.commit(); }
async function throws(fn: () => unknown, what: RegExp, msg: string): Promise<void> {
  try { await fn(); } catch (e) { assert(what.test(e instanceof Error ? e.message : String(e)), `${msg}: threw the wrong thing: ${e instanceof Error ? e.message : String(e)}`); return; }
  throw new Error(`${msg}: did not throw`);
}
/** 一份 .safetensors 加几个数组（照给的先后排在最后）和说明。原来的数组原样拿字节，种类再怪也行。 */
function addArrays(block: Uint8Array, add: readonly (readonly [string, RawTensor])[], meta: Readonly<Record<string, string>> = {}): Uint8Array {
  const h = parseHeader(block, block.length);
  const t = new Map<string, RawTensor>();
  for (const [n, a] of h.arrays) if (n !== PADDING) t.set(n, raw(a.dtype, a.shape, rawAt(block, h, n)));
  for (const [n, x] of add) t.set(n, x);
  return writeSafetensors(t, { ...h.meta, ...meta }, { first: NAMES_FIRST, padAfterFirst: PADDING, tail: add.map(([n]) => n) });
}
/** 一份 .safetensors 的头（JSON）改一下再拼回去，数据段不动。 */
function editHeader(block: Uint8Array, edit: (j: Record<string, { dtype: string; shape: number[]; data_offsets: [number, number] } | Record<string, string>>) => void): Uint8Array {
  const n = Number(new DataView(block.buffer, block.byteOffset).getBigUint64(0, true));
  const j = JSON.parse(dec(block.subarray(8, 8 + n)));
  edit(j);
  return withHeaderText(block, JSON.stringify(j));
}
function withHeaderText(block: Uint8Array, text: string): Uint8Array {
  const n = Number(new DataView(block.buffer, block.byteOffset).getBigUint64(0, true));
  let json = enc(text);
  if (json.length % 8) { const p = new Uint8Array(json.length + 8 - (json.length % 8)).fill(0x20); p.set(json); json = p; }
  const out = new Uint8Array(8 + json.length + block.length - 8 - n);
  new DataView(out.buffer).setBigUint64(0, BigInt(json.length), true);
  out.set(json, 8); out.set(block.subarray(8 + n), 8 + json.length);
  return out;
}
const listed = (items: readonly CustomItem[], block: string | null): string[] => items.filter((i) => i.block === block).map((i) => `${i.kind} ${i.name}`).sort();

describe("数据层 lib/file-format · 人的东西（第三十六、三十七、三十八节）", () => {
  it("综合：各种人的数组 / 人的表 / 说明 / 条目 / 清单的键——打开没毛病、装得进来、增删实体后存得回去、各照规矩带着、名单点名、删了再存就没了、撤销回得来", async () => {
    const S = sample();
    const base = await saved(S.c);
    // 行号从文件里来（读进来的行号 = 文件里的行号）
    const b0 = await openBytes(base);
    await b0.load(partsBlock(S.scene));
    const E = (g: string) => rowOf(b0, partsBlock(S.scene), g);
    const [o0, o1, o2] = [E(S.parts[0]), E(S.parts[1]), E(S.parts[2])];
    const posT = b0.table(partsBlock(S.scene), "position"), pe = posT.col("entity");
    const P = posT.count;
    eq(P, 2, "two objects have a position");
    const posRowOf = (er: number) => { for (let r = 0; r < posT.end; r++) if (posT.alive(r) && pe[r] === er) return r; return -1; };
    eq([posRowOf(o0), posRowOf(o1)].join(","), "0,1", "position rows follow the objects");
    const tp = TP(S.scene), gp = GP(S.geo);
    const nPoints = parseHeader((await unzip(base)).get(gp)!, (await unzip(base)).get(gp)!.length).arrays.get("point.position")!.shape[0];
    const ADD: [string, RawTensor][] = [
      // 程序的表上的人的列
      ["position.wear", raw("F32", [P, 2], f32(1.5, 2.5, 3.5, 4.5))],                     // 定长
      ["position.mood", raw("U16", [P], u16(7, 0))], ["position.mood.has", raw("BOOL", [P], new Uint8Array([1, 0]))],   // 定长 + 没有值的一格
      ["position.tags.end", raw("I32", [P], i32(3, 5))], ["position.tags.bytes", raw("U8", [5], enc("abcde"))],         // 变长
      ["position.buddy", raw("I32", [P], i32(o2, o0))],                                     // 跟着行号走的引用（ref. 在说明里）
      ["position.bogus", raw("I32", [P], i32(0, 1))],                                       // 引用写错了：不跟着
      ["scale.extra", raw("I8", [1, 3], new Uint8Array([1, 2, 3]))],                        // 这张表删光了之后零行照写
      // 人的表
      ["health.entity", raw("I32", [2], i32(o0, o1))], ["health.hp", raw("F32", [2], f32(10.5, 3))],
      ["health.note.end", raw("I32", [2], i32(1, 3))], ["health.note.data", raw("I16", [3, 2], i16(1, 2, 3, 4, 5, 6))],
      ["health.target", raw("I32", [2], i32(0, 5))],                                        // ref 进人的表（零行）= 不是引用：不跟着（第四十节）
      ["health.pal", raw("I32", [2], i32(1, 0))],                                           // ref 进人的表、行号都在范围里：照样不是引用（第四十节）
      ["position.peer", raw("I32", [P], i32(1, 0))],                                        // ref 进程序的别的表（不是 entity）：不是引用
      ["inventory.entity", raw("I32", [0], new Uint8Array(0))], ["inventory.item", raw("U32", [0, 4], new Uint8Array(0))],   // 零行的人的表
      ["bad.entity", raw("I32", [1], i32(999))], ["bad.x", raw("U8", [1], new Uint8Array([9]))],   // entity 写错 = 整张降级
      // 别的数组
      ["blob", raw("F16", [3], new Uint8Array(6).fill(0x3c))],
      ["weird.a.b", raw("I8", [2, 2], new Uint8Array([1, 255, 2, 254]))],
      ["flags.x", raw("BOOL", [3], new Uint8Array([0, 2, 1]))],                             // 人的真假值里有 2：不查
      ["empty.thing", raw("F32", [0], new Uint8Array(0))],
      ["scalar.v", raw("BF16", [], new Uint8Array([0, 0x3f]))],
      ["locked.entity", raw("I32", [1], i32(o2))], ["locked.why", raw("U8", [1, 3], enc("why"))],   // 写明是人的、又和程序的名字撞
      ["f8.v", raw("F8_E4M3", [2], new Uint8Array([1, 2]))],
    ];
    const META = {
      "ref.position.buddy": "entity", "ref.position.bogus": "nowhere", "ref.health.entity": "entity", "ref.health.target": "inventory",
      "ref.health.pal": "health", "ref.position.peer": "position",
      "unit.position.wear": "mm", "custom.position.wear": "wear and tear", "custom.health": "hit points", "custom.inventory": "", "custom.locked": "mine",
      "future.key": "x", "omitted.blob2": '{"dtype":"F32","row_shape":[],"value":0}',
    };
    const odd = await rezip(base, (m) => {
      m.set(tp, addArrays(m.get(tp)!, ADD, META));
      m.set(gp, addArrays(m.get(gp)!, [["point.weight", raw("F32", [nPoints], new Uint8Array(nPoints * 4))]], { "unit.point.weight": "kg", "custom.point.weight": "w" }));
      m.set("notes/readme.txt", enc("hello"));
      m.set("manifest.json", enc(dec(m.get("manifest.json")!).replace(/\}\s*$/, `,\n  "mood": [1, 2.50]\n}\n`)));
    });

    // 打开：名单里先只有文件那一层的，块都还没看
    const c = await openBytes(odd);
    eq(c.issues().length, 0, "no problem on open");
    const l0 = c.custom();
    eq([...listed(l0.items, null)].join(" | "), "entry notes/readme.txt | manifest-key mood");
    assert(l0.unread >= 3 && l0.unreadable.length === 0, JSON.stringify(l0));
    // 全扫（人点了才跑）：不装块，名单全了
    const l1 = await c.scanCustom();
    eq(l1.unread, 0, "scanned everything");
    assert(!c.isLoaded(partsBlock(S.scene)), "the scan does not load");
    const wantTree = [
      "metadata custom.health", "metadata custom.inventory", "metadata custom.locked", "metadata custom.position.wear", "metadata future.key",
      "metadata omitted.blob2", "metadata ref.health.pal", "metadata ref.health.target", "metadata ref.position.bogus", "metadata ref.position.peer", "metadata unit.position.wear",
      "other-array bad.entity", "other-array bad.x", "other-array blob", "other-array empty.thing", "other-array f8.v", "other-array flags.x",
      "other-array locked.entity", "other-array locked.why", "other-array scalar.v", "other-array weird.a.b",
      "person-table health", "person-table inventory",
      "table-column health.hp", "table-column health.note", "table-column health.pal", "table-column health.target", "table-column inventory.item",
      "table-column position.bogus", "table-column position.buddy", "table-column position.mood", "table-column position.peer", "table-column position.tags", "table-column position.wear", "table-column scale.extra",
    ];
    eq(listed(l1.items, partsBlock(S.scene)).join(" | "), wantTree.join(" | "), "every name in the tree is listed, with its kind");
    eq(listed(l1.items, geoBlock(S.geo)).join(" | "), "metadata custom.point.weight | metadata unit.point.weight | other-array point.weight", "geometry: listed");
    const note = (n: string) => l1.items.find((i) => i.block === partsBlock(S.scene) && i.name === n)!.note;
    assert(/downgraded/.test(note("bad.entity")) && /row 0 is 999/.test(note("bad.entity")), note("bad.entity"));
    assert(/declares it the person's/.test(note("locked.entity")), note("locked.entity"));
    assert(/not followed/.test(note("ref.position.bogus")) && /not followed/.test(note("ref.health.target")), `${note("ref.position.bogus")} / ${note("ref.health.target")}`);
    for (const n of ["ref.health.target", "ref.health.pal", "ref.position.peer"]) assert(/not the table of identities/.test(note(n)) && /not followed/.test(note(n)), `${n}: ${note(n)}`);
    assert(/reference into entity/.test(note("position.buddy")) && /has no value/.test(note("position.mood")) && /is zero/.test(note("position.wear")), "notes say how each follows");
    assert(/does not declare/.test(note("position.mood")) && !/does not declare/.test(note("position.wear")), "notes say whether the file declared it");

    // 装得进来、规矩没毛病；程序的 take 不碰人的，takeRaw 给原样的字节
    await c.loadAll();
    eq(c.check().length, 0, JSON.stringify(c.check()));
    eq(c.issues().length, 0, "no problem after loading");
    assert(sameBytes((await c.takeRaw(partsBlock(S.scene), ["blob"])).get("blob")!.raw, new Uint8Array(6).fill(0x3c)), "takeRaw gives the bytes as written");
    await throws(() => c.take(partsBlock(S.scene), ["health.entity"]), /takeRaw/, "take() points at takeRaw() for the person's arrays");
    const sx = c.doc.begin({ name: "x" });
    await throws(() => c.dropCustom(sx, c.custom().items.find((i) => i.name === "point.weight")!), /does not delete/, "geometry: listed only");
    sx.cancel();
    // 挂在实体上的行
    const hooked = c.hookedRows(partsBlock(S.scene), o1).map((h) => h.table).sort().join(",");
    assert(hooked.includes("health") && hooked.includes("position") && hooked.includes("scale"), hooked);

    // 增删实体：删 parts[1]（挂着 position / scale / health 各一行），加一个新部件（程序的列有值，人的列补零或没有值）
    const nu = S.mint();
    step(c, "edit", (s) => {
      c.deleteEntity(s, partsBlock(S.scene), rowOf(c, partsBlock(S.scene), S.parts[1]));
      addPart(c, s, S.scene, S.empty, { position: { xyz: [9, 9, 9] } }, {}, { guid: nu });
    });
    const r1 = await saveBytes(c);
    assert(r1.stats.encoded.includes(partsBlock(S.scene)) && r1.stats.copied.includes(geoBlock(S.geo)), JSON.stringify(r1.stats));
    const out = await unzip(r1.bytes);
    assert(sameBytes(out.get("notes/readme.txt")!, enc("hello")) && dec(out.get("manifest.json")!).includes(`"mood": [1, 2.50]`), "entry and manifest key ride along as written");
    const ib = (await unzip(odd)).get(tp)!, ob = out.get(tp)!;
    const ih = parseHeader(ib, ib.length), th = parseHeader(ob, ob.length);
    // 别的数组：一个字节不动，照原来的先后
    const others = ["bad.entity", "bad.x", "blob", "weird.a.b", "flags.x", "empty.thing", "scalar.v", "locked.entity", "locked.why", "f8.v"];
    for (const n of others) assert(sameBytes(rawAt(ob, th, n), rawAt(ib, ih, n)) && th.arrays.get(n)!.dtype === ih.arrays.get(n)!.dtype && JSON.stringify(th.arrays.get(n)!.shape) === JSON.stringify(ih.arrays.get(n)!.shape), `${n} carried as written`);
    const order = (h: typeof th) => [...h.arrays.values()].filter((a) => ADD.some(([n]) => n === a.name)).sort((x, y) => sourceOrder(x) - sourceOrder(y) || (x.name < y.name ? -1 : 1)).map((a) => a.name).filter((n) => th.arrays.has(n));
    eq(order(th).join(","), order(ih).join(","), "the person's arrays keep the order of the source");
    for (const [k, v] of Object.entries(META)) eq(th.meta[k], v, `metadata ${k}`);
    // 零行照写：人的表 inventory、删光了的 scale 上的人的列
    eq(JSON.stringify(th.arrays.get("inventory.entity")?.shape), "[0]", "zero-row person table written");
    eq(JSON.stringify(th.arrays.get("scale.extra")?.shape), "[0,3]", "zero-row person column on an emptied program table written");
    assert(!th.arrays.has("scale.entity"), "the program's own zero-row table is not written");
    assert(th.arrays.has("position.buddy.has"), "a row without a value → .has written");
    assert(!th.arrays.has("position.wear.has"), "no .has where there was none and every row has a value");

    // 读回来：每一格照 GUID 对得上
    const c2 = await openBytes(r1.bytes);
    await c2.loadAll();
    eq(c2.check().length, 0, JSON.stringify(c2.check()));
    const ent = c2.table(partsBlock(S.scene), "entity"), pos = c2.table(partsBlock(S.scene), "position"), pe2 = pos.col("entity");
    const prow = (g: string) => { const er = rowOf(c2, partsBlock(S.scene), g); for (let r = 0; r < pos.end; r++) if (pos.alive(r) && pe2[r] === er) return r; return -1; };
    const a = prow(S.parts[0]), n = prow(nu);
    eq(pos.count, 2, "parts[1]'s position row went with it");
    const wear = pos.col("wear");
    eq(Array.from(wear).slice(a * 8, a * 8 + 8).join(","), Array.from(f32(1.5, 2.5)).join(","), "wear of parts[0]");
    eq(Array.from(wear).slice(n * 8, n * 8 + 8).join(","), "0,0,0,0,0,0,0,0", "a new row is zero");
    eq(pos.has("mood")[a], 1); eq(pos.has("mood")[n], 0, "a new row has no value where .has is");
    eq(ent.guid(pos.col("buddy")[a]), S.parts[2], "the reference follows the rows (parts[2] moved up a row)");
    eq(pos.has("buddy")[n], 0, "a new row's reference has no value");
    eq(dec(pos.bytesAt("tags", a)), "abc"); eq(pos.bytesAt("tags", n).length, 0, "a new row's list is empty");
    const hp = c2.table(partsBlock(S.scene), "health");
    eq(hp.count, 1, "the health row of parts[1] went with it");
    let hr = -1; for (let r = 0; r < hp.end; r++) if (hp.alive(r)) hr = r;
    eq(ent.guid(hp.col("entity")[hr]), S.parts[0], "health hangs on parts[0]");
    eq(Array.from(hp.col("hp")).slice(hr * 4, hr * 4 + 4).join(","), Array.from(f32(10.5)).join(","));
    eq(Array.from(hp.bytesAt("note", hr)).join(","), Array.from(i16(1, 2)).join(","));
    eq(c2.table(partsBlock(S.scene), "inventory").count, 0, "zero-row person table read back");

    // 删：程序的表上的人的列、人的表、别的数组、说明，一步；说它们的说明一起没了
    const items = c2.custom().items;
    const pick = (kind: string, name: string) => { const x = items.find((i) => i.block === partsBlock(S.scene) && i.kind === kind && i.name === name); assert(!!x, `${kind} ${name} listed`); return x!; };
    step(c2, "drop", (s) => {
      for (const it of [pick("table-column", "position.wear"), pick("person-table", "health"), pick("other-array", "blob"), pick("metadata", "future.key")]) c2.dropCustom(s, it);
    });
    const after = listed(c2.custom().items, partsBlock(S.scene)).join(" | ");
    for (const gone of ["position.wear", "custom.position.wear", "unit.position.wear", "person-table health", "health.hp", "health.note", "health.target", "ref.health.target", "health.pal", "ref.health.pal", "custom.health", "other-array blob", "future.key"]) assert(!after.includes(gone), `${gone} gone from the list: ${after}`);
    const r2 = await saveBytes(c2);
    const h2 = parseHeader((await unzip(r2.bytes)).get(tp)!, (await unzip(r2.bytes)).get(tp)!.length);
    for (const gone of ["position.wear", "health.entity", "health.hp", "health.note.end", "blob"]) assert(!h2.arrays.has(gone), `${gone} not written`);
    for (const gone of ["unit.position.wear", "custom.position.wear", "custom.health", "ref.health.entity", "ref.health.target", "ref.health.pal", "future.key"]) eq(h2.meta[gone], undefined, `${gone} not written`);
    assert(h2.arrays.has("position.mood") && h2.arrays.has("weird.a.b") && h2.meta["omitted.blob2"] !== undefined, "the rest still there");
    // 撤销回得来：和删之前存的那一份逐字节一样
    assert(!!c2.doc.timeline.undo(), "undo");
    const r3 = await saveBytes(c2);
    assert(sameBytes((await rawEntries(r3.bytes)).get(tp)!, (await rawEntries(r1.bytes)).get(tp)!), "undone → the tree is the bytes it was");
    // 删了的东西对不上现在的样子 = 抛，什么都不动
    step(c2, "drop again", (s) => c2.dropCustom(s, pick("other-array", "blob")));
    const sy = c2.doc.begin({ name: "y" });
    await throws(() => c2.dropCustom(sy, pick("other-array", "blob")), /not in block/, "a stale item is refused");
    sy.cancel();
  });

  it("容器不合法（头不是 JSON、数据段有洞或叠、不认识的种类、长度对不上）→ 只有那一块读不懂；别的块照样装、照样存", async () => {
    const S = sample();
    const base = await saved(S.c);
    const tp2 = TP(S.scene2);
    const good = (await unzip(base)).get(tp2)!;
    const cases: [string, Uint8Array][] = [
      ["header is not JSON", withHeaderText(good, "{not json")],
      ["overlapping data", editHeader(good, (j) => { const ks = Object.keys(j).filter((k) => k !== "__metadata__"); (j[ks[1]] as { data_offsets: [number, number] }).data_offsets = [...(j[ks[0]] as { data_offsets: [number, number] }).data_offsets]; })],
      ["unknown dtype", editHeader(good, (j) => { const k = Object.keys(j).find((x) => x !== "__metadata__")!; (j[k] as { dtype: string }).dtype = "F99"; })],
      ["length does not match", editHeader(good, (j) => { const k = Object.keys(j).find((x) => x !== "__metadata__")!; (j[k] as { shape: number[] }).shape = [999]; })],
    ];
    for (const [what, bad] of cases) {
      const f = await openBytes(await rezip(base, (m) => m.set(tp2, bad)));
      await f.load(partsBlock(S.scene)); await f.load("common");
      await throws(() => f.load(partsBlock(S.scene2)), /./, `${what}: the block cannot be read`);
      const l = await f.scanCustom();
      eq(l.unreadable.join(","), partsBlock(S.scene2), `${what}: only that block is unreadable`);
      const r = await saveBytes(f);
      assert(r.stats.copied.includes(partsBlock(S.scene2)), `${what}: the unreadable block is copied as it is`);
    }
  });

  it("第三十五节：0 和 1 只查程序的数组；程序的数组又写又省 = 毛病；说人的数组的 omitted. 不解释", async () => {
    const S = sample();
    const base = await saved(S.c);
    const tp = TP(S.scene);
    const blk = (await unzip(base)).get(tp)!;
    // 人的真假值里有 2：没事
    const okF = await openBytes(await rezip(base, (m) => m.set(tp, addArrays(blk, [["flags.x", raw("BOOL", [2], new Uint8Array([2, 3]))]], { "omitted.flags.y": "not even json" }))));
    await okF.load(partsBlock(S.scene));
    eq(okF.check().length, 0, "the person's BOOL with 2 in it is not a problem");
    // 程序的真假值里有 2：毛病
    const h = parseHeader(blk, blk.length);
    const boolName = [...h.arrays.values()].find((a) => a.dtype === "BOOL")?.name;
    assert(!!boolName, "the tree has a program BOOL array");
    const t = new Map<string, RawTensor>();
    for (const [n, a] of h.arrays) if (n !== PADDING) t.set(n, raw(a.dtype, a.shape, n === boolName ? rawAt(blk, h, n).map(() => 2) : rawAt(blk, h, n)));
    const two = writeSafetensors(t, h.meta, { first: NAMES_FIRST, padAfterFirst: PADDING });
    const f2 = await openBytes(await rezip(base, (m) => m.set(tp, two)));
    await throws(() => f2.load(partsBlock(S.scene)), /BOOL|0 or 1|not 0/i, `the program's ${boolName} with 2 in it is a problem`);
    // 程序的数组又写又省：毛病
    const posName = [...h.arrays.keys()].find((n) => n.startsWith("position.") && n !== "position.entity")!;
    const both = addArrays(blk, [], { [`omitted.${posName}`]: JSON.stringify({ dtype: h.arrays.get(posName)!.dtype, row_shape: h.arrays.get(posName)!.shape.slice(1), value: 0 }) });
    const f3 = await openBytes(await rezip(base, (m) => m.set(tp, both)));
    await throws(() => f3.load(partsBlock(S.scene)), /omitted/, `${posName} written and omitted is a problem`);
  });

  it("第三十九节第 4 处：删一个只剩人的引用指着的实体 → 那一行变成占位的、人的引用断了、名单里数得出来；存下去读回来照旧；撤销回得来；程序自己的引用照旧拒", async () => {
    const S = sample();
    const base = await saved(S.c);
    const tp = TP(S.scene);
    const b0 = await openBytes(base);
    await b0.load(partsBlock(S.scene));
    const [o0, o2] = [rowOf(b0, partsBlock(S.scene), S.parts[0]), rowOf(b0, partsBlock(S.scene), S.parts[2])];
    // position 的两行 = parts[0]、parts[1]；buddy：parts[0] 那行 → parts[2]（只有人的引用指着它）、parts[1] 那行 → parts[0]。人的表 note 挂在 parts[0] 上，about → parts[2]
    const file = await rezip(base, (m) => m.set(tp, addArrays(m.get(tp)!, [
      ["position.buddy", raw("I32", [2], i32(o2, o0))],
      ["note.entity", raw("I32", [1], i32(o0))], ["note.about", raw("I32", [1], i32(o2))],
    ], { "ref.position.buddy": "entity", "ref.note.about": "entity" })));
    const broken = (items: readonly CustomItem[]) => items.filter((i) => i.block === partsBlock(S.scene) && i.broken).map((i) => `${i.name}=${i.broken}`).sort().join(",");
    const c = await openBytes(file);
    await c.loadAll();
    eq(broken(c.custom().items), "", "nothing broken yet");
    const row2 = rowOf(c, partsBlock(S.scene), S.parts[2]);
    step(c, "delete parts[2]", (s) => c.deleteEntity(s, partsBlock(S.scene), row2));   // 以前：落定被拒（人的引用把删除卡死）
    const ent = c.table(partsBlock(S.scene), "entity");
    assert(ent.alive(row2) && ent.col("absent")[row2] === 1 && ent.guid(row2) === S.parts[2], "the row stays as a placeholder, its GUID kept");
    eq(c.hookedRows(partsBlock(S.scene), row2).length, 0, "what hung on it (part, hidden) went with it");
    eq(broken(c.custom().items), "note.about=1,position.buddy=1", "the broken references are counted in the list");
    eq(c.check().length, 0, JSON.stringify(c.check()));
    // 存下去读回来：占位的那一行照写，人的引用还指着它；没装之前扫一遍就数得出来，装了也一样
    const r = await saveBytes(c);
    const c2 = await openBytes(r.bytes);
    eq(broken((await c2.scanCustom()).items), "note.about=1,position.buddy=1", "counted from the file before loading");
    await c2.loadAll();
    eq(c2.check().length, 0, JSON.stringify(c2.check()));
    eq(broken(c2.custom().items), "note.about=1,position.buddy=1", "and after loading");
    const e2 = c2.table(partsBlock(S.scene), "entity"), p2 = c2.table(partsBlock(S.scene), "position");
    const er0 = rowOf(c2, partsBlock(S.scene), S.parts[0]);
    let pr0 = -1; for (let i = 0; i < p2.end; i++) if (p2.alive(i) && p2.col("entity")[i] === er0) pr0 = i;
    const to = p2.col("buddy")[pr0];
    assert(e2.col("absent")[to] === 1 && e2.guid(to) === S.parts[2], "parts[0]'s buddy still points at the placeholder of parts[2]");
    // 撤销：回来，不再断
    assert(!!c.doc.timeline.undo(), "undo");
    eq(ent.col("absent")[row2], 0, "undone: parts[2] lives here again");
    eq(broken(c.custom().items), "", "undone: nothing broken");
    // 程序自己的引用照旧：parts[0] 的 part.of 指着 geo 在这一块里的占位行 → 删它落定被拒
    const s = c.doc.begin({ name: "delete a placeholder the program points at" });
    c.deleteEntity(s, partsBlock(S.scene), rowOf(c, partsBlock(S.scene), S.geo));
    await throws(() => s.commit(), /still-referenced/, "a row the program still points at is not deleted");
    s.cancel();
  });

  it("第三十九节第 5 处：程序要写的名字和人带着的撞上 → 落定那一步就拒、点名；删掉写明是人的说明、又留着程序认识的名字 → 也拒；先处理掉人的那一样就行", async () => {
    const S = sample();
    const base = await saved(S.c);
    const tp = TP(S.scene);
    const b0 = await openBytes(base);
    await b0.load(partsBlock(S.scene));
    // 这棵树里程序的 locked 表一行都没有；文件写明 locked 是人的，带着 locked.entity（和程序的名字一样）、locked.why
    const file = await rezip(base, (m) => m.set(tp, addArrays(m.get(tp)!, [
      ["locked.entity", raw("I32", [1], i32(rowOf(b0, partsBlock(S.scene), S.parts[0])))], ["locked.why", raw("U8", [1, 3], enc("why"))],
    ], { "custom.locked": "mine" })));
    const c = await openBytes(file);
    await c.loadAll();
    const pick = (n: string) => { const x = c.custom().items.find((i) => i.block === partsBlock(S.scene) && i.name === n); assert(!!x, `${n} listed`); return x!; };
    const tryStep = async (name: string, fn: (s: Step) => void, refused: RegExp | null) => {
      const s = c.doc.begin({ name });
      fn(s);
      if (!refused) { s.commit(); return; }
      await throws(() => s.commit(), refused, name);
      s.cancel();
    };
    const lock = (s: Step) => { c.table(partsBlock(S.scene), "locked").addRow(s, { entity: rowOf(c, partsBlock(S.scene), S.parts[0]) }); };
    // ① 同名：程序要写 locked.entity，人带着一个同名的 → 以前留到存盘才拒，现在这一步就拒
    await tryStep("lock parts[0]", lock, /locked\.entity .*has this very name.*rename the person's one first/);
    // 拒了什么都没动，照样存得下去
    const r0 = await saveBytes(c);
    assert(r0.stats.copied.includes(partsBlock(S.scene)), "nothing changed, the tree is copied");
    // ③ 只删写明是人的说明、人带着的 locked.entity 还在 → 读回来会归程序：拒
    await tryStep("drop the declaration", (s) => c.dropCustom(s, pick("custom.locked")), /locked\.entity.*no custom\. declaration covers it.*would be the program's/);
    // 删人的 locked.entity 可以（locked.why 不是程序认识的名字）
    await tryStep("drop the person's locked.entity", (s) => c.dropCustom(s, pick("locked.entity")), null);
    // ② 程序要写的名字落在写明是人的名字下面 → 读回来会归人：拒
    await tryStep("lock parts[0] again", lock, /declares locked the person's.*read back it would be the person's/);
    // 说明也删了 → 能锁了，存下去读回来锁着
    await tryStep("drop the declaration now", (s) => c.dropCustom(s, pick("custom.locked")), null);
    await tryStep("lock parts[0] at last", lock, null);
    const c2 = await openBytes((await saveBytes(c)).bytes);
    await c2.loadAll();
    eq(c2.check().length, 0, JSON.stringify(c2.check()));
    const lk = c2.table(partsBlock(S.scene), "locked");
    eq(lk.count, 1, "parts[0] is locked");
    eq(c2.table(partsBlock(S.scene), "entity").guid(lk.col("entity")[0]), S.parts[0], "it is parts[0]");
    eq(listed(c2.custom().items, partsBlock(S.scene)).filter((x) => x.includes("locked")).join(" | "), "table-column locked.why", "the person's locked.why now rides on the program's locked table");
  });
});
