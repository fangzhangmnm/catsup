// test/document-walk.test.ts —— 大刀第二十二刀测试第 3、4、5 条：公共的对拍底座（test/document-walk-kit.ts）和开发检查。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第二十二刀」第 3、5 节和「补」第 5 件。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 3 段）。只经 document 的口；测试自己登记一张表（照账补），故意写错一处看抓不抓得到。
import { handOf } from "./step-hand.ts";
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Json } from "../src/document-model/undo/index.ts";
import { TestTable } from "./derived-kit.ts";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type Registration, type DerivedSource } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import { FREEFORM } from "../src/freeform/index.ts";   // 命令归它的注册单（显示、吸附读的派生数据不经它：上岸表第 96 件）
import { walkDocument, ADJUST_SEEN, PART_ENGINE_ACTION, ORPHANS_ACTION, ORPHANS_SEEN, ORPHANS_WRONG, SET_PARENT_ACTION, SET_PARENT_SEEN, SET_PLACEMENT_ACTION, SET_PLACEMENT_SEEN, REPLACE_PARENT_ACTION, REPLACE_PARENT_SEEN, REPLACE_PARENT_WRONG, WRAP_ROOT_ACTION, WRAP_ROOT_SEEN, WRAP_ROOT_WRONG, PART_ENGINE_SEEN, SELECTION_ACTION, SELECTION_SEEN, OPEN_COMMAND_ACTION, OPEN_COMMAND_SEEN, OPEN_COMMAND_WRONG } from "./document-walk-kit.ts";

const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 测试的表：文件里有哪些东西。照账补；buggy = 删东西时不减（施工单第 5 节第 3 条举的例子）。 */
function assetSet(name: string, buggy: boolean): Registration {
  return {
    name: `test-${name}`,
    derived: (src: DerivedSource) => {
      const have = new Set<string>();
      new TestTable<ReadonlyMap<string, unknown>>(name, src.derived, {
        subscribe: () => src.subscribeChanges({ json: true }),
        apply: (t) => { for (const g of t.keys()) { if (src.reader.has(g)) have.add(g); else if (!buggy) have.delete(g); } },
        rebuild: () => { have.clear(); for (const g of src.reader.guids()) have.add(g); },
        photo: (): Json => [...have].sort(byStr),
        scratch: (): Json => [...src.reader.guids()].sort(byStr),
      });
      return {};
    },
  };
}
function maker(extra: readonly Registration[], devChecks = false): Document {
  let n = 0;
  return createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED, devChecks });
}
function threw(f: () => unknown): Error | null { try { f(); return null; } catch (e) { return e as Error; } }
/** 错和它里面的原因、听的人抛的，串成一句（开发检查的错是听的人的错，包在 ListenerError 里）。 */
function said(e: unknown): string {
  const out: string[] = [];
  const walk = (x: unknown, depth: number) => {
    if (depth > 4 || x == null) return;
    out.push(String((x as Error).message ?? x));
    walk((x as { cause?: unknown }).cause, depth + 1);
    for (const y of ((x as { errors?: unknown[] }).errors ?? [])) walk(y, depth + 1);
  };
  walk(e, 0);
  return out.join(" | ");
}

describe("第二十二刀测试第 3 条：对拍抓得到错，红的时候点得出表的名字", () => {
  it("测试登记的表删东西时不减 = 底座红，错里有 TestAssetSet；同一张表写对了 = 底座绿", () => {
    const e = threw(() => walkDocument({ make: (x) => maker([...x, assetSet("TestAssetSet", true)]), seeds: [1, 2, 3], steps: 150 }));
    assert(e !== null && /table TestAssetSet: its snapshot differs from a recount from scratch/.test(e.message), `写错的表：${e?.message}`);
    assert(e !== null && /^walk seed \d+ step \d+ \(/.test(e.message), `错里写着种子和第几下：${e?.message}`);
    const r = walkDocument({ make: (x) => maker([...x, assetSet("TestAssetSet", false)]), seeds: [1, 2, 3], steps: 150 });
    eq(r.steps, 450, "写对的表：三组 × 150 下都走完");
  });
});

describe("第二十二刀测试第 4 条：底座在自带的文档上，10 组 × 150 下全绿", () => {
  it("每一下照片都一样、规矩查出来是空的、撤到头重做到底都对；乱写的命令真的抛过", () => {
    const r = walkDocument({ make: (x) => maker(x), seeds: walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3), steps: 150 });
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3).length * 150, "每组 150 下都走完");
    // 第五十二刀：根那样东西被删、又回来（撤销 / 重做）真走到过——每一下的对账里根那一行的 id 一直不变
    covered((r.done.instanceRootGone ?? 0) > 0 && (r.done.instanceRootBack ?? 0) > 0, `根没了又回来走到过：${J(r.done)}`);
    covered(r.threw > 50, `乱写的有抛的：${r.threw}`);
    for (const k of ["beginGesture", "appendCommand", "insertMark", "rollbackToMark", "publishFrame", "commitGesture", "cancelGesture", "runGesture", "undo", "redo", "saveAndConfirm"])
      covered((r.done[k] ?? 0) > 0, `做过 ${k}：${J(r.done)}`);
    // 第五十刀：换参数重做上一步三条路都走过（跑出来没变 / 中间抛了 / 顶替）
    for (const k of ["nothing", "threw", "replaced", "redoEndBusy"] as const) covered(ADJUST_SEEN[k] > 0, `adjustLastGesture 走过 ${k}：${J(ADJUST_SEEN)}`);
  });
});

describe("开着的命令（元婴返工工单第 3 刀，2026-12-18）经文档的票进公共随机走", () => {
  it("8 组 × 150 下全绿；做成过、被拒过；绑定的反查一直和读的面一样", () => {
    const seeds = walkSeeds([91, 92, 93, 94, 95, 96, 97, 98], 2);
    const r = walkDocument({ make: (x) => maker(x, true), seeds, steps: 150, actions: [...Array.from({ length: 8 }, () => OPEN_COMMAND_ACTION), ...Array.from({ length: 2 }, () => PART_ENGINE_ACTION)] });
    eq(r.steps, seeds.length * 150, "每组 150 下都走完");
    eq(J(OPEN_COMMAND_WRONG), "[]", "绑定的反查和读的面对得上");
    assert((OPEN_COMMAND_SEEN.done ?? 0) > 0, `开着的命令做成过：${J(OPEN_COMMAND_SEEN)}`);
    covered(Object.keys(OPEN_COMMAND_SEEN).some((k) => k.startsWith("refused:")), `开着的命令被拒过：${J(OPEN_COMMAND_SEEN)}`);
    console.log(`    开着的命令走到的：${J(OPEN_COMMAND_SEEN)}`);
  });
});

describe("换主人、世界里不动（part.set_parent，2026-12-06）经 APIRegistry 进公共随机走", () => {
  it("8 组 × 150 下全绿；真做成过，也说过「做不了」", () => {
    const r = walkDocument({ make: (x) => maker(x), seeds: walkSeeds([61, 62, 63, 64, 65, 66, 67, 68], 2), steps: 150, actions: [...Array.from({ length: 6 }, () => PART_ENGINE_ACTION), ...Array.from({ length: 6 }, () => SET_PARENT_ACTION)] });
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8], 2).length * 150, "每组 150 下都走完");
    covered((SET_PARENT_SEEN.done ?? 0) > 0, `part.set_parent 做成过：${J(SET_PARENT_SEEN)}`);
    for (const code of ["wouldLoop", "cannotKeepPlace"]) covered((SET_PARENT_SEEN[code] ?? 0) > 0, `part.set_parent 说过 ${code}：${J(SET_PARENT_SEEN)}`);
    console.log(`    part.set_parent 走到的：${J(SET_PARENT_SEEN)}`);
  });
});

describe("顶替父物体（selection.replace_parent，2026-12-17）经 APIRegistry 进公共随机走", () => {
  it("8 组 × 150 下全绿；根这一层、里面的层都真做成过；做成了的相对位置不变、里面的层世界里也不动", () => {
    const r = walkDocument({ make: (x) => maker(x), seeds: walkSeeds([81, 82, 83, 84, 85, 86, 87, 88], 2), steps: 150, actions: [...Array.from({ length: 6 }, () => PART_ENGINE_ACTION), ...Array.from({ length: 6 }, () => REPLACE_PARENT_ACTION)] });
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8], 2).length * 150, "每组 150 下都走完");
    eq(J(REPLACE_PARENT_WRONG), "[]", "做成了的位置都对");
    const did = (k: string): boolean => (REPLACE_PARENT_SEEN[k] ?? 0) + (REPLACE_PARENT_SEEN[`${k}:sharedDefinitionsChanged`] ?? 0) > 0;
    for (const k of ["root", "inner"]) covered(did(k), `selection.replace_parent 在 ${k} 做成过：${J(REPLACE_PARENT_SEEN)}`);
    covered(Object.keys(REPLACE_PARENT_SEEN).some((k) => /cannotKeepPlace|wouldLoop/.test(k)), `说过「做不了」：${J(REPLACE_PARENT_SEEN)}`);
    console.log(`    selection.replace_parent 走到的：${J(REPLACE_PARENT_SEEN)}`);
  });
});

describe("给根包一层（selection.create_parent 对根，2026-12-17）经 APIRegistry 进公共随机走", () => {
  it("8 组 × 150 下全绿；包过、顶替回去过；旧的根世界里不动、选着的路跟着走", () => {
    const r = walkDocument({ make: (x) => maker(x), seeds: walkSeeds([91, 92, 93, 94, 95, 96, 97, 98], 2), steps: 150, actions: [...Array.from({ length: 6 }, () => PART_ENGINE_ACTION), ...Array.from({ length: 3 }, () => WRAP_ROOT_ACTION), ...Array.from({ length: 3 }, () => SELECTION_ACTION)] });
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8], 2).length * 150, "每组 150 下都走完");
    eq(J(WRAP_ROOT_WRONG), "[]", "做成了的都对");
    for (const k of ["wrap", "wrap:badArgs", "wrap:guidAlreadyUsed", "back"]) covered((WRAP_ROOT_SEEN[k] ?? 0) > 0, `${k} 走到过：${J(WRAP_ROOT_SEEN)}`);
    console.log(`    给根包一层走到的：${J(WRAP_ROOT_SEEN)}`);
  });
});

describe("清理没人用的（asset.delete_orphans，2026-12-17）经 APIRegistry 进公共随机走", () => {
  it("8 组 × 150 下全绿；清过、混进在用的被拒过；在用的一样都没变", () => {
    const r = walkDocument({ make: (x) => maker(x), seeds: walkSeeds([101, 102, 103, 104, 105, 106, 107, 108], 2), steps: 150, actions: [...Array.from({ length: 6 }, () => PART_ENGINE_ACTION), ...Array.from({ length: 4 }, () => ORPHANS_ACTION)] });
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8], 2).length * 150, "每组 150 下都走完");
    eq(J(ORPHANS_WRONG), "[]", "做成了的都对");
    for (const k of ["done", "notOrphan"]) covered((ORPHANS_SEEN[k] ?? 0) > 0, `${k} 走到过：${J(ORPHANS_SEEN)}`);
    console.log(`    asset.delete_orphans 走到的：${J(ORPHANS_SEEN)}`);
  });
});

describe("把摆放写成给的数（part.set_transform，2026-12-07）经 APIRegistry 进公共随机走", () => {
  it("8 组 × 150 下全绿；真做成过，也说过「做不了」", () => {
    const r = walkDocument({ make: (x) => maker(x), seeds: walkSeeds([71, 72, 73, 74, 75, 76, 77, 78], 2), steps: 150, actions: [...Array.from({ length: 6 }, () => PART_ENGINE_ACTION), ...Array.from({ length: 6 }, () => SET_PLACEMENT_ACTION)] });
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8], 2).length * 150, "每组 150 下都走完");
    covered((SET_PLACEMENT_SEEN.done ?? 0) > 0, `part.set_transform 做成过：${J(SET_PLACEMENT_SEEN)}`);
    for (const code of ["badArgs", "partNotInOwner"]) covered((SET_PLACEMENT_SEEN[code] ?? 0) > 0, `part.set_transform 说过 ${code}：${J(SET_PLACEMENT_SEEN)}`);
    console.log(`    part.set_transform 走到的：${J(SET_PLACEMENT_SEEN)}`);
  });
});

describe("部件引擎工单第 3 刀：部件引擎的四条命令经 APIRegistry 进公共随机走", () => {
  it("8 组 × 200 下全绿；每条都真做成过，也都被拒过", () => {
    const r = walkDocument({ make: (x) => maker(x), seeds: walkSeeds([21, 22, 23, 24, 25, 26, 27, 28], 2), steps: 200, actions: Array.from({ length: 12 }, () => PART_ENGINE_ACTION) });   // 12 份（原来 6 份；合并进这一个加进来之后，份额小了抽不全每条的成和拒，2026-12-06）
    eq(r.steps, walkSeeds([21, 22, 23, 24, 25, 26, 27, 28], 2).length * 200, "每组 200 下都走完");
    for (const n of ["part.transform", "part.duplicate", "part.create_parent", "part.make_unique", "part.add_child", "part.set_origin", "part.explode", "part.join", "part.reset_origin", "part.apply_scale"]) {   // 后两条：2026-12-06   // part.join：合并进这一个（2026-12-06）；part.explode：第 10 刀   // part.add_child：第 7 刀；part.set_origin：第 8 刀（2026-12-06）
      covered((PART_ENGINE_SEEN[n] ?? 0) > 0, `${n} 做成过：${J(PART_ENGINE_SEEN)}`);
      covered(Object.keys(PART_ENGINE_SEEN).some((k) => k.startsWith(`${n}:`)), `${n} 说过「做不了」：${J(PART_ENGINE_SEEN)}`);
    }
    // 第 9 刀（2026-12-06）：带 dest 的也真做成过、也被拒过（折不成、会摆出圈）
    covered((PART_ENGINE_SEEN["part.duplicate+dest"] ?? 0) > 0, `part.duplicate 带 dest 做成过：${J(PART_ENGINE_SEEN)}`);
    covered(Object.keys(PART_ENGINE_SEEN).some((k) => k.startsWith("part.duplicate+dest:")), `part.duplicate 带 dest 说过「做不了」：${J(PART_ENGINE_SEEN)}`);
    console.log(`    part.* 走到的：${J(PART_ENGINE_SEEN)}`);
  });
});

describe("部件引擎工单第 5 刀：selection-broadcasting 的四条指令经 APIRegistry 进公共随机走", () => {
  it("8 组 × 150 下全绿；四条都真做成过，也都说过「做不了」", () => {
    const A = SELECTION_ACTION;
    const r = walkDocument({ make: (x) => maker(x), seeds: walkSeeds([31, 32, 33, 34, 35, 36, 37, 38], 2), steps: 150, actions: [A, A, A, A, A, A, A, A, A, A, A, A] });   // 第 10 刀：六条了，A 从 8 份加到 12 份
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8], 2).length * 150, "每组 150 下都走完");
    for (const n of ["selection.transform", "selection.duplicate", "selection.delete", "selection.hide", "selection.create_parent", "selection.explode"]) {   // 后两条：第 10 刀
      covered((SELECTION_SEEN[n] ?? 0) > 0, `${n} 做成过：${J(SELECTION_SEEN)}`);
      covered(Object.keys(SELECTION_SEEN).some((k) => k.startsWith(`${n}:`)), `${n} 说过话：${J(SELECTION_SEEN)}`);
    }
    covered((SELECTION_SEEN["selection.duplicate+dest"] ?? 0) + (SELECTION_SEEN["selection.duplicate+dest:childNotNeeded"] ?? 0) > 0, `selection.duplicate 带 dest 做成过（第 9 刀；做成了又说了一句「给的子物体的 GUID 没用上」的也算）：${J(SELECTION_SEEN)}`);
    console.log(`    selection.* 走到的：${J(SELECTION_SEEN)}`);
  });
});

describe("第二十二刀第 3 节：checkRules() 和 tables.photos() 两个新口", () => {
  it("手势里摆出圈 = 那一条命令被 no-place-loop 拒、手势照旧开着、checkRules() 是空的（上岸表第 112 件：规矩挂在每条指令之后）；取消之后是空的；photos 照名单的先后、每张两份", () => {
    const d = maker([]);
    const A = gid(1), B = gid(2);
    d.runGesture([{ name: "document.asset.add", args: { asset: A, type: "definitions", properties: {} } }, { name: "document.asset.add", args: { asset: B, type: "definitions", properties: {} } }, { name: "document.part.add", args: { owner: A, entry: { guid: `00000000-0000-4000-9000-000000000001`, asset: B } } }]);
    eq(J(d.checkRules()), "[]", "落定的样子合规矩");
    handOf(d).beginGesture("loop");
    let why = "";
    try { handOf(d).appendCommand("document.part.add", { owner: B, entry: { guid: `00000000-0000-4000-9000-000000000002`, asset: A } }); } catch (e) { why = String((e as Error).message); }
    assert(/no-place-loop/.test(why), `摆出圈的那一条被拒：${why}`);
    eq(d.gestureOpen, true, "手势照旧开着");
    eq(handOf(d).insertMark(), 0, "那一条没加上");
    eq(J(d.checkRules()), "[]", "手势里的样子合规矩");
    handOf(d).cancelGesture();
    eq(J(d.checkRules()), "[]", "取消之后");
    const ph = d.derived.photos();
    eq(J(ph.map((p) => [p.name, p.error])), J([["DependencyGraph", null], ["Instances", null], ["PartGraph", null], ["UnsavedAssets", null]]), "（上岸表第 96 件：三角形的缓存、吸附对象不再由自由建模的注册单在建文档时开，第一次有人问才开，这里没人问过）每一行（上岸表第 95 件：编辑态的列那一行没有了；第 93 件：承重、什么时候扔两栏拿掉；行号反查由 document 另外拿着，照片里照旧有；之前：2026-11-28：多了三角形的缓存那一行 DerivedTriMesh:mesh〔上岸表第 10 件〕；多了容器的行号反查那一行 RowReferrers，和每行的 discard）；之前：名单上七张（第 62 刀：多了derivedEditTime 列那一行，承重）；原来六张（大刀第四十七刀：自由建模的注册单在建文档那一下登 MeshRead〔第六十一刀丙换的名字〕/ SnapTarget）");
    for (const p of ph) eq(J(p.snapshot), J(p.scratch), `${p.name} 两张一样`);
  });
});

describe("第二十二刀测试第 5 条：devChecks 开着，写错的表在发布的那一下就被报出来；关着不报", () => {
  const X = gid(0x10);
  const add = { name: "document.asset.add", args: { asset: X, type: "definitions", properties: { name: { value: "x" } } } };
  const del = { name: "document.asset.delete", args: { assets: [X] } };
  it("开着：删的那一下落定就抛，错里有表的名字，落定本身做完了；撤销那一下也抛", () => {
    const d = maker([assetSet("TestAssetSet", true)], true);
    eq(threw(() => d.runGesture([add])), null, "加的时候两张照片一样");
    const e = threw(() => d.runGesture([del]));
    assert(e !== null && /devChecks after commit: TestAssetSet: its snapshot differs from a recount from scratch/.test(said(e)), `删的那一下：${said(e)}`);
    eq(d.reader.has(X), false, "落定本身做完了（听的人抛不回头）");
    const d2 = maker([assetSet("TestAssetSet", true)], true);
    d2.runGesture([add]);
    const e2 = threw(() => d2.undo());
    assert(e2 !== null && /devChecks after undo: TestAssetSet/.test(said(e2)), `撤销那一下：${said(e2)}`);
  });
  it("关着：同样的几下都不抛；开着但表写对了：也不抛", () => {
    const off = maker([assetSet("TestAssetSet", true)], false);
    eq(threw(() => { off.runGesture([add]); off.runGesture([del]); off.undo(); off.redo(); }), null, "关着不报");
    const ok = maker([assetSet("TestAssetSet", false)], true);
    eq(threw(() => { ok.runGesture([add]); ok.runGesture([del]); ok.undo(); ok.redo(); handOf(ok).beginGesture("g"); handOf(ok).appendCommand("document.asset.add", { asset: gid(0x11), type: "definitions", properties: {} }); handOf(ok).publishFrame(); handOf(ok).cancelGesture(); }), null, "写对的表开着也不报");
  });
});
const J = (v: unknown) => JSON.stringify(v);
