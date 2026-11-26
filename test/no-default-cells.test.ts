// test/no-default-cells.test.ts —— 大刀第二十六刀：表里没有默认数（施工单 ai-docs/20261121-big-knife-workorder.md「第二十六刀」第 3 节第 1–4 条 + 补）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十六刀）。只经公开的面：lib/undo、lib/asset-workpiece（经 kit）、显示几何的两个出口。
// 第 5 条（文件）在 catsup-file-format.test.ts 的「读不懂」表里一条；「存了再开有没有不变」= 同一个文件里盒子样本的 ed.o.has 读进来、写回去逐字节一样。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { displayGeometry } from "../src/workpiece-view/display-geometry.ts";
import { meshTablesOf as tablesOf } from "../lib/mesh/index.ts";

const J = (v: unknown) => JSON.stringify(v);
const throwsLike = (f: () => unknown, re: RegExp, what: string): void => {
  let e: unknown = null;
  try { f(); } catch (x) { e = x; }
  assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`);
};
/** 一张表 t：x（i32，不可空）、w（f64 宽 2，不可空）、o（f64，可以空着）。 */
function fresh3(n = 3) {
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
  a.loadTable("t", n, [
    { spec: { name: "x", type: "i32" }, data: Array.from({ length: n }, (_, i) => 10 + i) },
    { spec: { name: "w", type: "f64", width: 2 }, data: Array.from({ length: 2 * n }, (_, i) => i / 2) },
    { spec: { name: "o", type: "f64", optional: true }, data: Array.from({ length: n }, (_, i) => 5 + i), has: new Array(n).fill(1) },
  ]);
  return { wp, a, t: a.table("t")! };
}
/** 表的整个样子：end、活行、每一列的数和「有没有」、列的规格。 */
const look = (t: U.ArrayTable) => J([t.end, Array.from({ length: t.end }, (_, r) => t.alive(r)), t.columns(),
  t.columns().map((c) => [Array.from(t.column(c.name)), t.has(c.name) ? Array.from(t.has(c.name)!) : null])]);

describe("第二十六刀：表里没有默认数", () => {
  it("第 1 条 加行：不可空的列缺一个 / 多一个不认识的 / 长度不对 = 抛、什么都没变；都给了 = 新行就是给的值；可空的没给 = 空着、给了 = 有值；填空号时旧数不漏出来", () => {
    const { wp, t } = fresh3();
    const s = wp.begin(), before = look(t), ch = J([...s.changed().reports.keys()]);
    throwsLike(() => t.addRows(s.pass, 1), /column x is not optional/, "一个值都不给");
    throwsLike(() => t.addRows(s.pass, 1, { x: [1] }), /column w is not optional/, "缺 w");
    throwsLike(() => t.addRows(s.pass, 1, { x: [1], w: [1, 2], zz: [0] }), /zz/, "不认识的列");
    throwsLike(() => t.addRows(s.pass, 2, { x: [1], w: [1, 2, 3, 4] }), /x/, "x 长度不对");
    eq(look(t), before, "抛了：表一点没变"); eq(J([...s.changed().reports.keys()]), ch, "抛了：账没动");
    const got = t.addRows(s.pass, 2, { x: [7, 8], w: [1, 2, 3, 4], o: [9, 0] });
    eq(J(got), "[3,4]");
    eq(J([Array.from(t.column("x")).slice(3), Array.from(t.column("w")).slice(6), Array.from(t.column("o")).slice(3), Array.from(t.has("o")!).slice(3)]), "[[7,8],[1,2,3,4],[9,0],[1,1]]", "给了的就是那个数；o 给了 0 也是「有」");
    const [r5] = t.addRows(s.pass, 1, { x: [3], w: [5, 6] });
    eq(J([t.column("o")[r5], t.has("o")![r5]]), "[0,0]", "可空的没给 = 空着");
    s.commit();
    // 填空号：删掉第 1 行（o 是 6、有），下一步加一行不给 o——填回 1 号，o 空着，旧的 6 不漏出来
    let s2 = wp.begin(); t.removeRows(s2.pass, [1]); s2.commit();
    s2 = wp.begin();
    eq(J(t.addRows(s2.pass, 1, { x: [42], w: [0.5, 0.25] })), "[1]", "填回最小的洞");
    eq(J([t.column("x")[1], t.column("w")[2], t.column("w")[3], t.column("o")[1], t.has("o")![1]]), "[42,0.5,0.25,0,0]", "填空号：给的数、可空的空着");
    s2.commit();
    wp.history.undo(); eq(t.alive(1), false, "撤销照旧");
  });
  it("第 2 条 加列：不可空的列、表里有行、不带数据 = 抛、什么都没变；表里没有行 = 可以；可空的不带 = 全空着", () => {
    const { wp, a, t } = fresh3();
    const s = wp.begin(), before = look(t);
    throwsLike(() => t.addColumn(s.pass, { name: "q", type: "u8" }), /not optional.*data|data/, "有行、不带数据");
    eq(look(t), before, "抛了：表一点没变");
    t.addColumn(s.pass, { name: "q", type: "u8" }, [1, 2, 3]);
    eq(J(Array.from(t.column("q"))), "[1,2,3]");
    t.addColumn(s.pass, { name: "p", type: "f64", optional: true });
    eq(J([Array.from(t.column("p")), Array.from(t.has("p")!)]), "[[0,0,0],[0,0,0]]", "可空的不带 = 全空着");
    a.addTable(s.pass, "e", 0, []);
    a.table("e")!.addColumn(s.pass, { name: "k", type: "i32" });
    eq(J(a.table("e")!.columns()), J([{ name: "k", type: "i32" }]), "一行都没有 = 不带数据可以");
    s.commit();
  });
  it("第 3 条 行号列不是可以空着的 = 加列、加表、放进来都当场抛", () => {
    const spec = { name: "c", type: "index", of: "point" } as U.ColumnSpec;
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
    throwsLike(() => a.loadTable("t", 1, [{ spec, data: [0] }]), /must be optional/, "放进来");
    eq(a.names().length, 0, "放进来抛了：没有表");
    const s = wp.begin();
    throwsLike(() => a.addTable(s.pass, "t", 1, [{ spec, data: [0] }]), /must be optional/, "加表");
    a.addTable(s.pass, "u", 0, []);
    throwsLike(() => a.table("u")!.addColumn(s.pass, spec), /must be optional/, "加列");
    eq(J(a.table("u")!.columns()), "[]", "加列抛了：没有这一列");
    s.cancel();
  });
  it("补：setHas(…, true) = 抛、什么都没变；从空着变成有只有 set 这一条路；setHas(…, false) 照旧", () => {
    const { wp, t } = fresh3();
    let s = wp.begin(); t.setHas(s.pass, "o", [0], false); s.commit();
    eq(J([t.column("o")[0], t.has("o")![0]]), "[0,0]", "关掉 = 清成 0");
    s = wp.begin();
    const before = look(t), ch = J([...s.changed().reports.keys()]);
    throwsLike(() => t.setHas(s.pass, "o", [0], true), /only false/, "标成有");
    eq(look(t), before, "表一点没变"); eq(J([...s.changed().reports.keys()]), ch, "账没动");
    t.set(s.pass, "o", [0], [3]);
    eq(J([t.column("o")[0], t.has("o")![0]]), "[3,1]", "set = 写值同时变成「有」");
    s.commit();
  });
  it("第 4 条 新加的角 / 边不写行号 = 那一格空着，落定过（规矩只看有值的格）；显示说认不出，不会当成指着第 0 个点", () => {
    const k = fresh(), G = gid(1), L = k.aw.load;
    L.asset(G, { _type: "geo", _etag: "e0", _timestamp: "t0" });
    L.table(G, "point", 3, [{ spec: { name: "position", type: "f64", width: 3 }, data: [0, 0, 0, 1000, 0, 0, 0, 1000, 0] }]);
    const ix = (name: string, of: string, data: number[]) => ({ spec: { name, type: "index" as const, of, optional: true }, data, has: data.map(() => 1) });   // 第二十七刀甲：面和角之间只用行号
    L.table(G, "corner", 3, [ix("point", "point", [0, 1, 2]), ix("face", "face", [0, 0, 0]), ix("next", "corner", [1, 2, 0])]);
    L.table(G, "face", 1, [ix("corner", "corner", [0])]);
    L.table(G, "edge", 3, [{ spec: { name: "point", type: "index", of: "point", width: 2, optional: true }, data: [0, 1, 1, 2, 2, 0], has: [1, 1, 1] }]);
    L.tableNotes(G, { "unit.point.position": "1e-6 m" });
    const show = () => displayGeometry(tablesOf(k.aw.reader, G), undefined);
    eq(show().kind, "drawn", "一个三角形认得出");
    for (const [kind, want] of [["corner", /corner 3 has no point/], ["edge", /edge 3 has no endpoints/]] as const) {
      const x = k.aw.gestures.begin({ label: `加一个${kind}`, direct: true });
      const [r] = k.aw.writer.table(G, kind)!.addRows(x.pass, 1);   // 行号列可以空着：不给值
      eq(r, 3);
      eq(k.aw.reader.table(G, kind)!.has("point")![r], 0, `${kind}：那一格空着`);
      x.commit();   // 规矩 index 只看有值的格：落定过
      const res = show();
      assert(res.kind === "unreadable" && want.test(res.detail), `${kind}：显示该认不出：${res.kind === "unreadable" ? res.detail : "画出来了"}`);
      const y = k.aw.gestures.begin({ label: "拿掉", direct: true });
      k.aw.writer.table(G, kind)!.removeRows(y.pass, [r]); y.commit();
      eq(show().kind, "drawn", `${kind}：拿掉之后又认得出`);
    }
  });
});
