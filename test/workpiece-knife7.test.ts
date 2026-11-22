// test/workpiece-knife7.test.ts —— 第七刀第一段（工件这一头：工作台、会话记号、试查、三处不点名）。created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）
// 施工单 ai-docs/20261121-knife7-preview-base-workorder.md 第四节第 1–9 条。只用 lib/workpiece 出口上的东西（第 9 条读源码）。
import { describe, it, eq, assert } from "./runner.mjs";
import { LockedError, RuleRefusedError, changesBytes, encode, freeze, open, type Changes, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: string): string };

const enc = new TextEncoder();
const MANIFEST = enc.encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`);
const G = (i: number): Guid => `00000000-0000-4000-c000-${i.toString(16).padStart(12, "0")}`;
const P = (i: number): Guid => `00000000-0000-4000-e000-${i.toString(16).padStart(12, "0")}`;
const ROOT = G(1), MESH = G(2), MAT = G(3);

function sources() { let n = 0, t = 0; return { mintEtag: () => `e${++n}`, now: () => `2026-11-21T00:00:${String(++t % 60).padStart(2, "0")}Z` }; }
function fresh(): Workpiece {
  const wp = open(new Map([["manifest.json", MANIFEST]]), [], { sources: sources(), devChecks: true });
  const s = wp.begin({ name: "搭" });
  s.addAsset("definitions", ROOT, { name: "根", scene: {} });
  s.addAsset("definitions", MESH, { name: "块", definition_type: "mesh" });
  s.addGeometryKind(MESH, "point", 2, [{ info: { name: "position", type: "f64", width: 3 }, data: Float64Array.from([0, 0, 0, 1, 0, 0]) }]);
  s.addAsset("materials", MAT, { name: "木头" });
  s.addPart(ROOT, { guid: P(1), of: MESH, transform: { position: [0, 0, 0] } });
  s.commit();
  return wp;
}
async function bytes(wp: Workpiece): Promise<string> {
  const m = await encode(freeze(wp, { writtenBy: "test" }));
  return [...m.keys()].sort().map((k) => `${k}:${Array.from(m.get(k)!).join(",")}`).join("|");
}
const etags = (wp: Workpiece): string => [...wp.assets()].map((a) => `${a.guid}=${a.etag}`).sort().join(",");
const bench = (wp: Workpiece): string => wp.workbenchNames().map((n) => `${n}=${JSON.stringify(wp.workbench(n))}`).join(";");
const docEmpty = (c: Changes): boolean => !c.added.length && !c.removed.length && !c.changed.size && !c.refs.length && !c.parts;

describe("第七刀第一段：工作台（第四节第 1–6 条）", () => {
  it("第 1 条：工作台跟着撤销走——落定、撤销、重做；取消、退到开头、退到保存点", () => {
    const wp = fresh(), n0 = wp.history.length;
    let s = wp.begin({ name: "选" });
    s.setWorkbench("selection", { rows: [1, 2] }); s.setWorkbench("tool", "knife");
    s.commit();
    eq(wp.history.length, n0 + 1, "多一条历史");
    eq(bench(wp), `selection={"rows":[1,2]};tool="knife"`);
    wp.undo(); eq(bench(wp), "", "撤销 = 没有了");
    wp.redo(); eq(bench(wp), `selection={"rows":[1,2]};tool="knife"`, "重做 = 回来");
    s = wp.begin({ name: "改" }); s.setWorkbench("tool", "move"); s.setWorkbench("x", 1); s.cancel();
    eq(bench(wp), `selection={"rows":[1,2]};tool="knife"`, "取消");
    s = wp.begin({ name: "改" }); s.setWorkbench("tool", "move"); const r0 = s.rewind();
    eq(bench(wp), `selection={"rows":[1,2]};tool="knife"`, "退到开头"); eq(r0.workbench.join(","), "tool", "退到开头的清单报 tool");
    s.setWorkbench("tool", "a"); s.setWorkbench("z", 0); s.savepoint(); s.setWorkbench("tool", "b"); s.setWorkbench("y", 2);
    const r1 = s.rewind(1);
    eq(bench(wp), `selection={"rows":[1,2]};tool="a";z=0`, "退到保存点 1"); eq(r1.workbench.join(","), "tool,y", "只报这一下真变了的（z 在保存点之前写的，这一下没变）");
    s.commit();
    wp.undo(); eq(bench(wp), `selection={"rows":[1,2]};tool="knife"`);
  });
  it("第 2 条：只写工作台不算改过——dirty、戳、字节都不变；清单只有 workbench；那一条历史的 etag、at 是空的", async () => {
    const wp = fresh();
    await bytes(wp);   // 存一次，让 isDirty 变成 false
    const b0 = await bytes(wp), e0 = etags(wp);
    eq(wp.isDirty(), false);
    const s = wp.begin({ name: "选" }); s.setWorkbench("b", 1); s.setWorkbench("a", [true]); s.setWorkbench(MAT, 0);   // 名字和一个 asset 的 GUID 一样：也不换它的戳
    const ch = s.commit();
    eq(wp.isDirty(), false, "isDirty 不看工作台"); eq(etags(wp), e0, "每个 asset 的戳不变"); eq(await bytes(wp), b0, "字节不变");
    assert(docEmpty(ch), "added / removed / changed / parts / refs 都空"); eq(ch.workbench.join(","), `${MAT},a,b`);
    const h = wp.peekUndo()!; eq(h.etag, ""); eq(h.at, "");
    eq(changesBytes(ch), 192, "一个名字算 64");
  });
  it("第 3 条：锁着——写工作台、落定、撤销、重做都成；同一步里再碰一个 asset = LockedError", () => {
    const wp = fresh();
    wp.setLocked(true);
    const s = wp.begin({ name: "选" }); s.setWorkbench("sel", [1]);
    let err: unknown = null;
    try { s.setProperty(MAT, "name", "铁"); } catch (e) { err = e; }
    assert(err instanceof LockedError, "碰 asset = LockedError");
    s.commit();
    eq(bench(wp), "sel=[1]");
    eq(wp.undo()?.workbench.join(","), "sel", "锁着撤销"); eq(bench(wp), "");
    eq(wp.redo()?.workbench.join(","), "sel", "锁着重做"); eq(bench(wp), "sel=[1]");
  });
  it("第 4 条：写了又写回原值、加了又拿掉——不进历史，清单的 workbench 是空的", () => {
    const wp = fresh();
    let s = wp.begin({ name: "选" }); s.setWorkbench("sel", [1]); s.commit();
    const n = wp.history.length, top = wp.peekUndo();
    s = wp.begin({ name: "改回" }); s.setWorkbench("sel", [2]); s.setWorkbench("sel", [1]);
    let ch = s.commit();
    eq(ch.workbench.length, 0, "写回原值"); eq(wp.history.length, n); assert(wp.peekUndo() === top || JSON.stringify(wp.peekUndo()) === JSON.stringify(top), "最上面那条没换");
    s = wp.begin({ name: "加了又拿掉" }); s.setWorkbench("tmp", 5); s.setWorkbench("tmp", undefined);
    ch = s.commit();
    eq(ch.workbench.length, 0, "加了又拿掉"); eq(wp.history.length, n);
  });
  it("第 5 条：写一个名字不动别的——一百个名字各 1 KB，改一个；别的名字的值还是原来那个对象，清单只有一个名字", () => {
    const wp = fresh(), kb = "x".repeat(1024);
    let s = wp.begin({ name: "放" });
    for (let i = 0; i < 100; i++) s.setWorkbench(`n${String(i).padStart(3, "0")}`, { v: kb, i });
    s.commit();
    const before = new Map(wp.workbenchNames().map((k) => [k, wp.workbench(k)]));
    s = wp.begin({ name: "改一个" }); s.setWorkbench("n050", { v: kb, i: -1 });
    const ch = s.commit();
    eq(ch.workbench.join(","), "n050"); eq(changesBytes(ch), 64, "清单估 64 字节（一个名字）");
    let same = 0; for (const [k, v] of before) if (k !== "n050" && wp.workbench(k) === v) same++;
    eq(same, 99, "别的 99 个名字的值是原来那个对象（没拷）");
    // 撤销记录里这一条占多少字节，公开的面上量不到（施工记录第 2 项写着）
  });
  it("第 6 条：存了再开——工作台是空的；值进门查不过 = 抛、什么都没动；读出来的冻住", async () => {
    const wp = fresh();
    const s = wp.begin({ name: "选" }); s.setWorkbench("sel", { a: [1, 2] });
    let err = ""; try { s.setWorkbench("bad", { x: NaN } as never); } catch (e) { err = (e as Error).message; }
    assert(/JSON/.test(err), `NaN 抛：${err}`);
    err = ""; try { s.setWorkbench("", 1); } catch (e) { err = (e as Error).message; }
    assert(err !== "", "空名字抛");
    const mine = { z: [1] }; s.setWorkbench("mine", mine); mine.z.push(2);
    s.commit();
    eq(bench(wp), `mine={"z":[1]};sel={"a":[1,2]}`, "拷了一份：调的人之后改手上那份不影响");
    assert(Object.isFrozen(wp.workbench("sel")) && Object.isFrozen((wp.workbench("sel") as { a: number[] }).a), "冻住");
    const m = await encode(freeze(wp, { writtenBy: "t" }));
    const back = open(m, [], { sources: sources() });
    eq(back.workbenchNames().length, 0, "开出来是空的");
  });
  it("第 7 条之外：抄一个 asset、删一个 asset、改指都不碰工作台（名字和 GUID 一样也不碰）", () => {
    const wp = fresh();
    let s = wp.begin({ name: "放" }); s.setWorkbench(MAT, { ref: MESH }); s.commit();
    s = wp.begin({ name: "抄、删" }); s.copyAsset(MAT, G(9)); s.removeAsset(MAT); const ch = s.commit();
    eq(ch.workbench.length, 0); eq(JSON.stringify(wp.workbench(MAT)), `{"ref":"${MESH}"}`);
    eq(wp.workbench(G(9)), undefined, "没有抄到名字 G(9) 上");
    eq(wp.refs.to(MESH).length, 1, "值里的 { ref } 不算引用：指着 MESH 的只有那个部件");
  });
});

describe("第七刀第一段：会话记号（第四节第 7 条）", () => {
  it("给了不是非空字符串 = 抛，这一步还开着、什么都没变", () => {
    const wp = fresh(), n = wp.history.length;
    const s = wp.begin({ name: "刀" }); s.setProperty(MAT, "name", "铁");
    for (const bad of ["", 3, null]) {
      let err: unknown = null; try { s.commit(undefined, { session: bad as never }); } catch (e) { err = e; }
      assert(err instanceof Error, `${JSON.stringify(bad)} 抛`);
    }
    eq(wp.history.length, n, "没进历史"); eq(wp.asset(MAT)!.property("name"), "铁", "还开着、样子没变");
    s.commit(undefined, { session: "knife-1" });
    eq(wp.peekUndo()!.session, "knife-1");
  });
  it("跟着这一条历史走：撤销再重做还在；history、peekUndo(back) 都交得出；没写 = undefined", () => {
    const wp = fresh();
    for (let i = 0; i < 3; i++) { const s = wp.begin({ name: `刀${i}` }); s.setProperty(MAT, "n", i); s.commit(undefined, { session: "k" }); }
    const s = wp.begin({ name: "别的" }); s.setProperty(MAT, "n", 9); s.commit();
    eq(wp.peekUndo()!.session, undefined, "没写 = undefined"); assert(!("session" in wp.peekUndo()!), "没写就没有这个键");
    eq([1, 2, 3].map((b) => wp.peekUndo(b)!.session).join(","), "k,k,k");
    wp.undo(); wp.undo(); wp.redo();
    eq(wp.peekUndo()!.session, "k", "撤销再重做还在");
    eq(wp.history.slice(-4).map((h) => h.session ?? "-").join(","), "k,k,k,-");
  });
  it("不进文件：带记号和不带记号做同样的事，字节一样", async () => {
    const a = fresh(), b = fresh();
    let s = a.begin({ name: "刀" }); s.setProperty(MAT, "n", 1); s.commit(undefined, { session: "k" });
    s = b.begin({ name: "刀" }); s.setProperty(MAT, "n", 1); s.commit();
    eq(await bytes(a), await bytes(b));
  });
  it("净变化是零、没进历史：记号丢掉（下一条没写记号的还是 undefined）", () => {
    const wp = fresh(), n = wp.history.length;
    let s = wp.begin({ name: "空" }); s.setProperty(MAT, "name", "铁"); s.setProperty(MAT, "name", "木头");
    s.commit(undefined, { session: "lost" });
    eq(wp.history.length, n);
    s = wp.begin({ name: "真的" }); s.setProperty(MAT, "n", 1); s.commit();
    eq(wp.peekUndo()!.session, undefined);
    assert(!wp.history.some((h) => h.session === "lost"), "哪一条都没有 lost");
  });
});

describe("第七刀第一段：试查（第四节第 8 条）", () => {
  it("规矩会拒的：check() 和 commit() 抛的 problems 逐项一样；check() 前后 openSeq、数据都没变；改好之后空、落定成", () => {
    const wp = fresh();
    const s = wp.begin({ name: "自己摆自己" });
    s.addPart(ROOT, { guid: P(7), of: ROOT });
    const seq = wp.openSeq, oc = JSON.stringify(Array.from(wp.parts.rowsOf(ROOT) as ArrayLike<number>));
    const got = s.check();
    eq(wp.openSeq, seq, "openSeq 不变"); eq(JSON.stringify(Array.from(wp.parts.rowsOf(ROOT) as ArrayLike<number>)), oc, "数据没变");
    assert(got.length > 0, "拒");
    eq(s.check().length, got.length, "再查一次一样");
    let thrown: readonly unknown[] = [];
    try { s.commit(); } catch (e) { assert(e instanceof RuleRefusedError, "RuleRefusedError"); thrown = (e as RuleRefusedError).problems; }
    eq(JSON.stringify(got), JSON.stringify(thrown), "逐项一样");
    eq(wp.openSeq, seq, "被拒之后 openSeq 也没变");
    s.removePart(ROOT, P(7));
    eq(s.check().length, 0, "改好之后空");
    s.setProperty(MAT, "n", 1);
    s.commit();
    eq(wp.asset(MAT)!.property("n"), 1, "落定成");
  });
  it("没开着的步不能查（一步关了再调 = 抛）", () => {
    const wp = fresh();
    const s = wp.begin({ name: "x" }); s.cancel();
    let err: unknown = null; try { s.check(); } catch (e) { err = e; }
    assert(err instanceof Error);
  });
});

describe("第七刀第一段：加一样数据不点名（第四节第 9 条，2.4 的验收）", () => {
  const src = fs.readFileSync("lib/workpiece/workpiece.ts", "utf8");
  const body = (head: RegExp): string => {
    const m = head.exec(src); assert(!!m, `找不到 ${head}`);
    let i = src.indexOf("{", m!.index), depth = 0, j = i;
    for (; j < src.length; j++) { if (src[j] === "{") depth++; else if (src[j] === "}" && --depth === 0) break; }
    return src.slice(i, j + 1);
  };
  const DATA = /\.(meta|props|attrs|blobs|emb|parts|wb)\b/;
  it("清掉翻过的记账、退到保存点、只报翻过的：三处不出现任何一样数据的名字", () => {
    const clear = body(/\n  clearFlips\(\): void /), rewindTo = body(/\n  #rewindTo\(k: number\): Changes /);
    assert(!DATA.test(clear), `clearFlips 点了名：${clear}`);
    assert(!DATA.test(rewindTo), `#rewindTo 点了名：${rewindTo}`);
    assert(/d\.beforeRewind\(k\)/.test(rewindTo) && /d\.flipsOnly = true/.test(rewindTo) && /d\.flipsOnly = false/.test(rewindTo), "照 data() 挨个问");
    assert(!/\.parts\.beforeRewind|\.clearFlip\(/.test(src), "没有单叫的 parts.beforeRewind / clearFlip");
  });
  it("工作台在 workpiece.ts 里只出现在：字段、构造时 new 一次、data() 名单、自己的三个方法", () => {
    const lines = src.split("\n").map((l, i) => [i + 1, l] as const).filter(([, l]) => /\.wb\b|\bwb:|new Workbench/.test(l.replace(/\/\/.*$/, "")));
    const where = lines.map(([, l]) => (/readonly wb: Workbench/.test(l) ? "field" : /new Workbench/.test(l) ? "new" : /data\(\): readonly AssetData\[\]/.test(l) ? "data" : /c\.wb\.(has|write)\(/.test(l) ? "setWorkbench" : /wb\.get\(name\)/.test(l) ? "workbench" : /wb\.names\(\)/.test(l) ? "workbenchNames" : `?${l.trim()}`));
    eq([...new Set(where)].sort().join(","), "data,field,new,setWorkbench,workbench,workbenchNames", where.join(" | "));
    eq(where.filter((w) => w === "new").length, 1);
    const sw = body(/\n  setWorkbench\(name: string, value: Json \| undefined\): void /);
    eq(lines.filter(([, l]) => /c\.wb\.(has|write)\(/.test(l)).every(([, l]) => sw.includes(l.trim())), true, "c.wb.has / write 只在 setWorkbench 里");
  });
});
