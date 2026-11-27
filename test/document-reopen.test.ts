// test/document-reopen.test.ts —— 大刀第二十四刀第 0 节第 4 条：document.reopenGesture（把历史最上面那一条重新打开成手势）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十四刀第 1 段）。只经 document 的口（样子 = 经 doc.reader 倒出来的全部东西）。
// 一、打开 → 改上一条 → 落定：历史还是那么多条，样子是新的；二、打开 → 取消：和打开之前一样，能撤能重做的条数不变；
// 三、打不开的几种 = false、什么都没动（没有历史、有手势开着、被门拒了）；四、打开之后照平常用（回到记号、gestureCommands）。
// 「最上面那一条不是命令的手势」经 document 的口造不出来（document 只开命令的手势），这一种只在 lib/undo 的测试里有。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc } from "../lib/asset-workpiece/index.ts";
import type { Call, Json } from "../lib/undo/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, type Document } from "../lib/document/index.ts";

const J = (v: unknown) => JSON.stringify(v);
const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const A = gid(1), B = gid(2);
function make(): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: STANDARD_REGISTRATIONS }, { conventions: {}, writtenBy: "document-reopen.test" });
}
function look(d: Document): string {
  const r = d.reader;
  return J([...r.guids()].sort().map((g) => [g, (r.find(g, []) as AssetDoc | undefined), r.domains(g)]));
}
const add = (guid: string, name: string): Call => ({ name: "asset.add", args: { guid, type: "definitions", properties: { name } } });
const set = (guid: string, key: string, value: Json): Call => ({ name: "asset.setPropertyValues", args: { guid, at: [], ids: [key], values: [value] } });
/** 能撤几条、能重做几条（撤到头再重做回来，样子不动）。 */
function counts(d: Document): [number, number] {
  let u = 0, r = 0;
  while (d.canUndo()) { d.undo(); u++; }
  for (let k = 0; k < u; k++) d.redo();
  while (d.canRedo()) { d.redo(); r++; }
  for (let k = 0; k < r; k++) d.undo();
  return [u, r];
}
/** 两条落定的历史：加 A；加 B 再改 B 的名字（最上面那一条有两条命令）。 */
function started(): Document {
  const d = make();
  d.runGesture([add(A, "a")]);
  d.runGesture([add(B, "b"), set(B, "name", "b1")]);
  return d;
}

describe("第二十四刀第 0 节：reopenGesture", () => {
  it("打开 → 改上一条 → 落定：历史还是那么多条，样子是新的；撤一下 = 回到最上面那一条之前", () => {
    const d = started(), [u0, r0] = counts(d);
    eq(d.reopenGesture(), true, "打开了");
    eq(d.gestureOpen, true);
    eq(J(d.gestureCommands), J([add(B, "b"), set(B, "name", "b1")]), "gestureCommands 就是那几条");
    eq(d.reader.find(B, ["name"]), "b1", "重跑完的样子 = 原来那一条做完的样子（戳是落定时才盖的，手势里没有）");
    d.modifyPreviousCommand("asset.setPropertyValues", set(B, "name", "b2").args);
    eq(d.commitGesture(), "committed");
    eq(d.reader.find(B, ["name"]), "b2", "样子是新的");
    eq(J(counts(d)), J([u0, r0]), "能撤能重做的条数不变");
    d.undo();
    eq((d.reader.find(B, []) as AssetDoc | undefined), undefined, "撤一下 = 改过的那一条整条撤掉");
    eq(d.reader.find(A, ["name"]), "a", "下面那一条不动");
  });
  it("打开 → 取消：和打开之前一样，能撤能重做的条数不变；重做照样到不了（没有可以重做的）", () => {
    const d = started(), start = look(d), [u0, r0] = counts(d);
    eq(d.reopenGesture(), true);
    d.appendCommand("asset.setPropertyValues", set(A, "name", "zz").args);
    d.cancelGesture();
    eq(d.gestureOpen, false); eq(look(d), start, "原来那一条回来");
    eq(J(counts(d)), J([u0, r0]), "条数不变"); eq(d.canRedo(), false);
  });
  it("打开之后照平常用：回到记号（每条命令后面一个记号）、再落定", () => {
    const d = started();
    eq(d.reopenGesture(), true);
    eq(d.insertMark(), 2, "两条命令 = 记号到 2");
    d.rollbackToMark(1);
    eq(d.reader.find(B, ["name"]), "b", "回到第一条之后的样子");
    eq(d.commitGesture(), "committed");
    eq(d.reader.find(B, ["name"]), "b");
    d.undo(); eq((d.reader.find(B, []) as AssetDoc | undefined), undefined); d.redo(); eq(d.reader.find(B, ["name"]), "b", "落定的是短了的那一条");
  });
  it("打不开 = false、什么都没动：没有历史；有手势开着；被门拒了；撤到底之后", () => {
    const d0 = make();
    eq(d0.reopenGesture(), false, "没有历史"); eq(d0.gestureOpen, false);
    const d = started(), start = look(d);
    d.beginGesture("open");
    eq(d.reopenGesture(), false, "有手势开着"); eq(d.gestureOpen, true, "开着的那个照旧开着");
    d.cancelGesture();
    d.setWriteLock((what) => `locked (${what})`);
    eq(d.reopenGesture(), false, "被门拒了"); eq(d.gestureOpen, false); eq(look(d), start, "样子没变"); eq(d.canUndo(), true, "历史还在");
    d.setWriteLock(null);
    d.undo(); d.undo();
    eq(d.reopenGesture(), false, "撤到底 = 没有可以打开的"); eq(d.canRedo(), true, "能重做的还在");
    d.redo(); d.redo(); eq(look(d), start);
  });
  it("打开了一条没改就落定 = 原来那一条回来（连戳一起），交 nothing；之后再打开照样行", () => {
    const d = started(), start = look(d);
    for (let k = 0; k < 3; k++) { eq(d.reopenGesture(), true, `第 ${k + 1} 次`); eq(d.commitGesture(), "nothing", "没改 = 没有新的一条"); }
    eq(look(d), start, "原来那一条回来，戳也是原来的");
    eq(J(counts(d)), J([2, 0]));
    eq(d.reopenGesture(), true); d.modifyPreviousCommand("asset.setPropertyValues", set(B, "name", "b9").args);
    eq(d.commitGesture(), "committed", "改了 = 落定新的一条"); eq(d.reader.find(B, ["name"]), "b9");
  });
});

describe("第五十九刀：文档那一层接在最上面那一条后面（joinTopHistoryStep，转手 lib/undo，名字暂定）", () => {
  const pack = (guid: string): Call => ({ name: "asset.packRows", args: { guid } });
  /** 一样东西 A，表 pt 十行、删掉六行（两条历史：造、删）。 */
  function holes(): Document {
    const d = make();
    d.runGesture([add(A, "a"), { name: "asset.addAttribute", args: { guid: A, domain: "pt", spec: { name: "x", type: "f64" } } }, { name: "asset.addElements", args: { guid: A, domain: "pt", count: 10, values: { x: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] } } }]);
    d.runGesture([{ name: "asset.deleteElements", args: { guid: A, domain: "pt", rows: [0, 2, 3, 5, 6, 8] } }]);
    return d;
  }
  const nums = (d: Document) => { const t = d.reader.table(A, "pt")!; return J([t.end, t.count, t.dead, Array.from({ length: t.end }, (_, r) => t.alive(r) ? t.column("x")[r] : null)]); };
  it("接上：最上面那一条的号不变，撤一次连填洞一起退，重做一次连填洞一起回来", () => {
    const d = holes(), top = d.topHistoryStep(), before = nums(d), [u] = counts(d);
    const r = d.runGesture([pack(A)], { joinTopHistoryStep: true });
    assert(Array.isArray(r), "没被拒：交回命令的结果");
    eq(d.topHistoryStep(), top, "号不变"); eq(nums(d), J([4, 4, 0, [1, 4, 7, 9]]), "排紧了");
    eq(J(counts(d)), J([u, 0]), "历史条数不变");
    const packed = nums(d);
    d.undo(); eq(nums(d), J([10, 10, 0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]), "撤一次 = 删和填洞一起退"); assert(before !== nums(d), "");
    d.redo(); eq(nums(d), packed, "重做一次 = 删和填洞一起回来");
  });
  it("历史空着 / 站在历史中间 = 交回 { refused }，一条命令都没跑、没留着开着的手势", () => {
    const e = make();
    eq(J(e.runGesture([add(A, "a")], { joinTopHistoryStep: true })), J({ refused: "historyEmpty" }), "空着");
    eq(e.reader.has(A), false, "没跑"); eq(e.gestureOpen, false, "没开着");
    const d = holes(); d.undo(); const at = nums(d), top = d.topHistoryStep();
    eq(J(d.runGesture([pack(A)], { joinTopHistoryStep: true })), J({ refused: "notAtHistoryTop" }), "站在中间");
    eq(nums(d), at, "没跑"); eq(d.topHistoryStep(), top, "号不变"); eq(d.gestureOpen, false, "没开着"); eq(d.canRedo(), true, "重做那一条还在");
    eq(J(d.beginGesture("x", { joinTopHistoryStep: true })), J({ refused: "notAtHistoryTop" }), "开手势那个口一样"); eq(d.gestureOpen, false, "没开着");
  });
  it("接上的那一笔改了内容 = 落定时抛、退回去，最上面那一条原样", () => {
    const d = holes(), top = d.topHistoryStep(), at = look(d), [u] = counts(d);
    let threw = false;
    try { d.runGesture([set(A, "name", "z")], { joinTopHistoryStep: true }); } catch { threw = true; }
    assert(threw, "抛了"); eq(d.gestureOpen, false, "没开着");
    eq(look(d), at, "名字、表都没动");
    eq(d.topHistoryStep(), top, "号不变"); eq(J(counts(d)), J([u, 0]), "历史条数不变");
  });
  it("选项只收 boolean；不给 / false = 照旧开一条新历史", () => {
    const d = holes(), [u] = counts(d);
    let threw = false; try { d.runGesture([pack(A)], { joinTopHistoryStep: 1 as unknown as true }); } catch { threw = true; } assert(threw, "1 不收");
    d.runGesture([pack(A)], { joinTopHistoryStep: false }); eq(counts(d)[0], u + 1, "false = 新的一条");
  });
});
