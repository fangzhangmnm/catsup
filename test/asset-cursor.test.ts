// test/asset-cursor.test.ts —— 大刀第二十三刀第 5 节第 3 条：工件的账（AssetWorkpiece.cursor(want)）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十三刀第 2 段）。只经工件的公开面（+ 测试的工件工具箱）。
import { describe, it, eq, assert } from "./runner.mjs";
import type * as U from "../lib/undo/index.ts";
import type { AssetDoc, AssetTouched, AssetWriter } from "../lib/asset-workpiece/index.ts";
import { fresh, gid, seeded, Tagged } from "./asset-workpiece-kit.ts";

const J = JSON.stringify;
/** 一样东西的账写成一行字：json 写过的地方 / 种类:标记[列] / n = 说明 / b = 字节。 */
function line(x: AssetTouched): string {
  const js = x.json.map((t) => J(t.at) + (t.children ? `:${[...t.children.ids].sort().join("+")}` : "")).join(",");
  const ts = [...x.tables].map(([k, t]) => `${k}:${t.whole ? "W" : ""}${t.rows ? "R" : ""}${t.columnsChanged ? "C" : ""}[${t.columns.join(",")}]`).join(" ");
  return `{${js}} ${ts || "-"}${x.notes ? " n" : ""}${x.blob ? " b" : ""}`;
}
function show(m: ReadonlyMap<string, AssetTouched> | null): string {
  if (!m) return "-";
  return [...m].map(([g, x]) => `${Number.parseInt(g.slice(-12), 16)}=${line(x)}`).join(" | ");
}
function runner(k: ReturnType<typeof fresh>) {
  return (f: (w: AssetWriter, p: U.WritePass) => void) => {
    const x = k.aw.gestures.begin({ label: "x", direct: true });
    f(k.aw.writer, x.pass);
    eq(x.commit(), "committed", "落定成了");
  };
}

describe("第二十三刀：工件的账（cursor(want)）", () => {
  it("want 必须给、只认 json / tables / blob、至少一样是 true；不对就抛", () => {
    const A = seeded().aw;
    for (const [what, w] of [
      ["没给", undefined], ["一样都没要", {}], ["全是 false", { json: false, tables: false, blob: false }],
      ["不认识的键", { json: true, notes: true }], ["不是布尔", { json: 1 }], ["不是对象", "json"],
    ] as const) {
      let threw = false;
      try { A.cursor(w as never); } catch { threw = true; }
      assert(threw, `${what}：抛`);
    }
    A.cursor({ blob: true }).close();
  });
  it("want 管得住：没要的那几栏空着；只有没要的那几栏有东西的不出现", () => {
    const k = seeded(), A = k.aw, run = runner(k);
    const cj = A.cursor({ json: true }), ct = A.cursor({ tables: true }), cb = A.cursor({ blob: true }), all = A.cursor({ json: true, tables: true, blob: true });
    for (const c of [cj, ct, cb, all]) c.take();
    run((w, p) => {
      w.put(p, gid(1), [], ["name"], ["crate"]);
      w.table(gid(1), "pt")!.set(p, "p", [1], [9, 9]);
      w.setTableNote(p, gid(1), "k", "v");
      w.setBlob(p, gid(2), new Tagged(8));
      w.put(p, gid(3), [], ["tint"], [4]);
    });
    eq(show(cj.take()), `1={[]:name} - | 3={[]:tint} -`, "只要 json：2 只动了字节和戳，不出现");
    eq(show(ct.take()), `1={} pt:[p] n`, "只要表：1 的 JSON 没列；2、3 不出现");
    eq(show(cb.take()), `2={} - b`, "只要字节");
    eq(show(all.take()), `1={[]:name} pt:[p] n | 2={} - b | 3={[]:tint} -`, "都要：照 GUID 排");
    for (const c of [cj, ct, cb, all]) eq(show(c.take()), "-", "交完清掉");
  });
  it("只动了保留的键（戳）的东西不出现：只写表的那一样在 json 的账上没有", () => {
    const k = seeded(), A = k.aw, run = runner(k), c = A.cursor({ json: true }); c.take();
    run((w, p) => w.table(gid(1), "pt")!.set(p, "p", [0], [3, 3]));
    eq(show(c.take()), "-", "表写了、戳换了，JSON 上没有别的");
    assert((A.reader.find(gid(1), []) as AssetDoc | undefined)!._etag !== "e0", "对照：戳真的换了");
    c.close();
  });
  it("表名翻成「哪样东西的哪个种类」：照种类排好；加表、删表 = 整张", () => {
    const k = seeded(), A = k.aw, run = runner(k), c = A.cursor({ tables: true }); c.take();
    run((w, p) => { w.addTable(p, gid(4), "zz", 1, []); w.addTable(p, gid(4), "aa", 0, []); w.removeTable(p, gid(1), "ed"); w.table(gid(1), "pt")!.addRows(p, 1, { p: [0, 0], sel: [0] }); });
    eq(show(c.take()), `1={} ed:W[] pt:R[] | 4={} aa:W[] zz:W[]`, "两样东西各自的种类（加行只报行；倒回去时才连每一列新格一起报，见 undo-cursors）");
    c.close();
  });
  it("整样东西拿掉 = 它有的三栏都报到（JSON、每个种类的表和说明、字节）", () => {
    const k = fresh(), A = k.aw, L = A.load, run = runner(k), g = gid(9);
    L.asset(g, { _type: "geo", _etag: "e0", _timestamp: "t0", name: "full" });
    L.table(g, "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [1] }]);
    L.table(g, "ed", 1, [{ spec: { name: "i", type: "i32" }, data: [2] }]);
    L.blob(g, new Tagged(5));
    const c = A.cursor({ json: true, tables: true, blob: true }); c.take();
    run((w, p) => w.setTableNote(p, g, "a", "1")); c.take();
    run((w, p) => w.remove(p, g));
    eq(show(c.take()), `9={[]} ed:W[] pt:W[] n b`);
    A.gestures.history.undo();
    eq(show(c.take()), `9={[]} ed:W[] pt:W[] n b`, "撤销放回来也是三栏");
    c.close();
  });
  it("打开文件放进来的、撤销、重做都报；close 之后不记", () => {
    const k = fresh(), A = k.aw, L = A.load, run = runner(k), g = gid(9);
    const c = A.cursor({ json: true, tables: true, blob: true });
    L.asset(g, { _type: "pic", _etag: null, _timestamp: null, name: "img" });
    L.table(g, "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [1] }]);
    L.blob(g, new Tagged(5));
    eq(show(c.take()), `9={[]} pt:W[] b`, "load 三样各一笔");
    run((w, p) => { w.put(p, g, [], ["name"], ["x"]); w.setBlob(p, g, new Tagged(6)); }); c.take();
    A.gestures.history.undo(); eq(show(c.take()), `9={[]:name} - b`, "撤销");
    A.gestures.history.redo(); eq(show(c.take()), `9={[]:name} - b`, "重做");
    c.close();
    run((w, p) => w.put(p, g, [], ["name"], ["y"]));
    eq(show(c.take()), "-", "关了不记");
  });
});
