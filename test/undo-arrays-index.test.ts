// test/undo-arrays-index.test.ts —— 大刀第二十四刀第 1 节：稠密数组的行号列（type "index" + of）和「这一步里死掉的行号不回收」的定点。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十四刀第 2 段）。只经 lib/undo/index.ts。
// 随机走（test/undo-arrays-kit.ts）也会造行号列；这里钉的是单条的规矩。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";

const J = (v: unknown) => JSON.stringify(v);
const throwsLike = (f: () => unknown, re: RegExp, what: string): void => {
  let e: unknown = null;
  try { f(); } catch (x) { e = x; }
  assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`);
};
/** 一张表 t：n 行，一列 f64 p、一列行号 c（of = "point"）。 */
function fresh(n = 6) {
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
  a.loadTable("t", n, [
    { spec: { name: "p", type: "f64" }, data: Array.from({ length: n }, (_, i) => i) },
    { spec: { name: "c", type: "index", of: "point", optional: true }, data: Array.from({ length: n }, (_, i) => i) },
  ]);
  return { wp, a, t: a.table("t")! };
}
/** 加 n 行：p 不可空，值明着递（第二十六刀：表里没有默认数）。 */
const add = (t: U.ArrayTable, pass: U.WritePass, n: number) => t.addRows(pass, n, { p: new Float64Array(n) });
const live = (t: U.ArrayTable) => { const out: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r); return out; };

describe("第二十四刀第 1 节：行号列", () => {
  it("of 原样带着、原样交出来；存成 32 位整数", () => {
    const { t } = fresh();
    const c = t.columns().find((s) => s.name === "c")!;
    eq(J(c), J({ name: "c", type: "index", of: "point", optional: true }));
    assert(t.column("c") instanceof Int32Array, "存成 Int32Array");
    eq(J(t.columns().find((s) => s.name === "p")), J({ name: "p", type: "f64" }), "别的类型没有 of");
  });
  it("一格 = 0..2147483647 的整数；负数、小数、超界 = 写的当场拒（放进来、加列、set 一样）", () => {
    for (const bad of [-1, 1.5, 2 ** 31, Number.NaN]) {
      const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
      throwsLike(() => a.loadTable("t", 1, [{ spec: { name: "c", type: "index", of: "x", optional: true }, data: [bad] }]), /row number|not an integer/, `放进来 ${bad}`);
      const { wp: w2, t } = fresh(2), s = w2.begin();
      throwsLike(() => t.set(s.pass, "c", [0], [bad]), /row number|not an integer/, `set ${bad}`);
      throwsLike(() => t.addColumn(s.pass, { name: "d", type: "index", of: "x", optional: true }, [0, bad]), /row number|not an integer/, `加列 ${bad}`);
      s.cancel();
    }
    const { wp, t } = fresh(2), s = wp.begin();
    t.set(s.pass, "c", [0, 1], [0, 2147483647]);
    s.commit();
    eq(J(Array.from(t.column("c"))), "[0,2147483647]", "两头都收");
  });
  it("of 和 type 对不上 = 加列、加表、放进来的当场抛", () => {
    const bads: [U.ColumnSpec, RegExp][] = [
      [{ name: "c", type: "index" } as U.ColumnSpec, /needs of/],
      [{ name: "c", type: "index", of: "", optional: true }, /needs of/],
      [{ name: "c", type: "index", of: 3 } as unknown as U.ColumnSpec, /needs of/],
      [{ name: "c", type: "i32", of: "point" }, /only for index columns/],
      [{ name: "c", type: "f64", of: "point" }, /only for index columns/],
    ];
    for (const [spec, re] of bads) {
      const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
      throwsLike(() => a.loadTable("t", 0, [{ spec, data: [] }]), re, `放进来 ${J(spec)}`);
      const s = wp.begin();
      throwsLike(() => a.addTable(s.pass, "t", 0, [{ spec, data: [] }]), re, `加表 ${J(spec)}`);
      a.addTable(s.pass, "u", 0, []);
      throwsLike(() => a.table("u")!.addColumn(s.pass, spec), re, `加列 ${J(spec)}`);
      s.cancel();
    }
  });
  it("可以 optional：空着 = 不指着谁，格里照旧是 0；宽度上限同 i32", () => {
    const { wp, t } = fresh(3), s = wp.begin();
    t.addColumn(s.pass, { name: "o", type: "index", of: "edge", optional: true, width: 2 });
    t.set(s.pass, "o", [1], [4, 5]);
    s.commit();
    eq(J(Array.from(t.has("o")!)), "[0,1,0]");
    eq(J(Array.from(t.column("o"))), "[0,0,4,5,0,0]");
    const s2 = wp.begin();
    throwsLike(() => t.addColumn(s2.pass, { name: "w", type: "index", of: "edge", width: 65, optional: true }), /width 65/, "宽 65");
    s2.cancel();
  });
  it("撤销、重做带着 of（删列再撤回来，spec 一样）", () => {
    const { wp, t } = fresh(2), before = J(t.columns());
    const s = wp.begin(); t.removeColumn(s.pass, "c"); s.commit();
    eq(J(t.columns()), J([{ name: "p", type: "f64" }]));
    wp.history.undo(); eq(J(t.columns()), before);
  });
});

describe("第二十四刀第 1 节：这一步里死掉的行号不发给新行", () => {
  it("同一步删第 r 行再加一行：新行不是 r（往后长）；落定之后下一步照样先填 r", () => {
    const { wp, t } = fresh(6);
    const s = wp.begin();
    t.removeRows(s.pass, [2]);
    const got = add(t, s.pass, 1);
    eq(J(got), "[6]", "不发 2，往后长");
    s.commit();
    eq(J(live(t)), "[0,1,3,4,5,6]");
    const s2 = wp.begin();
    eq(J(add(t, s2.pass, 1)), "[2]", "下一步照旧先填最小的洞");
    s2.commit();
  });
  it("这一步里才加的、又删掉的行号也不发", () => {
    const { wp, t } = fresh(4);
    const s = wp.begin();
    const a = add(t, s.pass, 2);
    eq(J(a), "[4,5]");
    t.removeRows(s.pass, [5]);
    eq(J(add(t, s.pass, 1)), "[6]", "5 是这一步里死的");
    t.removeRows(s.pass, [4]);
    eq(J(add(t, s.pass, 2)), "[7,8]", "4 也不发");
    s.commit();
  });
  it("末尾的行死了（end 缩回来）也不会从 end 往后发出它", () => {
    const { wp, t } = fresh(4);
    const s = wp.begin();
    t.removeRows(s.pass, [3, 2]);
    eq(t.end, 2, "end 缩到 2");
    eq(J(add(t, s.pass, 3)), "[4,5,6]", "跳过 2、3");
    s.commit();
    const s2 = wp.begin();
    eq(J(add(t, s2.pass, 2)), "[2,3]", "下一步 2、3 是洞，先填");
    s2.commit();
  });
  it("前一步留下的洞照样先填；这一步死的跳过", () => {
    const { wp, t } = fresh(8);
    let s = wp.begin(); t.removeRows(s.pass, [1, 5]); s.commit();
    s = wp.begin();
    t.removeRows(s.pass, [3]);
    eq(J(add(t, s.pass, 3)), "[1,5,8]", "先 1、5（老洞），跳过 3，再往后长");
    s.commit();
  });
  it("取消也算这一步结束：取消之后下一步可以发", () => {
    const { wp, t } = fresh(4);
    let s = wp.begin(); t.removeRows(s.pass, [1]); eq(J(add(t, s.pass, 1)), "[4]"); s.cancel();
    eq(J(live(t)), "[0,1,2,3]", "取消无痕");
    s = wp.begin(); t.removeRows(s.pass, [1]); s.commit();
    s = wp.begin(); eq(J(add(t, s.pass, 1)), "[1]", "上一步取消了、再上一步删的 1 在这一步可以发"); s.commit();
  });
  it("发布（flush）不是一步结束：flush 之后还是不发", () => {
    const { wp, t } = fresh(4);
    const s = wp.begin();
    t.removeRows(s.pass, [0]);
    s.flush();
    eq(J(add(t, s.pass, 1)), "[4]");
    s.commit();
  });
  it("回到记号把那一下删撤回了 = 那一行又活了；撤回的加行交回来的号可以再发；之后再删的照样不发", () => {
    const { wp, t } = fresh(4);
    const s = wp.begin();
    s.mark();
    t.removeRows(s.pass, [1]);
    s.rewindTo(1);
    eq(J(live(t)), "[0,1,2,3]", "1 又活了");
    eq(J(add(t, s.pass, 1)), "[4]", "没有洞，往后长");
    s.mark();
    t.removeRows(s.pass, [2]);
    s.rewindTo(2);
    t.removeRows(s.pass, [0]);
    eq(J(add(t, s.pass, 1)), "[5]", "0 是这一步删的");
    const k = s.mark();
    eq(J(add(t, s.pass, 1)), "[6]");
    s.rewindTo(k);
    eq(J(add(t, s.pass, 1)), "[6]", "撤回的加行交回来的 6 可以再发");
    s.commit();
  });
  it("没有一步开着的放进来不受影响；整张拿掉再加回来是新表", () => {
    const { wp, a, t } = fresh(3);
    const s = wp.begin();
    t.removeRows(s.pass, [1]);
    s.commit();
    const s2 = wp.begin();
    a.removeTable(s2.pass, "t");
    a.addTable(s2.pass, "t", 0, []);
    eq(J(a.table("t")!.addRows(s2.pass, 1)), "[0]", "新表从 0 起");
    s2.commit();
  });
  it("不回收的账不随表的行数涨：一百万行、删一行再加一行，只看过几行", () => {
    const N = 1_000_000, wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
    a.loadTable("t", N, [{ spec: { name: "c", type: "index", of: "point", optional: true }, data: new Int32Array(N) }]);
    const t = a.table("t")!, s = wp.begin();
    t.removeRows(s.pass, [N - 5]);
    const before = (t as unknown as { _looked: number })._looked;
    eq(J(t.addRows(s.pass, 1)), `[${N}]`);
    const looked = (t as unknown as { _looked: number })._looked - before;
    assert(looked <= 1, `能填的洞是 0 个，一行都不该看（看了 ${looked}）`);
    s.cancel();
  });
});
