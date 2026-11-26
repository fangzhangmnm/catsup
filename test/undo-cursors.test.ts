// test/undo-cursors.test.ts —— 大刀第二十三刀第 5 节第 1、2 条：表和字节的账（Arrays.openCursor / Blobs.openCursor）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十三刀第 1 段）。只经 lib/undo/index.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";

/** 账上的样子写成一行字（表名: 标记 列…；照名字排好），没有 = "-"。 */
function show(m: ReadonlyMap<string, U.TableTouched> | null): string {
  if (!m) return "-";
  return [...m].map(([k, t]) => `${k}:${t.whole ? "W" : ""}${t.rows ? "R" : ""}${t.columnsChanged ? "C" : ""}[${t.columns.join(",")}]`).join(" ");
}
const keys = (s: ReadonlySet<string> | null) => (s ? [...s].join(",") : "-");
function arrays() {
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
  const cur = a.openCursor();
  a.loadTable("t", 3, [
    { spec: { name: "p", type: "f64", width: 2 }, data: [0, 0, 1, 1, 2, 2] },
    { spec: { name: "o", type: "f64", optional: true }, data: [5, 0, 7], has: [1, 0, 1] },
    { spec: { name: "i", type: "i32" }, data: [1, 2, 3] },
  ]);
  return { wp, a, t: a.table("t")!, cur };
}
const one = (wp: U.Workpiece, f: (p: U.WritePass) => void) => { const s = wp.begin(); f(s.pass); return s.commit(); };

describe("第二十三刀：表的账（Arrays.openCursor）", () => {
  it("打开文件放进来的一整张 = 一条整张；take 交完就清", () => {
    const { cur } = arrays();
    eq(show(cur.take()), "t:W[]");
    eq(show(cur.take()), "-", "交完清掉");
  });
  it("每一种写各一条，列名对", () => {
    const { wp, a, t, cur } = arrays(); cur.take();
    const cases: [string, (p: U.WritePass) => void, string][] = [
      ["set", (p) => t.set(p, "i", [1], [9]), "t:[i]"],
      ["setHas", (p) => t.setHas(p, "o", [0], false), "t:[o]"],   // 第二十六刀：setHas 只许 false
      ["addRows", (p) => t.addRows(p, 2, { p: [0, 0, 0, 0], i: [0, 0] }), "t:R[]"],   // 不可空的列跟着新行给值
      ["removeRows", (p) => t.removeRows(p, [0]), "t:R[]"],
      ["addColumn", (p) => t.addColumn(p, { name: "q", type: "u8" }, new Array(t.end).fill(0)), "t:C[q]"],
      ["removeColumn", (p) => t.removeColumn(p, "q"), "t:C[q]"],
      ["touch 之后写", (p) => { const v = t.touch(p, "p", [1]); v.data[2] = 42; }, "t:[p]"],
      ["addTable", (p) => a.addTable(p, "u", 1, [{ spec: { name: "x", type: "f64" }, data: [1] }]), "u:W[]"],
      ["removeTable", (p) => a.removeTable(p, "u"), "u:W[]"],
    ];
    for (const [what, f, want] of cases) { one(wp, f); eq(show(cur.take()), want, what); }
    // 一步里几样写并在一起：列名去重、照字符串排好
    one(wp, (p) => { t.set(p, "p", [1], [3, 3]); t.set(p, "i", [1], [4]); t.set(p, "i", [2], [5]); });
    eq(show(cur.take()), "t:[i,p]");
  });
  it("删了又加回一个同名的列也算列变了", () => {
    const { wp, t, cur } = arrays(); cur.take();
    one(wp, (p) => { t.removeColumn(p, "i"); t.addColumn(p, { name: "i", type: "i32" }, new Array(t.end).fill(0)); });
    eq(show(cur.take()), "t:C[i]");
  });
  it("回到记号、取消、撤销、重做各记一条", () => {
    const { wp, a, t, cur } = arrays(); cur.take();
    let s = wp.begin(); const k = s.mark(); t.set(s.pass, "i", [0], [7]); cur.take();
    s.rewindTo(k); eq(show(cur.take()), "t:[i]", "回到记号：倒回去的那一列");
    t.addRows(s.pass, 1, { p: [0, 0], i: [0] }); cur.take();
    s.cancel(); eq(show(cur.take()), "t:R[i,o,p]", "取消：倒回去的活行（加行时每一列的新格都写过——给的值或空着的 0，倒回去的格也报）");
    one(wp, (p) => { t.set(p, "p", [2], [8, 8]); t.addRows(p, 1, { p: [0, 0], i: [0] }); t.addColumn(p, { name: "z", type: "bool" }, new Array(t.end).fill(0)); }); cur.take();
    wp.history.undo(); eq(show(cur.take()), "t:RC[i,o,p,z]", "撤销：记录里的每一处（加的那一行每一列都在记录里）");
    wp.history.redo(); eq(show(cur.take()), "t:RC[i,o,p,z]", "重做：记录里的每一处");
    one(wp, (p) => { const v = t.touch(p, "p", [0]); v.data[0] = 5; }); cur.take();
    wp.history.undo(); eq(show(cur.take()), "t:[p]", "撤销成批直接改的那一步");
    one(wp, (p) => a.addTable(p, "w", 0, [])); cur.take();
    wp.history.undo(); eq(show(cur.take()), "w:W[]", "撤销加表");
    wp.history.redo(); eq(show(cur.take()), "w:W[]", "重做加表");
  });
  it("两本账各记各的；close 之后什么都不记", () => {
    const { wp, a, t, cur } = arrays(), c2 = a.openCursor(); cur.take();
    one(wp, (p) => t.set(p, "i", [0], [1]));
    eq(show(cur.take()), "t:[i]"); eq(show(cur.take()), "-");
    eq(show(c2.take()), "t:[i]", "第二本没被第一本的 take 清掉");
    c2.close();
    one(wp, (p) => t.set(p, "p", [0], [1, 1]));
    eq(show(c2.take()), "-", "关了不记");
    eq(show(cur.take()), "t:[p]", "另一本照记");
    const s = wp.begin(); t.touch(s.pass, "p", [0]);
    eq(show(c2.take()), "-", "关了也不报开着的视图"); s.cancel();
  });
  it("成批直接改的视图：活着时每一次 take 都报那一列；失效之后的第一次 take 再报一次", () => {
    const { wp, t, cur } = arrays(); cur.take();
    const s = wp.begin(), v = t.touch(s.pass, "p", [0, 2]);
    eq(show(cur.take()), "t:[p]", "声明之后");
    v.data[0] = 1;
    eq(show(cur.take()), "t:[p]", "写了之后");
    eq(show(cur.take()), "t:[p]", "没再写也照报（看不见视图里写了什么）");
    s.flush();
    assert(!v.valid, "发布之后视图失效（arrays.ts 头上那一句）");
    eq(show(cur.take()), "t:[p]", "失效之后的第一次");
    eq(show(cur.take()), "-", "再往后就不报了");
    s.commit();
    eq(show(cur.take()), "-", "落定没有新的写");
  });
  it("视图跟着落定、回到记号、加行失效：失效之后照样再报一次", () => {
    const { wp, t, cur } = arrays(); cur.take();
    for (const [what, end] of [
      ["落定", (s: U.Step) => s.commit()],
      ["立记号", (s: U.Step) => { s.mark(); s.cancel(); }],
      ["加行", (s: U.Step) => { t.addRows(s.pass, 1, { p: [0, 0], i: [0] }); s.cancel(); }],
    ] as const) {
      const s = wp.begin(), v = t.touch(s.pass, "o", [0]); v.data[0] = 6;
      end(s);
      assert(!v.valid, `${what}之后失效`);
      const got = show(cur.take());
      assert(/t:[^ ]*\[[^\]]*o/.test(got), `${what}：失效之后的第一次 take 报 o（${got}）`);
      eq(show(cur.take()), "-", `${what}：再往后不报`);
    }
  });
});

describe("第二十三刀：字节的账（Blobs.openCursor）", () => {
  const bytes = (...xs: number[]) => Uint8Array.from(xs);
  function blobs() {
    const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl"), cur = bl.openCursor();
    const f = new U.RangedBytes(bytes(1, 2, 3, 4), "bin");
    bl.load("f", f);
    bl.load("g", new U.RawBytes(bytes(9), "raw"));
    return { wp, bl, f, cur };
  }
  it("打开文件放进来的各报一次；交完就清", () => {
    const { cur } = blobs();
    eq(keys(cur.take()), "f,g"); eq(keys(cur.take()), "-");
  });
  it("换、拿掉、里面写、改长度各报那个名字", () => {
    const { wp, bl, f, cur } = blobs(); cur.take();
    one(wp, (p) => bl.set(p, "g", new U.RawBytes(bytes(8), "raw"))); eq(keys(cur.take()), "g", "换");
    one(wp, (p) => bl.set(p, "g", undefined)); eq(keys(cur.take()), "g", "拿掉");
    one(wp, (p) => bl.set(p, "h", new U.RawBytes(bytes(7), "raw"))); eq(keys(cur.take()), "h", "放一个新的");
    one(wp, (p) => f.write(p, [1], [bytes(5)])); eq(keys(cur.take()), "f", "里面写");
    one(wp, (p) => f.setLength(p, 9)); eq(keys(cur.take()), "f", "改长度");
  });
  it("一步开着时：这一步里里面写过的每一次 take 都报；落定那一下再报一次", () => {
    const { wp, f, cur } = blobs(); cur.take();
    const s = wp.begin();
    eq(keys(cur.take()), "-", "还没写");
    f.write(s.pass, [0], [bytes(6)]);
    eq(keys(cur.take()), "f"); eq(keys(cur.take()), "f", "没再登记也照报");
    s.commit();
    eq(keys(cur.take()), "f", "落定那一下");
    eq(keys(cur.take()), "-", "之后不报");
  });
  it("回到记号、取消、撤销、重做各报一次", () => {
    const { wp, bl, f, cur } = blobs(); cur.take();
    let s = wp.begin(); const k = s.mark();
    f.write(s.pass, [0], [bytes(6)]); bl.set(s.pass, "g", undefined);
    s.rewindTo(k); s.commit();
    eq(keys(cur.take()), "f,g", "回到记号：里面倒回去的和名字放回去的");
    s = wp.begin(); f.setLength(s.pass, 2); cur.take(); s.cancel();
    eq(keys(cur.take()), "f", "取消");
    one(wp, (p) => { f.write(p, [2], [bytes(0)]); bl.set(p, "g", new U.RawBytes(bytes(1), "raw")); }); cur.take();
    wp.history.undo(); eq(keys(cur.take()), "f,g", "撤销");
    wp.history.redo(); eq(keys(cur.take()), "f,g", "重做");
  });
  it("两本账各记各的；close 之后什么都不记（开着的一步里写过的也不报）", () => {
    const { wp, bl, f, cur } = blobs(), c2 = bl.openCursor(); cur.take();
    one(wp, (p) => f.write(p, [0], [bytes(1)]));
    eq(keys(cur.take()), "f"); eq(keys(c2.take()), "f", "第二本没被第一本清掉");
    c2.close();
    const s = wp.begin(); f.write(s.pass, [0], [bytes(2)]);
    eq(keys(c2.take()), "-"); eq(keys(cur.take()), "f"); s.commit();
  });
});
