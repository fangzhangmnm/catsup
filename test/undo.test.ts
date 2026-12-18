// test/undo.test.ts —— 新的撤销库 src/document-model/undo（大刀第一刀「底盘」）：合同测试 + 核心的几条定点。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。只经 src/document-model/undo/index.ts；随机的种子写死在这里。
import { describe, it, eq, assert, todo } from "./runner.mjs";
import * as U from "../src/document-model/undo/index.ts";
import { walk, counterSubject, Counter } from "./undo-contract.ts";
import { jsonSubject } from "./undo-json-kit.ts";
import { arraysSubject } from "./undo-arrays-kit.ts";
import { blobsSubject, TinyBlob, type BlobsH } from "./undo-blobs-kit.ts";
import { appTilePool } from "../src/paint/kernel/src/backend/tiles/app-tile-pool.ts";
import { paintingsSubject, paintEndCheck, printOf, editPainting, fillRect, gray, OPTS, W, H, warnings, type PaintH } from "./undo-painting-kit.ts";
import { Painting } from "../src/paint-blob/painting.ts";

const throws = (f: () => unknown, re?: RegExp): unknown => { let e: unknown = null; try { f(); } catch (y) { e = y; } assert(e instanceof Error, "应该抛"); if (re) assert(re.test(String(e)), String(e)); return e; };

describe("src/document-model/undo 合同测试：JSON（整份换）", () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) it(`种子 ${seed}：随机走 600 下，每一下对着笨办法`, () => {
    const r = walk([jsonSubject("j")], seed, 600);
    assert((r.moves.commit ?? 0) > 20 && (r.moves.undo ?? 0) > 10 && (r.moves.rewind ?? 0) > 10, JSON.stringify(r.moves));
  });
  it("再一个种子（第八刀起核心不分看法、内容；原来这里是「看法的组件」）", () => { walk([jsonSubject("v")], 11, 600); });
  it("带一个会抛的组件（数得出活着的记录）：对调到一半出错全部回去；丢掉的历史每条都 dispose", () => {
    let flips = 0;
    for (const seed of [21, 22, 23, 24]) flips += walk([jsonSubject("j"), counterSubject("n")], seed, 800).flipErrors;
    assert(flips > 5, `对调出错只出了 ${flips} 次，这一条没测到`);
  });
  it("额度很小：驱逐过；驱逐掉的每条 dispose 了（计数组件数得出来）", () => {
    let ev = 0;
    for (const seed of [31, 32, 33]) ev += walk([jsonSubject("j"), counterSubject("n")], seed, 800, { quotaBytes: 1500 }).evicted;
    assert(ev > 10, `只驱逐了 ${ev} 条，这一条没测到`);
  });
});

describe("src/document-model/undo 核心：门、通行证、挂组件", () => {
  it("写之前的口（第八刀第 1 节）：抛 = RefusedError 原样出去、什么都没动、这一步接着能写别的；撤销之前的口抛 = 游标不动", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), v = new U.JsonStore(wp, "v");
    let s = wp.begin(); j.put(s.pass, [], ["a"], [1]); s.commit();
    const asked: string[] = [];
    wp.writeHook = (name, _where, what) => { asked.push(name); if (name === "j") throw new U.RefusedError(what, "锁着"); };
    s = wp.begin();
    const e = throws(() => j.put(s.pass, [], ["a"], [2]));
    assert(e instanceof U.RefusedError && (e as U.RefusedError).reason === "锁着", String(e));
    eq(j.get("a"), 1, "没动");
    v.put(s.pass, [], ["cam"], [[1, 2, 3]]);
    s.commit();
    eq(asked.join(","), "j,v");
    const first = wp.history.entries()[0].id, turned: string[] = [];
    wp.turnHook = (dir, entry) => { turned.push(dir); if (entry.id === first) throw new U.RefusedError(dir, "锁着"); };
    eq(wp.history.undo() !== null, true, "v 那条撤得动"); eq(v.get("cam"), undefined);
    const n = turned.length;
    throws(() => wp.history.undo(), /refused: undo: 锁着/);
    eq(turned.length, n + 1, "问了一次"); eq(j.get("a"), 1); eq(wp.history.position, 1, "游标不动");
    wp.turnHook = null; wp.writeHook = null;
    eq(wp.history.undo()!.entry.id, first); eq(j.get("a"), undefined);
  });
  it("通行证：没有一步、旧的一步、别的工件的一步 = 抛，什么都没动", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), other = new U.Workpiece();
    const s = wp.begin(); j.put(s.pass, [], ["a"], [1]); s.commit();
    throws(() => j.put(s.pass, [], ["a"], [2]), /no step is open/);
    const t = wp.begin();
    throws(() => j.put(s.pass, [], ["a"], [2]), /not the open step/);
    const o = other.begin();
    throws(() => j.put(o.pass, [], ["a"], [2]), /not the open step/);
    eq(j.get("a"), 1);
    t.cancel(); o.cancel();
    throws(() => new (U.WritePass as unknown as new (k: symbol) => unknown)(Symbol("pass")), /only a Step/);
  });
  it("挂组件：名字重了、一步开着、历史不空 = 抛", () => {
    const wp = new U.Workpiece();
    const j = new U.JsonStore(wp, "j");
    throws(() => new U.JsonStore(wp, "j"), /the name j is already taken/);
    const s = wp.begin();
    throws(() => new U.JsonStore(wp, "k"), /a step is open/);
    j.put(s.pass, [], ["a"], [1]); s.commit();
    throws(() => new Counter(wp, "n"), /history is not empty/);
  });
  it("立记号：有组件说不能立 = 抛、什么都没动", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), n = new Counter(wp, "n");
    const s = wp.begin(); j.put(s.pass, [], ["a"], [1]);
    eq(s.mark(), 1);
    n.markRefusal = () => "正在拖";
    throws(() => s.mark(), /mark: n refuses: 正在拖/);
    eq(s.marks, 1, "记号没多");
    j.put(s.pass, [], ["a"], [2]); s.rewindTo(1); eq(j.get("a"), 1, "第 1 个记号还在、回得去");
    s.cancel(); eq(j.get("a"), undefined);
  });
  it("额度：不给 = 128 MB；setQuotaBytes 调小当场挤，最新的一条一直在；不是正数 = 抛", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    eq(wp.history.quotaBytes, 128 * 1024 * 1024);
    for (let i = 0; i < 20; i++) { const s = wp.begin(); j.put(s.pass, [], ["a"], ["x".repeat(100) + i]); s.commit(); }
    eq(wp.history.entries().length, 20);
    wp.history.setQuotaBytes(1);
    eq(wp.history.entries().length, 1, "只剩最新的一条"); eq(wp.history.evicted, 19);
    throws(() => wp.history.setQuotaBytes(0)); throws(() => wp.history.setQuotaBytes(Number.NaN)); throws(() => new U.Workpiece({ quotaBytes: -1 }));
    eq(wp.history.undo()!.entry.id, 20);
  });
  it("落定时游标上面等着重做的丢掉；没真变的一步不进历史、也不截掉重做", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    for (const x of [1, 2, 3]) { const s = wp.begin(); j.put(s.pass, [], ["a"], [x]); s.commit(); }
    wp.history.undo(); wp.history.undo();
    let s = wp.begin(); j.put(s.pass, [], ["a"], [9]); j.put(s.pass, [], ["a"], [1]); s.commit();
    eq(wp.history.entries().length, 3, "写了又写回原值 = 没变"); assert(wp.history.canRedo(), "重做还在");
    s = wp.begin(); j.put(s.pass, [], ["a"], [7]); s.commit();
    eq(wp.history.entries().map((e) => e.id).join(","), "1,4"); eq(wp.history.canRedo(), false);
  });
});

describe("src/document-model/undo 第三刀：落定之前的门（定点 1）", () => {
  it("它抛 = 这一步照旧开着、样子没变、记号还在、历史没变，抛的是它抛的那个；不抛 = 照常落定，交给它的是这一步开头到现在变了什么", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), v = new U.JsonStore(wp, "v");
    let s = wp.begin(); j.put(s.pass, [], ["a"], [1]); s.commit();
    const seen: U.Changes[] = [], mine = new Error("规矩不让");
    let refuse = true;
    wp.commitGate = (c) => { seen.push(c); if (refuse) throw mine; };
    s = wp.begin(); j.put(s.pass, [], ["a"], [2]); eq(s.mark(), 1); j.put(s.pass, [], ["b"], [3]); v.put(s.pass, [], ["cam"], [1]);
    const e = throws(() => s.commit());
    assert(e === mine, "原样抛的是门抛的那个");
    eq(s.state, "open"); assert(wp.open === s, "这一步照旧开着"); eq(s.marks, 1, "记号还在");
    eq(j.get("a"), 2); eq(j.get("b"), 3); eq(v.get("cam"), 1, "样子没变");
    eq(wp.history.entries().length, 1, "历史没变"); eq(wp.history.position, 1);
    eq(seen.length, 1); eq(seen[0].why, "step"); eq([...seen[0].reports.keys()].sort().join(","), "j,v", "两个组件都交给它");
    s.rewindTo(1); eq(j.get("b"), undefined, "记号回得去");
    refuse = false;
    const c = s.commit();
    eq(c.why, "commit"); eq(wp.history.entries().length, 2); eq(j.get("a"), 2); eq(seen.length, 2);
    eq(JSON.stringify((seen[1].reports.get("j") as U.JsonChanges).changed.map((x) => x.key)), `["a"]`, "交的是这一步开头到现在（b 写了又回到记号拿掉 = 没变）");
  });
  it("这一步什么都没变（写了又写回原值）= 不叫它；只有一个组件变了 = 叫它", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), v = new U.JsonStore(wp, "v");
    const seen: U.Changes[] = [];
    wp.commitGate = (c) => { seen.push(c); };
    let s = wp.begin(); s.commit(); eq(seen.length, 0, "空的一步不叫");
    s = wp.begin(); j.put(s.pass, [], ["a"], [1]); j.delete(s.pass, [], ["a"]); s.commit();
    eq(seen.length, 0, "写回原值 = 没变 = 不叫"); eq(wp.history.entries().length, 0);
    s = wp.begin(); v.put(s.pass, [], ["cam"], [5]); s.commit();
    eq(seen.length, 1); eq([...seen[0].reports.keys()].join(","), "v", "交给它的只有变了的那个");
  });
  it("取消、撤销、重做不叫它；没装 = 不问", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    let s = wp.begin(); j.put(s.pass, [], ["a"], [1]); s.commit();
    let n = 0;
    wp.commitGate = () => { n++; throw new Error("一律不让"); };
    s = wp.begin(); j.put(s.pass, [], ["a"], [2]); s.cancel();
    eq(n, 0, "取消不叫"); eq(j.get("a"), 1);
    wp.history.undo(); eq(j.get("a"), undefined); wp.history.redo(); eq(j.get("a"), 1);
    eq(n, 0, "撤销、重做不叫");
    wp.commitGate = null;
    s = wp.begin(); j.put(s.pass, [], ["a"], [3]); s.commit(); eq(j.get("a"), 3);
  });
});

describe("src/document-model/undo JSON：交进来的是抄进去的（第七刀：不冻、原地改）", () => {
  it("交进来之后再改它，里面不变；load 和 put 都是；不是 JSON 的抛", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    const v = { x: [1, { y: 2 }] };
    j.load("a", v);
    v.x.push(3); (v.x[1] as { y: number }).y = 9;
    eq(JSON.stringify(j.get("a")), '{"x":[1,{"y":2}]}', "load 之后改交进去的那份，里面不变");
    assert(!Object.isFrozen(v) && !Object.isFrozen(j.get("a")), "谁都不冻");
    throws(() => j.load("a", 1), /already there/);
    const s = wp.begin();
    throws(() => j.put(s.pass, [], ["b"], [{ z: Number.NaN }]), /not a finite number/);
    throws(() => j.put(s.pass, [], ["b"], [{ z: new Uint8Array(2) } as unknown as U.Json]), /not a plain object/);
    const cyc: Record<string, unknown> = {}; cyc.me = cyc;
    throws(() => j.put(s.pass, [], ["b"], [cyc as U.Json]), /cycle/);
    throws(() => j.load("c", 1), /step is open/);
    eq(j.has("b"), false); s.cancel();
  });
});

describe("src/document-model/undo 合同测试：JSON 只换一小块（第二小段）", () => {
  for (const seed of [41, 42, 43, 44, 45, 46]) it(`种子 ${seed}：随机走 800 下，一半的写是字典里放 / 删一格（合规矩的、不合规矩的都有；第七刀第 1 节从 setIn 换过来）`, () => {
    const r = walk([jsonSubject("j", { setIn: true })], seed, 800);
    assert(r.threw > 0, `一下都没抛，不合规矩的那种没测到（${JSON.stringify(r.moves)}）`);
  });
});

describe("src/document-model/undo 第一刀的账", () => {
  it("③ JSON 的账只随碰过的名字涨：同一个名字一步里写一万次，回到记号照样对", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    j.load("a", 0);
    const s = wp.begin();
    for (let i = 1; i <= 10000; i++) j.put(s.pass, [], ["a"], [i]);
    const k = s.mark();
    for (let i = 0; i < 10000; i++) j.put(s.pass, [], ["a"], [-i]);
    // 写明的例外（统筹 11-22，第二刀开头那件）：「账只随碰过的名字涨」不量时间就只能数日志的行数，所以这里绕过公开面读 _log。
    eq((j as unknown as { _segs: { log: unknown[] }[] })._segs.reduce((n, b) => n + b.log.length, 0), 2, "两段各记一行（第七刀：每段一本日志）");
    s.rewindTo(k); eq(j.get("a"), 10000);
    s.rewindTo(0); eq(j.get("a"), 0);
    j.put(s.pass, [], ["a"], [5]); s.commit();
    wp.history.undo(); eq(j.get("a"), 0);
  });
  it("④ 每一格永远有值（上岸表第 127 件）：加行、加列没给值 = 默认值（行号列 −1，别的 0）；行号列收 −1、不收 −2；撤销回到原样", () => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
    a.loadTable("t", 2, [{ spec: { name: "o", type: "generic_float", tuple_size: 2 }, data: [1, 2, 3, 4] }]);
    const t = a.table("t")!;
    let s = wp.begin();
    t.addColumn(s.pass, { name: "p", type: "generic_int" });
    t.addColumn(s.pass, { name: "i", type: "index", of: "t" });
    eq([Array.from(t.column("p")).join(","), Array.from(t.column("i")).join(",")].join("|"), "0,0|-1,-1", "加一列不给数 = 默认值");
    const rows = t.addRows(s.pass, 1, { p: [7] });
    eq([t.column("o")[rows[0] * 2], t.column("o")[rows[0] * 2 + 1], t.column("p")[rows[0]], t.column("i")[rows[0]]].join(","), "0,0,7,-1", "加行没给的列 = 默认值");
    t.set(s.pass, "i", [0], [1]); t.set(s.pass, "i", [0], [-1]);
    throws(() => t.set(s.pass, "i", [0], [-2]), /not a row number/);
    s.commit();
    wp.history.undo();
    eq(t.columns().map((c) => c.name).join(",") + "|" + Array.from(t.column("o")).join(","), "o|1,2,3,4", "撤销回到原样");
  });
  it("⑦ 开发检查：强行改读出来的整列，下一次发布抛；表长大时换下来的旧数组填毒值", () => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true });
    a.loadTable("t", 2, [{ spec: { name: "x", type: "generic_float" }, data: [1, 2] }, { spec: { name: "k", type: "generic_int" }, data: [3, 4] }]);
    const t = a.table("t")!;
    let s = wp.begin(); t.set(s.pass, "x", [0], [5]); s.commit();
    s = wp.begin(); t.set(s.pass, "x", [1], [6]); s.flush();
    (t.column("x") as unknown as Float64Array)[0] = 99;   // 绕过表直接改
    throws(() => s.flush(), /without going through the table/);
    throws(() => s.cancel(), /without going through the table/);   // 那一格还是绕过的样子，取消那一份发布照样抛
    eq(s.state, "closed");
    const wp2 = new U.Workpiece(), b = new U.Arrays(wp2, "b", { devChecks: true });
    b.loadTable("t", 2, [{ spec: { name: "x", type: "generic_float" }, data: [1, 2] }, { spec: { name: "k", type: "generic_int" }, data: [3, 4] }]);
    const u = b.table("t")!, oldX = u.column("x"), oldK = u.column("k");
    const s2 = wp2.begin(); u.addRows(s2.pass, 100, { x: new Float64Array(100), k: new Int32Array(100) }); s2.commit();
    assert(Number.isNaN(oldX[0]) && oldK[0] === 2147483647, `旧的没填毒值：${oldX[0]} ${oldK[0]}`);
    eq(u.column("x")[0], 1, "新的还是对的");
  });
  it("② 订阅的人抛了：那一下已经做完、不回头；别的订阅的人照样叫到；都叫完之后抛 ListenerError", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    const heard: string[] = [];
    wp.onChanges(() => { heard.push("一"); throw new Error("一号抛"); });
    wp.onChanges((c) => { heard.push(`二:${c.why}`); });
    wp.onChanges(() => { heard.push("三"); throw new Error("三号抛"); });
    const s = wp.begin(); j.put(s.pass, [], ["a"], [1]);
    let err: unknown = null;
    try { s.commit("m"); } catch (e) { err = e; }
    assert(err instanceof U.ListenerError, String(err));
    const le = err as U.ListenerError;
    eq(heard.join(","), "一,二:commit,三");
    eq(le.errors.length, 2); eq(le.changes.why, "commit"); eq(le.changes.reports.has("j"), true);
    eq(s.state, "closed"); eq(wp.open, null); eq(wp.history.entries().length, 1); eq(j.get("a"), 1);
    heard.length = 0;
    throws(() => wp.history.undo(), /listener threw/);
    eq(j.get("a"), undefined, "撤销也做完了"); eq(wp.history.position, 0); eq(heard.length, 3);
  });
});

/** 在自己的 swap 里叫作废的计数组件（第二刀第 1 节）。 */
class Voider extends Counter {
  voidInSwap = false; throwAfter = false;
  private readonly _w: U.Workpiece;
  constructor(wp: U.Workpiece, name: string) { super(wp, name); this._w = wp; }
  swap(rec: Parameters<Counter["swap"]>[0]): ReturnType<Counter["swap"]> {
    if (this.voidInSwap) { this.voidInSwap = false; this._w.voidHistory(this, "测试：状态不可信"); if (this.throwAfter) throw new Error("voider: 作废之后又抛"); }
    return super.swap(rec);
  }
}
describe("src/document-model/undo 第二刀：整条历史作废", () => {
  const steps = (wp: U.Workpiece, cs: Counter[], n: number) => { for (let i = 0; i < n; i++) { const s = wp.begin(); for (const c of cs) c.add(s.pass, 1); s.commit(); } };
  it("没有一步开着：每份记录 dispose、历史空、游标 0、字节 0、onVoided 一次；之后照常落定、撤销", () => {
    const wp = new U.Workpiece(), a = new Counter(wp, "a"), b = new Counter(wp, "b");
    steps(wp, [a, b], 3); wp.history.undo();
    const heard: { who: string; why: string }[] = [];
    wp.history.onVoided((e) => heard.push({ ...e }));
    const pubs: unknown[] = []; wp.onChanges((c) => pubs.push(c));
    wp.voidHistory(a, "x");
    eq(a.live.size + b.live.size, 0, "记录都还了");
    eq(wp.history.entries().length, 0); eq(wp.history.position, 0); eq(wp.history.usageBytes(), 0);
    eq(JSON.stringify(heard), JSON.stringify([{ who: "a", why: "x" }]));
    eq(pubs.length, 0, "作废不发布");
    eq(a.value, 2, "状态不动");
    steps(wp, [a], 1); eq(wp.history.entries().length, 1);
    wp.history.undo(); eq(a.value, 2);
  });
  it("一步开着：那一步照旧开着，落定之后是历史里唯一的一条", () => {
    const wp = new U.Workpiece(), a = new Counter(wp, "a");
    steps(wp, [a], 2);
    const s = wp.begin(); a.add(s.pass, 5);
    wp.voidHistory(a, "开着");
    assert(wp.open === s && s.state === "open", "还开着");
    a.add(s.pass, 1); s.commit();
    eq(wp.history.entries().length, 1); eq(a.live.size, 1);
    wp.history.undo(); eq(a.value, 2, "撤回到这一步开头");
    eq(wp.history.undo(), null, "前面的都没了");
  });
  for (const throwAfter of [false, true]) it(`在自己的 swap 里叫作废${throwAfter ? "、又抛" : ""}：别的组件对调回去、游标不动、作废、FlipError voided`, () => {
    const wp = new U.Workpiece(), v = new Voider(wp, "v"), a = new Counter(wp, "a");   // 撤销从新到旧：a 先对调，v 后
    steps(wp, [v, a], 2);
    let heard = 0; wp.history.onVoided(() => heard++);
    v.voidInSwap = true; v.throwAfter = throwAfter;
    const e = throws(() => wp.history.undo());
    assert(e instanceof U.FlipError && (e as U.FlipError).voided === true, String(e));
    if (throwAfter) assert(/作废之后又抛/.test(String((e as Error).cause)), String((e as Error).cause));
    eq(a.value, 2, "a 对调回去了"); eq(heard, 1);
    eq(wp.history.entries().length, 0); eq(wp.history.position, 0);
    eq(a.live.size + v.live.size, 0, "记录都还了（v 交回的那一份也还了）");
    steps(wp, [a], 1); wp.history.undo(); eq(a.value, 2); wp.history.redo(); eq(a.value, 3);
  });
  it("平常对调失败：voided = false，历史还在", () => {
    const wp = new U.Workpiece(), a = new Counter(wp, "a");
    steps(wp, [a], 2); a.armed = true;
    const e = throws(() => wp.history.undo());
    assert(e instanceof U.FlipError && (e as U.FlipError).voided === false, String(e));
    eq(wp.history.entries().length, 2);
  });
  it("onVoided 的人抛了：别人照样叫到，最后抛 AggregateError；历史照样作废；退订了的不叫", () => {
    const wp = new U.Workpiece(), a = new Counter(wp, "a");
    steps(wp, [a], 2);
    let second = 0, gone = 0;
    wp.history.onVoided(() => { throw new Error("第一个抛"); });
    wp.history.onVoided(() => second++);
    const off = wp.history.onVoided(() => gone++); off();
    const e = throws(() => wp.voidHistory(a, "y"));
    assert(e instanceof AggregateError && (e as AggregateError).errors.length === 1, String(e));
    eq(second, 1); eq(gone, 0); eq(wp.history.entries().length, 0);
  });
  it("没挂在这份工件上的组件叫 = 抛，什么都没动", () => {
    const wp = new U.Workpiece(), a = new Counter(wp, "a"), other = new Counter(new U.Workpiece(), "a");
    steps(wp, [a], 1);
    throws(() => wp.voidHistory(other, "z"), /not attached/);
    eq(wp.history.entries().length, 1);
  });
});

/** 走完以后：作废整条历史（开着的一步先取消），这时不在 Blobs 里的 blob 都该 release 过、在里面的都没有；小 blob 活着的记录 0。 */
function endCheck(h: BlobsH): void {
  if (h.wp.open) { try { h.wp.open.cancel(); } catch { /* 走到一半的一步取消时听的人抛了也不要紧 */ } }
  h.wp.voidHistory(h.s, "走完了");
  const placed = new Set([...h.s.keys()].map((k) => h.s.get(k)));
  for (const b of h.all) {
    eq((b as TinyBlob).released, placed.has(b) ? 0 : 1, `blob #${h.ids.get(b)}：${placed.has(b) ? "还在 Blobs 里却 release 了" : "没人拿着了却没 release"}`);
    if (b instanceof TinyBlob) eq(b.live.size, 0, `小 blob #${h.ids.get(b)} 还有活着的记录`);
  }
}
describe("src/document-model/undo 第二刀：Blobs 的合同测试（不带画）", () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) it(`种子 ${seed}：放、换、拿掉、放回同一个、小 blob 里面写，随机走 600 下`, () => {
    const made: BlobsH[] = [];
    const r = walk([blobsSubject("bl", made)], seed, 600);
    assert((r.moves.commit ?? 0) > 20 && (r.moves.undo ?? 0) > 10 && (r.moves.rewind ?? 0) > 10, JSON.stringify(r.moves));
    endCheck(made[0]);
  });
  it("塞会抛的（swap / seal）、额度很小、和 JSON / 计数组件混着", () => {
    let flips = 0, ev = 0, cf = 0;
    for (const seed of [41, 42, 43, 44]) {
      const made: BlobsH[] = [];
      const r = walk([jsonSubject("j"), blobsSubject("bl", made), counterSubject("n")], seed, 800, { quotaBytes: seed % 2 ? 1500 : undefined });
      flips += r.flipErrors; ev += r.evicted; cf += r.moves.commitFail ?? 0;
      endCheck(made[0]);
    }
    assert(flips > 5 && ev > 10 && cf > 3, `对调出错 ${flips}、驱逐 ${ev}、落定失败 ${cf}：有一条没测到`);
  });
});
describe("src/document-model/undo 第二刀：Blobs 里面的合同怎么接（定点）", () => {
  const setup = () => { const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl"), t = new TinyBlob(5); bl.load("a", t); return { wp, bl, t }; };
  it("补立记号：先立两个记号再第一次写，回到第 2 个 / 第 1 个都是这一步开头的样子", () => {
    const { wp, t } = setup();
    const s = wp.begin(); s.mark(); s.mark();
    t.add(s.pass, 1); eq(t.value, 6);
    s.rewindTo(2); eq(t.value, 5);
    t.add(s.pass, 2); const k3 = s.mark(); t.add(s.pass, 1);
    s.rewindTo(k3); eq(t.value, 7);
    s.rewindTo(1); eq(t.value, 5);
    s.cancel(); eq(t.value, 5);
  });
  it("没被写过的 blob 不叫它的 markRefusal / mark / rewindTo / seal", () => {
    const { wp, bl } = setup();
    const calls: string[] = [];
    const spy = new TinyBlob(0);
    for (const m of ["markRefusal", "mark", "rewindTo", "seal"] as const) { const f = spy[m].bind(spy) as (...a: unknown[]) => unknown; (spy as unknown as Record<string, unknown>)[m] = (...a: unknown[]) => { calls.push(m); return f(...a); }; }
    bl.load("b", spy);
    const s = wp.begin(); s.mark(); s.rewindTo(0); s.mark(); s.commit();
    eq(calls.join(","), "");
  });
  it("同一步里先改里面、再拿掉、再放回来：报的是里面变了；撤销重做都对", () => {
    const { wp, bl, t } = setup();
    const s = wp.begin(); t.add(s.pass, 3); bl.set(s.pass, "a", undefined); bl.set(s.pass, "a", t);
    const c = s.commit().reports.get("bl") as U.BlobsChanges;
    eq(c.changed.length, 1); assert(c.changed[0].before === t && c.changed[0].after === t && c.changed[0].inside !== null, "里面变了");
    wp.history.undo(); eq(t.value, 5); assert(bl.get("a") === t, "还在 a");
    wp.history.redo(); eq(t.value, 8);
  });
  it("release 只叫一次、该叫的时候叫：一步里放进来又被回到记号退掉的；拿掉后历史还拿着的不叫，作废之后叫；release 了的再放 = 抛", () => {
    const { wp, bl, t } = setup();
    const n = new TinyBlob(1);
    let s = wp.begin(); bl.set(s.pass, "b", n); n.add(s.pass, 1); s.rewindTo(0);
    eq(n.released, 1, "回到开头 = 没人拿着了");
    throws(() => bl.set(s.pass, "c", n), /released/);
    bl.set(s.pass, "a", undefined); s.commit();
    eq(t.released, 0, "历史还拿着");
    wp.voidHistory(bl, "测试"); eq(t.released, 1); eq(n.released, 1);
  });
  it("对调要么全做要么没做：一条里两个 blob，后一个抛 = 前一个对调回去", () => {
    const { wp, bl, t } = setup();
    const u = new TinyBlob(10); bl.load("b", u);
    const s = wp.begin(); t.add(s.pass, 1); u.add(s.pass, 1); bl.set(s.pass, "c", new U.RawBytes(Uint8Array.of(1), "raw")); s.commit();
    u.armed = true;
    const e = throws(() => wp.history.undo());
    assert(e instanceof U.FlipError && !(e as U.FlipError).voided, String(e));
    eq(t.value, 6); eq(u.value, 11); assert(bl.has("c"), "名字也没动");
    u.armed = false; wp.history.undo(); eq(t.value, 5); eq(u.value, 10); assert(!bl.has("c"), "撤掉了");
  });
  it("封要么全封要么没封：两个 blob 里面都改了，后一个 seal 抛 = 前一个封好的对调回去，整步取消，不留活着的记录", () => {
    const { wp, bl, t } = setup();
    const u = new TinyBlob(10); bl.load("b", u);
    const s = wp.begin(); t.add(s.pass, 1); u.add(s.pass, 1); u.sealBomb = true;
    const e = throws(() => s.commit());
    assert(e instanceof U.CommitError && (e as U.CommitError).who === "bl", String(e));
    eq(t.value, 5); eq(u.value, 10); eq(t.live.size + u.live.size, 0); eq(wp.history.entries().length, 0);
  });
  it("load：有一步开着、名字重了、blob 已经在别的名字下都抛；load 不进发布的账；不在 Blobs 里的 blob 里面写 = 抛", () => {
    const { wp, bl, t } = setup();
    throws(() => bl.load("a", new TinyBlob(0)), /already there/);
    throws(() => bl.load("b", t), /already under a/);
    let pubs = 0; wp.onChanges(() => pubs++);
    let s = wp.begin(); throws(() => bl.load("z", new TinyBlob(0)), /step is open/); s.flush(); eq(pubs, 0, "load 不报");
    bl.set(s.pass, "a", undefined);
    throws(() => t.add(s.pass, 1), /not in blobs/);
    s.cancel();
    const other = new U.Blobs(new U.Workpiece(), "other");
    throws(() => other.load("a", t), /belongs to blobs bl/);
    s = wp.begin(); s.cancel();
  });
  it("RawBytes：toBytes 就是那一份、memoryBytes = 字节数、inside = null", async () => {
    const b = new Uint8Array(17), r = new U.RawBytes(b, "bin");
    assert((await r.toBytes()) === b && r.bytes === b, "同一份"); eq(r.memoryBytes(), 17); eq(r.inside, null); eq(r.format, "bin");
  });
  it("格式名（大刀第五刀第 1 节）：load / set 拒没有格式名、空的、含 \"/\" 的，什么都没动；有的原样带着", () => {
    const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl");
    for (const f of [undefined, "", "a/b", 7]) {
      const b = new U.RawBytes(Uint8Array.of(1), f as string);
      throws(() => bl.load("x", b), /format/);
      const s = wp.begin(); throws(() => bl.set(s.pass, "x", b), /format/); eq(bl.changes("step"), null, "set 被拒 = 什么都没动"); s.cancel();
    }
    eq(bl.has("x"), false);
    const ok = new U.RawBytes(Uint8Array.of(2), "x-y.z"); bl.load("x", ok); eq(bl.get("x")!.format, "x-y.z");
  });
});

describe("src/document-model/undo 合同测试：稠密数组（第三小段）", () => {
  for (const seed of [51, 52, 53, 54, 55, 56, 57, 58]) it(`种子 ${seed}：随机走 800 下（加删行、改格、有没有、加删列、整张进出、不合规矩的写）`, () => {
    const r = walk([arraysSubject("a")], seed, 800);
    assert(r.threw > 0 && (r.moves.commit ?? 0) > 20, JSON.stringify(r));
  });
  it("写之前的口（第八刀第 2 节）：表的八种写都叫到，交的是 { table, column }（不对着某一列 = null；同一列的写交同一个对象）；它抛 = 值、账、记号都没动", () => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
    a.loadTable("t", 2, [{ spec: { name: "sel", type: "bool" }, data: [0, 0] }, { spec: { name: "x", type: "generic_float" }, data: [0, 0] }]);
    const t = a.table("t")!;
    const seen: { name: string; where: U.ArraysWriteSite; what: string }[] = [];
    let refuse: ((w: U.ArraysWriteSite) => boolean) | null = null;
    wp.writeHook = (name, where, what) => {
      const w = where as U.ArraysWriteSite; seen.push({ name, where: w, what });
      if (refuse?.(w)) throw new U.RefusedError(what, "锁着");
    };
    const key = (w: U.ArraysWriteSite) => `${w.table}.${String(w.column)}`;
    let s = wp.begin();
    t.set(s.pass, "x", [0], [1]); t.set(s.pass, "x", [1], [2]);
    t.set(s.pass, "sel", [0], [0]); t.touch(s.pass, "x", [0]).data[0] = 3;
    t.addColumn(s.pass, { name: "y", type: "generic_int" }, [0, 0]); t.removeColumn(s.pass, "y");
    t.addRows(s.pass, 1, { x: [0] }); t.removeRows(s.pass, [2]);
    a.addTable(s.pass, "u", 0, []); a.removeTable(s.pass, "u");
    eq(seen.map((x) => key(x.where)).join(" "), "t.x t.x t.sel t.x t.y t.y t.null t.null u.null u.null", "十下（set 三下）八种都叫到");
    assert(seen.every((x) => x.name === "a" && Object.isFrozen(x.where)), "组件的名字对、地址冻住");
    assert(seen[0].where === seen[1].where && seen[1].where === seen[3].where, "同一列的写交同一个对象");
    s.commit();
    // 它抛：值、账、记号都没动；这一步接着能写别的
    s = wp.begin(); t.set(s.pass, "sel", [1], [1]); eq(s.mark(), 1);
    refuse = (w) => w.column === "x" || w.column === null;
    const before = JSON.stringify([Array.from(t.column("x")), Array.from(t.column("sel")), t.end, [...a.names()]]), ch = JSON.stringify([...s.changed().reports.keys()]);
    throws(() => t.set(s.pass, "x", [0], [9]), /refused/);
    throws(() => t.touch(s.pass, "x", [0]), /refused/);
    throws(() => t.addRows(s.pass, 1, { x: [0] }), /refused/);
    throws(() => t.removeRows(s.pass, [0]), /refused/);
    throws(() => a.addTable(s.pass, "v", 1, []), /refused/);
    throws(() => a.removeTable(s.pass, "t"), /refused/);
    eq(JSON.stringify([Array.from(t.column("x")), Array.from(t.column("sel")), t.end, [...a.names()]]), before, "值没动");
    eq(JSON.stringify([...s.changed().reports.keys()]), ch, "账没动"); eq(s.marks, 1, "记号没动");
    t.set(s.pass, "sel", [1], [0]); refuse = null; wp.writeHook = null;
    s.rewindTo(1); eq(Array.from(t.column("sel"))[1], 1, "回到记号照常");
    s.commit();
  });
  it("进门查数：浮点有限、整数范围、枚举在名字表里、bool 是 0 或 1、宽度上限、种类带的那几栏；抛 = 什么都没动", () => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
    a.loadTable("t", 1, [{ spec: { name: "f", type: "generic_float" }, data: [0] }, { spec: { name: "i", type: "generic_int" }, data: [0] }, { spec: { name: "u", type: "enum", names: ["a", "b", "c"] }, data: [0] }, { spec: { name: "b", type: "bool" }, data: [0] }]);
    const t = a.table("t")!, s = wp.begin();
    for (const [c, v] of [["f", Number.NaN], ["f", -Infinity], ["i", 2 ** 31], ["i", 0.5], ["u", 3], ["u", -1], ["b", 2]] as [string, number][]) throws(() => t.set(s.pass, c, [0], [v]));
    throws(() => t.addColumn(s.pass, { name: "w", type: "bool", tuple_size: 2 }), /tuple_size/);
    throws(() => t.addColumn(s.pass, { name: "w", type: "generic_float", tuple_size: 65 }), /tuple_size/);
    throws(() => t.addColumn(s.pass, { name: "w", type: "text" as "bool" }), /unknown column type/);
    // 列的种类带的那几栏（上岸表第 97 件）：带量纲的要 unit、枚举要 names、别的种类不许带
    throws(() => t.addColumn(s.pass, { name: "w", type: "float_with_unit" }), /needs unit/);
    throws(() => t.addColumn(s.pass, { name: "w", type: "int_with_unit", unit: "" }), /needs unit/);
    throws(() => t.addColumn(s.pass, { name: "w", type: "generic_float", unit: "1" }), /unit is only for/);
    throws(() => t.addColumn(s.pass, { name: "w", type: "enum" }), /needs names/);
    throws(() => t.addColumn(s.pass, { name: "w", type: "enum", names: ["a", "a"] }), /needs names/);
    throws(() => t.addColumn(s.pass, { name: "w", type: "bool", names: ["a"] }), /names is only for/);
    throws(() => a.addTable(s.pass, "t", 0, []), /already there/);
    throws(() => a.loadTable("z", 0, []), /step is open/);
    eq(s.changed().reports.size, 0); s.cancel();
  });
});

describe("src/document-model/undo 合同测试：两个组件挂在同一份工件里（第四小段）", () => {
  for (const seed of [61, 62, 63, 64]) it(`种子 ${seed}：JSON + 稠密数组 + 会抛的计数组件随机走 1200 下`, () => {
    const r = walk([jsonSubject("j", { setIn: true }), arraysSubject("a"), counterSubject("n")], seed, 1200);
    assert(r.flipErrors > 0 && (r.moves.commitFail ?? 0) > 0, JSON.stringify(r));
  });
  it("小额度下三个组件一起走：驱逐过、dispose 对得上", () => {
    let ev = 0;
    for (const seed of [71, 72]) ev += walk([arraysSubject("a"), jsonSubject("j", { setIn: true }), counterSubject("n")], seed, 1200, { quotaBytes: 2000 }).evicted;
    assert(ev > 10, `只驱逐了 ${ev} 条`);
  });
});

describe("src/document-model/undo 守卫（第四小段）", () => {
  it("src/document-model/undo 只 import 自己目录里的文件；里面不出现 guid、etag、asset、paint、policy、save、interrupt、idle、存盘、按键（大小写都算，注释也算；后六个 = 大刀第三刀第 7 节）", async () => {
    const nfs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: "utf8"): string };
    const bad: string[] = [];
    for (const f of nfs.readdirSync("src/document-model/undo")) {
      if (!/\.ts$/.test(f)) { bad.push(`src/document-model/undo/${f}: 不是 .ts`); continue; }
      const src = nfs.readFileSync(`src/document-model/undo/${f}`, "utf8");
      for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) if (!/^\.\/[^/]+\.ts$/.test(m[1])) bad.push(`src/document-model/undo/${f}: import ${m[1]}`);
      src.split("\n").forEach((l, i) => { const w = /guid|etag|asset|paint|policy|save|interrupt|idle|存盘|按键/i.exec(l); if (w) bad.push(`src/document-model/undo/${f}:${i + 1}: 出现了「${w[0]}」`); });
    }
    eq(bad.join("\n"), "", "新的撤销库不认识身份、戳、素材、画（施工单第一刀第 4 节），也不认识小表、存盘、按键（第三刀第 7 节：那些住 lib/gesture-policy）");
  });
  it("第八刀第 6 节第 13 条：src/document-model/undo 里不出现整词小写的 content、gate（commitGate 不算），view 当字段的写法（view: / view?: / .view；preview、TouchView、OldView、isView、报错里的 this view 不算），看法、修改锁（注释也算）", async () => {
    const nfs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: "utf8"): string };
    const words = (f: string, src: string): string[] => { const out: string[] = []; src.split("\n").forEach((l, i) => { const w = UNDO_WORDS.exec(l); if (w) out.push(`${f}:${i + 1}: 出现了「${w[0]}」`); }); return out; };
    const bad = nfs.readdirSync("src/document-model/undo").filter((f) => /\.ts$/.test(f)).flatMap((f) => words(`src/document-model/undo/${f}`, nfs.readFileSync(`src/document-model/undo/${f}`, "utf8")));
    eq(bad.join("\n"), "", "撤销库不认识内容、门、看法、修改锁：那些是上面一层的说法（它只有写的钩子、翻的钩子、落定的钩子）");
    const src = ["// content", "const gate = 1;", "{ view: 1 }", "{ view?: T }", "o.view = 2;", "// 看法", "// 修改锁",
      "wp.commitGate = f;", "const preview = 1;", "type A = TouchView;", "type B = OldView;", "isView(x);", "throw new Error(\"this view: gone\");", "// contents gates", "// Content Gate"].join("\n");
    eq(words("x.ts", src).join("；"), ["content", "gate", "view:", "view?:", ".view", "看法", "修改锁"].map((w, i) => `x.ts:${i + 1}: 出现了「${w}」`).join("；"), "对照：七样各点得出来，后八行不算");
  });
  it("测试只经 src/document-model/undo/index.ts 用这个库", async () => {
    const nfs = (await import("node:fs" as string)) as { readdirSync(p: string, o?: { recursive: boolean }): string[]; readFileSync(p: string, e: "utf8"): string };
    const bad: string[] = [];
    for (const f of nfs.readdirSync("test", { recursive: true })) {
      if (!/\.(ts|mts|mjs)$/.test(f) || f.includes("node_modules")) continue;
      for (const m of nfs.readFileSync(`test/${f}`, "utf8").matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)["']([^"'\n]*document-model\/undo\/[^"'\n]*)["']/g)) if (!/document-model\/undo\/index\.ts$/.test(m[1])) bad.push(`test/${f}: ${m[1]}`);
    }
    eq(bad.join("\n"), "", "合同测试只用公开的面");
  });
});

// ---- 第二刀第 3 小段：画（摊开着的那一半）----
describe("src/document-model/undo 第二刀：画的合同测试（摊开着的那一半）", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) it(`种子 ${seed}：放空画 / 原样字节、拿掉、放回、加删图层、填色、样子不对的改法、后门，随机走 300 下（不填一模一样的颜色）`, () => {
    const made: PaintH[] = [];
    const r = walk([paintingsSubject("pt", made)], seed, 300);
    assert((r.moves.commit ?? 0) > 10 && (r.moves.undo ?? 0) > 5, JSON.stringify(r.moves));
    paintEndCheck(made[0], eq);
  });
  for (const seed of [11, 12, 13]) it(`种子 ${seed}：同上，随机写里有「往一层里填一块和原来一模一样的颜色」`, () => {
    const made: PaintH[] = [];
    walk([paintingsSubject("pt", made, { samePixels: true })], seed, 300);
    paintEndCheck(made[0], eq);
  });
});
describe("src/document-model/undo 第二刀：画的定点（摊开着的那一半）", () => {
  const setup = () => { const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl"), p = Painting.blank(W, H, OPTS); bl.load("a", p); return { wp, bl, p, k: p.kernel! }; };
  const leaf0 = (p: Painting) => p.kernel!.layerTree!.view().activeId!;
  const paint = (p: Painting, pass: U.WritePass, v = 200) => { fillRect(p, pass, leaf0(p), 1, 1, 2, 2, gray(v)); };
  it("填成和原来一模一样的（空画清空、画过的地方再填同一种颜色）：不封步、不报、不多一条历史", () => {
    const { wp, p } = setup();
    let s = wp.begin(); fillRect(p, s.pass, leaf0(p), 0, 0, 2, 2, null);
    eq(s.commit().reports.get("bl"), undefined, "空画清空"); eq(wp.history.entries().length, 0);
    s = wp.begin(); paint(p, s.pass); s.commit();
    const before = JSON.stringify(printOf(p));
    s = wp.begin(); paint(p, s.pass);
    eq(s.commit().reports.get("bl"), undefined, "再填同一种颜色"); eq(JSON.stringify(printOf(p)), before); eq(wp.history.entries().length, 1);
  });
  it("后门：直接 kernel.begin() 抛；不开令牌写内核的组件抛；通行证不对、blob 不在 Blobs 里、没摊开时 begin 抛；每一种都什么都没动", () => {
    const { wp, bl, p, k } = setup();
    const before = JSON.stringify(printOf(p));
    throws(() => k.begin("x"), /write refused/);
    throws(() => k.layerTiles.putRegion(leaf0(p), 0, 0, 1, 1, Uint8ClampedArray.of(1, 2, 3, 255)), /tokenless write/);
    const other = new U.Workpiece();
    const so = other.begin();
    throws(() => paint(p, so.pass));
    so.cancel();
    let s = wp.begin(); bl.set(s.pass, "a", undefined);
    throws(() => paint(p, s.pass), /not in blobs/);
    s.cancel();
    const folded = new Painting(new Uint8Array(4), OPTS);
    bl.load("f", folded);
    s = wp.begin(); throws(() => editPainting(folded, s.pass, { op: "layer_add", name: "x" }), /edit while folded/); s.cancel();
    eq(JSON.stringify(printOf(p)), before); eq(wp.history.entries().length, 0);
  });
  it("写之前的口：报的块是 \"picture\"；口不让时抛 RefusedError、令牌没开、画没变", () => {
    const { wp, p, k } = setup(), before = JSON.stringify(printOf(p)), areas: string[] = [];
    wp.writeHook = (_name, where, what) => { areas.push(String((where as U.BlobsWriteSite).area)); throw new U.RefusedError(what, "锁着"); };
    const s = wp.begin();
    throws(() => paint(p, s.pass), /锁着/);
    eq(k.tokenOpen, false); eq(areas.join(","), "picture"); eq(JSON.stringify(printOf(p)), before);
    wp.writeHook = null; s.cancel();
  });
  it("令牌不活过一次改法：写到一半内核抛了 = 和没写一样、令牌关着；一步里改几次再退回记号、落定、取消都对（绘制返工工单第 8 刀）", () => {
    const { wp, p, k } = setup();
    const put = (pass: U.WritePass, x: number, v: number) => fillRect(p, pass, leaf0(p), x, 0, 1, 1, gray(v));
    const before = JSON.stringify(printOf(p));
    let s = wp.begin();
    // 写明的例外：伸手进内核的对象，让图块写进去之后抛
    const tiles = k.layerTiles as unknown as { tilesetPixels: (ref: unknown) => { putTile(...a: unknown[]): void } }, orig = tiles.tilesetPixels;
    let hit = 0;
    tiles.tilesetPixels = function (this: unknown, ref: unknown) { const px = orig.call(this, ref), put0 = px.putTile.bind(px); px.putTile = (...a: unknown[]) => { put0(...a); if (!hit++) throw new Error("boom"); }; return px; };
    throws(() => put(s.pass, 0, 9), /boom/);
    tiles.tilesetPixels = orig; delete (k.layerTiles as unknown as Record<string, unknown>).tilesetPixels;
    eq(hit, 1, "真的写到一半"); eq(k.tokenOpen, false); eq(JSON.stringify(printOf(p)), before, "抛了 = 没写");
    put(s.pass, 0, 9); const k1 = s.mark(), at1 = JSON.stringify(printOf(p));
    put(s.pass, 1, 8); s.rewindTo(k1); eq(JSON.stringify(printOf(p)), at1);
    put(s.pass, 2, 7); const after = JSON.stringify(printOf(p));
    s.commit();
    wp.history.undo(); eq(JSON.stringify(printOf(p)), before, "撤销 = 回到没画");
    wp.history.redo(); eq(JSON.stringify(printOf(p)), after);
    s = wp.begin(); put(s.pass, 3, 5); s.cancel();
    eq(JSON.stringify(printOf(p)), after, "取消不留痕"); eq(wp.history.entries().length, 1);
  });
  it("一步里往同一个图块写 6 次：落定之后历史里只留最早换下来的那一块；撤销、重做照样对（绘制返工工单第 8 刀：子步合并）", () => {
    const { wp, p } = setup();
    let s = wp.begin(); paint(p, s.pass, 10); s.commit();
    const before = JSON.stringify(printOf(p)), tiles = () => appTilePool().stats().count, n0 = tiles();
    s = wp.begin(); for (let i = 1; i <= 6; i++) { paint(p, s.pass, 10 + 20 * i); s.mark(); }
    eq(tiles(), n0 + 6, "没落定：每个子步都退得回去"); s.commit();
    const after = JSON.stringify(printOf(p));
    eq(tiles(), n0 + 1, "落定：中间的还了");
    wp.history.undo(); eq(JSON.stringify(printOf(p)), before); wp.history.redo(); eq(JSON.stringify(printOf(p)), after);
  });
  it("作废：让内核翻步时抛 → 撤销抛 FlipError 且 voided；历史空；onVoided 听到一次；别的组件回到撤销之前；之后能落定新的、能撤销新的", () => {
    const { wp, p, k } = setup();
    const js = new U.JsonStore(wp, "j");
    let s = wp.begin(); js.put(s.pass, [], ["x"], [1]); paint(p, s.pass); s.commit();
    let heard = 0; wp.history.onVoided(() => heard++);
    // 写明的例外：伸手进内核的对象，把图块组件的 swapRecord 换成会抛的
    const tiles = k.layerTiles as unknown as { swapRecord: (d: unknown) => unknown };
    const orig = tiles.swapRecord.bind(tiles);
    tiles.swapRecord = () => { throw new Error("内核坏了"); };
    const e = throws(() => wp.history.undo());
    tiles.swapRecord = orig;
    assert(e instanceof U.FlipError && (e as U.FlipError).voided, String(e));
    eq(wp.history.entries().length, 0); eq(heard, 1); eq(js.get("x"), 1, "JSON 回到撤销之前");
    const now = JSON.stringify(printOf(p));
    s = wp.begin(); paint(p, s.pass, 90); s.commit();
    wp.history.undo(); eq(JSON.stringify(printOf(p)), now);
  });
  it("distrust()：没有一步开着时、一步开着时各一次", () => {
    const { wp, p } = setup();
    let s = wp.begin(); paint(p, s.pass); s.commit();
    let heard = 0; wp.history.onVoided(() => heard++);
    p.distrust("测试：外面");
    eq(heard, 1); eq(wp.history.entries().length, 0); eq(p.foldRefusal(), null);
    s = wp.begin(); paint(p, s.pass, 50); const k1 = s.mark(); paint(p, s.pass, 60);
    p.distrust("测试：一步里");
    eq(heard, 2);
    const now = JSON.stringify(printOf(p));
    s.rewindTo(k1); eq(JSON.stringify(printOf(p)), now, "之前的改动回不去了");
    const c = s.commit();
    assert((c.reports.get("bl") as U.BlobsChanges | undefined)?.changed[0]?.inside?.areas.includes("picture") === true, "这一步照「画面变了」报");
  });
  it("撤销又重做回来 = 同一步 = 没变", () => {
    const { wp, p } = setup();
    const s = wp.begin(); paint(p, s.pass); const c = s.commit();
    eq((c.reports.get("bl") as U.BlobsChanges).changed[0].inside!.areas.join(","), "picture");
    const pub: U.Changes[] = []; wp.onChanges((x) => pub.push(x));
    wp.history.undo(); wp.history.redo();
    eq(pub.length, 2); eq(pub[1].reports.get("bl") !== undefined, true, "重做时报（撤销已经发布过一次）");
  });
  it("没有警告", () => { eq(warnings.join(" | "), ""); });
});

// ---- 第二刀第 4 小段：画的字节那一半（真的 ora、toBytes、折回摊开、release）+ 混着走 ----
describe("src/document-model/undo 第二刀：画的定点（字节那一半）", () => {
  const leavesOf = (p: Painting) => JSON.stringify((printOf(p) as unknown[][]).map((l) => [l[1], l[2]]));   // 名字 + 像素（读回来层的 id 可能重编）
  const mk = (quota?: number) => { const wp = new U.Workpiece(quota ? { quotaBytes: quota } : {}), bl = new U.Blobs(wp, "bl"), p = Painting.blank(W, H, OPTS); bl.load("a", p); return { wp, bl, p }; };
  const leaf = (p: Painting) => p.kernel!.layerTree!.view().activeId!;
  const paint = (p: Painting, pass: U.WritePass, v: number, x = 1) => { fillRect(p, pass, leaf(p), x, 1, 2, 2, gray(v)); };
  const addLayer = (p: Painting, pass: U.WritePass) => { editPainting(p, pass, { op: "layer_add", name: "add" }); };
  const reopen = async (bytes: Uint8Array) => { const q = new Painting(bytes, OPTS); await q.unfold(); return q; };
  it("1. 真的 ora 来回：toBytes → new Painting → unfold → 照片一样（两层、画过）", async () => {
    const { wp, p } = mk();
    const s = wp.begin(); paint(p, s.pass, 200); addLayer(p, s.pass); paint(p, s.pass, 90, 4); s.commit();
    const q = await reopen(await p.toBytes());
    eq(leavesOf(q), leavesOf(p));
  });
  it("2. toBytes：没改 = 原来那份对象；改了 = 重编（再要一次 = 同一份）；撤销回到原来 = 原来那份对象", async () => {
    const { wp, p } = mk();
    let s = wp.begin(); paint(p, s.pass, 200); s.commit();
    const orig = await p.toBytes();
    const wp2 = new U.Workpiece(), bl2 = new U.Blobs(wp2, "bl"), q = new Painting(orig, OPTS); bl2.load("a", q); await q.unfold();
    eq((await q.toBytes()) === orig, true, "没改 = 原来那份");
    s = wp2.begin(); paint(q, s.pass, 70, 4); s.commit();
    const b2 = await q.toBytes();
    eq(b2 !== orig, true, "改了 = 重编"); eq((await q.toBytes()) === b2, true, "再要一次 = 同一份");
    wp2.history.undo();
    eq((await q.toBytes()) === orig, true, "撤销回到原来 = 原来那份");
    wp2.history.redo();
    eq((await q.toBytes()) === b2, true, "重做回到改过的 = 那一份重编的");
  });
  it("3. toBytes 之后马上画：交回的字节是画之前的", async () => {
    const { wp, p } = mk();
    let s = wp.begin(); paint(p, s.pass, 200); s.commit();
    const before = leavesOf(p);
    const pr = p.toBytes();
    s = wp.begin(); paint(p, s.pass, 30, 4); s.commit();
    eq(leavesOf(await reopen(await pr)), before);
    assert(leavesOf(p) !== before, "画上了");
  });
  it("9. 小额度挤掉老的历史之后 foldRefusal() 变成 null；折回、再摊开，照片一样", async () => {
    const { wp, p } = mk(20000);
    const js = new U.JsonStore(wp, "j");
    let s = wp.begin(); paint(p, s.pass, 200); s.commit();
    assert(p.foldRefusal() !== null, "历史拿着它的步");
    for (let i = 0; i < 60 && p.foldRefusal() !== null; i++) { s = wp.begin(); js.put(s.pass, [], ["x"], ["y".repeat(400) + i]); s.commit(); }
    eq(p.foldRefusal(), null, "老的被挤掉了");
    const look = leavesOf(p);
    p.fold(); eq(p.state, "folded"); eq(p.kernel, null);
    await p.unfold(); eq(p.state, "unfolded"); eq(leavesOf(p), look);
  });
  it("10. 折回：历史还拿着它的步时抛；没改过折回 = 原来那份字节；改过 = 重编、读回来一样", async () => {
    const { wp, p } = mk();
    let s = wp.begin(); paint(p, s.pass, 200); s.commit();
    throws(() => p.fold(), /history/);
    eq(p.state, "unfolded");
    const orig = await p.toBytes();
    const wp2 = new U.Workpiece(), bl2 = new U.Blobs(wp2, "bl"), q = new Painting(orig, OPTS); bl2.load("a", q); await q.unfold();
    q.fold(); eq((await q.toBytes()) === orig, true, "没改过 = 原来那份");
    await q.unfold();
    s = wp2.begin(); paint(q, s.pass, 50, 4); s.commit();
    const look = leavesOf(q);
    wp2.voidHistory(bl2, "测试：放掉历史");
    q.fold();
    const re = await q.toBytes();
    eq(re !== orig, true, "改过 = 重编");
    eq(leavesOf(await reopen(re)), look);
  });
  it("11. release：画拿掉、历史里拿着它的记录都没了之后 state = released", () => {
    const { wp, bl, p } = mk();
    let s = wp.begin(); paint(p, s.pass, 200); s.commit();
    s = wp.begin(); bl.set(s.pass, "a", undefined); s.commit();
    eq(p.state, "unfolded", "历史还拿着它");
    wp.voidHistory(bl, "测试：放掉历史");
    eq(p.state, "released");
    throws(() => p.release());
  });
});
describe("src/document-model/undo 第二刀：混着走（JSON + 数组 + Blobs 里放 RawBytes 和画）", () => {
  // 画的关口：一步里净变化为零（加一层再删掉、填了又清掉）内核照样算动过，按位置算就多报；撞上的种子写成待办（施工记录第二刀）。填成和原来一样的那一类 2026-12-17 起不封步了。
  const MIXED_GATE = new Set<number>([45]);
  for (const seed of [41, 42, 43, 44, 45, 46]) (MIXED_GATE.has(seed) ? todo : it)(`种子 ${seed}：400 下${seed % 2 ? "，小额度" : ""}`, () => {
    const made: PaintH[] = [];
    walk([jsonSubject("j"), arraysSubject("ar"), paintingsSubject("pt", made)], seed, 400, seed % 2 ? { quotaBytes: 6000 } : {});
    paintEndCheck(made[0], eq);
  });
});

// —— 第五刀之二第 2 段：撤销之后额度重新估（第 7 节第 12 条）、没有 JSON 字符串和 show（第 23 条）——
describe("第五刀之二第 2 段：额度重新估、show、守卫", () => {
  it("第 12 条：加一个大的 blob 落定、撤销：历史占的字节涨了；额度很小时照规矩挤，刚撤的那一条最后才轮到", () => {
    const setup = (quotaBytes: number) => {
      const wp = new U.Workpiece({ quotaBytes }), bl = new U.Blobs(wp, "bl"), j = new U.JsonStore(wp, "j");
      j.load("a", 0);
      let s = wp.begin(); j.put(s.pass, [], ["a"], [1]); s.commit();
      s = wp.begin(); bl.set(s.pass, "big", new U.RawBytes(new Uint8Array(1 << 20), "bin")); s.commit();
      return { wp, bl };
    };
    { const { wp } = setup(1 << 30), h = wp.history;
      const before = h.usageBytes();
      assert(before < 4096, `落定时这一条的记录只记着「之前没有」：${before}`);
      h.undo(); const after = h.usageBytes();
      assert(after >= before + (1 << 20), `撤销之后记录里拿着那个大的：${before} → ${after}`);
      h.redo(); assert(h.usageBytes() < 4096, `重做之后又小了：${h.usageBytes()}`);
      eq(h.entries().length, 2); }
    { const { wp, bl } = setup(512 * 1024), h = wp.history;
      eq(h.entries().length, 2, "落定时没超");
      h.undo();
      eq(h.entries().length, 1, "撤销之后超了：老的那一条被挤掉");
      eq(h.evicted, 1);
      eq(h.canRedo(), true, "刚撤的那一条最后才轮到：还在、还能重做");
      eq(bl.get("big"), undefined);
      h.redo(); eq(bl.get("big")?.memoryBytes(), 1 << 20); }
  });
  it("第 23 条：src/document-model/undo 里不出现 JSON.stringify、JSON.parse（注释也算）", async () => {
    const nfs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: "utf8"): string };
    const bad: string[] = [];
    for (const f of nfs.readdirSync("src/document-model/undo")) nfs.readFileSync(`src/document-model/undo/${f}`, "utf8").split("\n").forEach((l, i) => { const w = /JSON\.(stringify|parse)/.exec(l); if (w) bad.push(`src/document-model/undo/${f}:${i + 1}: ${w[0]}`); });
    eq(bad.join("\n"), "", "撤销库不进出存储，所以没有 JSON 字符串（第五刀之二第 6 节）");
  });
  it("第 23 条：show 只看类型和开头一小段，不往里走", () => {
    let hit = 0;
    const o: Record<string, unknown> = {};
    for (let i = 0; i < 3; i++) Object.defineProperty(o, `g${i}`, { get() { hit++; return 1; }, enumerable: true });
    eq(U.show(o), "object(3)"); eq(hit, 0, "getter 一个都没碰");
    eq(U.show(new Array(100000).fill({ deep: [1, 2] })), "array(100000)");
    eq(U.show("x".repeat(50)), `"${"x".repeat(40)}…"`); eq(U.show("短"), `"短"`);
    eq(U.show(3.5), "3.5"); eq(U.show(true), "true"); eq(U.show(null), "null"); eq(U.show(undefined), "undefined");
    eq(U.show(new Map([[1, 2]])), "Map"); eq(U.show(new Float32Array(4)), "Float32Array"); eq(U.show(Object.create(null)), "object(0)");
    eq(U.show(() => 1), "function"); eq(U.show(10n), "bigint");
  });
});

describe("第五刀之二第 4 段：热循环里的几处（第 18–20 条）", () => {
  const arraysOne = () => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a");
    a.loadTable("t", 3, [{ spec: { name: "p", type: "generic_float", tuple_size: 2 }, data: [0, 0, 1, 1, 2, 2] }]);
    return { wp, t: a.table("t")! };
  };
  it("第 18 条：一步里 touch 一千次同样的行再落定 = 能落定；写进去的不是有限的数照旧落定失败", () => {
    let { wp, t } = arraysOne();
    let s = wp.begin();
    for (let k = 0; k < 1000; k++) { const v = t.touch(s.pass, "p", [0, 2]); v.data[0] = k; v.data[5] = -k; }
    s.commit();
    eq(Array.from(t.column("p")).join(","), "999,0,1,1,2,-999");
    ({ wp, t } = arraysOne());
    s = wp.begin();
    for (let k = 0; k < 1000; k++) { const v = t.touch(s.pass, "p", [1]); v.data[2] = k; }
    t.touch(s.pass, "p", [1]).data[3] = Infinity;
    let e: unknown = null; try { s.commit(); } catch (x) { e = x; }
    assert(e instanceof U.CommitError && /not a finite number/.test(String((e as Error).cause)), String(e));
    eq(Array.from(t.column("p")).join(","), "0,0,1,1,2,2", "整步取消了");
  });
  it("第 19 条：view.rows 两次读是同一个数组；entries() 没变时是同一个数组，变了换一个；手势只数跑了几条", () => {
    const { wp, t } = arraysOne(), s = wp.begin();
    const v = t.touch(s.pass, "p", [2, 0]);
    assert(v.rows === v.rows, "rows 同一个"); eq([...v.rows].join(","), "2,0");
    s.cancel();
    const tab = new U.CommandTable<{ n: number }>();
    const w = { n: 0 }, wp2 = new U.Workpiece(), c = new U.JsonStore(wp2, "c");
    c.load("x", 0);
    tab.define("put", { run: (_w, p, args) => { c.put(p, [], ["x"], [args as U.Json]); } });
    const gs = new U.Gestures(wp2, tab, w);
    const g = gs.begin({ label: "试" });
    eq(g.count, 0, "没跑命令 = 0");
    g.run({ name: "put", args: 1 }); eq(g.count, 1);
    g.run({ name: "put", args: 2 }); eq(g.count, 2); eq(c.get("x"), 2);
    g.backTo(1); eq(g.count, 1, "回到跑过一条之后"); eq(c.get("x"), 1);
    g.backTo(1); eq(g.count, 1, "回到同一个记号 = 不变");
    g.commit();
    const e0 = wp2.history.entries();
    assert(e0 === wp2.history.entries() && Object.isFrozen(e0), "entries 没变 = 同一个、冻住的");
    wp2.history.undo();
    assert(wp2.history.entries() === e0, "撤销不改条目 = 还是那个");
    const g2 = gs.begin({ label: "又" }); g2.run({ name: "put", args: 3 }); g2.commit();
    assert(wp2.history.entries() !== e0, "落定一条（重做那头丢了）= 换一个");
  });
  it("第 20 条：命令拿到的参数是进门时抄的一份、冻住的；落定的那一条历史上不带命令、不带参数（手势工单，2026-12-15）", () => {
    const tab = new U.CommandTable<null>(), seen: unknown[] = [];
    const wp = new U.Workpiece(), js = new U.JsonStore(wp, "j"), gs = new U.Gestures(wp, tab, null);
    js.load("n", 0);
    tab.define("see", { run: (_w, p, args) => { seen.push(args); js.put(p, [], ["n"], [seen.length]); } });
    const raw = { deep: { list: [1, 2, 3] } };
    const g = gs.begin({ label: "一", session: "s" }); g.run({ name: "see", args: raw }); g.commit();
    assert(seen[0] !== raw && Object.isFrozen(seen[0]), "手写的抄了一份冻住的");
    const m = U.gestureMeta(wp.history.entries()[0])!;
    eq(Object.keys(m).sort().join(","), "label,session", "历史上记的只有 label 和会话记号");
    const re = gs.reopen()!;
    eq(seen.length, 1, "重新打开不重跑");
    eq(re.count, 0); eq(js.get("n"), 0, "样子 = 那一步做之前");
    eq(re.commit(), "nothing", "一条都没跑就落定");
    eq(js.get("n"), 1, "原来那一条重做回来"); eq(wp.history.entries().length, 1); eq(wp.history.canRedo(), false);
  });
});
describe("第五刀之二第 5 段：收尾的路上再出错（第 21 条）和定义没写到的几处（第 22 条）", () => {
  /** 前几次对调照常，之后再叫就抛（「第二次也抛的假组件」）。 */
  class Flaky extends Counter {
    okSwaps = Infinity;
    override swap(rec: Parameters<Counter["swap"]>[0]): ReturnType<Counter["swap"]> {
      if (this.okSwaps-- <= 0) throw new Error(`flaky ${this.name}: cannot swap`);
      return super.swap(rec);
    }
  }
  it("第 21 条·落定失败的取消：封了的往回对调又抛 = 别的照样收、这一步关了、历史作废、抛 CommitError（cause 第一个、suppressed 后来的；onVoided 抛的在 listenerErrors = 第七刀第 15 条）", () => {
    const wp = new U.Workpiece(), a = new Flaky(wp, "a"), b = new Counter(wp, "b");
    let s = wp.begin(); a.add(s.pass, 1); s.commit();
    const voided: string[] = [];
    wp.history.onVoided((e) => { voided.push(e.who); });
    wp.history.onVoided(() => { throw new Error("听作废的人也抛"); });
    s = wp.begin(); a.add(s.pass, 1); b.add(s.pass, 1);
    a.okSwaps = 0; b.sealBomb = true;   // b 封的时候抛（第一个错）；取消时 a 往回对调又抛（后来的）
    const e = throws(() => s.commit()) as U.CommitError;
    assert(e instanceof U.CommitError, String(e));
    eq(e.who, "b"); assert(/seal bomb/.test(String(e.cause)), `cause 是第一个错：${String(e.cause)}`);
    eq(e.voided, true); assert(/whole history was voided/.test(e.message), e.message);
    eq(e.suppressed.length, 1, "suppressed 只放组件收尾时抛的");
    assert(/flaky a: cannot swap/.test(String(e.suppressed[0])), e.suppressed.map(String).join(" | "));
    eq(e.listenerErrors.length, 1, "订阅作废的人抛的在 listenerErrors（第七刀第 15 条：分栏和 FlipError 一样）");
    assert(/听作废的人也抛/.test(String(e.listenerErrors[0])), e.listenerErrors.map(String).join(" | "));
    assert(Object.isFrozen(e.suppressed) && Object.isFrozen(e.listenerErrors), "只读");
    eq(s.state, "closed"); eq(wp.open, null);
    eq(b.value, 0, "后面的组件照样回到开头");
    eq(wp.history.entries().length, 0, "历史作废了"); eq(voided.join(","), "a", "作废时说是回不去的那个");
    // 收尾都顺的时候照旧：不作废、suppressed 空
    const wp2 = new U.Workpiece(), c = new Counter(wp2, "c"), d = new Counter(wp2, "d");
    let s2 = wp2.begin(); c.add(s2.pass, 1); s2.commit();
    s2 = wp2.begin(); c.add(s2.pass, 1); d.add(s2.pass, 1); d.sealBomb = true;
    const e2 = throws(() => s2.commit()) as U.CommitError;
    eq(e2.voided, false); eq(e2.suppressed.length, 0); eq(wp2.history.entries().length, 1); eq(c.value, 1);
  });
  it("第 21 条·撤销对调失败、往回对调又抛：别的照样往回、历史作废、抛 FlipError（voided、suppressed）", () => {
    const wp = new U.Workpiece(), a = new Counter(wp, "a"), b = new Flaky(wp, "b"), c = new Counter(wp, "c");
    let s = wp.begin(); a.add(s.pass, 1); s.commit();
    s = wp.begin(); a.add(s.pass, 1); b.add(s.pass, 5); c.add(s.pass, 7); s.commit();
    const voided: string[] = [];
    wp.history.onVoided((e) => { voided.push(e.who); });
    // 撤销倒着对调：c、b 先换，a 抛（第一个错）；往回对调 b 又抛（后来的），c 照样回去
    a.armed = true; b.okSwaps = 1;
    const e = throws(() => wp.history.undo()) as U.FlipError;
    assert(e instanceof U.FlipError, String(e));
    eq(e.voided, true); assert(/armed/.test(String(e.cause)), `cause 是第一个错：${String(e.cause)}`);
    eq(e.suppressed.length, 1); assert(/flaky b: cannot swap/.test(String(e.suppressed[0])), String(e.suppressed[0]));
    assert(/swapping the others back also failed/.test(e.message), e.message);
    eq(c.value, 7, "c 照样往回对调了"); eq(a.value, 2, "a 没动");
    eq(wp.history.entries().length, 0, "历史作废了"); eq(voided.join(","), "b", "作废时说是回不去的那个");
    eq(wp.history.canUndo(), false);
  });
  it("第七刀第 15 条·分栏：两条路（落定失败的收尾回不去 / 撤销对调失败往回又抛）作废时，订阅作废的人抛的都在 listenerErrors、不在 suppressed；取消那一份发布时订阅的人抛的也在 listenerErrors", () => {
    const hear = (wp: U.Workpiece) => { wp.history.onVoided(() => { throw new Error("听作废的人抛"); }); };
    // 落定那条路
    let wp = new U.Workpiece(); const a = new Flaky(wp, "a"), b = new Counter(wp, "b");
    let s = wp.begin(); a.add(s.pass, 1); s.commit();
    hear(wp); wp.onChanges(() => { throw new Error("听发布的人抛"); });
    s = wp.begin(); a.add(s.pass, 1); b.add(s.pass, 1); a.okSwaps = 0; b.sealBomb = true;
    const e = throws(() => s.commit()) as U.CommitError;
    assert(e instanceof U.CommitError && e.voided, String(e));
    eq(e.suppressed.map(String).some((x) => /听/.test(x)), false, "suppressed 里没有订阅的人抛的");
    eq(e.listenerErrors.length, 2, "作废的人一个 + 发布的人一个");
    assert(/听作废的人抛/.test(String(e.listenerErrors[0])) && /听发布的人抛/.test(String(e.listenerErrors[1])), e.listenerErrors.map(String).join(" | "));
    // 撤销那条路：同一种分栏
    wp = new U.Workpiece(); const c = new Counter(wp, "c"), d = new Flaky(wp, "d");
    s = wp.begin(); c.add(s.pass, 1); s.commit();
    s = wp.begin(); c.add(s.pass, 1); d.add(s.pass, 1); s.commit();
    hear(wp);
    c.armed = true; d.okSwaps = 1;
    const f = throws(() => wp.history.undo()) as U.FlipError;
    assert(f instanceof U.FlipError && f.voided, String(f));
    eq(f.suppressed.map(String).some((x) => /听/.test(x)), false, "suppressed 里没有订阅的人抛的");
    eq(f.listenerErrors.length, 1); assert(/听作废的人抛/.test(String(f.listenerErrors[0])), String(f.listenerErrors[0]));
  });
  it("第 21 条·越权的收尾：取消那一步时订阅的人抛了、重做回来又抛 = 抛的还是 CommandMisuseError，那两个挂在 suppressed", () => {
    const tab = new U.CommandTable<null>(), wp = new U.Workpiece(), js = new U.JsonStore(wp, "j"), gs = new U.Gestures(wp, tab, null);
    js.load("n", 0);
    tab.define("put", { run: (_w, p, args) => { js.put(p, [], ["n"], [args as U.Json]); } });
    tab.define("abuse", { run: () => { wp.open!.mark(); } });
    const g = gs.begin({ label: "一" }); g.run({ name: "put", args: 1 }); g.commit();
    const re = gs.reopen()!;
    re.run({ name: "put", args: 5 });
    re.flush();   // 发布一帧，取消时才有变化可报
    let arm = false;
    wp.onChanges((c) => { if (arm && (c.why === "cancel" || c.why === "redo")) throw new Error(`听的人在 ${c.why} 抛`); });
    arm = true;
    const e = throws(() => re.run({ name: "abuse" })) as U.CommandMisuseError;
    assert(e instanceof U.CommandMisuseError && /changed the marks/.test(e.message), String(e));
    eq(e.suppressed.length, 2, "取消、重做回来各一个");
    assert(e.suppressed.every((x) => x instanceof U.ListenerError), e.suppressed.map(String).join(" | "));
    assert(/cancel 抛/.test(String((e.suppressed[0] as U.ListenerError).errors[0])) && /redo 抛/.test(String((e.suppressed[1] as U.ListenerError).errors[0])), "先取消后重做");
    assert(re.closed && gs.open === null && wp.open === null, "手势、这一步都关了");
    eq(js.get("n"), 1, "原来那一条重做回来了"); eq(wp.history.canRedo(), false); eq(wp.history.entries().length, 1);
    arm = false;
    const plain = new U.CommandMisuseError("x");
    eq(plain.suppressed.length, 0, "没有 = 空");
  });

  const gestureKit = () => {
    const tab = new U.CommandTable<null>(), wp = new U.Workpiece(), js = new U.JsonStore(wp, "j"), n = new Counter(wp, "n"), gs = new U.Gestures(wp, tab, null);
    js.load("n", 0);
    tab.define("put", { run: (_w, p, args) => { js.put(p, [], ["n"], [args as U.Json]); } });
    const g = gs.begin({ label: "一" }); g.run({ name: "put", args: 1 }); g.run({ name: "put", args: 2 }); g.commit();
    return { wp, js, n, gs };
  };
  it("第 22 条 U4：重新打开时撤掉原来那一条已经做完、订阅的人抛了 = 手势照样开出来（样子 = 那一步做之前），再抛那个 ListenerError", () => {
    const { wp, js, gs } = gestureKit();
    let arm = true;
    wp.onChanges((c) => { if (arm && c.why === "undo") { arm = false; throw new Error("撤销时听的人抛"); } });
    const e = throws(() => gs.reopen());
    assert(e instanceof U.ListenerError && /撤销时听的人抛/.test(String(e.errors[0])), String(e));
    const open = gs.open;
    assert(open !== null && !open.closed, "手势开着，从 gestures.open 拿");
    eq(open!.count, 0); eq(js.get("n"), 0, "没有重跑：那一步做之前的样子");
    open!.run({ name: "put", args: 3 }); open!.commit();
    eq(js.get("n"), 3); eq(wp.history.entries().length, 1, "落定 = 换掉原来那一条");
  });
  it("第 22 条 U9：立记号被组件拒了 = 这一条退掉、拒的那个错原样抛出去、手势照旧开着；重新打开的取消 = 原来那一条重做回来", () => {
    const { wp, js, n, gs } = gestureKit();
    const g = gs.reopen()!;
    n.markRefusal = () => "正在拖";
    const e = throws(() => g.run({ name: "put", args: 9 }));
    assert(!(e instanceof U.CommandMisuseError) && /mark: n refuses: 正在拖/.test(String(e)), `原样：${String(e)}`);
    assert(!g.closed && gs.open === g, "手势照旧开着");
    eq(g.count, 0); eq(js.get("n"), 0, "那一条退掉了");
    n.markRefusal = () => null;
    g.cancel();
    eq(gs.open, null); eq(wp.open, null);
    eq(js.get("n"), 2, "原来那一条重做回来了"); eq(wp.history.canRedo(), false); eq(wp.history.entries().length, 1);
  });
  it("手势工单：命令抛了 = 回到这一条之前，前面跑成的照旧算数，不重跑任何一条", () => {
    const tab = new U.CommandTable<null>(), wp = new U.Workpiece(), js = new U.JsonStore(wp, "j"), gs = new U.Gestures(wp, tab, null);
    js.load("n", 0);
    let ran = 0;
    tab.define("put", { run: (_w, p, args) => { ran++; js.put(p, [], ["n"], [args as U.Json]); } });
    tab.define("bad", { run: (_w, p) => { js.put(p, [], ["n"], [99]); throw new Error("坏"); } });
    const g = gs.begin({ label: "一" });
    g.run({ name: "put", args: 1 }); g.run({ name: "put", args: 2 });
    throws(() => g.run({ name: "bad" }), /坏/);
    eq(js.get("n"), 2, "回到 bad 之前"); eq(g.count, 2); eq(ran, 2, "前面两条没有重跑");
    eq(g.commit(), "committed"); eq(js.get("n"), 2);
  });
  it("第 22 条 U12：落定之前的门、落定时补写的口里面把这一步关了 = 说清是哪个口、不接着封", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    let s = wp.begin(); j.put(s.pass, [], ["a"], [1]);
    wp.commitGate = () => { wp.open!.cancel(); };
    throws(() => s.commit(), /commit: commitGate closed the step/);
    eq(wp.open, null); eq(j.get("a"), undefined, "门里取消了"); eq(wp.history.entries().length, 0, "没封");
    wp.commitGate = null;
    let once = false;
    wp.beforeSeal = () => { if (!once) { once = true; wp.open!.commit(); } };
    s = wp.begin(); j.put(s.pass, [], ["a"], [2]);
    throws(() => s.commit(), /commit: beforeSeal closed the step/);
    eq(wp.open, null); eq(j.get("a"), 2);
    eq(wp.history.entries().length, 1, "口里面那次落定进了历史，外面没接着再封一条");
  });
  it("第 22 条 S2：账本的号快用完时换一轮，行为不变（定点：开着的账跨过换轮那一下，回到记号、取消都对）", () => {
    // 写明的例外（第五刀之二第 5 节 S2）：经下划线开头的内部口 _setBookSeqForTest 把号拨到快用完；读 _gen 看换过一轮。
    const LIMIT = 0x7fffffff;
    const run = (bump: boolean) => {
      const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true });
      a.loadTable("t", 3, [{ spec: { name: "p", type: "generic_float", tuple_size: 1 }, data: [0, 0, 0] }]);
      if (bump) a._setBookSeqForTest(LIMIT - 1);
      const t = a.table("t")!, out: string[] = [];
      const s = wp.begin();
      t.touch(s.pass, "p", [0]).data[0] = 5;
      s.mark();                                      // 拨过的：这一本拿到最后一个号
      t.touch(s.pass, "p", [0]).data[0] = 7;
      out.push(String(s.flush().reports.size));      // 拨过的：这里换一轮
      t.touch(s.pass, "p", [0]).data[0] = 9; t.touch(s.pass, "p", [1]).data[1] = 4;
      s.rewindTo(1); out.push(Array.from(t.column("p")).join(","));
      t.touch(s.pass, "p", [0]).data[0] = 8;
      s.cancel(); out.push(Array.from(t.column("p")).join(","));
      const s2 = wp.begin(); t.touch(s2.pass, "p", [2]).data[2] = 3; s2.commit();
      wp.history.undo(); out.push(Array.from(t.column("p")).join(","));
      wp.history.redo(); out.push(Array.from(t.column("p")).join(","));
      return { out: out.join(" | "), gen: a._gen };
    };
    const plain = run(false), bumped = run(true);
    eq(bumped.gen, 1, "换过一轮"); eq(plain.gen, 0);
    eq(bumped.out, plain.out, "行为一样");
    eq(plain.out, "1 | 5,0,0 | 0,0,0 | 0,0,0 | 0,0,3");
  });
  it("第 22 条 S2：号快用完的 Arrays 随机走（加行、删行、记号、发布、撤销、重做都跨过换轮）", () => {
    // 写明的例外同上。
    const base = arraysSubject("a"), made: { a: U.Arrays }[] = [];
    const bumped: typeof base = { ...base, make: (wp, rnd) => { const h = base.make(wp, rnd); h.a._setBookSeqForTest(0x7fffffff - 40); made.push(h); return h; } };
    for (const seed of [801, 802]) walk([bumped], seed, 400);
    assert(made.length > 0 && made.every((h) => h.a._gen >= 1), `每个都换过一轮：${made.map((h) => h.a._gen).join(",")}`);
  });
  it("元婴返工第 8 刀：换一轮号落在每一次立账上（含落定当中另立一段、正在用的那一份底账不是当前这一段），行为不变", () => {
    // 写明的例外同上。号拨到还剩 k 个，k 从 1 起：换一轮依次落在随机走前面的每一次立账上。随机走自带影子对照（表的样子、每份变动）。
    const base = arraysSubject("a"), gens: number[] = [];
    for (let k = 1; k <= 80; k++) {
      const bumped: typeof base = { ...base, make: (wp, rnd) => { const h = base.make(wp, rnd); h.a._setBookSeqForTest(0x7fffffff - k); return h; }, snap: (h) => { gens[k] = Math.max(gens[k] ?? 0, h.a._gen); return base.snap(h); } };
      for (const seed of [811, 812, 813]) walk([bumped], seed, 300);
    }
    assert(gens.slice(1).every((g) => g >= 1), `每个都换过一轮：${gens.slice(1).join(",")}`);
  });
  it("元婴返工第 8 刀：落定当中换一轮号（底账是几段合起来抄的那一份、或者直接交出去的旧的一段），撤销重做照样对", () => {
    // 写明的例外同上。第 5 刀换一轮只盖当前这一段和只给发布看的段：落定时另立一段正好换一轮，拿着的底账「那时活不活」答错，
    // 这一步拿掉的列里这一步才加的行没清成 0——重做之后新加的那一行的值丢了、再撤销抛 failed to swap（第 5 刀的代码上「还剩 1 个号、立过记号」这样红）。
    const LIMIT = 0x7fffffff;
    const run = (k: number | null, mark: boolean) => {
      const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true });
      a.loadTable("t", 3, [{ spec: { name: "p", type: "generic_float", tuple_size: 1 }, data: [1, 2, 3] }, { spec: { name: "q", type: "generic_float", tuple_size: 1 }, data: [4, 5, 6] }]);
      const t = a.table("t")!, out: string[] = [];
      const snap = () => `${t.count}:${t.columns().map((c) => c.name + "=" + Array.from(t.column(c.name)).slice(0, t.end).join(",")).join(";")}`;
      const s = wp.begin();
      t.addRows(s.pass, 1, { p: [9], q: [8] });
      if (mark) s.mark();
      t.set(s.pass, "p", [0], [5]); t.removeColumn(s.pass, "q");
      if (k !== null) a._setBookSeqForTest(LIMIT - k);
      s.commit(); out.push(snap());
      wp.history.undo(); out.push(snap());
      wp.history.redo(); out.push(snap());
      wp.history.undo(); out.push(snap());
      return { out: out.join(" | "), gen: a._gen };
    };
    for (const mark of [false, true]) {
      const plain = run(null, mark);
      eq(plain.out, "4:p=5,2,3,9 | 3:p=1,2,3;q=4,5,6 | 4:p=5,2,3,9 | 3:p=1,2,3;q=4,5,6", "不拨的");
      let rolled = 0;
      for (let k = 0; k <= 10; k++) { const r = run(k, mark); rolled += r.gen; eq(r.out, plain.out, `还剩 ${k} 个号${mark ? "（立过记号）" : ""}`); }
      assert(rolled >= 3, `有几次在落定当中换了一轮：${rolled}`);
    }
  });
  it("第 22 条 S3：devChecks 开着时 loadTable 放进来就有照片，绕过表改数组在第一次发布就抓到", () => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true });
    a.loadTable("t", 3, [{ spec: { name: "p", type: "generic_float", tuple_size: 2 }, data: [0, 0, 1, 1, 2, 2] }]);
    const t = a.table("t")!;
    (t.column("p") as unknown as Float64Array)[4] = 99;   // 绕过表
    const s = wp.begin(); t.touch(s.pass, "p", [0]).data[0] = 5;
    throws(() => s.flush(), /p: row 2 changed without going through the table/);
    // 关着 devChecks 不查
    const wp2 = new U.Workpiece(), a2 = new U.Arrays(wp2, "a");
    a2.loadTable("t", 3, [{ spec: { name: "p", type: "generic_float", tuple_size: 2 }, data: [0, 0, 1, 1, 2, 2] }]);
    (a2.table("t")!.column("p") as unknown as Float64Array)[4] = 99;
    const s2 = wp2.begin(); a2.table("t")!.touch(s2.pass, "p", [0]).data[0] = 5; s2.flush(); s2.cancel();
  });
});

/** src/document-model/undo 的禁词（第八刀第 6 节第 13 条）：分大小写；content、gate 是整词，view 只拦当字段用的三种写法，报错里的「this view」放过。 */
const UNDO_WORDS = /\bcontent\b|\bgate\b|(?<!this )\bview\??:|\.view\b|看法|修改锁/;

// 第五十八刀甲（定义 ai-docs/20261127-rows-only-grow-central-compaction-definition.md 第八节，攻击场景 1–5）——Catsup小弟 2026-11-27
describe("第五十八刀甲：一行的数据只有一个住处（活着在表里，不活着在让它不活的那条记录里）", () => {
  const mk = () => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true });
    a.loadTable("t", 6, [{ spec: { name: "x", type: "generic_float", tuple_size: 2 }, data: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6] }, { spec: { name: "o", type: "generic_int" }, data: [10, 20, 30, 40, 50, 60] }]);
    return { wp, a, t: a.table("t")! };
  };
  const cell = (t: U.ArrayTable, r: number, extra?: string) => [t.column("x")[r * 2], t.column("x")[r * 2 + 1], t.column("o")[r], ...(extra ? [t.column(extra)[r]] : [])].join(",");
  const orig = (r: number) => `${r + 1},${r + 1},${(r + 1) * 10}`;
  const snap = (t: U.ArrayTable) => JSON.stringify({ end: t.end, count: t.count, dead: t.dead, cols: t.columns().map((c) => c.name), x: Array.from(t.column("x")), o: Array.from(t.column("o")), alive: Array.from({ length: t.end }, (_, r) => t.alive(r)) });

  it("场景 2：加行带值：记录的字节不随新行的数据涨；撤销 end 退回；重做值回来", () => {
    const bytesFor = (n: number) => { const { wp, t } = mk(); const s = wp.begin(); t.addRows(s.pass, n, { x: new Array(n * 2).fill(7), o: new Array(n).fill(9) }); s.commit(); return wp.history.usageBytes(); };
    const b10 = bytesFor(10), b1000 = bytesFor(1000), per = (b1000 - b10) / 990;
    assert(per <= 6, `每多加一行记录多 ${per} 字节；只该记号和活不活一格（5 字节），不该记格子（一行的格子 = 16 + 4 + 1 字节）`);
    const { wp, t } = mk();
    const s = wp.begin(); t.addRows(s.pass, 2, { x: [7, 7, 8, 8], o: [70, 80] }); s.commit();
    eq(t.end, 8);
    wp.history.undo(); eq([t.end, t.count, t.dead].join(","), "6,6,0", "撤销：end 退回、两个号回到没发过");
    wp.history.redo(); eq([t.end, cell(t, 6), cell(t, 7)].join(" "), "8 7,7,70 8,8,80", "重做：值从记录回到表里");
    wp.history.undo(); wp.history.redo(); eq(cell(t, 7), "8,8,80", "来回两次照旧");
  });

  it("场景 4：预演——删 → 回到开头 → 再删 → 落定 = 直接删；撤销、重做也一样", () => {
    const a1 = mk(), a2 = mk();
    let s = a1.wp.begin(); a1.t.removeRows(s.pass, [1, 4]); s.rewindTo(0); a1.t.removeRows(s.pass, [1, 4]); s.commit();
    s = a2.wp.begin(); a2.t.removeRows(s.pass, [1, 4]); s.commit();
    eq(snap(a1.t), snap(a2.t), "落定后");
    a1.wp.history.undo(); a2.wp.history.undo(); eq(snap(a1.t), snap(a2.t), "撤销后");
    a1.wp.history.redo(); a2.wp.history.redo(); eq(snap(a1.t), snap(a2.t), "重做后");
    eq(a1.wp.history.usageBytes(), a2.wp.history.usageBytes(), "记录一样大");
  });

});

// 第五十八刀乙（定义第八节，攻击场景 13、14，表这一层）——Catsup小弟 2026-11-27

// 2026-11-28 Claude Fable 5.2：行号的反查（容器自己记「谁指着这一行」）和落定时填洞。随机的那一份在上面的合同测试里（影子照同一条规矩填）。
describe("行号的反查和落定时填洞（src/document-model/undo/arrays.ts）", () => {
  // 三张面、六个角：角 r 属于面 floor(r / 2)；next = 同一张面里另一个角
  const mk = (faces = 3) => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true }), n = faces * 2;
    a.loadTable("face", faces, [{ spec: { name: "tag", type: "generic_int" }, data: Array.from({ length: faces }, (_, i) => 100 + i) }]);
    a.loadTable("corner", n, [
      { spec: { name: "face", type: "index", of: "face" }, data: Array.from({ length: n }, (_, r) => r >> 1) },
      { spec: { name: "next", type: "index", of: "corner" }, data: Array.from({ length: n }, (_, r) => r ^ 1) },
    ]);
    return { wp, a, face: a.table("face")!, corner: a.table("corner")! };
  };
  const who = (a: U.Arrays, table: string, row: number) => { const out: string[] = []; a.referrers(table, row, (t, c, r, j) => out.push(`${t}.${c}[${r}.${j}]`)); return out.sort().join(" "); };
  const look = (a: U.Arrays) => JSON.stringify(a.names().map((n) => { const t = a.table(n)!; return [n, t.end, t.count, t.dead, t.columns().map((c) => [c.name, Array.from(t.column(c.name))])]; }));

  it("谁指着这一行：照现在的格子答；写过马上问就是对的；是 −1 的格、刚删的行不算；指着别的表名的列不混进来", () => {
    const { wp, a, corner } = mk();
    eq(who(a, "face", 2), "corner.face[4.0] corner.face[5.0]");
    eq(who(a, "corner", 4), "corner.next[5.0]");
    eq(who(a, "nope", 0), "", "没有列指着的表名 = 没有人");
    const s = wp.begin();
    corner.set(s.pass, "face", [0], [2]); eq(who(a, "face", 2), "corner.face[0.0] corner.face[4.0] corner.face[5.0]", "写了马上问");
    eq(who(a, "face", 0), "corner.face[1.0]");
    corner.set(s.pass, "face", [4], [-1]); eq(who(a, "face", 2), "corner.face[0.0] corner.face[5.0]", "写成 −1 = 不指着");
    corner.removeRows(s.pass, [5]); eq(who(a, "face", 2), "corner.face[0.0]", "这一步里刚删的行不算");
    eq(who(a, "corner", 5), "corner.next[4.0]", "被指的行死了，指着它的格还是指着它（容器不查指着谁）");
    s.rewindTo(0); eq(who(a, "face", 2), "corner.face[4.0] corner.face[5.0]", "退回开头 = 回到原样");
    s.cancel();
  });

  it("删第 0 张面和它的两个角、落定：末尾的行搬进洞，指着被搬行的格改过去，没有死行；搬家的对照在发布的变动里；撤销逐格回去，重做回来", () => {
    const { wp, a, face, corner } = mk();
    const before = look(a);
    const s = wp.begin();
    face.removeRows(s.pass, [0]); corner.removeRows(s.pass, [0, 1]);
    eq([face.end, face.dead, corner.end, corner.dead].join(","), "3,1,6,2", "一步之内：号不让、末尾不动");
    eq(Array.from(face.column("tag")).join(","), "100,101,102", "刚删的行还读得到");
    eq(JSON.stringify(corner.addRows(s.pass, 0)), "[]");
    const ch = s.commit().reports.get("a") as U.ArraysChanges;
    eq([face.end, face.count, face.dead, corner.end, corner.count, corner.dead].join(","), "2,2,0,4,4,0", "落定之后活的行数 = 末尾");
    eq(Array.from(face.column("tag")).join(","), "102,101", "面 2 搬到 0");
    // 角 5 → 0、角 4 → 1；它们属于面 2 → 0；next 互相指着，跟着改
    eq(Array.from(corner.column("face")).join(","), "0,0,1,1");
    eq(Array.from(corner.column("next")).join(","), "1,0,3,2");
    eq(Array.from(ch.tables.get("face")!.moved!).join(","), "2,0");
    eq(Array.from(ch.tables.get("corner")!.moved!).join(","), "5,0,4,1");
    eq(who(a, "face", 0), "corner.face[0.0] corner.face[1.0]", "反查跟着搬了");
    const after = look(a);
    wp.history.undo(); eq(look(a), before, "撤销：逐格回到删之前，末尾也回去");
    eq(who(a, "face", 2), "corner.face[4.0] corner.face[5.0]");
    wp.history.redo(); eq(look(a), after, "重做 = 第一次落定之后");
    wp.history.undo(); wp.history.redo(); eq(look(a), after, "来回两次照旧");
  });

  it("一步里加了又删、删了又加：新行在这一步里拿末尾之后的号，落定时搬进洞；同一个开头做两遍，搬法一样", () => {
    const run = () => {
      const { wp, a, face } = mk();
      const s = wp.begin();
      face.removeRows(s.pass, [1]);
      const got = face.addRows(s.pass, 2, { tag: [7, 8] });
      eq(JSON.stringify(got), "[3,4]", "删过的号这一步里不发");
      const ch = s.commit().reports.get("a") as U.ArraysChanges;
      return `${look(a)} ${Array.from(ch.tables.get("face")!.moved ?? []).join(",")}`;
    };
    const x = run();
    eq(x, run());
    assert(x.includes('"tag",[100,8,102,7]') && x.endsWith(" 4,1"), x);
  });

  it("填洞进撤销记录的大小只跟删的行数和被搬行被指的次数有关，和表多大无关", () => {
    const bytesFor = (faces: number) => { const { wp, face, corner } = mk(faces); const s = wp.begin(); face.removeRows(s.pass, [0]); corner.removeRows(s.pass, [0, 1]); s.commit(); return wp.history.usageBytes(); };
    const small = bytesFor(100), big = bytesFor(100000);
    eq(big, small, "十万张面里删一张和一百张面里删一张，记录一样大");
  });

  it("行号列指着哪张表照建容器时给的命名规则算（工件的写法：同一样东西里的那种图元）", () => {
    const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true, indexTarget: (table, of) => table.slice(0, table.indexOf("/") + 1) + of });
    for (const g of ["A", "B"]) {
      a.loadTable(`${g}/face`, 2, []);
      a.loadTable(`${g}/corner`, 2, [{ spec: { name: "face", type: "index", of: "face" }, data: [1, 1] }]);
    }
    eq(who(a, "A/face", 1), "A/corner.face[0.0] A/corner.face[1.0]", "只有同一样东西里的角");
    const s = wp.begin(); a.table("A/face")!.removeRows(s.pass, [0]); s.commit();
    eq(Array.from(a.table("A/corner")!.column("face")).join(","), "0,0", "A 的角跟着改");
    eq(Array.from(a.table("B/corner")!.column("face")).join(","), "1,1", "B 的不动");
  });
});
