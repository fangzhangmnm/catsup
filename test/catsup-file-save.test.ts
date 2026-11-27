// test/catsup-file-save.test.ts —— 文件库的改没改过、钉、回话（大刀第五刀第 8 节第 2–9、12、13 条）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 4 段）。只经公开的面（lib/catsup-file/index.ts）。
import { describe, it, eq, assert } from "./runner.mjs";
import { applySnapshot, create, inspect, memoryFiles, memorySink, memorySource, writeZip, zipFiles, type CatsupFile } from "../lib/catsup-file/index.ts";
import { RuleRefusedError } from "../lib/asset-workpiece/index.ts";
import { RawBytes, RangedBytes } from "../lib/undo/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { T, boxPack, dec, enc, gid, holePack, lookOf, mapDiff, materialPack, openClean, opts, pack, MANIFEST, st } from "./catsup-file-kit.ts";
import { commands } from "./asset-workpiece-kit.ts";
import { CommandRegistry } from "../lib/command-registry/index.ts";
import { registerAssetCommands } from "../lib/asset-commands/index.ts";
import type { AssetWriter } from "../lib/asset-workpiece/index.ts";
import { meshTablesOf, readMesh } from "../lib/mesh/index.ts";
import { registerFreeformCommands } from "../src/freeform/commands.ts";
import { doCall } from "./gesture-kit.ts";

const throwsLike = (f: () => unknown, re: RegExp, what: string): void => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); };
/** 开一步命令的手势（第三十刀之前：直接写的手势退出这里，改走十二条 asset.* 命令）。 */
const openStep = (f: CatsupFile) => f.workpiece.gestures.begin({ label: "命令" });
type Step = ReturnType<typeof openStep>;
const del = (x: Step, guid: string, domain: string, rows: number[]) => x.run({ name: "asset.deleteElements", args: { guid, domain, rows } as never });
const setV = (x: Step, guid: string, domain: string, name: string, rows: number[], values: number[]) => x.run({ name: "asset.setAttributeValues", args: { guid, domain, name, rows, values } as never });
const doCmd = (f: CatsupFile, name: string, args: Record<string, unknown>) => doCall(f.workpiece.gestures, { name, args: args as never });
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
    eq(dec((await s.files()).get("manifest.json")!), '{"contract":13,"written_by":"catsup 0.20","conventions":{"unit":"m","up":"+z"}}');
    f.discard(s); eq(f.writtenBy, "hand");
    f.confirm(f.freeze({ writtenBy: "catsup 0.20" })); eq(f.writtenBy, "catsup 0.20");
  });
});

describe("第五刀第 5 条 / 第八刀第 10 条 / 第三十五刀：只动清单里的 = 不脏，可是钉的时候照样写（另记的一笔）", () => {
  it("清单里的列", async () => {
    const f = await openClean(boxPack());
    doCmd(f, "addGeo", { guid: gid(1), kind: "sel", rows: 2, cols: [{ name: "on", type: "f64" }, { name: "id", type: "i32" }] });
    f.confirm(f.freeze()); eq(f.dirty, false);
    doCmd(f, "touch", { guid: gid(1), kind: "sel", column: "on", rows: [0] }); eq(f.dirty, false, "清单里的列不脏");
    eq(f.differences().length, 0, "不进 differences");
    const s = f.freeze(), files = await s.files(), geo = files.get(`workpiece/definitions/${gid(1)}/geometry.safetensors`);
    assert(geo !== undefined && dec(geo).includes("sel.on") && dec(geo).includes("sel.id"), "增量钉也带上这一样，清单里的列照写");
    assert(s.remove.includes(`workpiece/definitions/${gid(1)}/`), "那个文件夹整个重写");
    f.confirm(s);
    const s2 = f.freeze(); eq((await s2.files()).size, 1, "回话之后那一笔清掉：下一次只有 manifest"); f.discard(s2);
    const all = await fullNow(f), g2 = all.get(`workpiece/definitions/${gid(1)}/geometry.safetensors`)!;
    assert(dec(g2).includes("sel.on"), "整份钉也写");
  });
  it("钉了、回话之前又动了 = 那一笔留着", async () => {
    const f = await openClean(boxPack());
    doCmd(f, "addGeo", { guid: gid(1), kind: "sel", rows: 2, cols: [{ name: "on", type: "f64" }] });
    f.confirm(f.freeze());
    doCmd(f, "touch", { guid: gid(1), kind: "sel", column: "on", rows: [0] });
    const s = f.freeze();
    doCmd(f, "touch", { guid: gid(1), kind: "sel", column: "on", rows: [1] });
    f.confirm(s);
    const s2 = f.freeze(); assert((await s2.files()).has(`workpiece/definitions/${gid(1)}/geometry.safetensors`), "钉之后又动的那一下还在下一次里"); f.discard(s2);
  });
});

describe("第八刀第 6 节第 10 条：契约号 7 里不许带表 / 带内容的类型带了 = CannotWriteError，什么都没钉", () => {
  const M = gid(10);
  const cases: [string, (f: CatsupFile) => void, RegExp][] = [
    ["材质加了表", (f) => doCmd(f, "addGeo", { guid: M, kind: "pt", rows: 1, cols: [{ name: "p", type: "f64" }] }), /does not carry tables but it has domains pt/],
    ["材质只有一条说明", (f) => doCmd(f, "asset.setGeometryNote", { guid: M, key: "a", value: "1" }), /does not carry tables but it has table notes/],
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
    const x = openStep(f);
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
      "ed.v": T("I32", [3, 2], [0, 4, 2, 4, 4, 4]), "ed.v.has": T("BOOL", [3], [1, 1, 1]),   // 第二十六刀：行号列带 .has
      "ed.o": T("I32", [3], [2, 0, 0]), "ed.o.has": T("BOOL", [3], [1, 0, 1]),
    }, { index_of: '{"ed.o":"pt","ed.v":"pt"}' }),   // 第二十四刀：行号列写在文件头保留的键里
  });
  it("删两行没人指着的点 → 钉 → 再打开：行挤紧、号跟着改、optional 的「没有」不改（「没有」的格子是 0）", async () => {
    const f = await openClean(files());
    const x = openStep(f); del(x, gid(1), "pt", [1, 3]); x.commit();
    const again = await openClean(new Map(await fullNow(f))), t = again.workpiece.reader;
    eq(Array.from(t.table(gid(1), "pt")!.column("p")).join(","), "10,12,14");
    eq(Array.from(t.table(gid(1), "ed")!.column("v")).join(","), "0,2,1,2,2,2");
    eq(Array.from(t.table(gid(1), "ed")!.column("o")).join(","), "1,0,0");
    eq(Array.from(t.table(gid(1), "ed")!.has("o")!).join(","), "1,0,1");
  });
  it("删一行有人指着的点 = 落定那一下被工件自带的规矩 index 拒（钉的时候抛那一条在排版那一段测：规矩关不掉，从公开的面到不了）", async () => {
    const f = await openClean(files());
    const x = openStep(f); del(x, gid(1), "pt", [4]);
    let e: unknown = null; try { x.commit(); } catch (y) { e = y; }
    assert(e instanceof RuleRefusedError && /refused by rules: index \(.*\): ed\.v row 0: 4 is not a live row of pt/.test(String(e)), String(e));
    x.cancel();
  });
});

describe("第二十四刀第 3 节：存了再开，每个行号指着的还是同一个", () => {
  type R = import("../lib/asset-workpiece/index.ts").AssetReader;
  const cells = (d: ArrayLike<number>, at: number, n: number): number[] => Array.from({ length: n }, (_, j) => d[at + j]);
  const live = (t: { end: number; alive(r: number): boolean }) => { const o: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) o.push(r); return o; };
  /** 每种图元活着的行（照先后）的标签；每个行号格（活着的行、照先后）指着的那一行的标签（optional 空着 = null）。存盘挤紧行、重编号，这一份应该一个字不变。 */
  function look(r: R): string {
    const out: Record<string, unknown> = {};
    for (const k of [...r.domains(gid(1))].sort()) {
      const t = r.table(gid(1), k)!;
      out[k] = live(t).map((x) => t.column("lab")[x]);
      for (const c of t.columns()) {
        if (c.type !== "index") continue;
        const to = r.table(gid(1), c.of!)!, w = c.width ?? 1, data = t.column(c.name), has = t.has(c.name);
        out[`${k}.${c.name}`] = live(t).map((x) => (has && !has[x] ? null : Array.from({ length: w }, (_, j) => to.column("lab")[data[x * w + j]])));
      }
    }
    return JSON.stringify(out);
  }
  it("每种图元一列独一无二的标签；随机删没人指着的行、加行并指过去、改指向、删被指着的行同时把指着它的改走（8 个种子）：存了再开，标签和每格指着谁都一样；带死行", async () => {
    let deadBeforeSave = 0;
    for (let seed = 1; seed <= 8; seed++) {
      let sd = seed * 7919;
      const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647, int = (n: number) => Math.floor(rnd() * n);
      const NP = 12, NE = 10, NF = 6, range = (n: number, b: number) => Array.from({ length: n }, (_, i) => b + i);
      const oHas = Array.from({ length: NE }, () => int(2));
      const f = await openClean(pack({
        "manifest.json": MANIFEST,
        [`workpiece/definitions/${gid(1)}/properties.json`]: `{ "_etag": "e1", "_timestamp": "2026-11-26T00:00:00Z", "name": "g" }`,
        [`workpiece/definitions/${gid(1)}/geometry.safetensors`]: st({
          "pt.lab": T("F64", [NP], range(NP, 100)),
          "ed.lab": T("F64", [NE], range(NE, 200)), "ed.v": T("I32", [NE, 2], Array.from({ length: NE * 2 }, () => int(NP))), "ed.v.has": T("BOOL", [NE], new Array(NE).fill(1)),
          "ed.o": T("I32", [NE], oHas.map((h) => (h ? int(NP) : 0))), "ed.o.has": T("BOOL", [NE], oHas),   // 空着的格写 0（文件的规矩）
          "fc.lab": T("F64", [NF], range(NF, 300)), "fc.e": T("I32", [NF, 3], Array.from({ length: NF * 3 }, () => int(NE))), "fc.e.has": T("BOOL", [NF], new Array(NF).fill(1)),
        }, { index_of: '{"ed.o":"pt","ed.v":"pt","fc.e":"ed"}' }),
      }));
      const r = f.workpiece.reader;
      /** 指着 kind 那一行的格子：[种类, 列, 行, 第几个]。 */
      const pointing = (kind: string, row: number): [string, string, number, number][] => {
        const o: [string, string, number, number][] = [];
        for (const k of r.domains(gid(1))) {
          const t = r.table(gid(1), k)!;
          for (const c of t.columns()) {
            if (c.type !== "index" || c.of !== kind) continue;
            const cw = c.width ?? 1, data = t.column(c.name), has = t.has(c.name);
            for (const x of live(t)) if (!has || has[x]) for (let j = 0; j < cw; j++) if (data[x * cw + j] === row) o.push([k, c.name, x, j]);
          }
        }
        return o;
      };
      let label = 1000;
      for (let step = 0; step < 14; step++) {
        const x = openStep(f), u = int(4), kind = int(2) ? "pt" : "ed";
        const rows = live(r.table(gid(1), kind)!), lp = live(r.table(gid(1), "pt")!);
        if (u === 0) {   // 删一行没人指着的
          const free = rows.filter((y) => pointing(kind, y).length === 0);
          if (free.length > 1) del(x, gid(1), kind, [free[int(free.length)]]);
        } else if (u === 1) {   // 加一行（同一步里先删一行没人指着的，新行不会拿到它的号）并让一格指过去
          const free = rows.filter((y) => pointing(kind, y).length === 0);
          if (free.length > 1) del(x, gid(1), kind, [free[int(free.length)]]);
          const [nw] = x.run({ name: "asset.addElements", args: { guid: gid(1), domain: kind, count: 1, values: { lab: [label++] } } as never }) as number[];   // 第二十六刀：lab 不可空，值跟着新行递
          if (kind === "pt") { const e = live(r.table(gid(1), "ed")!); setV(x, gid(1), "ed", "o", [e[int(e.length)]], [nw]); }
          else {
            setV(x, gid(1), "ed", "v", [nw], [lp[int(lp.length)], lp[int(lp.length)]]);   // 新行的行号格空着（第二十六刀）：自己写上
            const fc = live(r.table(gid(1), "fc")!), y = fc[int(fc.length)], cur = cells(r.table(gid(1), "fc")!.column("e"), y * 3, 3); cur[int(3)] = nw; setV(x, gid(1), "fc", "e", [y], cur); }
        } else if (u === 2) {   // 删一行被指着的，同一步把指着它的都改到别的活行上
          if (rows.length > 2) {
            const dead = rows[int(rows.length)], rest = rows.filter((y) => y !== dead);
            for (const [k, col, y, j] of pointing(kind, dead)) {
              const c = r.table(gid(1), k)!.columns().find((s) => s.name === col)!, cw = c.width ?? 1;
              const cur = cells(r.table(gid(1), k)!.column(col), y * cw, cw); cur[j] = rest[int(rest.length)];
              setV(x, gid(1), k, col, [y], cur);
            }
            del(x, gid(1), kind, [dead]);
          }
        } else {   // 改一格的指向
          const e = live(r.table(gid(1), "ed")!), y = e[int(e.length)];
          setV(x, gid(1), "ed", "v", [y], [lp[int(lp.length)], lp[int(lp.length)]]);
        }
        x.commit();
      }
      for (const k of ["pt", "ed", "fc"]) { const t = r.table(gid(1), k)!; deadBeforeSave += t.end - live(t).length; }
      const before = look(r);
      const again = await openClean(new Map(await fullNow(f)));
      eq(look(again.workpiece.reader), before, `种子 ${seed}`);
      for (const k of ["pt", "ed", "fc"]) { const t = again.workpiece.reader.table(gid(1), k)!; eq(live(t).length, t.end, `种子 ${seed} ${k}：再开之后行是挤紧的`); }
    }
    assert(deadBeforeSave > 20, `存之前有死行（存盘要重编号）：${deadBeforeSave}`);
  });
});

describe("第五刀第 9 条：几何的说明", () => {
  it("setTableNote 之后写出去再读回来一样；copy 带着；删列之后那条备注还在", async () => {
    const f = await openClean(holePack()), g = gid(2);
    let x = openStep(f); x.run({ name: "asset.setGeometryNote", args: { guid: g, key: "author", value: "hand" } as never }); x.run({ name: "asset.setGeometryNote", args: { guid: g, key: "fc.hole", value: "which ring is the hole" } as never }); x.commit();
    x = openStep(f); x.run({ name: "asset.copy", args: { from: g, to: gid(40) } as never }); x.commit();
    x = openStep(f); x.run({ name: "asset.deleteAttribute", args: { guid: g, domain: "fc", name: "hole" } as never }); x.commit();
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

/** 一样东西跟行号无关的样子：属性、每张面沿环的点的位置、每条边两头的位置、每个点的位置、列（按名字排）。 */
function geometryLook(rd: import("../lib/asset-workpiece/index.ts").AssetReader, g: string): string {
  const t = meshTablesOf(rd, g), m = readMesh(t);
  if (m.kind === "unreadable") return `unreadable: ${m.detail}`;
  const pos = t.column("point", "position"), cp = t.column("corner", "point"), ep = t.column("edge", "point");
  const P = (p: number) => `${pos[3 * p]} ${pos[3 * p + 1]} ${pos[3 * p + 2]}`, out: string[] = [JSON.stringify(rd.find(g, []))];
  for (const d of rd.domains(g).slice().sort()) out.push(`${d}: ${rd.table(g, d)!.columns().map((c) => `${c.name}:${c.type}x${c.width ?? 1}`).sort().join(" ")}`);
  for (let f = 0; f < t.rows("face"); f++) if (t.alive("face", f)) out.push(`face ${Array.from(m.rings.corners.subarray(m.rings.start[f], m.rings.start[f + 1]), (c) => P(cp[c])).join(" | ")}`);
  for (let e = 0; e < t.rows("edge"); e++) if (t.alive("edge", e)) out.push(`edge ${P(ep[2 * e])} | ${P(ep[2 * e + 1])}`);
  for (let p = 0; p < t.rows("point"); p++) if (t.alive("point", p)) out.push(`point ${P(p)}`);
  return out.join("\n");
}

describe("第三十刀：一条龙（mesh.* 命令一路做下来，存了再开前后一样）", () => {
  it("空定义 → 加方块 → 环切 → 挤出 → 挪点 → 删一张面；每一步都单独落定、lib/mesh 认得出；存了再开逐样一样", async () => {
    const reg = new CommandRegistry<AssetWriter>(); commands(reg.table); registerAssetCommands(reg); registerFreeformCommands(reg);
    const f = create(opts({ commands: reg.table }), { conventions: { unit: "m" }, writtenBy: "catsup-file-save.test" }), r = f.workpiece.reader, G = gid(1);
    const live = (d: string) => { const t = r.table(G, d)!, out: number[] = []; for (let i = 0; i < t.end; i++) if (t.alive(i)) out.push(i); return out; };
    const step = (name: string, args: Record<string, unknown>) => {
      const got = doCmd(f, name, { guid: G, ...args }) as { points: number[]; edges: number[]; faces: number[] };
      const m = readMesh(meshTablesOf(r, G));
      assert(m.kind !== "unreadable", `${name} 之后认得出：${m.kind === "unreadable" ? m.detail : ""}`);
      return got;
    };
    doCmd(f, "asset.add", { guid: G, type: "definitions", properties: { name: "box" } });
    const box = step("mesh.addPrimitive", { kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] });
    eq(box.faces.length, live("face").length, "加进来的面就是表里全部的面");
    const loop = step("mesh.cutLoop", { edge: box.edges[0] });
    assert(live("face").length > box.faces.length && loop.points.length > 0, "环切多出面和点");
    const up = step("mesh.extrudeRegion", { faces: [live("face")[0]], offset: [0, 0, 0.5] });
    assert(up.faces.length > 0, "挤出长出侧面");
    step("mesh.transformPoints", { points: up.points, xform: [1, 0, 0, 0.25, 0, 1, 0, 0, 0, 0, 1, 0] });
    const before = live("face").length;
    step("mesh.deleteElements", { faces: [live("face")[live("face").length - 1]] });
    eq(live("face").length, before - 1, "删掉一张面");
    const s = f.freeze({ full: true }), files = await s.files(); f.confirm(s);
    const back = await openClean(new Map(files));
    eq(geometryLook(back.workpiece.reader, G), geometryLook(r, G), "存了再开逐样一样（按元素比：存盘压掉死行、行号会重排，列按名字排）");
    const m2 = readMesh(meshTablesOf(back.workpiece.reader, G));
    assert(m2.kind !== "unreadable", "再开的也认得出");
  });
});

// 第五十八刀乙（定义 ai-docs/20261127-rows-only-grow-central-compaction-definition.md 第八节，攻击场景 6、10 前半、12）——Catsup小弟 2026-11-27
describe("第五十八刀乙：填洞（asset.packRows，名字暂定）", () => {
  /** 一样东西每张表的原样：末尾、每个号活不活、每一列的原始数（连「有没有」）。比的是号，不只是活行的先后。 */
  const raw = (f: CatsupFile, g: string): string => {
    const r = f.workpiece.reader, out: string[] = [];
    for (const d of r.domains(g).slice().sort()) {
      const t = r.table(g, d)!, al: number[] = [];
      for (let i = 0; i < t.end; i++) al.push(t.alive(i) ? 1 : 0);
      out.push(`${d} end=${t.end} alive=${al.join("")} ` + t.columns().map((c) => `${c.name}=[${Array.from(t.column(c.name)).join(",")}]${t.has(c.name) ? `has[${Array.from(t.has(c.name)!).join("")}]` : ""}`).join(" "));
    }
    return out.join("\n");
  };
  const G = gid(2);
  /** 带洞的面删掉外圈：点、环上的点、环各删一半，剩下的号都得往前挪；三层行号列（fc.hole → rg、rg.start → lp、lp.v → pt）都要改号。 */
  const cutOuter = async () => {
    const f = await openClean(holePack()), x = openStep(f);
    del(x, G, "rg", [0]); del(x, G, "lp", [0, 1, 2, 3]); del(x, G, "pt", [0, 1, 2, 3]); x.commit();
    return f;
  };
  it("场景 6：活行先后不变、行号列指对、存出来的字节和填之前一样、戳和名单没变；撤销整份连号回到填之前，再撤回到最开始；重做两次回到填完", async () => {
    const f0 = await openClean(holePack()), start = raw(f0, G);
    const f = await cutOuter(), h = f.workpiece.history;
    const before = raw(f, G), bytes = await fullNow(f), diffs = JSON.stringify(f.differences());
    eq(raw(f, G).split("\n")[0], "fc end=1 alive=1 hole=[1]has[1] smooth=[0]", "填之前：面的洞指着 1 号环");
    doCmd(f, "asset.packRows", { guid: G });
    const after = raw(f, G);
    eq(after, [
      "fc end=1 alive=1 hole=[0]has[1] smooth=[0]",
      "lp end=4 alive=1111 v=[0,1,2,3]has[1111]",
      "pt end=4 alive=1111 p=[1,1,1,3,3,3,3,1]",
      "rg end=1 alive=1 start=[0]has[1]",
    ].join("\n"), "活行照先后排紧、三层行号列都改对");
    assert(mapDiff(await fullNow(f), bytes) === null, "存出来的字节和填之前一样（戳也在里面）");
    eq(JSON.stringify(f.differences()), diffs, "「改过还没存」的名单没变");
    h.undo(); eq(raw(f, G), before, "撤销：整份连号回到填之前");
    h.undo(); eq(raw(f, G), start, "再撤：回到最开始");
    h.redo(); h.redo(); eq(raw(f, G), after, "重做两次：回到填完");
  });
  it("场景 10 前半：填洞的那一步里同一样东西另有写 = 抛，什么都没变（先写再填、先填再写两种）", async () => {
    const f = await cutOuter(), before = raw(f, G);
    let x = openStep(f); setV(x, G, "pt", "p", [4], [9, 9]);
    throwsLike(() => x.run({ name: "asset.packRows", args: { guid: G } as never }), /already written|packRows/, "先写再填");
    x.cancel(); eq(raw(f, G), before, "取消之后什么都没变");
    x = openStep(f); x.run({ name: "asset.packRows", args: { guid: G } as never });
    throwsLike(() => setV(x, G, "pt", "p", [0], [9, 9]), /after packRows/, "先填再写");
    x.cancel(); eq(raw(f, G), before, "取消之后什么都没变");
  });
  it("场景 12：没有死行 = 什么都没变、不留记录", async () => {
    const f = await openClean(holePack()), h = f.workpiece.history, top = h.peek("undo"), before = raw(f, G), bytes = await fullNow(f);
    doCmd(f, "asset.packRows", { guid: G });
    eq(raw(f, G), before, "什么都没变"); assert(h.peek("undo") === top, "没留记录");
    assert(mapDiff(await fullNow(f), bytes) === null, "字节一样");
  });
  // 丙（定义第八节丙，攻击场景 7、8、9、10 后半、11）——Catsup小弟 2026-11-27
  /** 删外圈：环、环上的点，带不带外圈的点（带 = 四个点也删；不带 = 点留着、没人指）。 */
  const cut = (x: Step, pts: boolean) => { del(x, G, "rg", [0]); del(x, G, "lp", [0, 1, 2, 3]); if (pts) del(x, G, "pt", [0, 1, 2, 3]); };
  const joinFill = (f: CatsupFile) => {
    const g = f.workpiece.gestures.begin({ label: "填洞", joinTopHistoryStep: true });
    if ("refused" in g) throw new Error(`refused: ${g.refused}`);
    g.run({ name: "asset.packRows", args: { guid: G } as never });
    return g.commit();
  };
  it("场景 7：删行那一步落定，接在后面填洞；最上面那一条的号没变；撤销一次回到删之前；重做一次回到填完", async () => {
    const f = await openClean(holePack()), h = f.workpiece.history, start = raw(f, G);
    const x = openStep(f); del(x, G, "rg", [0]); del(x, G, "lp", [0, 1, 2, 3]); del(x, G, "pt", [0, 1, 2, 3]); x.commit();
    const top = h.peek("undo")!.id, n = h.entries().length;
    eq(joinFill(f), "committed");
    eq([h.peek("undo")!.id, h.entries().length].join(), [top, n].join(), "最上面那一条还是它、没多一条");
    const packed = raw(f, G);
    eq(packed.split("\n")[2], "pt end=4 alive=1111 p=[1,1,1,3,3,3,3,1]", "填完了");
    h.undo(); eq(raw(f, G), start, "撤销一次 = 回到删之前");
    h.redo(); eq(raw(f, G), packed, "重做一次 = 回到填完");
  });
  it("场景 8：站在中间接 = 拒、什么都没变、重做还在；重做之后样子对；历史空着同样拒", async () => {
    const f = await openClean(holePack()), h = f.workpiece.history, gs = f.workpiece.gestures;
    const e0 = gs.begin({ label: "填洞", joinTopHistoryStep: true });
    eq("refused" in e0 ? e0.refused : "opened", "historyEmpty", "历史空着");
    assert(gs.open === null, "没开手势");
    const x = openStep(f); cut(x, true); x.commit();
    const done = raw(f, G);
    h.undo(); const before = raw(f, G);
    const e1 = gs.begin({ label: "填洞", joinTopHistoryStep: true });
    eq("refused" in e1 ? e1.refused : "opened", "notAtHistoryTop", "有能重做的");
    eq(raw(f, G), before, "什么都没变"); assert(h.canRedo(), "重做还在");
    h.redo(); eq(raw(f, G), done, "重做之后样子对");
  });
  it("场景 9：最上面是「删行 + 接着的填洞」，换参数重做 = 和不接填洞时照新参数从头做一样", async () => {
    const f = await openClean(holePack()), gs = f.workpiece.gestures;
    const x = openStep(f); cut(x, true); x.commit();
    joinFill(f);
    const g = gs.reopen(); assert(g !== null, "打得开");
    g!.backTo(0); cut(g!, false); eq(g!.commit(), "committed");
    const ref = await openClean(holePack()), y = openStep(ref); cut(y, false); y.commit();
    eq(raw(f, G), raw(ref, G), "和照新参数从头做一样（没填洞）");
    f.workpiece.history.undo(); eq(raw(f, G), raw(await openClean(holePack()), G), "撤销回到最开始");
  });
  it("场景 9 另两种出口：重开后取消 / 原样落定 = 回到删完（接着的填洞扔了）", async () => {
    const f = await openClean(holePack()), gs = f.workpiece.gestures, h = f.workpiece.history;
    const x = openStep(f); cut(x, true); x.commit(); const deleted = raw(f, G);
    joinFill(f);
    gs.reopen()!.cancel(); eq(raw(f, G), deleted, "取消 = 只重做回第一笔");
    joinFill(f);
    eq(gs.reopen()!.commit(), "restored"); eq(raw(f, G), deleted, "原样落定 = 同上");
    h.undo(); eq(raw(f, G), raw(await openClean(holePack()), G), "再撤 = 最开始");
  });
  it("场景 10 后半：接在后面的那一笔改了内容 = 抛、退回去，最上面那一条不变", async () => {
    const f = await cutOuter(), h = f.workpiece.history, top = h.peek("undo")!.id, before = raw(f, G), bytes = h.usageBytes();
    const g = f.workpiece.gestures.begin({ label: "接着改", joinTopHistoryStep: true });
    if ("refused" in g) throw new Error("refused");
    setV(g, G, "pt", "p", [4], [9, 9]);
    throwsLike(() => g.commit(), /joined to the top history step changed content/, "改了内容");
    assert(g.closed, "手势关了"); eq(raw(f, G), before, "退回去了");
    eq([h.peek("undo")!.id, h.usageBytes()].join(), [top, bytes].join(), "最上面那一条和字节不变");
  });
  it("场景 11：上限调小，「一步 + 接着的」整条一起丢；之后撤销重做对", async () => {
    const f = await openClean(holePack()), h = f.workpiece.history;
    let x = openStep(f); cut(x, true); x.commit();
    joinFill(f);
    const joinedBytes = h.usageBytes();
    x = openStep(f); setV(x, G, "pt", "p", [0], [7, 7]); x.commit();
    const last = h.usageBytes() - joinedBytes, after = raw(f, G);
    h.setQuotaBytes(Math.max(1, last));
    eq(h.entries().length, 1, "只剩最后一条"); eq(h.usageBytes(), last, "字节 = 最后一条的");
    h.undo(); assert(!h.canUndo(), "再没得撤"); h.redo(); eq(raw(f, G), after, "重做回来");
  });
});
