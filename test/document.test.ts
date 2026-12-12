// test/document.test.ts —— 大刀第二十一刀测试（src/document-model/document）：装配口、手势的八个口、历史和修改门。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第二十一刀」第 6 节（和「补」那一小节第四件 ③：file 转手的成员）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 2 段：第 1–7 条 + file 转手的成员）。
// edited 2026-11-25 by Claude Opus 5.5（第 3 段：第 8 条打开文件也走 document、第 9 条历史作废）。
// edited 2026-11-26 by Claude Opus 5.5（大刀第三十五刀）：末尾一节「选区和现在在哪一层」——只写不算改过的地方戳不变、锁着照样写、存了再开原样回来。
// edited 2026-11-25 by Claude Opus 5.5（大刀第二十二刀第 1 段）：测试的两张表交上名单的五样；第 9 条的名单多一张 UnsavedAssets。
// 只用 document 的口（样子 = 经 doc.reader 倒出来的全部东西）；文件库只拿来对「对外的成员」。样本全是这里手写的新的。
// 一、规矩不是可选的：自带三张登记单 = 摆出圈、重号落定都被拒；不给部件那张 = 部件的命令不在清单里，同样的写落得下来。
// 二、手势的不变量：随机做八个口（含抛的命令、被拒的落定），每一下之后，样子 = 另开一份、从同一个开头照 gestureCommands 依次跑出来的样子。
// 三、modifyPreviousCommand；四、rollbackToMark；五、拖动的样子；六、runGesture；七、历史和修改门；八、file 只转手。
// 第 8 条：存出去（freeze 全部）→ inspectDocument → open；摆出圈的包 = 不带部件那张登记单写出来再存（包里的字节不手改）。
// 第 9 条：一个测试里写的小 blob，撤销对调它时它叫作废；再登记两张测试的表（一张数自己被重算几次，一张重算就抛），看 onBroken 交来的。
import { defineChecked, type CheckedSpec } from "./checked-command-kit.ts";
import { fileOf, inspectDocument, savedFiles } from "./document-file-kit.ts";
import { TestRow } from "./derived-kit.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc, AssetReader } from "../src/document-model/asset-workpiece/index.ts";
import type { Call, Json } from "../src/document-model/undo/index.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { Checkpoint } from "../src/document-model/checkpoint/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Broken, type Document, type Registration } from "../src/document-model/document/index.ts";
import { TinyBlob } from "./undo-blobs-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const P = (n: number): string => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
const X = gid(0x10), A1 = gid(1), A2 = gid(2), A3 = gid(3);
const item = (p: number, asset: string): Json => ({ guid: P(p), asset: { ref: asset } });

function make(regs: readonly Registration[] = STANDARD_REGISTRATIONS): Document {
  let n = 0;
  return createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: regs });
}
/** 开头：X = 一样普通的东西；1 摆 2（P1）；2 摆 3（P2）；3 空的。一个手势落定。 */
const SETUP: readonly Call[] = [
  { name: "document.asset.add", args: { asset: X, type: "definitions", properties: { name: { value: "x" }, list: { items: [{ id: 1, v: 1 }, { id: 2, v: 2 }] } } } },
  { name: "document.asset.add", args: { asset: A1, type: "definitions", properties: { parts: { items: [item(1, A2)] } } } },
  { name: "document.asset.add", args: { asset: A2, type: "definitions", properties: { parts: { items: [item(2, A3)] } } } },
  { name: "document.asset.add", args: { asset: A3, type: "definitions", properties: { name: { value: "leaf" } } } },
];
function started(regs?: readonly Registration[]): Document { const d = make(regs); d.runGesture(SETUP); return d; }
/** 文档的样子：经读的面倒出全部东西（含戳）。 */
function look(d: Document): string {
  const r = d.reader;
  return J([...r.guids()].sort().map((g) => [g, (r.find(g, []) as AssetDoc | undefined), r.domains(g)]));
}
function threw(f: () => unknown): Error | null { try { f(); return null; } catch (e) { return e as Error; } }
/** 放一个 property 整个的值（property 的值是字典）：parts = { items: 清单 }；别的 = 只有一个值的 { value }。 */
const set = (guid: string, key: string, value: Json): Call => ({ name: "document.asset.set_property_values", args: { asset: guid, at: [], ids: [key], values: [key === "parts" ? { items: value } : { value }] } });
const LOOP = set(A3, "parts", [item(3, A1)]);          // 3 摆 1：1 → 2 → 3 → 1
const DUP = set(A1, "parts", [item(9, A3), item(9, A3)]);

describe("第二十一刀测试第 1 条：规矩不是可选的", () => {
  it("自带三张登记单：底层命令写出摆出圈、写出重号，落定都被拒，什么都没变", () => {
    const d = started(), before = look(d);
    for (const [what, c, rule] of [["摆出圈", LOOP, "no-place-loop"], ["重号", DUP, "part-guid-unique"]] as const) {
      const e = threw(() => d.runGesture([c]));
      assert(e !== null && e.name === "RuleRefusedError", `${what}：落定被拒（${e?.message}）`);
      assert(((e as unknown as { problems: { rule: string }[] }).problems).some((p) => p.rule === rule), `${what}：是 ${rule} 拒的`);
      eq(look(d), before, `${what}：什么都没变`);
      eq(d.gestureOpen, false, `${what}：手势收了`);
    }
  });
  it("不给部件那张登记单：部件的命令不在清单里，同样的写落得下来", () => {
    const regs = STANDARD_REGISTRATIONS.filter((r) => r.name !== "parts");
    const d = started(regs);
    eq(d.commandNames().filter((n) => /(^|\.)part\./.test(n)).length, 0, "没有 part.*");
    assert(make().commandNames().some((n) => /(^|\.)part\./.test(n)), "对照：自带三张时有 part.*");
    for (const c of [LOOP, DUP]) { const before = look(d); d.runGesture([c]); assert(look(d) !== before, `${c.args && J(c.args).slice(0, 40)}… 落下来了`); }
    assert(threw(() => d.parts) !== null && threw(() => d.occurrences(gid(1))) !== null, "没有登记单交 parts：读 parts、instances 抛");
  });
});

/** 命令池：会抛的（没这样东西、已经有了、没这条命令）、会让落定被拒的（摆出圈）、普通的。 */
function pick(rnd: () => number): Call {
  const k = Math.floor(rnd() * 4), v = Math.floor(rnd() * 5);
  switch (Math.floor(rnd() * 13)) {
    case 0: return set(X, "name", `n${v}`);
    case 1: return { name: "document.asset.set_property_values", args: { asset: X, at: ["list", "items"], ids: [1 + (v % 2)], by: "id", sub: ["v"], value: v } };
    case 2: return { name: "document.asset.add", args: { asset: gid(0x40 + k), type: "materials", properties: { v } } };
    case 3: return { name: "document.asset.delete", args: { assets: [gid(0x40 + k)] } };
    case 4: return { name: "document.asset.copy", args: { from: X, new_asset: gid(0x50 + k) } };
    case 5: case 10: case 11: case 12: return LOOP;
    case 6: return set(A3, "parts", []);
    case 7: return set(gid(0x77), "name", "nobody");           // 没这样东西 = 抛
    case 8: return { name: "asset.nope", args: {} };          // 没这条命令 = 抛
    default: return { name: "document.asset.delete_property_values", args: { asset: X, at: [], ids: ["name"] } };   // 第二次就抛
  }
}
function rng(seed: number): () => number { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

describe("第二十一刀测试第 2 条：手势的不变量", () => {
  it("随机做八个口：每一下之后，样子 = 另开一份、从同一个开头照 gestureCommands 依次跑出来的样子", () => {
    let steps = 0, throws = 0, refused = 0, commits = 0, ruled = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const rnd = rng(seed), d = started(), committed: Call[][] = [];
      const replay = (): string => {
        const f = started();
        for (const g of committed) if (g.length) f.runGesture(g);   // 空清单落定 = "nothing"，什么都没改
        const cs = d.gestureCommands;
        if (cs) { f.beginGesture("replay"); for (const c of cs) f.appendCommand(c.name, c.args); }
        return look(f);
      };
      for (let i = 0; i < 150; i++, steps++) {
        const open = d.gestureOpen, n = d.gestureCommands?.length ?? 0, before = look(d), cmds = d.gestureCommands;
        const op = Math.floor(rnd() * 8);
        let e: Error | null = null;
        if (!open && op !== 0) {
          // 没有手势开着：后七个都抛，什么都没动
          const f = [() => d.appendCommand("document.asset.add", {}), () => d.modifyPreviousCommand("document.asset.add", {}), () => d.insertMark(), () => d.rollbackToMark(0), () => d.publishFrame(), () => d.commitGesture(), () => d.cancelGesture()][op - 1];
          assert(threw(f) !== null, `第 ${i} 下：没有手势开着时口 ${op} 抛`);
          eq(look(d), before, "什么都没动");
          continue;
        }
        switch (op) {
          case 0: e = threw(() => d.beginGesture(`g${i}`)); assert((e !== null) === open, "已经开着 = 抛"); break;
          case 1: { const c = pick(rnd); e = threw(() => d.appendCommand(c.name, c.args)); if (e) { throws++; if (e.name === "RuleRefusedError") ruled++; eq(J(d.gestureCommands), J(cmds), "抛了：没加上"); eq(look(d), before, "抛了：样子没变"); } else eq(d.gestureCommands!.length, n + 1, "加上了"); break; }
          case 2: { const c = pick(rnd); e = threw(() => d.modifyPreviousCommand(c.name, c.args)); if (e) { throws++; if (e.name === "RuleRefusedError") ruled++; if (d.gestureOpen) { eq(J(d.gestureCommands), J(cmds), "抛了：原来那一条还在"); eq(look(d), before, "抛了：样子没变"); } } else eq(d.gestureCommands!.length, n, "换了：条数不变"); break; }
          case 3: eq(d.insertMark(), n, "记号 = 条数"); eq(look(d), before, "不写东西"); break;
          case 4: { const m = Math.floor(rnd() * (n + 3)) - 1; e = threw(() => d.rollbackToMark(m)); if (m < 0 || m > n) { assert(e !== null, `错的记号 ${m} 抛`); eq(look(d), before, "错的记号：什么都没动"); } else eq(d.gestureCommands!.length, m, "退到 m 条"); break; }
          case 5: d.publishFrame(); eq(look(d), before, "发布一帧不改样子"); break;
          case 6: {
            const cs = d.gestureCommands!.slice();
            e = threw(() => d.commitGesture());
            if (e) { refused++; eq(d.gestureOpen, true, "被拒：手势照旧开着"); eq(look(d), before, "被拒：样子没变"); }
            else { commits++; committed.push(cs); eq(d.gestureOpen, false, "落定了"); eq(d.parts.reaches(A1, A1), false, "落定之后没有圈"); }
            break;
          }
          default: d.cancelGesture(); eq(d.gestureOpen, false, "取消了"); break;
        }
        eq(look(d), replay(), `第 ${seed} 组第 ${i} 下（口 ${op}）之后：样子 = 照 gestureCommands 重跑`);
      }
    }
    // 上岸表第 112 件（2026-11-30）：规矩挂在每条指令之后，摆出圈的那一条当条被规矩拒（算在抛里，另数 ruled）；命令跑出来的一步落定时不再被规矩拒
    assert(throws > 20 && ruled > 3 && commits > 3, `抛 ${throws}、其中被规矩拒 ${ruled}、落定 ${commits} 都走到了（${steps} 下；落定被拒 ${refused}）`);
  });
});

describe("第二十一刀测试第 3、4 条：modifyPreviousCommand、rollbackToMark", () => {
  it("换最后一条：新的抛了原来那一条还在；清单空 = 抛；换了之后长度不变", () => {
    const d = started();
    d.beginGesture("m");
    assert(threw(() => d.modifyPreviousCommand(set(X, "name", "a").name, set(X, "name", "a").args)) !== null, "清单空 = 抛");
    d.appendCommand("document.asset.set_property_values", set(X, "name", "a").args);
    const before = look(d), cs = J(d.gestureCommands);
    assert(threw(() => d.modifyPreviousCommand("document.asset.set_property_values", set(gid(0x77), "name", "b").args)) !== null, "新的抛了");
    eq(J(d.gestureCommands), cs, "原来那一条还在"); eq(look(d), before, "样子没变");
    d.modifyPreviousCommand("document.asset.set_property_values", set(X, "name", "c").args);
    eq(d.gestureCommands!.length, 1, "长度不变");
    eq(d.reader.find(X, ["name", "value"]), "c", "换成了新的");
    d.cancelGesture();
  });
  it("退回去之后再加 = 一开始就这样加；错的记号 = 抛、什么都没动", () => {
    const a = set(X, "name", "a"), b = { name: "document.asset.add", args: { asset: gid(0x41), type: "materials" } } as Call, c = set(A3, "name", "c"), dd = { name: "document.asset.copy", args: { from: X, new_asset: gid(0x51) } } as Call;
    const d = started();
    d.beginGesture("r");
    for (const x of [a, b, c]) d.appendCommand(x.name, x.args);
    d.rollbackToMark(1);
    d.appendCommand(dd.name, dd.args);
    const ref = started(); ref.beginGesture("r"); for (const x of [a, dd]) ref.appendCommand(x.name, x.args);
    eq(look(d), look(ref), "a、(b、c 退掉)、d = a、d");
    const before = look(d), cs = J(d.gestureCommands);
    for (const m of [-1, 3, 1.5, NaN]) { assert(threw(() => d.rollbackToMark(m)) !== null, `记号 ${m} 抛`); eq(look(d), before, `记号 ${m}：什么都没动`); eq(J(d.gestureCommands), cs, `记号 ${m}：清单没动`); }
    d.rollbackToMark(0); eq(d.gestureCommands!.length, 0, "退到 0 = 空清单"); eq(look(d), look(started()), "退到 0 = 手势开头");
  });
});

describe("第二十一刀测试第 5 条：拖动的样子", () => {
  const drag = (d: Document) => { d.beginGesture("drag"); d.appendCommand("document.asset.set_property_values", set(X, "name", "p0").args); for (let i = 1; i <= 10; i++) d.modifyPreviousCommand("document.asset.set_property_values", set(X, "name", `p${i}`).args); };
  it("开、加一条、换最后一条 N 次、落定：历史多一条，里面只有最后一次的参数", () => {
    const d = started(), start = look(d);
    drag(d);
    eq(J(d.gestureCommands), J([set(X, "name", "p10")]), "清单里只有一条、参数是最后一次的");
    eq(d.commitGesture(), "committed");
    const after = look(d);
    eq(d.undo(), true); eq(look(d), start, "撤一下 = 拖之前");
    eq(d.undo(), true); eq(d.canUndo(), false, "再撤一下就到底了：拖动只占一条");
    eq(d.redo(), true); eq(d.redo(), true); eq(look(d), after, "重做回来 = p10");
  });
  it("同样的过程改成取消：历史没动，原来等着重做的那些还在", () => {
    const d = started();
    d.runGesture([set(X, "name", "q")]);
    const q = look(d);
    d.undo();
    const start = look(d);
    drag(d); d.cancelGesture();
    eq(look(d), start, "回到开头"); eq(d.canRedo(), true, "等着重做的还在");
    d.redo(); eq(look(d), q, "重做的就是原来那一条");
  });
});

describe("第二十一刀测试第 6 条：runGesture", () => {
  it("几条一口气：历史里一条；交回每条的返回值", () => {
    const d = started(), start = look(d);
    const outs = d.runGesture([set(X, "name", "a"), { name: "document.asset.copy", args: { from: X, new_asset: gid(0x51) } }, set(A3, "name", "z")]);
    eq(outs.length, 3, "三个返回值");
    eq(d.reader.has(gid(0x51)) && d.reader.find(X, ["name", "value"]), "a");
    d.undo(); eq(look(d), start, "撤一下全回去");
  });
  it("中间一条抛、或者落定被拒 = 什么都没变；空的、已经开着 = 抛", () => {
    const d = started(), start = look(d), undoable = d.canUndo();
    assert(threw(() => d.runGesture([set(X, "name", "a"), set(gid(0x77), "name", "b"), set(A3, "name", "z")])) !== null, "中间一条抛");
    eq(look(d), start); eq(d.gestureOpen, false); eq(d.canUndo(), undoable); eq(d.canRedo(), false);
    assert(threw(() => d.runGesture([set(X, "name", "a"), LOOP])) !== null, "落定被拒");
    eq(look(d), start); eq(d.gestureOpen, false); eq(d.canRedo(), false, "历史没动");
    assert(threw(() => d.runGesture([])) !== null, "空的 = 抛");
    d.beginGesture("open");
    assert(threw(() => d.runGesture([set(X, "name", "a")])) !== null, "已经开着 = 抛");
    eq(d.gestureCommands!.length, 0, "开着的那个没被碰");
    d.cancelGesture();
  });
});

describe("第二十一刀测试第 7 条：历史和修改门", () => {
  it("undo / redo / canUndo / canRedo；没得撤 = false；手势开着时撤 = 抛", () => {
    const d = make();
    eq(d.canUndo(), false); eq(d.undo(), false, "没得撤"); eq(d.redo(), false, "没得重做");
    d.runGesture(SETUP);
    eq(d.canUndo(), true); eq(d.undo(), true); eq(d.canRedo(), true); eq(d.redo(), true); eq(d.canRedo(), false);
    d.beginGesture("x");
    assert(threw(() => d.undo()) !== null && threw(() => d.redo()) !== null, "手势开着 = 抛");
    d.cancelGesture();
  });
  it("门说不让：改东西的命令加不上、落不了定，undo 被拒，原因带得出来；拿掉门之后照常", () => {
    const d = started(), start = look(d);
    d.setWriteLock((what) => `locked (${what})`);
    const e1 = threw(() => d.runGesture([set(X, "name", "a")]));
    assert(e1 !== null && e1.name === "RefusedError" && /^locked/.test((e1 as unknown as { reason: string }).reason), `改东西的命令被拒、原因带得出来（${e1?.message}）`);
    eq(look(d), start, "什么都没变");
    const e2 = threw(() => d.undo());
    assert(e2 !== null && e2.name === "RefusedError" && /^locked/.test((e2 as unknown as { reason: string }).reason), "undo 被拒、原因带得出来");
    eq(look(d), start, "undo 被拒：样子没变"); eq(d.canUndo(), true, "历史还在");
    d.setWriteLock(null);
    d.runGesture([set(X, "name", "a")]);
    eq(d.reader.find(X, ["name", "value"]), "a", "拿掉门之后照常写");
    eq(d.undo(), true); eq(look(d), start, "照常撤");
  });
});

describe("上岸表第 116 件：doc.checkpoint 只转手", () => {
  it("转手的成员 = 检查点那个对象对外的成员；从它摸不到工件；建完的那一刻是干净的，改了就不一样", () => {
    const d = make();
    const want = Object.getOwnPropertyNames(Checkpoint.prototype).filter((k) => k !== "constructor").sort();
    eq(J(Object.keys(d.checkpoint).sort()), J(want), "成员对得上（检查点加了成员、这里没跟上 = 红）");
    eq(d.checkpoint.dirty, false); eq(d.checkpoint.differences().length, 0);
    d.runGesture(SETUP);
    eq(d.checkpoint.dirty, true, "转手的是同一份：改了就不一样");
    const pin = d.checkpoint.pin();
    eq(d.checkpoint.pending, pin); d.checkpoint.confirm(pin);
    eq(d.checkpoint.dirty, false, "回话成了：检查点挪到钉的那一刻");
  });
});

const opened = (regs: readonly Registration[]) => { let n = 100; return { sources: { mintEtag: () => `r${++n}`, now: () => `t${n}` }, registrations: regs }; };
async function saved(d: Document): Promise<Map<string, Uint8Array>> { return savedFiles(d, ["list"]); }   // list = 这份测试自己放的 property
const ALL = [A1, A2, A3, X];
/** 两张自带的表能读的全部。 */
const reads = (d: Document) => J(ALL.map((g) => [d.parts.places(g), d.parts.placedBy(g), ALL.map((h) => d.parts.reaches(g, h)), d.dependency.uses(g), d.dependency.usedBy(g), d.dependency.closure(g), d.dependency.userCount(g)]));

describe("第二十一刀测试第 8 条：打开文件也走 document", () => {
  it("存出去、inspectDocument、open：命令、规矩、表都在，表的读法和存之前一样", async () => {
    const d = started();
    d.runGesture([set(A3, "parts", [item(4, X)])]);   // 3 摆 X：1 → 2 → 3 → X
    const door = await inspectDocument(memoryFiles(await saved(d)), opened(STANDARD_REGISTRATIONS));
    eq(door.blocking.length + door.droppable.length, 0, "进门没有问题");
    const e = door.open();
    eq(look(e), look(d), "样子一样");
    eq(J(e.commandNames()), J(d.commandNames()), "命令清单一样");
    eq(reads(e), reads(d), "部件图、依赖图的读法和存之前一样");
    eq(e.parts.reaches(A1, X), true, "对照：读得出东西");
    const before = look(e), err = threw(() => e.runGesture([set(X, "parts", [item(5, A1)])]));
    assert(err !== null && err.name === "RuleRefusedError", `规矩在：摆出圈被拒（${err?.message}）`);
    eq(look(e), before, "被拒：什么都没变");
    eq(e.canUndo(), false, "历史从打开那一刻起");
  });
  it("包里有一处摆出圈：进门检查报得出来，不丢就打不开；不带部件那张登记单进门 = 没人查这一条", async () => {
    // 不带部件那张登记单的规矩和命令，可是 parts 这些 property 的定义照旧交（上岸表第 171 件：没有定义的 property 是公共的、存出去没有号，
    //   带着部件的规矩再开这个包时 parts 就成了版本不对拒读的）
    const noParts = [...STANDARD_REGISTRATIONS.filter((r) => r.name !== "parts"), { name: "parts-definitions-only", properties: STANDARD_REGISTRATIONS.find((r) => r.name === "parts")!.properties! }];
    const d = started(noParts);
    d.runGesture([LOOP]);
    const files = await saved(d);
    const door = await inspectDocument(memoryFiles(files), opened(STANDARD_REGISTRATIONS));
    const all = [...door.blocking, ...door.droppable];
    assert(all.some((p) => /^no-place-loop: /.test(p.reason)), `报得出摆出圈（${J(all)}）`);
    assert(threw(() => door.open()) !== null, "不丢就打不开");
    const door2 = await inspectDocument(memoryFiles(files), opened(noParts));
    eq(door2.blocking.length + door2.droppable.length, 0, "对照：没有部件的规矩就不报");
  });
});

/** 撤销对调它时叫作废（「对调时抛」那一类：它的记录不能再用了）。 */
class VoidingBlob extends TinyBlob {
  voidOnSwap = false;
  override swap(rec: Parameters<TinyBlob["swap"]>[0]): ReturnType<TinyBlob["swap"]> {
    if (this.voidOnSwap) { this.host!.voidHistory("test: this record cannot be swapped"); throw new Error("test: swap after void"); }
    return super.swap(rec);
  }
}
function blobDoc(blob: VoidingBlob, counted: { n: number }, bomb: { on: boolean } = { on: false }): Document {
  const reg: Registration = {
    rules: () => [{ name: "test-rule-bomb", check: () => { if (bomb.on) throw new Error("test: rule check bomb"); return []; } }],
    name: "test-blob",
    commands: (r) => {
      defineChecked(r, { name: "blob.put", doc: "test: put the test blob on an asset", tier: "low", params: { guid: { schema: { kind: "guid" } } }, run: (w, p, a) => { w.setBlob(p, (a as { guid: string }).guid, blob); } });
      defineChecked(r, { name: "blob.bump", doc: "test: add one inside the test blob", tier: "low", params: {}, run: (_w, p) => { blob.add(p, 1); } });
    },
    derived: (src) => {
      new TestRow("TestCounter", src.derived, () => { counted.n++; });
      new TestRow("TestBomb", src.derived, () => { throw new Error("test: bomb"); });
      return {};
    },
  };
  return started([...STANDARD_REGISTRATIONS, reg]);
}

describe("第二十一刀测试第 9 条：历史作废", () => {
  it("对调时作废：onBroken 被叫，名单上每张表都重算过（抛的那张记下、别的照做），听的人抛了不拖累别的", () => {
    const blob = new VoidingBlob(0), counted = { n: 0 }, d = blobDoc(blob, counted);
    d.runGesture([{ name: "document.asset.add", args: { asset: gid(0x60), type: "images" } }, { name: "blob.put", args: { guid: gid(0x60) } }]);   // 上岸表第 117 件：内容放在一张贴图上（定义不能带内容）
    d.runGesture([{ name: "blob.bump", args: {} }]);
    const heard: Broken[] = [];
    d.onBroken(() => { throw new Error("test: listener one throws"); });
    const off = d.onBroken((b) => { heard.push(b); });
    const gone: Broken[] = []; d.onBroken((b) => { gone.push(b); })();   // 订了马上退 = 不叫
    blob.voidOnSwap = true;
    const e = threw(() => d.undo()) as (Error & { voided?: boolean; listenerErrors?: readonly unknown[] }) | null;
    assert(e !== null && e.name === "FlipError" && e.voided === true, `撤销抛、整条历史作废（${e?.message}）`);
    eq(heard.length, 1, "onBroken 叫了一次"); eq(gone.length, 0, "退订了的不叫");
    const b = heard[0];
    eq(b.who, "blobs"); assert(/test: this record cannot be swapped/.test(b.why), `why 带得出来（${b.why}）`);
    eq(J(b.derived.map((t) => t.name)), J(["DependencyGraph", "Instances", "PartGraph", "TestBomb", "TestCounter", "UnsavedAssets"]), "名单上全部，照名字的先后（没交回给 document 的那两张也在；文件库的 UnsavedAssets 第二十二刀起上名单）");
    eq(J(b.derived.map((t) => t.error === null)), J([true, true, true, false, true, true]), "抛的那张记下了，别的重算成了");
    eq((b.derived[3].error as Error).message, "test: bomb");
    eq(counted.n, 1, "数的那张正好重算了一次（排在抛的那张后面也照做）");
    eq(J(b.problems), "[]", "规矩从头查：没有问题"); eq(b.problemsError, null, "查成了");
    const le = e!.listenerErrors ?? [];
    assert(le.length === 1 && le[0] instanceof AggregateError && (le[0] as AggregateError).errors.length === 1, "听的人抛的没吞：核心交回一个 AggregateError，里面一个");
    eq(d.canUndo(), false, "历史空了");
    eq(d.parts.reaches(A1, A3), true, "表照样读得对");
    d.runGesture([set(X, "name", "after")]);
    eq(d.undo(), true, "之后照常写、照常撤");
    off();
  });
  it("规矩从头查自己抛了：onBroken 照样叫，problems 是 null、错带上；这个错也进抛出来的 AggregateError（统筹 11-25）", () => {
    const blob = new VoidingBlob(0), counted = { n: 0 }, bomb = { on: false }, d = blobDoc(blob, counted, bomb);
    d.runGesture([{ name: "document.asset.add", args: { asset: gid(0x60), type: "images" } }, { name: "blob.put", args: { guid: gid(0x60) } }]);   // 上岸表第 117 件：内容放在一张贴图上（定义不能带内容）
    d.runGesture([{ name: "blob.bump", args: {} }]);
    const heard: Broken[] = []; d.onBroken((b) => { heard.push(b); });
    blob.voidOnSwap = true; bomb.on = true;
    const e = threw(() => d.undo()) as (Error & { voided?: boolean; listenerErrors?: readonly unknown[] }) | null;
    assert(e !== null && e.voided === true, "整条历史作废");
    eq(heard.length, 1, "onBroken 照样叫到");
    eq(heard[0].problems, null, "查不出来 = null，不是空的");
    eq((heard[0].problemsError as Error).message, "test: rule check bomb", "错带上了");
    eq(counted.n, 1, "表照样都重算了");
    const le = e!.listenerErrors ?? [];
    assert(le.length === 1 && le[0] instanceof AggregateError && ((le[0] as AggregateError).errors[0] as Error).message === "test: rule check bomb", "查规矩抛的错也交给了核心，没人听也看得见");
  });
});

describe("自带的三张登记单（上岸表第 93 件：规矩的 asks 和它的检查整件删了）", () => {
  it("装得起来；名单上四样派生数据，加上 document 另外拿着的行号反查", () => {
    const d = make();
    eq(J(d.derived.list().map((x) => x.name)), J(["DependencyGraph", "Instances", "PartGraph", "UnsavedAssets"]));
    const STD = STANDARD_REGISTRATIONS.find((r) => r.name === "parts")!;
    eq(J(STD.rules!(() => { throw new Error("not asked here"); }).map((r) => r.name)), J(["part-guid-unique", "no-place-loop"]));
  });
});

describe("第三十五刀：选区和现在在哪一层不算改过（STANDARD_UNSTAMPED）", () => {
  const B = gid(0x20), S = gid(0x21);
  /** 一份几何 B（点 / 边 / 面三张表各 3 行，一列 w）+ 一个编辑器场景 S（根 = A1）。 */
  function scene(): Document {
    let n = 0;
    const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: STANDARD_REGISTRATIONS, unstamped: STANDARD_UNSTAMPED });
    d.runGesture([...SETUP,
      { name: "document.asset.add", args: { asset: B, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "empty" } } } },   // 上岸表第 99 件：empty 可以挂自己的表（没写类型 = unknown_type，表写不了）
      ...["point", "edge", "face"].flatMap((dom): Call[] => [
        { name: "document.asset.add_attribute", args: { asset: B, domain: dom, spec: { name: "w", type: "generic_float" } } },
        { name: "document.asset.add_elements", args: { asset: B, domain: dom, count: 3, values: { w: [1, 2, 3] } } },
      ]),
      { name: "document.asset.add", args: { asset: S, type: "editor_scenes", properties: { root: { value: { ref: A1 } }, view_layer: { selected: [], active: null } } } },
    ]);
    return d;
  }
  const stamps = (d: Document) => J([B, S].map((g) => { const x = d.reader.find(g, []) as AssetDoc; return [x._etag, x._timestamp]; }));
  const addSel = (dom: string): Call => ({ name: "document.asset.add_attribute", args: { asset: B, domain: dom, spec: { name: "selected", type: "bool" } } });
  /** 选着的行：select 这一格有值并且是 1（空着 = 没选；第四十刀地基 A：「没选」只有空着这一种写法）。 */
  const selRows = (r: AssetReader, dom: string): string => { const t = r.table(B, dom)!, c = t.column("selected"), out: number[] = []; for (let i = 0; i < t.end; i++) if (c[i] === 1) out.push(i); return J(out); };
  const writeSel = (dom: string, rows: number[]): Call => ({ name: "document.asset.set_attribute_values", args: { asset: B, domain: dom, attribute: "selected", indices: rows, values: rows.map(() => 1) } });
  const view = (path: string[]): Call => ({ name: "document.asset.set_property_values", args: { asset: S, at: ["view_layer"], ids: ["selected", "active"], values: [[path], path] } });
  const selectAll: Call[] = ["point", "edge", "face"].flatMap((dom) => [addSel(dom), writeSel(dom, [0, 2])]);

  it("一步里只写选区和 view_layer：两样东西的戳都不变；样子变了、进撤销", () => {
    const d = scene(), before = stamps(d), start = look(d);
    d.runGesture([...selectAll, view([P(1)])]);
    eq(stamps(d), before, "戳不变");
    eq(selRows(d.reader, "face"), "[0,2]", "选区写进去了");
    eq(J(d.reader.find(S, ["view_layer", "active"])), J([P(1)]), "活动的那一个部件写进去了");
    eq(d.undo(), true); eq(look(d), start, "撤一下 = 回到没选之前");
  });
  it("对照：同一步里再改一个算改过的地方（B 的 name）= B 换戳；换根也算改过", () => {
    const d = scene(), b0 = (d.reader.find(B, []) as AssetDoc)._etag, s0 = (d.reader.find(S, []) as AssetDoc)._etag;
    d.runGesture([...selectAll, set(B, "name", "b2")]);
    assert((d.reader.find(B, []) as AssetDoc)._etag !== b0, "B 换戳");
    d.runGesture([{ name: "document.asset.set_property_values", args: { asset: S, at: ["root", "value"], ids: ["ref"], values: [A2] } }]);
    assert((d.reader.find(S, []) as AssetDoc)._etag !== s0, "换根 = S 换戳");
  });
  it("锁着（门的放行清单 = 选区和现在在哪一层）：加 select 列、写 select、写 view_layer 都落得下来；别的照旧被拒", () => {
    const d = scene();
    d.setWriteLock((what) => `locked (${what})`, STANDARD_UNSTAMPED);
    const before = stamps(d);
    d.runGesture([...selectAll, view([P(1)])]);
    eq(stamps(d), before, "落得下来、戳不变");
    eq(selRows(d.reader, "point"), "[0,2]");
    // 拿掉 select 列 = 没有选中的（没有这一列 = 那张表里没有选中的）：也是看法，锁着也落得下来
    d.runGesture([{ name: "document.asset.delete_attribute", args: { asset: B, domain: "face", attribute: "selected" } }]);
    eq(d.reader.table(B, "face")!.columns().some((c) => c.name === "selected"), false, "拿掉 select 列也落得下来");
    eq(stamps(d), before, "戳还是不变");
    const refused: [string, Call][] = [
      ["改 w", { name: "document.asset.set_attribute_values", args: { asset: B, domain: "face", attribute: "w", indices: [0], values: [9] } }],
      ["加行", { name: "document.asset.add_elements", args: { asset: B, domain: "face", count: 1, values: { w: [4] } } }],
      ["删行", { name: "document.asset.delete_elements", args: { asset: B, domain: "face", indices: [1] } }],
      ["加别的列", { name: "document.asset.add_attribute", args: { asset: B, domain: "face", spec: { name: "x", type: "generic_int" }, values: [0, 0, 0] } }],
      ["换根", { name: "document.asset.set_property_values", args: { asset: S, at: ["root", "value"], ids: ["ref"], values: [A2] } }],
      ["改名字", set(B, "name", "b2")],
    ];
    for (const [what, c] of refused) {
      const start = look(d), e = threw(() => d.runGesture([c]));
      assert(e !== null && e.name === "RefusedError", `${what}：被拒（${e?.message}）`);
      eq(look(d), start, `${what}：什么都没变`);
    }
  });
  it("门放不放行和算不算改过是两件事（上岸表第 116 件）：没交放行清单 = 不算改过的写也被拒；放行清单里的地方写了照样换戳、撤得回来；别的那一条撤不了", () => {
    const d = scene();
    d.runGesture([set(B, "name", "b1")]);   // 门装上之前落定的一条：改了名字
    // ① 没交放行清单：选区（不算改过的地方）也写不了
    d.setWriteLock((what) => `locked (${what})`);
    const s1 = look(d), e1 = threw(() => d.runGesture([...selectAll]));
    assert(e1 !== null && e1.name === "RefusedError", `没交放行清单：选区也被拒（${e1?.message}）`);
    eq(look(d), s1, "什么都没变");
    // ② 放行清单里只有名字：名字（算改过的地方）写得了、换戳；选区不在清单里，被拒
    d.setWriteLock((what) => `locked (${what})`, { definitions: { paths: [["name"]] } });
    const before = stamps(d);
    d.runGesture([set(B, "name", "b2")]);
    eq(d.reader.find(B, ["name", "value"]), "b2", "放行清单里的地方写得了");
    assert(stamps(d) !== before, "放行的地方照样换戳（算改过）");
    const e2 = threw(() => d.runGesture([...selectAll]));
    assert(e2 !== null && e2.name === "RefusedError", "选区不在这张放行清单里：被拒");
    // ③ 撤销：只动了放行的地方的那一条撤得了；再往下那一条是门装上之前的，同样只动了名字，也撤得了
    eq(d.undo(), true, "只动了放行的地方的那一条撤得了");
    eq(d.reader.find(B, ["name", "value"]), "b1");
    // ④ 换一张不含名字的放行清单：剩下那一条动的是清单外面的地方，撤不了
    d.setWriteLock((what) => `locked (${what})`, STANDARD_UNSTAMPED);
    const e3 = threw(() => d.undo());
    assert(e3 !== null && e3.name === "RefusedError", "动过放行清单外面的地方的那一条：撤销被拒");
    eq(d.reader.find(B, ["name", "value"]), "b1", "没动");
    d.setWriteLock(null);
    eq(d.undo(), true, "拿掉门之后照常撤");
  });
  it("存了再开：select 列和编辑器场景原样回来", async () => {
    const d = scene();
    d.runGesture([...selectAll, view([P(1)])]);
    const door = await inspectDocument(memoryFiles(await saved(d)), { ...opened(STANDARD_REGISTRATIONS), unstamped: STANDARD_UNSTAMPED });
    eq(door.blocking.length + door.droppable.length, 0, "进门没有问题");
    const e = door.open();
    for (const dom of ["point", "edge", "face"]) eq(selRows(e.reader, dom), "[0,2]", `${dom}.select 回来了`);
    eq(J(e.reader.find(S, [])), J(d.reader.find(S, [])), "编辑器场景回来了（连戳）");
    eq(e.reader.table(B, "face")!.columns().find((c) => c.name === "selected")?.type, "bool", "还是 bool");
  });
});
