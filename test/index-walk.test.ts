// test/index-walk.test.ts —— 大刀第二十四刀第 3 节：行号进公共随机走（施工单「第二十四刀」第 3 节第一、二条 + 「补」的随机那一句）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十四刀第 4 段）。只经 document 的口（+ 两个测试工具箱）。
// 每一下底座照旧查（照片 / 没手势开着时 checkRules() 是空的 / 撤到头重做到底）；这里再查三样：拒了之后表的样子和之前一样、
// 笨办法（不经规矩）从头数每个行号格都指着活着的行、行号命令真的落定过也真的被规矩 index 拒过。
import { handOf } from "./step-hand.ts";
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document, type Registration } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import { FREEFORM } from "../src/freeform/index.ts";   // 命令归它的注册单（显示、吸附读的派生数据不经它：上岸表第 96 件）
import { walkDocument } from "./document-walk-kit.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import { columnSums, indexActions, indexCall, tablesLook } from "./column-sums-kit.ts";
import { gid } from "./asset-workpiece-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, FREEFORM.registration] });
}

describe("第二十四刀第 3 节：行号进公共随机走", () => {
  it("12 组 × 150 下：底座全绿；拒了之后样子不变；笨办法查不出死号；行号命令落定过、也被 index 拒过", () => {
    const { actions, stats } = indexActions();
    const r = walkDocument({ make: (x) => maker([...x, columnSums()]), seeds: walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 3), steps: 150, actions, calls: indexCall });
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 3).length * 150, "每组 150 下都走完");
    eq(J(stats.changedAfterRefusal.slice(0, 3)), "[]", "拒了之后样子和之前一样");
    eq(J(stats.deadCells.slice(0, 3)), "[]", "笨办法从头数：每个行号格都指着活着的行");
    covered((r.done.testIdx ?? 0) > 270, `行号动作做得够（上岸表第 99 件之后随机的先后变了，约 299）：${J(r.done)}`);
    covered(stats.committedWithIndex > 30, `带行号命令的手势落定过：${J(stats)}`);
    covered(stats.refusedByIndex > 15, `被规矩 index 拒过（第三十刀换成 document.asset.add_attribute 后，乱写的一部分在命令那一层就被拒，约 29 次）：${J(stats)}`);
  });
  it("上岸表第 95 件：改拓扑不用先进什么态（「不在编辑态不能改拓扑」的闸退役了）；行号反查被问到就建、说放就放、放了再改照样对", () => {
    const d = maker([columnSums()]), G = gid(1);
    d.runGesture([
      { name: "document.asset.add", args: { asset: G, type: "definitions", properties: { name: { value: "x" }, geometry_type: { value: "empty" } } } },
      { name: "test_cols.add_table", args: { guid: G, kind: "pt", rows: 4 } },
      { name: "test_cols.add_table", args: { guid: G, kind: "ed", rows: 2 } },
      { name: "test_cols.add_index", args: { guid: G, kind: "ed", column: "x", of: "pt", values: [1, 2] } },
    ]);
    const before = tablesLook(d);
    d.runGesture([{ name: "test_cols.delete_then_add", args: { guid: G, kind: "pt", row: 0, point: ["ed", "x", 0, false] } }]);   // 后来的一步里删行加行、改行号：直接过
    assert(tablesLook(d) !== before, "后来的一步里改得动拓扑");
    eq(d.checkRules().length, 0);
    eq(J(d.thingsWithRowReferrers()), J([G]), "落定时填洞问过「谁指着搬走的那一行」：这样东西的行号反查建着");
    d.releaseRowReferrers(G);
    eq(J(d.thingsWithRowReferrers()), "[]", "说放就放");
    d.releaseRowReferrers(G);   // 没建着 = 什么都不做
    const mid = tablesLook(d);
    d.runGesture([{ name: "test_cols.delete_then_add", args: { guid: G, kind: "pt", row: 1, point: ["ed", "x", 0, false] } }]);   // 放了之后再删行：填洞重新问，照样把指着它的格改对
    assert(tablesLook(d) !== mid, "放了之后照样改得动");
    eq(J(Array.from(d.reader.table(G, "ed")!.column("x"))), "[1,2]", "新行搬进 1 那个洞，指着它的格跟着改成 1");
    eq(d.checkRules().length, 0, "放了之后填洞照样把行号改对");
    assert(d.undo(), "撤得掉"); eq(tablesLook(d), mid, "撤销回到上一步");
    let e: unknown = null;
    handOf(d).beginGesture("open");
    try { d.releaseRowReferrers(G); } catch (x) { e = x; }
    handOf(d).cancelGesture();
    assert(/a step is open/.test(String(e)), `有手势开着时不许放：${String(e)}`);
  });
  it("上岸表第 99 件（原来的「内置列删不掉」）：mesh 的真相列删掉、整张表拿掉 = 落定时被几何类型的规矩拒，什么都没变；自己加的列照删", () => {
    const d = maker([columnSums()]), G = gid(1);
    d.runGesture([...emptyMeshCalls(G, { name: { value: "x" } }), { name: "test_cols.add_column", args: { guid: G, kind: "point", column: "mine" } }]);
    const rm = (column: string) => { let e: unknown = null; try { d.runGesture([{ name: "test_cols.remove_column", args: { guid: G, kind: "point", column } }]); } catch (x) { e = x; } return String(e); };
    const before = tablesLook(d);
    assert(/geometry-type .*mesh: no point\.position/.test(rm("position")), rm("position"));
    eq(tablesLook(d), before, "拒了什么都没变");
    let e: unknown = null;
    try { d.runGesture([{ name: "test_cols.remove_table", args: { guid: G, kind: "face" } }]); } catch (x) { e = x; }
    assert(/geometry-type .*mesh: no face\.corner/.test(String(e)), String(e));
    eq(tablesLook(d), before, "整张表也拿不掉");
    eq(rm("mine"), "null", "自己加的列删得掉");
  });
  it("同一步删第 r 行再加一行（文档的口）：新行不是 r；还指着 r 的落定时被拒、什么都没变；指着新行的过", () => {
    const d = maker([columnSums()]), G = gid(1), live = () => { const t = d.reader.table(G, "pt")!, o: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) o.push(r); return o; };
    d.runGesture([
      { name: "document.asset.add", args: { asset: G, type: "definitions", properties: { name: { value: "x" }, geometry_type: { value: "empty" } } } },
      { name: "test_cols.add_table", args: { guid: G, kind: "pt", rows: 4 } },
      { name: "test_cols.add_table", args: { guid: G, kind: "ed", rows: 2 } },
      { name: "test_cols.add_index", args: { guid: G, kind: "ed", column: "x", of: "pt", values: [1, 2] } },
    ]);
    const before = tablesLook(d);
    let e: unknown = null;
    try { d.runGesture([{ name: "test_cols.delete_then_add", args: { guid: G, kind: "pt", row: 1, point: ["ed", "x", 0, true] } }]); } catch (x) { e = x; }
    const ps = (e as { problems?: readonly { rule: string; detail: string }[] } | null)?.problems;
    eq(J(ps?.map((p) => [p.rule, p.detail])), J([["index", "ed.x row 0: 1 is not a live row of pt"]]), "还指着死掉的 1 = 拒");
    eq(tablesLook(d), before, "拒了什么都没变");
    d.runGesture([{ name: "test_cols.delete_then_add", args: { guid: G, kind: "pt", row: 1, point: ["ed", "x", 0, false] } }]);
    // 落定时填洞（2026-11-28）：新行在这一步里是 4，落定时搬进 1 那个洞，指着它的格跟着改成 1
    eq(J(live()), "[0,1,2,3]", "落定之后没有死行");
    eq(J(Array.from(d.reader.table(G, "ed")!.column("x"))), "[1,2]", "指着新行的格跟着搬家改了号");
    eq(d.checkRules().length, 0);
  });
  // 2026-11-28 Claude Fable 5.2（user：一步里先删行再拷贝是允许的，「写这个测试」）：拷贝是写操作用的一个函数，跟着叫它的那一步进撤销；
  //   这一步里删出来的洞还没填就拷贝 = 新的那一份带着同样的洞，落定时两边照同一条规矩填，结果一模一样。
  it("同一步里先删行再拷贝：落定之后两份逐格一样、都没有死行、指着被搬行的格两边都改了号；撤销 = 新的那份没了、原来那份回到删之前；重做 = 回到落定后", () => {
    let n = 0;
    const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, columnSums(), FREEFORM.registration], devChecks: true });
    const G = gid(1), H = gid(2);
    const look = (g: string) => J(["pt", "ed"].map((k) => { const t = d.reader.table(g, k); return t ? [t.end, t.count, ...t.columns().map((c) => [c.name, Array.from(t.column(c.name))])] : null; }));
    d.runGesture([
      { name: "document.asset.add", args: { asset: G, type: "definitions", properties: { name: { value: "x" }, geometry_type: { value: "empty" } } } },
      { name: "test_cols.add_table", args: { guid: G, kind: "pt", rows: 5 } },
      { name: "test_cols.add_table", args: { guid: G, kind: "ed", rows: 3 } },
      { name: "test_cols.add_column", args: { guid: G, kind: "pt", column: "tag" } },
      { name: "document.asset.set_attribute_values", args: { asset: G, domain: "pt", attribute: "tag", indices: [0, 1, 2, 3, 4], values: [10, 11, 12, 13, 14] } },
      { name: "test_cols.add_index", args: { guid: G, kind: "ed", column: "x", of: "pt", values: [0, 4, 3] } },
    ]);
    const before = look(G);
    // 删 1 号、2 号（没人指着），同一步里拷贝：这时源表里 1、2 是洞
    d.runGesture([
      { name: "document.asset.delete_elements", args: { asset: G, domain: "pt", indices: [1, 2] } },
      { name: "document.asset.copy", args: { from: G, new_asset: H } },
    ]);
    const after = look(G);
    eq(look(H), after, "新的那一份和原来那一份逐格一样");
    for (const g of [G, H]) {
      const pt = d.reader.table(g, "pt")!, ed = d.reader.table(g, "ed")!;
      eq(J([pt.end, pt.count]), "[3,3]", "没有死行");
      eq(J(Array.from(pt.column("tag"))), "[10,14,13]", "洞从小到大、末尾的活行从大到小填：4 号搬到 1，3 号搬到 2");
      eq(J(Array.from(ed.column("x"))), "[0,1,2]", "指着被搬行的格跟着改了号");
    }
    eq(d.checkRules().length, 0);
    assert(d.undo(), "撤得掉");
    assert(![...d.reader.guids()].includes(H), "撤销：新的那一份没了");
    eq(look(G), before, "撤销：原来那一份逐格回到删之前");
    assert(d.redo(), "重做得了");
    eq(look(G), after, "重做：原来那一份回到落定后");
    eq(look(H), after, "重做：新的那一份也是");
  });
});
