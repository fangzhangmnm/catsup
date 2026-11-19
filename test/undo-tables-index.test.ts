// 数据层 lib/undo-tables 的索引：三问（施工单 ai-docs/20261118-episode3-definition-graph-workorder.md 第二十六节；提案 ai-docs/20261118-definition-graph-proposal.md 第八节）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of foundation-1 第 3 集刀 2 第 ① 段 / 2026-11-18
// 每个场景之后都跑一遍完整自检（里面有索引的笨办法对照）。随机的那一段在 test/undo-tables-random.ts（⑧ 每一步对一遍三问）。
// 提案 8.4 的弄坏清单（_setActive 不走口子 / 对调不走口子 / 身份那一格改写不挂 / 翻面不挂 / 加带行的块不建 / 装载漏接一栏 / 空了的组不进空位链）
// 每一处都至少让这里一条变红（施工记录里写了哪条）。
import { describe, it, eq, assert } from "./runner.mjs";
import { CommitRefusedError, Doc, DuplicateGuidError, type Block, type LoadColumn, type LoadTable, type Step, type Table, type TableDecl } from "../lib/undo-tables/index.ts";
import { G } from "./undo-tables/attacks.ts";

const ENT: TableDecl = { name: "entity", guid: true, columns: [{ name: "parent", type: "i32", ref: "entity", optional: true }] };
const PROP: TableDecl = { name: "prop", guid: false, columns: [{ name: "entity", type: "i32", ref: "entity" }, { name: "v", type: "f64" }] };
const LINK: TableDecl = { name: "link", guid: false, columns: [{ name: "from", type: "i32", ref: "entity" }, { name: "to", type: "i32", ref: "entity", optional: true }] };
const DECLS = [ENT, PROP, LINK];

function clean(d: Doc, where: string): void {
  const is = d.selfCheck();
  eq(is.map((i) => `${i.code} ${i.block}/${i.table} ${i.row ?? ""} ${i.detail}`).join("；"), "", `${where}: self-check`);
}
const tables = (p: Block) => ({ E: p.tables.get("entity")!, PR: p.tables.get("prop")!, L: p.tables.get("link")! });
/** 一张被指着的表每一行的三问答案 + 每个活着的身份的 rowOf（比「答案一样」用）。 */
function answers(t: Table): string {
  const out: string[] = [];
  for (let r = 0; r < t.end + 2; r++) out.push(JSON.stringify(t.referrers(r)));
  if (t.decl.guid) for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(`${t.guid(r)}→${t.rowOf(t.guid(r))}`);
  return out.join("\n");
}
function throwsLike(fn: () => unknown, re: RegExp, what: string): unknown {
  try { fn(); } catch (e) { assert(re.test((e as Error).message), `${what}: threw "${(e as Error).message}"`); return e; }
  throw new Error(`${what}: did not throw`);
}

/** 村子：e0 被 e1、e2 当父亲，被 prop 两行、link.from 一行、link.to 两行指着。加的先后故意和行号的先后不一样（链里是倒着的）。 */
function build(order: "plain" | "shuffled"): { d: Doc; p: Block; e: number[] } {
  const d = new Doc({ devChecks: true });
  const s = d.begin({ name: "build" });
  const p = d.addBlock(s, "b", "x", DECLS);
  const { E, PR, L } = tables(p);
  const e0 = E.addRow(s, { guid: G(1) });
  const e1 = E.addRow(s, { guid: G(2), parent: e0 });
  const e2 = E.addRow(s, { guid: G(3), parent: e0 });
  if (order === "plain") {
    PR.addRow(s, { entity: e2, v: 1 }); PR.addRow(s, { entity: e0, v: 2 }); PR.addRow(s, { entity: e0, v: 3 });
  } else {
    // 先都指着 e2，再按 2、1 的先后改成 e0：链里的先后和 plain 那份不一样，表现在的样子一样
    PR.addRow(s, { entity: e2, v: 1 }); PR.addRow(s, { entity: e2, v: 2 }); PR.addRow(s, { entity: e2, v: 3 });
    PR.set(s, "entity", 2, e0); PR.set(s, "entity", 1, e0);
  }
  L.addRow(s, { from: e1, to: e0 }); L.addRow(s, { from: e0, to: e0 });
  s.commit();
  return { d, p, e: [e0, e1, e2] };
}

describe("lib/undo-tables · 索引 · 三问", () => {
  it("referrers 按表的声明、栏的先后、行号从小到大分组；加起来 = refCount；referrersIn 只问一栏", () => {
    const { d, p, e: [e0, e1, e2] } = build("plain");
    const { E, PR } = tables(p);
    eq(JSON.stringify(E.referrers(e0)), JSON.stringify([
      { table: "entity", column: "parent", rows: [e1, e2] },
      { table: "prop", column: "entity", rows: [1, 2] },
      { table: "link", column: "from", rows: [1] },
      { table: "link", column: "to", rows: [0, 1] },
    ]));
    eq(E.refCount(e0), 7);
    eq(JSON.stringify(E.referrers(e2)), JSON.stringify([{ table: "prop", column: "entity", rows: [0] }]));
    eq(JSON.stringify(E.referrers(99)), "[]");
    eq(JSON.stringify(E.referrersIn(e0, "link", "to")), "[0,1]");
    eq(JSON.stringify(E.referrersIn(e1, "link", "to")), "[]");
    throwsLike(() => E.referrersIn(e0, "prop", "v"), /does not point at entity/, "a column that is not a ref");
    throwsLike(() => E.referrersIn(e0, "nope", "x"), /has no table nope/, "no such table");
    throwsLike(() => PR.referrersIn(0, "link", "from"), /does not point at prop/, "a ref that points elsewhere");
    eq(JSON.stringify(PR.referrers(0)), "[]");
    clean(d, "built");
  });

  it("rowOf：活着的那一行；没有 = -1；没有 GUID 的表 = 抛；删了的行不再答", () => {
    const { d, p, e: [, e1] } = build("plain");
    const { E, PR, L } = tables(p);
    eq(E.rowOf(G(2)), e1);
    eq(E.rowOf(G(99)), -1);
    throwsLike(() => PR.rowOf(G(1)), /has no guid/, "a table without GUIDs");
    let s = d.begin({ name: "del" });
    L.deleteRow(s, 0);   // link 0 指着 e1，先删它
    E.deleteRow(s, e1);
    eq(E.rowOf(G(2)), -1);
    s.commit();
    eq(E.rowOf(G(2)), -1);
    d.timeline.undo();
    eq(E.rowOf(G(2)), e1);
    d.timeline.redo();
    eq(E.rowOf(G(2)), -1);
    clean(d, "after delete / undo / redo");
    s = d.begin({ name: "rename" });
    E.set(s, "guid", 0, G(7));
    eq(E.rowOf(G(7)), 0); eq(E.rowOf(G(1)), -1);
    s.commit();
    d.timeline.undo();
    eq(E.rowOf(G(1)), 0); eq(E.rowOf(G(7)), -1);
    d.timeline.redo();
    eq(E.rowOf(G(7)), 0); eq(E.rowOf(G(1)), -1);
    clean(d, "after a GUID rewrite / undo / redo");
  });

  it("删了的行还被指着（一步当中）：referrers 照答，落定被拒、取消回来", () => {
    const { d, p, e: [, , e2] } = build("plain");
    const { E } = tables(p);
    const s = d.begin({ name: "del e2" });
    E.deleteRow(s, e2);
    eq(JSON.stringify(E.referrers(e2)), JSON.stringify([{ table: "prop", column: "entity", rows: [0] }]));
    throwsLike(() => s.commit(), /commit refused/, "commit with a deleted row still pointed at");
    s.cancel();
    clean(d, "after cancel");
  });
});

describe("lib/undo-tables · 索引 · 答案只跟表现在的样子有关（QI-5）", () => {
  it("同样的表、不同的改法：答案一样", () => {
    const a = build("plain"), b = build("shuffled");
    eq(answers(tables(b.p).E), answers(tables(a.p).E));
    clean(b.d, "shuffled");
  });
  it("改了再撤销 = 改之前；再重做 = 改之后；拿掉一栏再放回来也一样", () => {
    const { d, p, e: [, , e2] } = build("plain");
    const { E, PR, L } = tables(p);
    const before = answers(E);
    let s = d.begin({ name: "repoint" });
    PR.set(s, "entity", 1, e2);
    L.set(s, "to", 1, null);
    s.commit();
    const after = answers(E);
    assert(after !== before, "the step changed the answers");
    d.timeline.undo(); eq(answers(E), before, "undo");
    d.timeline.redo(); eq(answers(E), after, "redo");
    d.timeline.undo(); eq(answers(E), before, "undo again");
    s = d.begin({ name: "drop a column" });
    L.removeColumn(s, "to");
    eq(JSON.stringify(E.referrers(0).map((g) => `${g.table}.${g.column}`)), JSON.stringify(["entity.parent", "prop.entity", "link.from"]));
    eq(E.refCount(0), 5);
    s.commit();
    clean(d, "column removed");
    d.timeline.undo(); eq(answers(E), before, "column back by undo");
    clean(d, "column back");
    d.timeline.redo(); eq(E.refCount(0), 5);
    d.timeline.undo(); eq(answers(E), before);
    s = d.begin({ name: "drop and rewind" });
    L.removeColumn(s, "to");
    s.rewind(); eq(answers(E), before, "rewind");
    s.cancel(); eq(answers(E), before, "cancel");
    clean(d, "after rewind / cancel");
  });
  it("加一栏引用、写值、撤销：这一栏从答案里没了；重做回来", () => {
    const { d, p, e: [, , e2] } = build("plain");
    const { E, L } = tables(p);
    const s = d.begin({ name: "add col" });
    L.addColumn(s, { name: "via", type: "i32", ref: "entity", optional: true });
    L.set(s, "via", 0, e2); L.set(s, "via", 1, e2);
    s.commit();
    eq(JSON.stringify(E.referrersIn(e2, "link", "via")), "[0,1]");
    eq(E.refCount(e2), 3);
    d.timeline.undo();
    eq(JSON.stringify(E.referrers(e2).map((g) => g.column)), JSON.stringify(["entity"]));
    eq(E.refCount(e2), 1);
    clean(d, "column add undone");
    d.timeline.redo();
    eq(JSON.stringify(E.referrersIn(e2, "link", "via")), "[0,1]");
    clean(d, "column add redone");
  });
});

describe("lib/undo-tables · 索引 · 一步里两行同一个身份（QI-2）", () => {
  it("问到就抛 DuplicateGuidError；落定拒（why = dup-guid，两行都报）；取消回来", () => {
    const { d, p, e: [, e1] } = build("plain");
    const { E } = tables(p);
    const s = d.begin({ name: "dup" });
    const x = E.addRow(s, { guid: G(2) });
    const err = throwsLike(() => E.rowOf(G(2)), /on 2 live rows/, "rowOf a duplicated GUID");
    assert(err instanceof DuplicateGuidError, "a DuplicateGuidError");
    eq(JSON.stringify((err as DuplicateGuidError).rows), JSON.stringify([e1, x]));
    eq(E.rowOf(G(1)), 0);   // 别的身份照常答
    let refused: unknown = null;
    try { s.commit(); } catch (e2) { refused = e2; }
    assert(refused instanceof CommitRefusedError, "commit refused");
    const dup = (refused as CommitRefusedError).problems.filter((q) => q.why === "dup-guid");
    eq(JSON.stringify(dup.map((q) => [q.table, q.row, q.column])), JSON.stringify([["entity", e1, "guid"], ["entity", x, "guid"]]));
    s.cancel();
    eq(E.rowOf(G(2)), e1);
    clean(d, "after cancel");
  });
  it("一步当中重了、又改开了：落定照常（不进栈也行）", () => {
    const { d, p, e: [, e1, e2] } = build("plain");
    const { E } = tables(p);
    let s: Step = d.begin({ name: "dup then fix by rewrite" });
    E.set(s, "guid", e2, G(2));
    throwsLike(() => E.rowOf(G(2)), /on 2 live rows/, "while duplicated");
    E.set(s, "guid", e2, G(3));
    eq(E.rowOf(G(2)), e1);
    s.commit();
    s = d.begin({ name: "dup then fix by delete" });
    const x = E.addRow(s, { guid: G(1) });
    E.deleteRow(s, x);
    eq(E.rowOf(G(1)), 0);
    s.commit();
    clean(d, "after both");
  });
});

describe("lib/undo-tables · 索引 · 装载、一步里加带行的块", () => {
  const col = (num: Int32Array | Float64Array | null, extra: Partial<LoadColumn> = {}): LoadColumn => ({ ...(num ? { num } : {}), token: `t-${Math.random()}`, ...extra });
  const data = (): Map<string, LoadTable> => new Map<string, LoadTable>([
    ["entity", { rows: 3, rowsToken: "r-e", columns: new Map([["guid", col(null, { vals: [G(11), G(12), G(13)] })], ["parent", col(new Int32Array([0, 0, 1]), { has: new Uint8Array([0, 1, 1]) })]]) }],
    ["prop", { rows: 2, rowsToken: "r-p", columns: new Map([["entity", col(new Int32Array([2, 0]))], ["v", col(new Float64Array([1, 2]))]]) }],
    ["link", { rows: 2, rowsToken: "r-l", columns: new Map([["from", col(new Int32Array([1, 1]))], ["to", col(new Int32Array([0, 2]), { has: new Uint8Array([1, 1]) })]]) }],
  ]);
  const want = (E: Table): void => {
    eq(JSON.stringify(E.referrers(0)), JSON.stringify([{ table: "entity", column: "parent", rows: [1] }, { table: "prop", column: "entity", rows: [1] }, { table: "link", column: "to", rows: [0] }]));
    eq(JSON.stringify(E.referrers(1)), JSON.stringify([{ table: "entity", column: "parent", rows: [2] }, { table: "link", column: "from", rows: [0, 1] }]));
    eq(JSON.stringify(E.referrers(2)), JSON.stringify([{ table: "prop", column: "entity", rows: [0] }, { table: "link", column: "to", rows: [1] }]));
    eq(E.rowOf(G(12)), 1);
    eq(E.rowOf(G(1)), -1);
  };
  it("loadBlock：每一栏都接进索引，身份 → 行齐", () => {
    const d = new Doc({ devChecks: true });
    const l0 = d.loadCount;
    const p = d.loadBlock("l", "x", DECLS, data(), "blk");
    eq(d.loadCount, l0 + 1, "a load counts once (9.12 seg 3)");
    want(tables(p).E);
    clean(d, "loaded");
    // 装进来的块照常改、撤销
    const s = d.begin({ name: "edit" });
    tables(p).L.set(s, "to", 0, 2);
    s.commit();
    eq(JSON.stringify(tables(p).E.referrersIn(2, "link", "to")), "[0,1]");
    d.timeline.undo();
    want(tables(p).E);
    clean(d, "loaded, edited, undone");
  });
  it("addLoadedBlock：一步里加的块建好索引；撤销拿走、重做回来答案不变", () => {
    const d = new Doc({ devChecks: true });
    const s = d.begin({ name: "add loaded" });
    const p = d.addLoadedBlock(s, "l", "x", DECLS, data(), "blk");
    want(tables(p).E);
    s.commit();
    clean(d, "added");
    d.timeline.undo();
    eq(d.block("l"), undefined);
    d.timeline.redo();
    want(tables(d.block("l")!).E);
    clean(d, "redone");
  });
});

describe("lib/undo-tables · 索引 · 空了的组回空位链", () => {
  it("同一格来回改 400 次：组池不涨，自检干净", () => {
    const { d, p, e: [e0, e1] } = build("plain");
    const { E, PR } = tables(p);
    const s = d.begin({ name: "flip-flop" });
    for (let i = 0; i < 400; i++) PR.set(s, "entity", 0, i % 2 ? e0 : e1);
    s.commit();
    const len = (E as unknown as { _ixPoolLen: number })._ixPoolLen;
    assert(len <= 16, `the group pool grew to ${len}`);
    clean(d, "after flip-flop");
  });
});

// 第 ④ 段（施工单第二十六节 QI-3、第二十九节；edited by Claude Opus 5.5 2026-11-18）
describe("lib/undo-tables · 落定前查拿到的变动清单（QI-3）、这一段碰过的记录", () => {
  it("交给落定前查的就是随后发布的那一份；它的 referrers 里有新旧两头（第三十二节）", () => {
    let handed: unknown = null, seenChanged = "";
    const d = new Doc({
      devChecks: true,
      commitCheck: (_bs, ch) => {
        const hit = [...ch.tables].find(([t]) => t.name === "prop");
        if (!hit) return [];   // 建块那一步：整块是新来的，它的表不进清单
        handed = ch.tables;
        const [, tc] = hit;
        const E = [...ch.tables.keys()][0].block.tables.get("entity")!;
        const rc = ch.referrers.get(E);
        const refs = rc ? [...rc.rows].map((r, i) => { const s = rc.sources[rc.source[i]]; return `${r}:${s.table}.${s.column}`; }) : [];
        seenChanged = `${tc.rows.join()}|${refs.sort().join()}`;
        return [];
      },
    });
    let s = d.begin({ name: "build" });
    const p = d.addBlock(s, "b", "x", DECLS);
    const { E, PR } = tables(p);
    const e0 = E.addRow(s, { guid: G(1) }), e1 = E.addRow(s, { guid: G(2) });
    PR.addRow(s, { entity: e0, v: 1 });
    s.commit();
    s = d.begin({ name: "repoint" });
    PR.set(s, "entity", 0, e1);
    const ch = s.commit();
    assert(handed === ch.tables, "the published list is the one the check was handed (not built a second time)");
    eq(seenChanged, `0|${e0}:prop.entity,${e1}:prop.entity`, "the row that changed, and both the old and the new owner");
    s = d.begin({ name: "nothing" });
    eq(s.commit().referrers.size, 0, "after the commit the segment is over: the next step does not see it");
    // 施工单第三十三节补 3：sources 表上留一份，栏没变就不重做（拖动时每帧发布一次）。edited by Claude Opus 5.5 2026-11-18
    const Et = E as unknown as object;
    s = d.begin({ name: "back" }); PR.set(s, "entity", 0, e0); const s1 = [...s.commit().referrers].find(([t]) => t === Et)![1].sources;
    s = d.begin({ name: "again" }); PR.set(s, "entity", 0, e1); const s2 = [...s.commit().referrers].find(([t]) => t === Et)![1].sources;
    assert(s1 === s2, "two publishes on the same table share one sources list (no new small objects per frame)");
    clean(d, "after");
  });

  it("落定前查改了变动清单 = 开发模式当场抛（它是随后要发布的那一份）；不改照常", () => {
    for (const bad of [true, false]) {
      const d = new Doc({ devChecks: true, commitCheck: (_bs, ch) => { if (bad) for (const tc of ch.tables.values()) (tc.rows as Int32Array).fill(7); return []; } });
      let s = d.begin({ name: "build" });
      const p = d.addBlock(s, "b", "x", DECLS);
      const { E, PR } = tables(p);
      const e0 = E.addRow(s, { guid: G(1) });
      PR.addRow(s, { entity: e0, v: 1 }); PR.addRow(s, { entity: e0, v: 2 });
      s.commit();
      s = d.begin({ name: "edit" });
      PR.set(s, "v", 0, 5);
      if (bad) { throwsLike(() => s.commit(), /commitCheck changed the change list/, "a check that writes the list"); s.cancel(); }
      else eq([...s.commit().tables.values()].map((tc) => tc.rows.join()).join(), "0", "the list as computed");
      clean(d, bad ? "bad" : "good");
    }
  });

  it("一步里接很多格：落定之后那份大记录放掉（不攥到下一步）；小的留着下一段接着用；撤销、重做同样", () => {
    let during = 0;
    const d = new Doc({ devChecks: false, commitCheck: (bs) => { during = bs[0].tables.get("entity")!._ixLog.length; return []; } });
    let s = d.begin({ name: "build" });
    const p = d.addBlock(s, "b", "x", DECLS);
    const { E, PR } = tables(p);
    const e0 = E.addRow(s, { guid: G(1) });
    s.commit();
    const small = E._ixLog.length;
    assert(small <= 4096, `a small step keeps its small array: ${small}`);
    s = d.begin({ name: "many" });
    for (let i = 0; i < 20000; i++) PR.addRow(s, { entity: e0, v: i });
    s.commit();
    assert(during >= 40000, `while checking, the record holds the step: ${during}`);
    eq(E._ixLog.length, 0, "after the commit the big array is gone");
    assert(!!d.timeline.undo(), "undo");
    eq(E._ixLog.length, 0, "undo of a big step: released when the flip ends");
    assert(!!d.timeline.redo(), "redo");
    eq(E._ixLog.length, 0, "redo too");
    s = d.begin({ name: "many again, cancelled" });
    for (let i = 0; i < 20000; i++) PR.addRow(s, { entity: e0, v: i });
    s.cancel();
    eq(E._ixLog.length, 0, "cancel too");
    clean(d, "after");
  });
});

// 9.12 第 3 段（施工单第三十三节 QE-7 / QE-9；edited by Claude Opus 5.5 2026-11-18）
describe("lib/undo-tables · 一步开着时拉清单（openChanges）、写过几次（writeCount）、只要一行（referrerIn）", () => {
  const rowsOf = (ch: { tables: ReadonlyMap<Table, { rows: Int32Array; added: Int32Array }> }, t: Table): string => {
    const tc = ch.tables.get(t);
    return tc ? `${[...tc.rows].join()}/${[...tc.added].join()}` : "-";
  };
  it("没有开着的步 = null；开着的步：why = open，和随后落定发布的同一段；拉两次一样、不清记录", () => {
    const { d, p, e: [, e1, e2] } = build("plain");
    const { E, PR } = tables(p);
    eq(d.openChanges(), null, "no open step");
    const s = d.begin({ name: "drag" });
    eq(d.openChanges()!.tables.size, 0, "nothing written yet");
    PR.set(s, "v", 1, 9);
    PR.set(s, "entity", 0, e1);
    const o1 = d.openChanges()!, o2 = d.openChanges()!;
    eq(o1.why, "open");
    eq(rowsOf(o1, PR), "0,1/", "the rows written so far");
    eq(rowsOf(o2, PR), rowsOf(o1, PR), "pulling twice gives the same");
    const rc = o1.referrers.get(E)!;
    eq([...rc.rows].sort().join(), [e1, e2].sort().join(), "both owners of the re-pointed row (it pointed at e2, now at e1)");
    const c = s.commit();
    eq(rowsOf(c, PR), "0,1/", "the commit publishes the same segment (openChanges cleared nothing)");
    clean(d, "after");
  });
  it("退回之后只算退回之后写的；only 只算它点头的表（referrers 也按被指着的表筛）", () => {
    const { d, p, e: [e0, e1] } = build("plain");
    const { E, PR, L } = tables(p);
    const s = d.begin({ name: "two" });
    PR.set(s, "v", 0, 7);
    s.rewind();
    L.set(s, "to", 0, e1);
    PR.set(s, "v", 2, 8);
    const all = d.openChanges()!;
    eq(rowsOf(all, PR), "2/", "only what was written after the rewind");
    eq(rowsOf(all, L), "0/");
    const onlyL = d.openChanges((t) => t === L)!;
    eq(rowsOf(onlyL, PR), "-", "prop was not asked for");
    eq(rowsOf(onlyL, L), "0/");
    eq(onlyL.referrers.size, 0, "referrers are keyed by the pointed-at table (entity), which was not asked for");
    const onlyE = d.openChanges((t) => t === E)!;
    eq(onlyE.tables.size, 0, "entity itself was not written");
    eq([...onlyE.referrers.get(E)!.rows].sort().join(), [e0, e1].sort().join(), "but who points at it changed");
    s.cancel();
    clean(d, "after");
  });
  it("writeCount：每一次写 +1，读、拉清单不加；还有能写的视图时每问一次都算变了（视图里写了什么看不见）；视图失效后回稳；加块 +1；loadCount 只跟装载", () => {
    const { d, p } = build("plain");
    const { PR } = tables(p);
    const w0 = d.writeCount, l0 = d.loadCount;
    const s = d.begin({ name: "w" });
    eq(d.writeCount, w0, "opening a step is not a write");
    PR.set(s, "v", 0, 1);
    const w1 = d.writeCount;
    assert(w1 > w0, "a set counts");
    void PR.col("v")[0]; d.openChanges(); PR.referrers(0);
    eq(d.writeCount, w1, "reads and pulls do not count");
    const v = PR.touch(s, "v", [0, 1, 2]);
    const w2 = d.writeCount;
    assert(w2 > w1, "taking a view counts");
    v.set(0, 5); v.set(1, 6); v.data[2] = 7;
    assert(d.writeCount > w2, "while a view can still write, every read counts as changed");
    eq(rowsOf(d.openChanges()!, PR), "0,1,2/", "and the pull sees what went through it");
    s.commit();
    const w3 = d.writeCount;
    eq(d.writeCount, w3, "the view died with the step: reads are stable again");
    const s2 = d.begin({ name: "add a block" });
    eq(d.writeCount, w3, "a new step with no view yet");
    d.addBlock(s2, "b2", "x", DECLS);
    assert(d.writeCount > w3, "adding a block counts");
    s2.commit();
    eq(d.loadCount, l0, "steps never count as loads");
    clean(d, "after");
  });
  it("referrerIn = 那一栏最小的一行；没有 = -1；不是指着它的栏 = 抛", () => {
    const { d, p, e: [e0, e1, e2] } = build("shuffled");
    const { E, PR } = tables(p);
    eq(E.referrerIn(e0, "prop", "entity"), 1);
    eq(E.referrerIn(e0, "entity", "parent"), e1);
    eq(E.referrerIn(e2, "entity", "parent"), -1);
    eq(E.referrerIn(e0, "link", "to"), 0);
    eq(E.referrerIn(99, "link", "to"), -1);
    throwsLike(() => E.referrerIn(e0, "prop", "v"), /does not point at entity/, "not a ref");
    throwsLike(() => PR.referrerIn(0, "link", "from"), /does not point at prop/, "points elsewhere");
    const s = d.begin({ name: "move the smallest away" });
    PR.set(s, "entity", 1, e2);
    eq(E.referrerIn(e0, "prop", "entity"), 2, "the next smallest");
    eq(E.referrerIn(e2, "prop", "entity"), 0, "e2 now has rows 0 and 1: the smallest is 0");
    s.cancel();
    eq(E.referrerIn(e0, "prop", "entity"), 1, "cancelled: back to before");
    clean(d, "after");
  });
});
