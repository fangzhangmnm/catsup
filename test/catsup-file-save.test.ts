// test/catsup-file-save.test.ts —— 文件库的改没改过、钉、回话（大刀第五刀第 8 节第 2–9、12、13 条）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 4 段）。只经公开的面（lib/catsup-file/index.ts）。
import { describe, it, eq, assert } from "./runner.mjs";
import { applySnapshot, create, inspect, memoryFiles, memorySink, memorySource, writeZip, zipFiles, type CatsupFile } from "../lib/catsup-file/index.ts";
import { RuleRefusedError } from "../lib/asset-workpiece/index.ts";
import { RawBytes, RangedBytes } from "../lib/undo/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { T, boxPack, dec, enc, gid, holePack, lookOf, mapDiff, materialPack, openClean, opts, pack, MANIFEST, st } from "./catsup-file-kit.ts";
import { commands } from "./asset-workpiece-kit.ts";

const throwsLike = (f: () => unknown, re: RegExp, what: string): void => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); };
const direct = (f: CatsupFile) => f.workpiece.gestures.begin({ label: "直接写", direct: true });
const doCmd = (f: CatsupFile, name: string, args: Record<string, unknown>) => f.workpiece.gestures.do({ name, args: args as never });
/** 同一刻的整份（钉完 discard）。 */
async function fullNow(f: CatsupFile): Promise<ReadonlyMap<string, Uint8Array>> { const s = f.freeze({ full: true }); const m = await s.files(); f.discard(s); return m; }
/** 钉一份不给 full 的、照着改表、回话。 */
async function saveInto(f: CatsupFile, base: Map<string, Uint8Array>): Promise<Map<string, Uint8Array>> { const s = f.freeze(); const next = await applySnapshot(base, s); f.confirm(s); return next; }

describe("第五刀第 2 条：刚打开就钉", () => {
  it("remove 是空的，files() 只有 manifest.json；钉两次（中间 discard）字节一样；写出去读回来再写一样", async () => {
    const f = await openClean(boxPack());
    const s1 = f.freeze(); eq(s1.remove.length, 0); eq([...(await s1.files()).keys()].join(","), "manifest.json");
    eq(dec((await s1.files()).get("manifest.json")!), MANIFEST, "manifest 照手写的");
    assert((await s1.files()) === (await s1.files()), "叫几次给同一份");
    f.discard(s1);
    const a = await fullNow(f), b = await fullNow(f);
    assert(mapDiff(a, b) === null, "同一份内存钉两次一样");
    const g = await openClean(new Map(a));
    assert(mapDiff(await fullNow(g), a) === null, "写出去 → 读回来 → 再写");
  });
});

describe("第五刀第 3 条：改一样东西的一个 property", () => {
  it("dirty；只有它的文件夹和 manifest；applySnapshot 和整份一样；戳在最前、别的先后不变", async () => {
    const base = boxPack(), f = await openClean(base);
    doCmd(f, "setProp", { guid: gid(1), name: "name", value: "crate" });
    eq(f.dirty, true);
    eq(f.differences().map((d) => `${d.how} ${d.at}`).join(" | "), `changed workpiece/definitions/${gid(1)}/`);
    const s = f.freeze();
    eq(s.remove.join(","), `workpiece/definitions/${gid(1)}/`);
    eq([...(await s.files()).keys()].join(","), `manifest.json,workpiece/definitions/${gid(1)}/geometry.safetensors,workpiece/definitions/${gid(1)}/properties.json`);
    const next = await applySnapshot(base, s);
    f.discard(s);
    assert(mapDiff(next, await fullNow(f)) === null, "applySnapshot = 整份");
    eq(dec(next.get(`workpiece/definitions/${gid(1)}/properties.json`)!), `{ "_etag": "m1", "_timestamp": "n1", "name": "crate", "size": [1, 1, 1] }`);
  });
});

describe("第五刀第 4 条：存档点", () => {
  it("改 → 撤销 = 干净；改 → 钉 → 回话 = 干净 → 撤销 = 不干净 → 重做 = 干净", async () => {
    const f = await openClean(boxPack()), h = f.workpiece.history;
    doCmd(f, "setProp", { guid: gid(1), name: "a", value: 1 }); eq(f.dirty, true);
    h.undo(); eq(f.dirty, false, "撤销回到存档点");
    doCmd(f, "setProp", { guid: gid(1), name: "a", value: 2 });
    const s = f.freeze(); f.confirm(s); eq(f.dirty, false, "回话之后干净");
    h.undo(); eq(f.dirty, true, "撤销 = 离开存档点"); h.redo(); eq(f.dirty, false, "重做 = 回来");
  });
  it("钉和回话之间又改 = 回话之后还不干净；那一样照旧在 differences 里", async () => {
    const f = await openClean(boxPack());
    doCmd(f, "setProp", { guid: gid(1), name: "a", value: 1 });
    const s = f.freeze();
    doCmd(f, "setProp", { guid: gid(1), name: "a", value: 2 });
    f.confirm(s);
    eq(f.dirty, true); eq(f.differences().map((d) => d.how).join(","), "changed");
    eq(f.writtenBy, "hand");
  });
  it("writtenBy：给了就写那个，回话之后就是那个；discard 不换", async () => {
    const f = await openClean(boxPack());
    const s = f.freeze({ writtenBy: "catsup 0.20" });
    eq(dec((await s.files()).get("manifest.json")!), '{"contract":9,"written_by":"catsup 0.20","conventions":{"unit":"m","up":"+z"}}');
    f.discard(s); eq(f.writtenBy, "hand");
    f.confirm(f.freeze({ writtenBy: "catsup 0.20" })); eq(f.writtenBy, "catsup 0.20");
  });
});

describe("第五刀第 5 条 / 第八刀第 10 条：只动清单里的 = 不脏，钉出来不带它们", () => {
  it("清单里的列", async () => {
    const f = await openClean(boxPack());
    doCmd(f, "addGeo", { guid: gid(1), kind: "sel", rows: 2, cols: [{ name: "on", type: "f64" }, { name: "id", type: "i32" }] });
    f.confirm(f.freeze()); eq(f.dirty, false);
    doCmd(f, "touch", { guid: gid(1), kind: "sel", column: "on", rows: [0] }); eq(f.dirty, false, "清单里的列不脏");
    const all = await fullNow(f), geo = all.get(`workpiece/definitions/${gid(1)}/geometry.safetensors`)!;
    assert(!dec(geo).includes("sel.on"), "清单里的列不写"); assert(dec(geo).includes("sel.id"), "别的列写");
  });
});

describe("第八刀第 6 节第 10 条：契约号 7 里不许带表 / 带内容的类型带了 = CannotWriteError，什么都没钉", () => {
  const M = gid(10);
  const cases: [string, (f: CatsupFile) => void, RegExp][] = [
    ["材质加了表", (f) => doCmd(f, "addGeo", { guid: M, kind: "pt", rows: 1, cols: [{ name: "p", type: "f64" }] }), /does not carry tables but it has kinds pt/],
    ["材质只有一条说明", (f) => { const s = f.workpiece.gestures.begin({ label: "说明", direct: true }); f.workpiece.writer.setTableNote(s.pass, M, "a", "1"); s.commit(); }, /does not carry tables but it has table notes/],
    ["材质放了 blob", (f) => doCmd(f, "setBlob", { guid: M, tag: 3 }), /does not carry content but it has a blob/],
  ];
  for (const [what, act, re] of cases) it(what, async () => {
    const f = await openClean(materialPack());
    act(f); assert(f.dirty, `${what}：脏了`);
    let e: unknown = null; try { f.freeze(); } catch (x) { e = x; }
    assert(e instanceof Error && e.name === "CannotWriteError" && re.test(e.message) && e.message.includes(M), `${what}：${String(e)}`);
    assert(f.dirty, `${what}：还是脏的`);
    f.workpiece.history.undo(); eq(f.dirty, false, `${what}：撤回去 = 干净`);
    const s = f.freeze(); f.confirm(s);   // 上一次什么都没钉：不会说「上一份还没回话」
  });
});

describe("第五刀第 6 条：加一样、删一样", () => {
  it("differences、remove、files() 各是什么；删了再撤销 = 干净", async () => {
    const base = materialPack(), f = await openClean(base);
    doCmd(f, "add", { guid: gid(30), type: "layers", props: { name: "new" } });
    doCmd(f, "remove", { guid: gid(11) });
    eq(f.differences().map((d) => `${d.how} ${d.at}`).join(" | "), `added workpiece/layers/${gid(30)}/ | removed workpiece/textures/${gid(11)}/`);
    const s = f.freeze();
    eq(s.remove.join(" | "), `workpiece/layers/${gid(30)}/ | workpiece/textures/${gid(11)}/`);
    eq([...(await s.files()).keys()].join(","), `manifest.json,workpiece/layers/${gid(30)}/layer.json`);
    const next = await applySnapshot(base, s);
    eq([...next.keys()].filter((p) => p.includes(gid(11))).length, 0, "删掉的那样东西的文件全没了");
    f.discard(s);
    const h = f.workpiece.history; h.undo(); h.undo(); eq(f.dirty, false, "撤销两步 = 干净");
  });
});

describe("第五刀第 7 条：一次只许一份", () => {
  it("pending 时再钉 = 抛；discard 之后能钉；confirm 一份不是 pending 的 = 抛；有一步开着时钉 = 抛", async () => {
    const f = await openClean(boxPack());
    const s = f.freeze(); assert(f.pending === s);
    throwsLike(() => f.freeze(), /not been answered/, "pending 时再钉");
    f.discard(s); eq(f.pending, null);
    throwsLike(() => f.confirm(s), /not the pending/, "回话一份已经 discard 的");
    const s2 = f.freeze(); f.confirm(s2);
    const x = direct(f);
    throwsLike(() => f.freeze(), /a step is open/, "有一步开着"); x.cancel();
    f.close(); throwsLike(() => f.dirty, /closed/, "close 之后");
  });
});

describe("第五刀第 8 条：压实改号", () => {
  const files = () => pack({
    "manifest.json": MANIFEST,
    [`workpiece/definitions/${gid(1)}/properties.json`]: `{ "_etag": "e1", "_timestamp": "t1" }`,
    [`workpiece/definitions/${gid(1)}/geometry.safetensors`]: st({
      "pt.p": T("F64", [5], [10, 11, 12, 13, 14]),
      "ed.v": T("I32", [3, 2], [0, 4, 2, 4, 4, 4]),
      "ed.o": T("I32", [3], [2, 0, 0]), "ed.o.has": T("BOOL", [3], [1, 0, 1]),
    }, { index_of: '{"ed.o":"pt","ed.v":"pt"}' }),   // 第二十四刀：行号列写在文件头保留的键里
  });
  it("删两行没人指着的点 → 钉 → 再打开：行挤紧、号跟着改、optional 的「没有」不改（「没有」的格子是 0）", async () => {
    const f = await openClean(files());
    const x = direct(f); f.workpiece.writer.table(gid(1), "pt")!.removeRows(x.pass, [1, 3]); x.commit();
    const again = await openClean(new Map(await fullNow(f))), t = again.workpiece.reader;
    eq(Array.from(t.table(gid(1), "pt")!.column("p")).join(","), "10,12,14");
    eq(Array.from(t.table(gid(1), "ed")!.column("v")).join(","), "0,2,1,2,2,2");
    eq(Array.from(t.table(gid(1), "ed")!.column("o")).join(","), "1,0,0");
    eq(Array.from(t.table(gid(1), "ed")!.has("o")!).join(","), "1,0,1");
  });
  it("删一行有人指着的点 = 落定那一下被工件自带的规矩 index 拒（钉的时候抛那一条在排版那一段测：规矩关不掉，从公开的面到不了）", async () => {
    const f = await openClean(files());
    const x = direct(f); f.workpiece.writer.table(gid(1), "pt")!.removeRows(x.pass, [4]);
    let e: unknown = null; try { x.commit(); } catch (y) { e = y; }
    assert(e instanceof RuleRefusedError && /refused by rules: index \(.*\): ed\.v row 0: 4 is not a live row of pt/.test(String(e)), String(e));
    x.cancel();
  });
});

describe("第五刀第 9 条：几何的说明", () => {
  it("setTableNote 之后写出去再读回来一样；copy 带着；删列之后那条备注还在", async () => {
    const f = await openClean(holePack()), g = gid(2);
    let x = direct(f); f.workpiece.writer.setTableNote(x.pass, g, "author", "hand"); f.workpiece.writer.setTableNote(x.pass, g, "fc.hole", "which ring is the hole"); x.commit();
    x = direct(f); f.workpiece.writer.copy(x.pass, g, gid(40)); x.commit();
    x = direct(f); f.workpiece.writer.table(g, "fc")!.removeColumn(x.pass, "hole"); x.commit();
    const before = JSON.stringify(f.workpiece.reader.tableNotes(g));
    eq(JSON.stringify(f.workpiece.reader.tableNotes(gid(40))), before, "copy 带着（删列不动说明，所以两样一样）");
    eq(JSON.parse(before)["fc.hole"], "which ring is the hole", "和删掉的那一列同名的说明还在");
    eq(f.workpiece.reader.table(g, "fc")!.columns().map((c) => c.name).join(","), "smooth", "那一列确实删了");
    const again = await openClean(new Map(await fullNow(f)));
    eq(JSON.stringify(again.workpiece.reader.tableNotes(g)), JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(before)).sort((a, b) => (a[0] < b[0] ? -1 : 1)))), "来回一样（文件头里按名字排）");
    eq(again.workpiece.reader.tableNotes(g)!["author"], "hand");
    eq(again.workpiece.reader.tableNotes(g)!["fc.hole"], "which ring is the hole", "没有那一列的说明写出去再读回来还在");
    eq(JSON.stringify(again.workpiece.reader.tableNotes(gid(40))), JSON.stringify(again.workpiece.reader.tableNotes(g)), "copy 出来的那样东西的说明一样");
  });
});

describe("第五刀第 12 条：create → 加东西 → 钉 → zip → 打开", () => {
  it("和内存里一样", async () => {
    const f = create(opts(), { conventions: { unit: "m" }, writtenBy: "test" });
    eq(f.dirty, false);
    doCmd(f, "add", { guid: gid(1), type: "definitions", props: { name: "box", list: [1, "二", { deep: true }] } });
    doCmd(f, "addGeo", { guid: gid(1), kind: "pt", rows: 3, cols: [{ name: "p", type: "f64", width: 3, fill: 1.5 }, { name: "k", type: "u8", optional: true }] });
    doCmd(f, "add", { guid: gid(2), type: "textures", props: { name: "tex" } });
    doCmd(f, "setBlob", { guid: gid(2), tag: 9 });
    eq(f.dirty, true);
    const s = f.freeze(), files = await applySnapshot(new Map(), s); f.confirm(s);
    const sink = memorySink(); await writeZip(files, sink, nodeZipCodec);
    const back = (await inspect(await zipFiles(memorySource(sink.bytes()), nodeZipCodec), opts())).open();
    eq(await lookOf(back.workpiece.reader), await lookOf(f.workpiece.reader));
    eq(back.dirty, false); eq(back.writtenBy, "test");
    assert(back.workpiece.reader.blob(gid(2)) instanceof RawBytes, "格式 tag 没登记 = RawBytes"); eq(back.workpiece.reader.blob(gid(2))!.format, "tag");
    throwsLike(() => create(opts(), { conventions: [] as never, writtenBy: "x" }), /conventions/, "conventions 不是对象");
  });
});

describe("第五刀第 13 条：blob 的格式名", () => {
  it("工厂建出来的格式名不对 = 打开时抛", async () => {
    const d = await inspect(memoryFiles(materialPack()), opts({ blobs: { png: (b) => new RawBytes(b, "jpg") } }));
    throwsLike(() => d.open(), /says its format is "jpg"/, "格式名不对");
  });
  it("没登记的格式原样进出（字节和格式名）", async () => {
    const m = pack({ "manifest.json": MANIFEST, [`workpiece/audio/${gid(5)}/audio.json`]: "{}", [`workpiece/audio/${gid(5)}/audio.weird-fmt`]: enc("bytes") });
    const f = await openClean(m);
    eq(f.workpiece.reader.blob(gid(5))!.format, "weird-fmt");
    assert(mapDiff(await fullNow(f), m) === null, "原样写回去");
  });
});

describe("第七刀第 14 条：字节在钉的那一下就要", () => {
  it("钉了之后再改那一块内容（能按范围改的字节），files() 交出来的是钉的那一下的字节；下一次钉的是改过的", async () => {
    type Arg = { guid: string; bytes: number[]; at?: number };
    const cmds = commands();
    cmds.define("setRanged", { run: (w, p, x) => { const o = x as unknown as Arg; w.setBlob(p, o.guid, new RangedBytes(Uint8Array.from(o.bytes), "bin")); } });
    cmds.define("writeRanged", { run: (w, p, x) => { const o = x as unknown as Arg; (w.blob(o.guid) as RangedBytes).write(p, [o.at ?? 0], [Uint8Array.from(o.bytes)]); } });
    const f = create(opts({ commands: cmds }), { conventions: { unit: "m" }, writtenBy: "t" });
    doCmd(f, "add", { guid: gid(2), type: "textures", props: { name: "tex" } });
    doCmd(f, "setRanged", { guid: gid(2), bytes: [1, 2, 3, 4] });
    const s1 = f.freeze({ full: true });
    doCmd(f, "writeRanged", { guid: gid(2), at: 0, bytes: [9, 9] });   // 钉了之后、拿字节之前改
    const files1 = await s1.files(), path = [...files1.keys()].find((k) => k.endsWith("/image.bin"));
    assert(path !== undefined, `有那一块的内容：${[...files1.keys()].join(" ")}`);
    eq(Array.from(files1.get(path!)!).join(","), "1,2,3,4", "交出来的是钉的那一下的字节");
    f.confirm(s1);
    const s2 = f.freeze({ full: true });
    eq(Array.from((await s2.files()).get(path!)!).join(","), "9,9,3,4", "下一次钉的是改过的");
    f.confirm(s2);
  });
});
