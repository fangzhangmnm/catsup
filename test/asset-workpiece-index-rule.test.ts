// test/asset-workpiece-index-rule.test.ts —— 大刀第二十四刀第 2 节：工件自带的规矩 index（行号列指着活着的行、整张表被顶替时跟着换）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十四刀第 3 段）。只经 lib/asset-workpiece/index.ts 和 kit。
// 随机走里带这些动作是第 4 段的事；这里钉单条的规矩。
import { describe, it, eq, assert } from "./runner.mjs";
import { RuleRefusedError, type Rule } from "../lib/asset-workpiece/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
type Kit = ReturnType<typeof fresh>;
const throwsLike = (f: () => unknown, re: RegExp, what: string): unknown => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); return e; };
const direct = (k: Kit) => k.aw.gestures.begin({ label: "直接写", direct: true });
const G = gid(1);
/** gid(1) = geo：pt 四行（f64 p），ed 两行（行号列 v 宽 2 指着 pt：[0,1] [2,3]）。 */
function kit(rules?: readonly Rule[]): Kit {
  const k = fresh(rules ? { rules } : {}), L = k.aw.load;
  L.asset(G, { _type: "geo", _etag: "e0", _timestamp: "t0" });
  L.table(G, "pt", 4, [{ spec: { name: "p", type: "f64" }, data: [0, 1, 2, 3] }]);
  L.table(G, "ed", 2, [{ spec: { name: "v", type: "index", of: "pt", width: 2, optional: true }, data: [0, 1, 2, 3] }]);
  return k;
}
/** 落定被拒，交回拒的那几条（rule + detail）；没拒 = 抛。手势照旧开着。 */
function refused(x: { commit(): unknown }): { rule: string; guid: string | null; detail: string }[] {
  let e: unknown = null;
  try { x.commit(); } catch (y) { e = y; }
  assert(e instanceof RuleRefusedError, `该被规矩拒：${String(e)}`);
  return (e as RuleRefusedError).problems.map((p) => ({ rule: p.rule, guid: p.guid ?? null, detail: p.detail }));
}
const ptCols = () => [{ spec: { name: "p", type: "f64" as const }, data: [0, 1, 2, 3] }];

describe("第二十四刀：规矩 index 是工件自带的", () => {
  it("名字 index 留给它：递进来的规矩叫 index = 构造的时候抛", () => {
    throwsLike(() => fresh({ rules: [{ name: "index", check: () => [] }] }), /the rule "index" is built in/, "重名");
  });
  it("说明的键叫 index_of = 写的面当场抛、什么都没变（留给行号列的声明；存盘那一道是第二层）", () => {
    const k = kit(), before = J(k.aw.reader.tableNotes(G) ?? null), x = direct(k);
    for (const v of ["x", undefined]) throwsLike(() => k.aw.writer.setTableNote(x.pass, G, "index_of", v), /the note key "index_of" is kept for the row-number column type/, `写 ${String(v)}`);
    k.aw.writer.setTableNote(x.pass, G, "about", "fine");
    x.commit();
    eq(J(k.aw.reader.tableNotes(G)), J({ about: "fine" }), "别的键照写");
    eq(before, "null", "抛的那两下没写进去");
  });
  it("关不掉：一条规矩都不递也查；排在递进来的前面", () => {
    const k0 = kit(), x0 = direct(k0);
    k0.aw.writer.table(G, "pt")!.removeRows(x0.pass, [3]);
    eq(J(refused(x0)), J([{ rule: "index", guid: G, detail: "ed.v row 1: 3 is not a live row of pt" }]), "没递规矩");
    x0.cancel();
    const mine: Rule = { name: "mine", check: (_r, ch) => (ch === null ? [] : [{ rule: "mine", guid: G, detail: "always" }]) };
    const k = kit([mine]), x = direct(k);
    k.aw.writer.table(G, "pt")!.removeRows(x.pass, [3]);
    eq(J(refused(x).map((p) => p.rule)), J(["index", "mine"]), "先 index 后递进来的");
    x.cancel();
  });
  it("落定拒的话和从头查（problems）说的一样：指着死行、越界、目标那种不在", () => {
    const cases: [string, (k: Kit, p: unknown) => void, string][] = [
      ["删了被指着的行", (k, p) => k.aw.writer.table(G, "pt")!.removeRows(p as never, [2]), "ed.v row 1: 2 is not a live row of pt"],
      ["写一个越界的号", (k, p) => k.aw.writer.table(G, "ed")!.set(p as never, "v", [0], [0, 4]), "ed.v row 0: 4 is not a live row of pt"],
      ["加一行指着没有的", (k, p) => { const t = k.aw.writer.table(G, "ed")!, [r] = t.addRows(p as never, 1); t.set(p as never, "v", [r], [1, 9]); }, "ed.v row 2: 9 is not a live row of pt"],
      ["加一列行号指着这样东西没有的那种", (k, p) => k.aw.writer.table(G, "ed")!.addColumn(p as never, { name: "w", type: "index", of: "zz", optional: true }, [0, 0]), `ed.w: of "zz" is not a domain it has`],
      ["拿掉被指着的那张表", (k, p) => k.aw.writer.removeTable(p as never, G, "pt"), `ed.v: of "pt" is not a domain it has`],
    ];
    for (const [what, write, detail] of cases) {
      const k = kit(), x = direct(k);
      write(k, x.pass);
      eq(J(refused(x)), J([{ rule: "index", guid: G, detail }]), `${what}：落定`);
      eq(J(k.aw.problems().map((p) => p.detail)), J([detail]), `${what}：从头查`);
      x.cancel();
      eq(k.aw.problems().length, 0, `${what}：取消之后什么毛病都没有`);
    }
  });
  it("optional 的行号列：空着的格不查；有值的照查", () => {
    const k = kit(), x = direct(k), ed = k.aw.writer.table(G, "ed")!;
    ed.addColumn(x.pass, { name: "o", type: "index", of: "pt", optional: true });
    k.aw.writer.table(G, "pt")!.removeRows(x.pass, [0]);
    ed.set(x.pass, "v", [0], [1, 1]);
    x.commit();
    const y = direct(k);
    ed.set(y.pass, "o", [1], [0]);
    eq(J(refused(y).map((p) => p.detail)), J(["ed.o row 1: 0 is not a live row of pt"]));
    y.cancel();
  });
  it("这一步把目标表和行号列一起拿掉 = 过；拿掉行号列那张表、目标表还在 = 过", () => {
    let k = kit(), x = direct(k);
    k.aw.writer.removeTable(x.pass, G, "pt"); k.aw.writer.removeTable(x.pass, G, "ed");
    x.commit();
    k = kit(); x = direct(k);
    k.aw.writer.removeTable(x.pass, G, "ed"); k.aw.writer.table(G, "pt")!.removeRows(x.pass, [0, 1, 2, 3]);
    x.commit();
    eq(k.aw.problems().length, 0);
  });
});

describe("第二十四刀补：整张目标表被顶替（施工单「第二十四刀」最后的「补」）", () => {
  const REPLACED = "ed.v still holds row numbers of the pt table that this step replaced";
  it("换掉 pt、不换 ed.v = 拒（哪怕新表行数一样、号都在）", () => {
    const k = kit(), x = direct(k), w = k.aw.writer;
    w.removeTable(x.pass, G, "pt"); w.addTable(x.pass, G, "pt", 4, ptCols());
    eq(J(refused(x)), J([{ rule: "index", guid: G, detail: REPLACED }]));
    eq(k.aw.problems().length, 0, "从头查不查顶替（没有差就分不出来）");
    x.cancel();
  });
  it("换掉 pt、把 ed.v 写回同一个数 = 照样拒（写回同一个数算没变）", () => {
    const k = kit(), x = direct(k), w = k.aw.writer;
    w.removeTable(x.pass, G, "pt"); w.addTable(x.pass, G, "pt", 4, ptCols());
    w.table(G, "ed")!.set(x.pass, "v", [0, 1], [0, 1, 2, 3]);
    eq(J(refused(x).map((p) => p.detail)), J([REPLACED]));
    x.cancel();
  });
  it("换掉 pt、连 ed.v 这一列一起换成新的 = 过；新列里的号照新表查", () => {
    let k = kit(), x = direct(k), w = k.aw.writer;
    w.removeTable(x.pass, G, "pt"); w.addTable(x.pass, G, "pt", 2, [{ spec: { name: "p", type: "f64" }, data: [5, 6] }]);
    const ed = w.table(G, "ed")!;
    ed.removeColumn(x.pass, "v"); ed.addColumn(x.pass, { name: "v", type: "index", of: "pt", width: 2, optional: true }, [0, 1, 1, 0]);
    x.commit();
    eq(J(Array.from(k.aw.reader.table(G, "ed")!.column("v"))), "[0,1,1,0]");
    k = kit(); x = direct(k); w = k.aw.writer;
    w.removeTable(x.pass, G, "pt"); w.addTable(x.pass, G, "pt", 2, [{ spec: { name: "p", type: "f64" }, data: [5, 6] }]);
    const ed2 = w.table(G, "ed")!;
    ed2.removeColumn(x.pass, "v"); ed2.addColumn(x.pass, { name: "v", type: "index", of: "pt", width: 2, optional: true }, [0, 1, 2, 3]);
    eq(J(refused(x).map((p) => p.detail)), J(["ed.v row 1: 2 is not a live row of pt"]), "新列也照新表查");
    x.cancel();
  });
  it("换掉 pt、连指着它的整张 ed 一起换 = 过", () => {
    const k = kit(), x = direct(k), w = k.aw.writer;
    w.removeTable(x.pass, G, "pt"); w.addTable(x.pass, G, "pt", 4, ptCols());
    w.removeTable(x.pass, G, "ed"); w.addTable(x.pass, G, "ed", 1, [{ spec: { name: "v", type: "index", of: "pt", width: 2, optional: true }, data: [3, 0] }]);
    x.commit();
  });
  it("换掉 pt、ed.v 没有一个活着的有值的格 = 过（删光的行、optional 空着的都不算）", () => {
    let k = kit(), x = direct(k), w = k.aw.writer;
    w.table(G, "ed")!.removeRows(x.pass, [0, 1]);
    w.removeTable(x.pass, G, "pt"); w.addTable(x.pass, G, "pt", 4, ptCols());
    x.commit();
    k = kit(); x = direct(k); w = k.aw.writer;
    w.table(G, "ed")!.addColumn(x.pass, { name: "o", type: "index", of: "pt", optional: true });
    x.commit();
    x = direct(k);
    w.removeTable(x.pass, G, "pt"); w.addTable(x.pass, G, "pt", 4, ptCols());
    eq(J(refused(x).map((p) => p.detail)), J([REPLACED]), "v 还有值：拒；o 全空着，不报");
    x.cancel();
  });
  it("整样东西拿掉再加回来（所有表都是新的）= 过", () => {
    const k = kit(), x = direct(k), w = k.aw.writer;
    w.remove(x.pass, G); w.add(x.pass, G, "geo");
    w.addTable(x.pass, G, "pt", 4, ptCols());
    w.addTable(x.pass, G, "ed", 2, [{ spec: { name: "v", type: "index", of: "pt", width: 2, optional: true }, data: [0, 1, 2, 3] }]);
    x.commit();
    eq(k.aw.problems().length, 0);
  });
  it("换的不是被指着的那张（换 ed 自己、换别的种类）= 不报顶替", () => {
    const k = kit(), x = direct(k), w = k.aw.writer;
    w.addTable(x.pass, G, "zz", 1, [{ spec: { name: "a", type: "f64" }, data: [1] }]);
    x.commit();
    const y = direct(k);
    w.removeTable(y.pass, G, "zz"); w.addTable(y.pass, G, "zz", 1, [{ spec: { name: "a", type: "f64" }, data: [2] }]);
    y.commit();
  });
});
