// test/undo-json-identity-cursor.test.ts —— 大刀第十六刀测试第 1、2 条：身份表常在；游标（每张表一本「写过哪里」的账）（施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 1 段）。只经 lib/undo、lib/asset-workpiece 的出口和测试的工具文件。
// edited 2026-11-24 by Claude Opus 5.5（大刀第十七刀第 1 段）：load 记进账（整个加）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { RESERVED_KEYS } from "../lib/asset-workpiece/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
type Item = { id: number; v: unknown };
const by = { by: "id" } as const;
const at = (id: number) => ["a", "l", { by: "id", is: id }] as U.JsonPath;

function rig(doc: U.Json) {
  const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
  j.load("a", doc);
  return { wp, j };
}
/** 按身份 find 到的 = 清单里身份是它的那一项（同一个对象）；不在的 = undefined。 */
function checkFind(j: U.JsonStore, tag: string, also: readonly number[] = [4, 5, 6, 77]): void {
  const L = (j.get("a") as { l: Item[] }).l;
  for (const id of new Set([...L.map((x) => x.id), ...also])) {
    const got = j.find(at(id)), want = L.find((x) => x.id === id);
    assert(got === want, `${tag}: id ${id} → ${J(got)}, the list has ${J(want)}`);
  }
}

describe("大刀第十六刀测试第 1 条：身份表常在（记那一项、插删换当场跟着改）", () => {
  it("插、删、换项、按身份写进一项、撤销、重做、回到记号、预演退回重写、取消之后，按身份取到的都对", () => {
    const { wp, j } = rig({ l: [{ id: 1, v: 1 }, { id: 2, v: 2 }, { id: 3, v: 3 }] });
    checkFind(j, "开始");
    const st = wp.begin();
    j.insert(st.pass, ["a", "l"], [{ id: 4, v: 4 }], { by: "id", before: 2 }); checkFind(j, "插在 2 前面");
    j.delete(st.pass, ["a", "l"], [1], by); checkFind(j, "删 1");
    j.put(st.pass, ["a", "l"], [3], [{ id: 3, v: 30 }], by); checkFind(j, "整项换 3");
    j.put(st.pass, ["a", "l"], [4], [40], { by: "id", sub: ["v"] }); checkFind(j, "按身份写进 4");
    eq(J(j.find([...at(4), "v"])), "40", "写进去了");
    const m = st.mark();
    j.delete(st.pass, ["a", "l"], [2, 3], by); j.insert(st.pass, ["a", "l"], [{ id: 5, v: 5 }], by); checkFind(j, "记号之后删两项插一项");
    st.rewindTo(m); checkFind(j, "回到记号");
    j.put(st.pass, ["a", "l"], [2], [22], { by: "id", sub: ["v"] }); checkFind(j, "退回之后重写");
    eq(J((j.get("a") as { l: Item[] }).l.map((x) => x.id)), J([4, 2, 3]), "先后");
    st.commit(); checkFind(j, "落定");
    wp.history.undo(); checkFind(j, "撤销");
    eq(J((j.get("a") as { l: Item[] }).l.map((x) => x.id)), J([1, 2, 3]), "撤销回到开始");
    wp.history.redo(); checkFind(j, "重做");
    const st2 = wp.begin();
    j.insert(st2.pass, ["a", "l"], [{ id: 6, v: 6 }], { by: "id", before: 4 }); j.delete(st2.pass, ["a", "l"], [3], by);
    j.put(st2.pass, ["a", "l"], [2], [{ id: 2, v: "x" }], by); checkFind(j, "第二步");
    st2.cancel(); checkFind(j, "取消");
    eq(J((j.get("a") as { l: Item[] }).l.map((x) => x.id)), J([4, 2, 3]), "取消回到第二步开头");
  });
  it("十万项的清单里插、删一项之后再按身份写另一项：不重编整张（撤销、重做之后也不）", () => {
    const N = 100_000, l: Item[] = [];
    for (let i = 0; i < N; i++) l.push({ id: i, v: 0 });
    const { wp, j } = rig({ l } as never);
    const st = wp.begin();
    j.put(st.pass, ["a", "l"], [5], [1], { by: "id", sub: ["v"] });   // 第一次用到：编一次
    const b0 = U.jsonIdentityBuilds();
    j.insert(st.pass, ["a", "l"], [{ id: -1, v: 0 }], { by: "id", before: 50_000 });
    j.delete(st.pass, ["a", "l"], [7], by);
    j.put(st.pass, ["a", "l"], [99_999], [2], { by: "id", sub: ["v"] });
    j.put(st.pass, ["a", "l"], [123], [{ id: 123, v: 9 }], by);
    eq(U.jsonIdentityBuilds() - b0, 0, "插、删、按身份写、整项换：一次没编");
    st.commit();
    wp.history.undo(); wp.history.redo();
    const st2 = wp.begin();
    j.put(st2.pass, ["a", "l"], [-1], [3], { by: "id", sub: ["v"] });
    eq(U.jsonIdentityBuilds() - b0, 0, "落定、撤销、重做之后再写：还是没编");
    eq(J([j.find([...at(99_999), "v"]), j.find([...at(-1), "v"]), j.find(at(7)), j.find([...at(123), "v"])]), J([2, 3, undefined, 9]), "值都对");
    st2.commit();
  });
});

const ats = (m: ReadonlyMap<string, readonly U.JsonTouched[]> | null, k: string) =>
  J((m?.get(k) ?? []).map((t) => [t.at, t.children ? [t.children.by, [...t.children.ids].sort(), t.children.sub] : null]));
const keys = (m: ReadonlyMap<string, unknown> | null) => (m === null ? "null" : J([...m.keys()].sort()));

describe("大刀第十六刀测试第 2 条：游标（一本「写过哪里」的账）", () => {
  it("load（整个加）、放、插、删、回到记号、落定时倒回没变的名字、撤销、重做、取消之后 take 都报到；连着 take 两次第二次 null", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    const c = j.openCursor();
    j.load("a", { n: 1, l: [{ id: 1 }, { id: 2 }] }); j.load("b", { x: 1 });
    const t0 = c.take();
    eq(keys(t0), J(["a", "b"]), "load 记（第十七刀第 2 节）"); eq(ats(t0, "a"), J([[[], null]]), "load = 整个加（at 空的那一条）");
    eq(c.take(), null, "load 之后连着第二次 = null");
    const st = wp.begin();
    j.put(st.pass, ["a"], ["n"], [2]);
    const t1 = c.take();
    eq(keys(t1), J(["a"]), "放"); eq(ats(t1, "a"), J([[[], [null, ["n"], []]]]), "放：哪里");
    eq(c.take(), null, "连着第二次 = null");
    j.insert(st.pass, ["a", "l"], [{ id: 9 }], by);
    eq(ats(c.take(), "a"), J([[["l"], ["id", [9], []]]]), "插");
    j.delete(st.pass, ["a", "l"], [1], by);
    eq(ats(c.take(), "a"), J([[["l"], ["id", [1], []]]]), "删");
    const m = st.mark();
    j.put(st.pass, ["b"], ["x"], [5]);
    c.take();
    st.rewindTo(m);
    eq(keys(c.take()), J(["b"]), "回到记号：倒回去的 b 报到");
    j.put(st.pass, ["b"], ["x"], [6]); j.put(st.pass, ["b"], ["x"], [1]);   // b 写了又写回原样：落定时倒回没变的名字
    c.take();
    st.commit();
    eq(keys(c.take()), J(["b"]), "落定时倒回没变的名字：报到");
    wp.history.undo();
    assert(keys(c.take()).includes("\"a\""), "撤销报到 a");
    wp.history.redo();
    assert(keys(c.take()).includes("\"a\""), "重做报到 a");
    const st2 = wp.begin();
    j.put(st2.pass, ["a"], ["n"], [7]);
    c.take();
    st2.cancel();
    eq(keys(c.take()), J(["a"]), "取消报到");
    eq(c.take(), null, "取消之后再 take = null");
  });
  it("两本账各记各的；close 之后不再记、take 一律交 null（之前记下没交的也不交；第二十四刀第 0 节）", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    j.load("a", { n: 1 }); j.load("b", { n: 1 });
    const c1 = j.openCursor(), st = wp.begin();
    j.put(st.pass, ["a"], ["n"], [2]);
    const c2 = j.openCursor();
    j.put(st.pass, ["b"], ["n"], [2]);
    eq(keys(c2.take()), J(["b"]), "后开的只有开账之后的");
    eq(keys(c1.take()), J(["a", "b"]), "先开的两个都有");
    j.put(st.pass, ["a"], ["n"], [3]);
    c1.close();
    j.put(st.pass, ["b"], ["n"], [3]);
    eq(c1.take(), null, "close 之前记下没交的也不交");
    eq(c1.take(), null, "close 之后不再记");
    eq(keys(c2.take()), J(["a", "b"]), "另一本照记");
    st.commit();
  });
  it("工件的 cursor()：东西的 GUID → 写过哪里；保留的键上的不列", () => {
    const k = fresh(), A = k.aw, W = A.writer, G = gid(1);
    const c0 = A.cursor({ json: true }), c = { take: () => { const m = c0.take(); return m && new Map([...m].map(([g, x]) => [g, x.json] as const)); }, close: () => c0.close() };
    A.load.asset(G, { _type: "plain", _etag: null, _timestamp: null, d: { x: 1 } } as never);
    eq(ats(c.take(), G), J([[[], null]]), "load 记一笔整个加（第十七刀第 2 节）");
    const x = A.gestures.begin({ label: "t", direct: true });
    W.put(x.pass, G, ["d"], ["x"], [2]);
    x.commit();
    const t = c.take();
    eq(keys(t), J([G]), "报到那一样东西");
    for (const e of t!.get(G)!) assert(!(e.at.length && typeof e.at[0] === "string" && RESERVED_KEYS.has(e.at[0])), `保留的键不列：${J(e)}`);
    assert(t!.get(G)!.some((e) => J(e.at) === J(["d"])), `写的那一处在：${ats(t as never, G)}`);
    c.close();
  });
});
