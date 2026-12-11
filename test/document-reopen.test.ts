// test/document-reopen.test.ts —— 大刀第二十四刀第 0 节第 4 条：document.reopenGesture（把历史最上面那一条重新打开成手势）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十四刀第 1 段）。只经 document 的口（样子 = 经 doc.reader 倒出来的全部东西）。
// 一、打开 → 改上一条 → 落定：历史还是那么多条，样子是新的；二、打开 → 取消：和打开之前一样，能撤能重做的条数不变；
// 三、打不开的几种 = false、什么都没动（没有历史、有手势开着、被门拒了）；四、打开之后照平常用（回到记号、gestureCommands）。
// 「最上面那一条不是命令的手势」经 document 的口造不出来（document 只开命令的手势），这一种只在 src/document-model/undo 的测试里有。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc } from "../src/document-model/asset-workpiece/index.ts";
import type { Call, Json } from "../src/document-model/undo/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document } from "../src/document-model/document/index.ts";

const J = (v: unknown) => JSON.stringify(v);
const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const A = gid(1), B = gid(2);
function make(): Document {
  let n = 0;
  return createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: STANDARD_REGISTRATIONS });
}
function look(d: Document): string {
  const r = d.reader;
  return J([...r.guids()].sort().map((g) => [g, (r.find(g, []) as AssetDoc | undefined), r.domains(g)]));
}
const add = (guid: string, name: string): Call => ({ name: "document.asset.add", args: { asset: guid, type: "definitions", properties: { name: { value: name } } } });
const set = (guid: string, key: string, value: Json): Call => ({ name: "document.asset.set_property_values", args: { asset: guid, at: [], ids: [key], values: [{ value }] } });   // 只有一个值的 property = { value }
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
    eq(d.reader.find(B, ["name", "value"]), "b1", "重跑完的样子 = 原来那一条做完的样子（戳是落定时才盖的，手势里没有）");
    d.modifyPreviousCommand("document.asset.set_property_values", set(B, "name", "b2").args);
    eq(d.commitGesture(), "committed");
    eq(d.reader.find(B, ["name", "value"]), "b2", "样子是新的");
    eq(J(counts(d)), J([u0, r0]), "能撤能重做的条数不变");
    d.undo();
    eq((d.reader.find(B, []) as AssetDoc | undefined), undefined, "撤一下 = 改过的那一条整条撤掉");
    eq(d.reader.find(A, ["name", "value"]), "a", "下面那一条不动");
  });
  it("打开 → 取消：和打开之前一样，能撤能重做的条数不变；重做照样到不了（没有可以重做的）", () => {
    const d = started(), start = look(d), [u0, r0] = counts(d);
    eq(d.reopenGesture(), true);
    d.appendCommand("document.asset.set_property_values", set(A, "name", "zz").args);
    d.cancelGesture();
    eq(d.gestureOpen, false); eq(look(d), start, "原来那一条回来");
    eq(J(counts(d)), J([u0, r0]), "条数不变"); eq(d.canRedo(), false);
  });
  it("打开之后照平常用：回到记号（每条命令后面一个记号）、再落定", () => {
    const d = started();
    eq(d.reopenGesture(), true);
    eq(d.insertMark(), 2, "两条命令 = 记号到 2");
    d.rollbackToMark(1);
    eq(d.reader.find(B, ["name", "value"]), "b", "回到第一条之后的样子");
    eq(d.commitGesture(), "committed");
    eq(d.reader.find(B, ["name", "value"]), "b");
    d.undo(); eq((d.reader.find(B, []) as AssetDoc | undefined), undefined); d.redo(); eq(d.reader.find(B, ["name", "value"]), "b", "落定的是短了的那一条");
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
    eq(d.reopenGesture(), true); d.modifyPreviousCommand("document.asset.set_property_values", set(B, "name", "b9").args);
    eq(d.commitGesture(), "committed", "改了 = 落定新的一条"); eq(d.reader.find(B, ["name", "value"]), "b9");
  });
});

