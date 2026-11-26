// test/undo-touch.test.ts —— 大刀第四刀第 1 节：稠密数组的成批直接改（ArrayTable.touch）的定点（随机走在 test/undo-arrays-kit.ts 的合同里）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）。只经 lib/undo/index.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";

const throwsLike = (f: () => unknown, re: RegExp, what: string): unknown => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); return e; };
/** 一份：表 t 四行；p = f64 宽 2，o = f64 optional（第 1 行没有），v = f64（第八刀起列不再分看法、内容），i = i32。 */
function fresh(opts: { devChecks?: boolean } = {}) {
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", opts);
  a.loadTable("t", 4, [
    { spec: { name: "p", type: "f64", width: 2 }, data: [0, 0, 1, 1, 2, 2, 3, 3] },
    { spec: { name: "o", type: "f64", optional: true }, data: [5, 0, 7, 8], has: [1, 0, 1, 1] },
    { spec: { name: "v", type: "f64" }, data: [0, 0, 0, 0] },
    { spec: { name: "i", type: "i32" }, data: [1, 2, 3, 4] },
  ]);
  const t = a.table("t")!;
  return { wp, a, t, look: () => JSON.stringify([Array.from(t.column("p")), Array.from(t.column("o")), Array.from(t.has("o")!), Array.from(t.column("v")), t.end]) };
}
const rowsOf = (c: U.Changes, comp = "a", tab = "t") => { const r = (c.reports.get(comp) as U.ArraysChanges | undefined)?.tables.get(tab); return r ? [...r.rows] : []; };

describe("第四刀第 1 节：成批直接改（touch）", () => {
  it("写了落定；撤销、重做回得去；声明的行去重、照给的先后", () => {
    const { wp, t, look } = fresh(), before = look();
    const s = wp.begin();
    const v = t.touch(s.pass, "p", [2, 0, 2, 3]);
    eq([...v.rows].join(","), "2,0,3"); eq(v.width, 2); eq(v.column, "p"); assert(v.valid, "刚交出来是有效的"); eq(v.data.length, 8, "end × width");
    v.data[4] = 20; v.data[5] = 21; v.data[0] = -1;
    const c = s.commit();
    eq(rowsOf(c).join(","), "0,2", "只报真变了的两行（第 3 行声明了没改）");
    const after = look();
    assert(after !== before, "变了");
    wp.history.undo(); eq(look(), before, "撤销回到之前");
    wp.history.redo(); eq(look(), after, "重做回到之后");
  });
  it("取消无痕；声明了不改 = 什么都不报、不进历史", () => {
    const { wp, t, look } = fresh(), before = look();
    let s = wp.begin(); const v = t.touch(s.pass, "p", [1]); v.data[2] = 99; s.cancel();
    eq(look(), before); eq(wp.history.entries().length, 0);
    s = wp.begin(); t.touch(s.pass, "p", [0, 1, 2]); const c = s.commit();
    eq(c.reports.size, 0, "声明了没改不报"); eq(wp.history.entries().length, 0);
  });
  it("立记号之后回得去：记号之前写的、之后写的各回各的", () => {
    const { wp, t, look } = fresh(), before = look();
    const s = wp.begin();
    let v = t.touch(s.pass, "p", [0]); v.data[0] = 10;
    const mid = look();
    s.mark(); assert(!v.valid, "立记号之后失效");
    v = t.touch(s.pass, "p", [0, 1]); v.data[0] = 11; v.data[2] = 12;
    s.rewindTo(1); eq(look(), mid, "回到记号 1 = 第一下写完的样子");
    s.rewindTo(0); eq(look(), before, "回到开头");
    s.cancel();
  });
  it("每一种失效：立记号、回到记号、发布一帧、落定、取消、加行、加列、删列、整张拿掉；失效之后读 data = 抛，valid = false", () => {
    const cases: [string, (x: ReturnType<typeof fresh>, s: U.Step) => void][] = [
      ["立记号", (_x, s) => { s.mark(); }],
      ["回到记号", (_x, s) => { s.rewindTo(0); }],
      ["发布一帧", (_x, s) => { s.flush(); }],
      ["落定", (_x, s) => { s.commit(); }],
      ["取消", (_x, s) => { s.cancel(); }],
      ["加行", (x, s) => { x.t.addRows(s.pass, 1, { p: [0, 0], v: [0], i: [0] }); }],   // 第二十六刀：不可空的列跟着新行给值
      ["加列", (x, s) => { x.t.addColumn(s.pass, { name: "n", type: "u8" }, [0, 0, 0, 0]); }],
      ["删列（别的列）", (x, s) => { x.t.removeColumn(s.pass, "i"); }],
      ["整张拿掉", (x, s) => { x.a.removeTable(s.pass, "t"); }],
    ];
    for (const [what, f] of cases) {
      const x = fresh(), s = x.wp.begin();
      const v = x.t.touch(s.pass, "p", [1]);
      f(x, s);
      assert(!v.valid, `${what}：valid 还是 true`);
      throwsLike(() => v.data, /no longer valid/, `${what}：失效之后读 data`);
      if (s.state === "open") s.cancel();
    }
  });
  it("不失效的：同一张表上同时拿着好几个（同一列、别的列）；改格（set）、删行、问 changed() 不让它失效", () => {
    const x = fresh(), s = x.wp.begin();
    const a = x.t.touch(s.pass, "p", [0]), b = x.t.touch(s.pass, "p", [1]), c = x.t.touch(s.pass, "v", [2]);
    x.t.set(s.pass, "i", [0], [9]); x.t.removeRows(s.pass, [3]); s.changed();
    assert(a.valid && b.valid && c.valid, "都还有效");
    a.data[0] = 7; b.data[2] = 8; c.data[2] = 9;
    const ch = s.commit();
    eq(rowsOf(ch).join(","), "0,1,2");
  });
  it("进门：不是 f64、死行、没有值的行、没这一列、通行证不对 = 抛，什么都没动", () => {
    const { wp, t, look } = fresh(), before = look();
    const s = wp.begin();
    throwsLike(() => t.touch(s.pass, "i", [0]), /only f64/, "i32 的列");
    throwsLike(() => t.touch(s.pass, "p", [0, 9]), /not alive/, "死行");
    throwsLike(() => t.touch(s.pass, "o", [0, 1]), /has no value/, "optional 的列里「没有」的行");
    throwsLike(() => t.touch(s.pass, "zz", [0]), /no column/, "没这一列");
    const other = new U.Workpiece().begin();
    throwsLike(() => t.touch(other.pass, "p", [0]), /pass/, "别人的通行证");
    eq(s.changed().reports.size, 0, "什么都没动"); eq(look(), before);
    s.cancel(); other.cancel();
    throwsLike(() => t.touch(s.pass, "p", [0]), /no step is open/, "没有一步开着");
  });
  it("写之前的口：交的是这张表、这一列（第八刀第 2 节）；它抛 = 拒，别的列照写", () => {
    const { wp, t } = fresh(), asked: string[] = [];
    wp.writeHook = (name, where, what) => { const w = where as U.ArraysWriteSite; asked.push(`${name}:${w.table}.${String(w.column)}`); if (w.column === "p") throw new U.RefusedError(what, "locked"); };
    const s = wp.begin();
    throwsLike(() => t.touch(s.pass, "p", [0]), /refused/, "p 被口拒");
    const v = t.touch(s.pass, "v", [0]); v.data[0] = 3;
    eq(asked.join(" | "), "a:t.p | a:t.v", "两下都问了，交的是表和列");
    const c = s.commit();
    eq(rowsOf(c).join(","), "0", "只有 v 那一格变了");
  });
  it("不是有限的数 = 落定失败（CommitError，整步取消），样子回到这一步之前；发布一帧时不查", () => {
    const { wp, t, look } = fresh(), before = look();
    const s = wp.begin();
    t.set(s.pass, "i", [0], [42]);
    const v = t.touch(s.pass, "p", [1]); v.data[2] = NaN;
    s.flush();   // 发布一帧不查
    const e = throwsLike(() => s.commit(), /commit: a failed/, "落定");
    assert(e instanceof U.CommitError && /not a finite number/.test(String((e as Error).cause)), String((e as Error).cause));
    eq(look(), before, "样子回到这一步之前"); eq(Array.from(t.column("i"))[0], 1, "同一步里别的写也回去了");
    eq(wp.history.entries().length, 0); eq(wp.open, null);
    // 之后照常能用
    const s2 = wp.begin(); const w = t.touch(s2.pass, "p", [1]); w.data[2] = 5; s2.commit();
    eq(Array.from(t.column("p"))[2], 5);
  });
  it("写到没声明的行：开着 devChecks 时下一次发布抓到", () => {
    const { wp, t } = fresh({ devChecks: true });
    const s = wp.begin();
    s.flush();   // 开着 devChecks 时第一次发布拍照
    const v = t.touch(s.pass, "p", [0]);
    v.data[0] = 1; v.data[6] = 77;   // 第 3 行没声明
    throwsLike(() => s.flush(), /without going through the table/, "下一次发布");
  });
  it("一帧一帧：声明、写、发布，每一帧报的就是那一帧改的行；落定报整步的", () => {
    const { wp, t } = fresh(), frames: number[][] = [];
    wp.onChanges((c) => { if (c.why === "frame") frames.push(rowsOf(c)); });
    const s = wp.begin();
    for (const r of [0, 2, 2, 3]) { const v = t.touch(s.pass, "p", [r]); v.data[r * 2] += 100; s.flush(); }
    eq(JSON.stringify(frames), "[[0],[2],[2],[3]]");
    eq(rowsOf(s.changed()).join(","), "0,2,3", "这一步开头到现在");
    s.commit();
  });
});
