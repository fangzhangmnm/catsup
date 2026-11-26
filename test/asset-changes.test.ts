// test/asset-changes.test.ts —— 大刀第九刀：asset 那一层用「东西」的话说变了什么（AssetChanges）。施工单 ai-docs/20261121-big-knife-workorder.md「第九刀」测试第 2–5 条。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第九刀）。只经 lib/undo/index.ts 和 lib/asset-workpiece/index.ts（夹具 asset-workpiece-kit.ts）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetDoc, AssetChange, AssetChanges, AssetWriter, Rule } from "../lib/asset-workpiece/index.ts";
import { Tagged, UNSTAMPED, gid, seeded } from "./asset-workpiece-kit.ts";
import { repoint } from "../lib/dependency/refs.ts";

const J = (v: unknown) => JSON.stringify(v);
const arr = (x: ArrayLike<number>) => Array.from(x);

/** 一份工件 + 订阅：run 开一个直接写的手势、写、落定，交回落定那一次发布的清单。7 = geo 带按 id 的清单 parts；3 带一个能往里写的 blob。 */
function rig(opts: Parameters<typeof seeded>[0] = {}) {
  const k = seeded(opts);
  k.aw.load.asset(gid(7), { _type: "geo", _etag: "e0", _timestamp: "t0", parts: [{ id: 1, look: 0, at: 0 }, { id: 2, look: 0, at: 0 }] });
  k.aw.load.blob(gid(3), new U.RangedBytes(Uint8Array.of(1, 2, 3, 4), "rb"));
  const got: AssetChanges[] = [];
  k.aw.onChanges((c) => { got.push(c); });
  const run = (f: (w: AssetWriter, p: U.WritePass) => void): AssetChanges => {
    const x = k.aw.gestures.begin({ label: "x", direct: true });
    f(k.aw.writer, x.pass);
    eq(x.commit(), "committed", "落定成了");
    const c = got[got.length - 1];
    eq(c.why, "commit", "最后一次发布是落定");
    return c;
  };
  return { k, got, run, w: k.aw.writer, r: k.aw.reader };
}
const keys = (c: AssetChanges) => [...c.assets.keys()].map((g) => g.slice(-2)).join(",");
const one = (c: AssetChanges, n: number): AssetChange => { const a = c.assets.get(gid(n)); assert(a !== undefined, `清单里有 ${n}`); return a!; };
/** 第二十六刀：表里没有默认数——加行时每一列不可空的都给值（这里一律给 0）。 */
const must = (t: U.ArrayTable, n: number) => Object.fromEntries(t.columns().filter((c) => !c.optional).map((c) => [c.name, new Array<number>(n * (c.width ?? 1)).fill(0)]));
const tab = (a: AssetChange, kind: string) => { const t = a.tables.get(kind); return t ? J({ rows: arr(t.rows), added: arr(t.added), removed: arr(t.removed), columns: t.columns, columnsAdded: t.columnsAdded, columnsRemoved: t.columnsRemoved }) : "none"; };

describe("第九刀测试第 2 条：每一种写，清单里该有的有、栏对", () => {
  it("JSON 的放、插、删：地址对（带身份的清单、带里面的路）；头三个保留的键上的写（换戳）不列", () => {
    const { run } = rig();
    let a = one(run((w, p) => w.put(p, gid(3), [], ["tint"], [5])), 3);
    eq(J(a.json), J([{ at: [], children: { by: null, ids: ["tint"], sub: [] } }]), "字典里放一个键（换戳那两条不在）");
    eq(J([a.tables.size, a.tablesAdded, a.tablesRemoved, a.notes, a.blob]), J([0, [], [], false, null]), "别的栏空着");
    a = one(run((w, p) => w.insert(p, gid(7), ["parts"], [{ id: 3, look: 0, at: 0 }], { by: "id", before: 2 })), 7);
    eq(J(a.json), J([{ at: ["parts"], children: { by: "id", ids: [3], sub: [] } }]), "插：带身份的清单里那一项");
    a = one(run((w, p) => w.delete(p, gid(7), ["parts"], [1], { by: "id" })), 7);
    eq(J(a.json), J([{ at: ["parts"], children: { by: "id", ids: [1], sub: [] } }]), "按身份删");
    a = one(run((w, p) => w.put(p, gid(7), ["parts"], [2], [5], { by: "id", sub: ["at"] })), 7);
    eq(J(a.json), J([{ at: ["parts"], children: { by: "id", ids: [2], sub: ["at"] } }]), "带里面的路");
    a = one(run((w, p) => w.delete(p, gid(3), [], ["name"])), 3);
    eq(J(a.json), J([{ at: [], children: { by: null, ids: ["name"], sub: [] } }]), "字典里删一个键");
  });
  it("表的九种写：加行、删行、写、写「有没有」、加列、删列、成批改；加表、删表（这一段里加、拿掉的表只在那两栏）", () => {
    const { run } = rig();
    const T = (f: (t: U.ArrayTable, p: U.WritePass) => void) => one(run((w, p) => f(w.table(gid(1), "pt")!, p)), 1);
    let a = T((t, p) => { t.addRows(p, 1, { p: [0, 0], sel: [0] }); });   // 第二十六刀：不可空的列跟着新行给值
    eq(tab(a, "pt"), J({ rows: [], added: [4], removed: [], columns: [], columnsAdded: [], columnsRemoved: [] }), "加行");
    eq(J(a.json), "[]", "只动了表：json 是空的（戳不列）");
    a = T((t, p) => t.removeRows(p, [0]));
    eq(tab(a, "pt"), J({ rows: [], added: [], removed: [0], columns: [], columnsAdded: [], columnsRemoved: [] }), "删行");
    a = T((t, p) => t.set(p, "p", [1], [9, 9]));
    eq(tab(a, "pt"), J({ rows: [1], added: [], removed: [], columns: ["p"], columnsAdded: [], columnsRemoved: [] }), "写");
    a = T((t, p) => t.set(p, "o", [1], [0]));   // 第二十六刀：「没有」变「有」只有 set 这一条路
    eq(tab(a, "pt"), J({ rows: [1], added: [], removed: [], columns: ["o"], columnsAdded: [], columnsRemoved: [] }), "写「有没有」");
    a = T((t, p) => t.setHas(p, "o", [2], false));
    eq(tab(a, "pt"), J({ rows: [2], added: [], removed: [], columns: ["o"], columnsAdded: [], columnsRemoved: [] }), "关掉「有」（setHas 只许 false）");
    a = T((t, p) => t.addColumn(p, { name: "z", type: "f64" }, new Array<number>(t.end).fill(0)));
    eq(tab(a, "pt"), J({ rows: [], added: [], removed: [], columns: [], columnsAdded: ["z"], columnsRemoved: [] }), "加列");
    a = T((t, p) => t.removeColumn(p, "o"));
    eq(tab(a, "pt"), J({ rows: [], added: [], removed: [], columns: [], columnsAdded: [], columnsRemoved: ["o"] }), "删列");
    a = T((t, p) => { const v = t.touch(p, "p", [2]); v.data[4] += 1; });
    eq(tab(a, "pt"), J({ rows: [2], added: [], removed: [], columns: ["p"], columnsAdded: [], columnsRemoved: [] }), "成批改");
    const c = run((w, p) => { w.addTable(p, gid(4), "zz", 1, [{ spec: { name: "q", type: "f64" }, data: [1] }]); w.addTable(p, gid(4), "aa", 0, []); w.removeTable(p, gid(1), "ed"); });
    eq(keys(c), "01,04", "两样东西，照 GUID 排");
    eq(J([one(c, 4).tablesAdded, one(c, 4).tables.size]), J([["aa", "zz"], 0]), "加的表只在 tablesAdded（照种类排）");
    eq(J([one(c, 1).tablesRemoved, one(c, 1).tables.size]), J([["ed"], 0]), "拿掉的表只在 tablesRemoved");
    const d = run((w, p) => { w.table(gid(1), "pt")!.set(p, "p", [1], [7, 7]); w.addTable(p, gid(1), "ed", 0, []); const t = w.table(gid(1), "pt")!; t.addRows(p, 1, must(t, 1)); });
    eq(J([...one(d, 1).tables.keys()]), J(["pt"]), "tables 照种类排");
  });
  it("说明：写一条、拿掉最后一条（之后 tableNotes 是 undefined）都 = notes 是 true", () => {
    const { run, r } = rig();
    eq(one(run((w, p) => w.setTableNote(p, gid(4), "a", "1")), 4).notes, true, "写一条");
    const a = one(run((w, p) => w.setTableNote(p, gid(4), "a", undefined)), 4);
    eq(a.notes, true, "拿掉最后一条"); eq(r.tableNotes(gid(4)), undefined, "没有说明了");
  });
  it("blob：放上、拿掉、换成另一个 = replaced、areas 空；里面写 = 不是 replaced、areas 是那几块", () => {
    const { run, r } = rig();
    eq(J(one(run((w, p) => w.setBlob(p, gid(4), new Tagged(9))), 4).blob), J({ replaced: true, areas: [] }), "放上");
    eq(J(one(run((w, p) => w.setBlob(p, gid(2), new Tagged(8))), 2).blob), J({ replaced: true, areas: [] }), "换成另一个");
    eq(J(one(run((w, p) => w.setBlob(p, gid(2), undefined)), 2).blob), J({ replaced: true, areas: [] }), "拿掉");
    const b = r.blob(gid(3)) as U.RangedBytes;
    const a = one(run((_w, p) => b.write(p, [0], [Uint8Array.of(9)])), 3);
    eq(J(a.blob), J({ replaced: false, areas: [U.RANGED_BYTES_AREA] }), "里面写"); eq(J(a.json), "[]", "JSON 没动（戳不列）");
  });
  it("add、remove、copy、repoint", () => {
    const { run, r } = rig();
    let c = run((w, p) => w.add(p, gid(9), "plain", { x: 1 }));
    eq(J([keys(c), one(c, 9).json, one(c, 9).stamped]), J(["09", [{ at: [], children: null }], true]), "add = 整份放进来");
    c = run((w, p) => w.copy(p, gid(1), gid(8)));
    const a8 = one(c, 8);
    eq(J([keys(c), a8.json, a8.tablesAdded, a8.notes]), J(["08", [{ at: [], children: null }], ["ed", "pt"], false]), "copy = 新的那一样整份 + 它的表");
    c = run((w, p) => { repoint(w, p, new Map([[gid(3), gid(4)]]), [...w.guids()]); });
    eq(J([keys(c), one(c, 1).json]), J(["01,08", [{ at: [], children: { by: null, ids: ["mat", "list"], sub: [] } }]]), "repoint = 指着它的那几样里写过的地方");
    c = run((w, p) => w.remove(p, gid(1)));
    const a1 = one(c, 1);
    eq(J([keys(c), a1.json, a1.tablesRemoved, a1.stamped, r.has(gid(1))]), J(["01", [{ at: [], children: null }], ["ed", "pt"], true, false]), "remove = 整份拿掉 + 表；在不在自己问 reader.has()");
  });
});

describe("第九刀测试第 3 条：stamped", () => {
  it("只动不算改过的地方 = false、不换戳；两种都动 = true；只有戳变了的那一样也在 assets 里", () => {
    const { run, r, k, got } = rig();
    let c = run((w, p) => { w.put(p, gid(1), [], ["look"], [1]); w.table(gid(1), "pt")!.set(p, "sel", [0], [0]); w.put(p, gid(7), ["parts"], [1], [3], { by: "id", sub: ["look"] }); });
    eq(J([keys(c), one(c, 1).stamped, one(c, 7).stamped]), J(["01,07", false, false]), "look、pt.sel、parts[id].look 都在清单里、都不算改过");
    eq(J([(r.find(gid(1), []) as AssetDoc | undefined)!._etag, (r.find(gid(7), []) as AssetDoc | undefined)!._etag]), J(["e0", "e0"]), "没换戳");
    c = run((w, p) => { w.put(p, gid(1), [], ["look"], [2]); w.put(p, gid(1), [], ["name"], ["b"]); });
    eq(one(c, 1).stamped, true, "两种都动 = true"); eq((r.find(gid(1), []) as AssetDoc | undefined)!._etag, "e1", "换了戳");
    // 一笔分两次发布：帧里报了加的表；落定那一次只剩换戳——它照样在 assets 里，别的栏空的
    const x = k.aw.gestures.begin({ label: "笔", direct: true });
    k.aw.writer.addTable(x.pass, gid(4), "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [0] }]);
    x.flush();
    const fr = got[got.length - 1];
    eq(J([fr.why, one(fr, 4).tablesAdded, one(fr, 4).stamped]), J(["frame", ["pt"], true]), "那一帧：加的表、算改过");
    eq(x.commit(), "committed");
    const fin = got[got.length - 1];
    eq(J([fin.why, keys(fin), one(fin, 4).json, one(fin, 4).tables.size, one(fin, 4).tablesAdded, one(fin, 4).stamped]), J(["commit", "04", [], 0, [], false]), "落定那一次：只有戳变了也在 assets 里；这一段里没有算改过的地方");
    eq((r.find(gid(4), []) as AssetDoc | undefined)!._etag, "e2", "戳确实换了");
  });
  it("撤销、重做之后那一次发布里的 stamped 照那一条历史", () => {
    const { run, got, k } = rig();
    run((w, p) => { w.put(p, gid(3), [], ["tint"], [9]); w.put(p, gid(1), [], ["look"], [1]); });
    k.aw.history.undo();
    let c = got[got.length - 1];
    eq(J([c.why, keys(c), one(c, 1).stamped, one(c, 3).stamped]), J(["undo", "01,03", false, true]), "撤销：改过的那一样 true、只动了 look 的 false");
    k.aw.history.redo();
    c = got[got.length - 1];
    eq(J([c.why, one(c, 1).stamped, one(c, 3).stamped]), J(["redo", false, true]), "重做一样");
    run((w, p) => w.put(p, gid(1), [], ["look"], [5]));
    k.aw.history.undo(); c = got[got.length - 1];
    eq(J([c.why, keys(c), one(c, 1).stamped]), J(["undo", "01", false]), "只动了不算改过的那一条：撤销时也是 false");
  });
});
describe("第九刀测试第 4、5 条：规矩拿到的那一份；订阅", () => {
  it("落定之前规矩只看 changes.assets 就数得出动了哪几样、各动了哪种表；problems() 照旧交 null", () => {
    const seen: string[] = [];
    const rule: Rule = { name: "count", check: (_v, ch) => {
      seen.push(ch === null ? "null" : `${ch.why}:` + [...ch.assets].map(([g, a]) => `${g.slice(-2)}[${[...a.tables.keys(), ...a.tablesAdded.map((t) => `+${t}`), ...a.tablesRemoved.map((t) => `-${t}`)].join(" ")}]`).join(","));
      return [];
    } };
    const { run, k } = rig({ rules: [rule] });
    run((w, p) => { w.table(gid(1), "pt")!.set(p, "p", [0], [1, 1]); w.removeTable(p, gid(1), "ed"); w.addTable(p, gid(4), "q", 0, []); w.put(p, gid(3), [], ["tint"], [1]); });
    eq(seen.join(" | "), "step:01[pt -ed],03[],04[+q]", "规矩看到的：why 是 step；三样东西、各动了哪种表");
    k.aw.problems();
    eq(seen[seen.length - 1], "null", "problems() 交 null");
  });
  it("两个订阅的人拿到同一个对象；空的发布不叫；一个抛了另一个照样叫到（底盘的 ListenerError）；退订", () => {
    const k = seeded();
    const a: AssetChanges[] = [], b: AssetChanges[] = [];
    const offA = k.aw.onChanges((c) => { a.push(c); });
    k.aw.onChanges((c) => { b.push(c); });
    const x = k.aw.gestures.begin({ label: "x", direct: true }); k.aw.writer.put(x.pass, gid(3), [], ["tint"], [1]); x.commit();
    eq(a.length, 1); assert(a[0] === b[0], "同一个对象");
    const y = k.aw.gestures.begin({ label: "空", direct: true }); y.flush(); y.commit();
    eq(J([a.length, b.length]), "[1,1]", "什么都没变：不叫");
    offA();
    const boom = k.aw.onChanges(() => { throw new Error("boom"); });
    const late: AssetChanges[] = []; k.aw.onChanges((c) => { late.push(c); });
    const z = k.aw.gestures.begin({ label: "z", direct: true }); k.aw.writer.put(z.pass, gid(3), [], ["tint"], [2]);
    let e: unknown = null;
    try { z.commit(); } catch (x2) { e = x2; }
    assert(e instanceof U.ListenerError, `底盘的 ListenerError：${String(e)}`);
    eq(J([a.length, b.length, late.length]), "[1,2,1]", "退订的不叫；抛的后面那个照样叫到");
    eq((k.aw.reader.find(gid(3), []) as AssetDoc | undefined)!.tint, 2, "落定本身做完了");
    boom();
  });
});
