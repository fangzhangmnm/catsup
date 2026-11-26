// test/document.test.ts —— 大刀第二十一刀测试（lib/document）：装配口、手势的八个口、历史和修改门。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第二十一刀」第 6 节（和「补」那一小节第四件 ③：file 转手的成员）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 2 段：第 1–7 条 + file 转手的成员）。
// 只用 document 的口（样子 = 经 doc.reader 倒出来的全部东西）；文件库只拿来对「对外的成员」。样本全是这里手写的新的。
// 一、规矩不是可选的：自带三张登记单 = 摆出圈、重号落定都被拒；不给部件那张 = 部件的命令不在清单里，同样的写落得下来。
// 二、手势的不变量：随机做八个口（含抛的命令、被拒的落定），每一下之后，样子 = 另开一份、从同一个开头照 gestureCommands 依次跑出来的样子。
// 三、modifyPreviousCommand；四、rollbackToMark；五、拖动的样子；六、runGesture；七、历史和修改门；八、file 只转手。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Call, Json } from "../lib/undo/index.ts";
import { CatsupFile } from "../lib/catsup-file/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, type Document, type Registration } from "../lib/document/index.ts";

const J = (v: unknown) => JSON.stringify(v);
const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const P = (n: number): string => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
const X = gid(0x10), A1 = gid(1), A2 = gid(2), A3 = gid(3);
const item = (p: number, asset: string): Json => ({ guid: P(p), asset: { ref: asset } });

function make(regs: readonly Registration[] = STANDARD_REGISTRATIONS): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: regs }, { conventions: {}, writtenBy: "document.test" });
}
/** 开头：X = 一样普通的东西；1 摆 2（P1）；2 摆 3（P2）；3 空的。一个手势落定。 */
const SETUP: readonly Call[] = [
  { name: "asset.add", args: { guid: X, type: "definitions", properties: { name: "x", list: [{ id: 1, v: 1 }, { id: 2, v: 2 }] } } },
  { name: "asset.add", args: { guid: A1, type: "definitions", properties: { parts: [item(1, A2)] } } },
  { name: "asset.add", args: { guid: A2, type: "definitions", properties: { parts: [item(2, A3)] } } },
  { name: "asset.add", args: { guid: A3, type: "definitions", properties: { name: "leaf" } } },
];
function started(regs?: readonly Registration[]): Document { const d = make(regs); d.runGesture(SETUP); return d; }
/** 文档的样子：经读的面倒出全部东西（含戳）。 */
function look(d: Document): string {
  const r = d.reader;
  return J([...r.guids()].sort().map((g) => [g, r.doc(g), r.kinds(g)]));
}
function threw(f: () => unknown): Error | null { try { f(); return null; } catch (e) { return e as Error; } }
const set = (guid: string, key: string, value: Json): Call => ({ name: "asset.setPropertyValues", args: { guid, at: [], ids: [key], values: [value] } });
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
    eq(d.commands().filter((c) => c.name.startsWith("part.")).length, 0, "没有 part.*");
    assert(make().commands().some((c) => c.name.startsWith("part.")), "对照：自带三张时有 part.*");
    for (const c of [LOOP, DUP]) { const before = look(d); d.runGesture([c]); assert(look(d) !== before, `${c.args && J(c.args).slice(0, 40)}… 落下来了`); }
    assert(threw(() => d.parts) !== null && threw(() => d.partGraph) !== null, "没有登记单交 parts：读 parts、partGraph 抛");
  });
});

/** 命令池：会抛的（没这样东西、已经有了、没这条命令）、会让落定被拒的（摆出圈）、普通的。 */
function pick(rnd: () => number): Call {
  const k = Math.floor(rnd() * 4), v = Math.floor(rnd() * 5);
  switch (Math.floor(rnd() * 13)) {
    case 0: return set(X, "name", `n${v}`);
    case 1: return { name: "asset.setPropertyValues", args: { guid: X, at: ["list"], ids: [1 + (v % 2)], by: "id", sub: ["v"], value: v } };
    case 2: return { name: "asset.add", args: { guid: gid(0x40 + k), type: "materials", properties: { v } } };
    case 3: return { name: "asset.delete", args: { guids: [gid(0x40 + k)] } };
    case 4: return { name: "asset.copy", args: { from: X, to: gid(0x50 + k) } };
    case 5: case 10: case 11: case 12: return LOOP;
    case 6: return set(A3, "parts", []);
    case 7: return set(gid(0x77), "name", "nobody");           // 没这样东西 = 抛
    case 8: return { name: "asset.nope", args: {} };          // 没这条命令 = 抛
    default: return { name: "asset.deletePropertyValues", args: { guid: X, at: [], ids: ["name"] } };   // 第二次就抛
  }
}
function rng(seed: number): () => number { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

describe("第二十一刀测试第 2 条：手势的不变量", () => {
  it("随机做八个口：每一下之后，样子 = 另开一份、从同一个开头照 gestureCommands 依次跑出来的样子", () => {
    let steps = 0, throws = 0, refused = 0, commits = 0;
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
          const f = [() => d.appendCommand("asset.add", {}), () => d.modifyPreviousCommand("asset.add", {}), () => d.insertMark(), () => d.rollbackToMark(0), () => d.publishFrame(), () => d.commitGesture(), () => d.cancelGesture()][op - 1];
          assert(threw(f) !== null, `第 ${i} 下：没有手势开着时口 ${op} 抛`);
          eq(look(d), before, "什么都没动");
          continue;
        }
        switch (op) {
          case 0: e = threw(() => d.beginGesture(`g${i}`)); assert((e !== null) === open, "已经开着 = 抛"); break;
          case 1: { const c = pick(rnd); e = threw(() => d.appendCommand(c.name, c.args)); if (e) { throws++; eq(J(d.gestureCommands), J(cmds), "抛了：没加上"); eq(look(d), before, "抛了：样子没变"); } else eq(d.gestureCommands!.length, n + 1, "加上了"); break; }
          case 2: { const c = pick(rnd); e = threw(() => d.modifyPreviousCommand(c.name, c.args)); if (e) { throws++; if (d.gestureOpen) { eq(J(d.gestureCommands), J(cmds), "抛了：原来那一条还在"); eq(look(d), before, "抛了：样子没变"); } } else eq(d.gestureCommands!.length, n, "换了：条数不变"); break; }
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
    assert(throws > 20 && refused > 3 && commits > 3, `抛 ${throws}、被拒 ${refused}、落定 ${commits} 都走到了（${steps} 下）`);
  });
});

describe("第二十一刀测试第 3、4 条：modifyPreviousCommand、rollbackToMark", () => {
  it("换最后一条：新的抛了原来那一条还在；清单空 = 抛；换了之后长度不变", () => {
    const d = started();
    d.beginGesture("m");
    assert(threw(() => d.modifyPreviousCommand(set(X, "name", "a").name, set(X, "name", "a").args)) !== null, "清单空 = 抛");
    d.appendCommand("asset.setPropertyValues", set(X, "name", "a").args);
    const before = look(d), cs = J(d.gestureCommands);
    assert(threw(() => d.modifyPreviousCommand("asset.setPropertyValues", set(gid(0x77), "name", "b").args)) !== null, "新的抛了");
    eq(J(d.gestureCommands), cs, "原来那一条还在"); eq(look(d), before, "样子没变");
    d.modifyPreviousCommand("asset.setPropertyValues", set(X, "name", "c").args);
    eq(d.gestureCommands!.length, 1, "长度不变");
    eq(d.reader.find(X, ["name"]), "c", "换成了新的");
    d.cancelGesture();
  });
  it("退回去之后再加 = 一开始就这样加；错的记号 = 抛、什么都没动", () => {
    const a = set(X, "name", "a"), b = { name: "asset.add", args: { guid: gid(0x41), type: "materials" } } as Call, c = set(A3, "name", "c"), dd = { name: "asset.copy", args: { from: X, to: gid(0x51) } } as Call;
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
  const drag = (d: Document) => { d.beginGesture("drag"); d.appendCommand("asset.setPropertyValues", set(X, "name", "p0").args); for (let i = 1; i <= 10; i++) d.modifyPreviousCommand("asset.setPropertyValues", set(X, "name", `p${i}`).args); };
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
    const outs = d.runGesture([set(X, "name", "a"), { name: "asset.copy", args: { from: X, to: gid(0x51) } }, set(A3, "name", "z")]);
    eq(outs.length, 3, "三个返回值");
    eq(d.reader.has(gid(0x51)) && d.reader.find(X, ["name"]), "a");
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
    eq(d.reader.find(X, ["name"]), "a", "拿掉门之后照常写");
    eq(d.undo(), true); eq(look(d), start, "照常撤");
  });
});

describe("第二十一刀「补」第四件 ③：doc.file 只转手", () => {
  it("转手的成员 = 文件库那个对象对外的成员去掉 workpiece；从它摸不到工件", () => {
    const d = make();
    const want = Object.getOwnPropertyNames(CatsupFile.prototype).filter((k) => k !== "constructor" && k !== "workpiece").sort();
    eq(J(Object.keys(d.file).sort()), J(want), "成员对得上（文件库加了成员、这里没跟上 = 红）");
    eq("workpiece" in d.file, false, "没有 workpiece");
    eq(d.file.dirty, false); eq(d.file.writtenBy, "document.test");
    d.runGesture(SETUP);
    eq(d.file.dirty, true, "转手的是同一份：改了就脏");
  });
});
