// test/undo-json-diff.test.ts —— 大刀第十四刀第 4 节第 1–3 条：JSON 组件的「这一处从什么变成了什么」、"unpublished" 这种问法。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十四刀第 1 段）。只经 lib/undo/index.ts（和三种容器的公开面）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { walk } from "./undo-contract.ts";
import { jsonSubject } from "./undo-json-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
/** 报的东西拍成字符串：函数（diff 那个口）不拍，不是普通对象的（blob 本身）只记一个名字。 */
const P = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === "function" ? undefined : x !== null && typeof x === "object" && !Array.isArray(x) && !ArrayBuffer.isView(x) && Object.getPrototypeOf(x) !== Object.prototype ? `<${x.constructor.name}>` : ArrayBuffer.isView(x) ? [...(x as Uint8Array)] : x));
const throwsRe = (f: () => unknown, re: RegExp, what: string) => { let m = ""; try { f(); } catch (e) { m = String(e); } assert(re.test(m), `${what}: expected ${re}, got ${m || "no throw"}`); };
/** 一份清单的 diff 拍成一串（before 抄下来）。 */
const lines = (r: U.JsonChanges | null) => {
  const out: string[] = [];
  for (const c of r?.changed ?? []) c.diff((at, b, a) => out.push(`${c.key} ${J(at)} ${J(b) ?? "-"} → ${J(a) ?? "-"}`));
  return out.sort();
};

describe("第十四刀第 4 节第 1 条：底层的「从什么变成什么」对着深抄（随机走：发布、取消、撤销、重做、预演的帧、写回原值、清单插删）", () => {
  it("带身份的清单那一套（放 / 插 / 删 / sub）：每一种清单（发布的、这一步的、unpublished）都对得上", () => {
    let diffs = 0;
    for (const seed of [141, 142, 143, 144]) {
      const s = jsonSubject("j", { ports: true, diff: true });
      walk([s], seed, 700);
    }
    // 数一下真的走到了：另起一份看 diffs
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j", { devChecks: true });
    j.load("a", { parts: [{ id: 1, of: { ref: "x" } }] });
    const st = wp.begin();
    j.put(st.pass, ["a", "parts"], [1], [{ ref: "y" }], { by: "id", sub: ["of"] });
    diffs += lines(j.changes("unpublished")).length;
    st.cancel();
    eq(diffs, 1, "走到了");
  });
  it("整份换的那一套（setIn）也对得上", () => { for (const seed of [151, 152]) walk([jsonSubject("j", { setIn: true, diff: true })], seed, 600); });
  it("先改里面再整个换掉：before 是起点时的样子（摆回去的），不是被改过的那块", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j", { devChecks: true });
    j.load("a", { d: { x: 1, y: { z: 2 } }, parts: [{ id: 1, look: { c: 0 } }] });
    const st = wp.begin();
    j.put(st.pass, ["a", "d", "y"], ["z"], [3]);
    j.put(st.pass, ["a", "parts"], [1], [5], { by: "id", sub: ["look", "c"] });
    j.put(st.pass, ["a"], ["d"], [{ w: 9 }]);
    j.delete(st.pass, ["a", "parts"], [1], { by: "id" });
    j.insert(st.pass, ["a", "parts"], [{ id: 2 }], { by: "id" });
    eq(J(lines(j.changes("step"))), J([
      `a ["d"] {"x":1,"y":{"z":2}} → {"w":9}`,
      `a ["parts",{"by":"id","is":1}] {"id":1,"look":{"c":0}} → -`,
      `a ["parts",{"by":"id","is":2}] - → {"id":2}`,
    ]), "整个换下来的那块里面摆回了起点");
    st.commit();
  });
  it("写了又写回原值、换成一样的一份 = 不报；整个名字放进来 / 拿掉 = 报一次、at 是空的", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    j.load("a", { x: 1, d: { y: [1, { z: 2 }] } });
    const st = wp.begin();
    j.put(st.pass, ["a"], ["x"], [2]); j.put(st.pass, ["a"], ["x"], [1]);
    j.put(st.pass, [], ["b"], [{ y: 1 }]); j.delete(st.pass, [], ["a"]);
    eq(J(lines(j.changes("step"))), J([`a [] {"x":1,"d":{"y":[1,{"z":2}]}} → -`, `b [] - → {"y":1}`]), "a 拿掉、b 放进来");
    st.commit();
  });
  it("换成一样的一份 = 不报（里面同样也不报）；换成差一点的 = 报那一处", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    j.load("a", { d: { y: [1, { z: 2 }] }, e: { w: 1 } });
    const st = wp.begin();
    j.put(st.pass, ["a"], ["d"], [{ y: [1, { z: 2 }] }]);
    j.put(st.pass, ["a"], ["e"], [{ w: 2 }]);
    eq(J(lines(j.changes("step"))), J([`a ["e"] {"w":1} → {"w":2}`]), "只报 e");
    st.commit();
  });
  it("只在拿到清单的那一下能叫：之后写过、发布过 = 抛", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    j.load("a", { x: 1 });
    const st = wp.begin();
    j.put(st.pass, ["a"], ["x"], [2]);
    const r = j.changes("unpublished")!;
    j.put(st.pass, ["a"], ["x"], [3]);
    throwsRe(() => r.changed[0].diff(() => {}), /only good at the moment/, "写过之后");
    st.commit();
  });
});

describe("第十四刀第 4 节第 2 条：unpublished 不清账，问之前之后 step / 发布都一样（三种容器）", () => {
  const run = (setup: (wp: U.Workpiece) => { write(p: U.WritePass, i: number): void; who: string }) => {
    const out: string[] = [];
    for (const ask of [false, true]) {
      const wp = new U.Workpiece(), t = setup(wp), seen: string[] = [];
      wp.onChanges((c) => seen.push(J([c.why, [...c.reports.keys()], P(c.reports.get(t.who))])));
      const st = wp.begin();
      t.write(st.pass, 1);
      const a = P(st.changed().reports.get(t.who));
      if (ask) { st.unflushed(); st.unflushed(); }
      const b = P(st.changed().reports.get(t.who));
      st.flush();
      t.write(st.pass, 2);
      if (ask) st.unflushed();
      st.commit();
      out.push(J([a, b, seen]));
    }
    eq(out[1], out[0], "问过 unflushed 和没问过一样");
  };
  it("JSON", () => run((wp) => { const j = new U.JsonStore(wp, "j"); j.load("a", { x: 0 }); return { who: "j", write: (p, i) => j.put(p, ["a"], ["x"], [i]) }; }));
  it("稠密数组", () => run((wp) => {
    const t = new U.Arrays(wp, "t");
    return { who: "t", write: (p, i) => { if (!t.table("tab")) t.addTable(p, "tab", 1, [{ spec: { name: "c", type: "f64" }, data: [0] }]); t.table("tab")!.set(p, "c", [0], [i]); } };
  }));
  it("字节（Blobs 里的 RangedBytes）", () => run((wp) => {
    const b = new U.Blobs(wp, "b"), r = new U.RangedBytes(Uint8Array.of(0, 0, 0, 0), "rb");
    b.load("k", r);
    return { who: "b", write: (p, i) => r.write(p, [0], [Uint8Array.of(i)]) };
  }));
});

describe("第十四刀第 4 节第 3 条：before 只在 visit 那一下里能读（devChecks 开着）", () => {
  it("留下来的 before 之后再读 = 抛；visit 里面改它 = 抛", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j", { devChecks: true });
    j.load("a", { d: { x: { y: 1 } } });
    const st = wp.begin();
    j.put(st.pass, ["a"], ["d"], [{ z: 1 }]);
    let kept: U.Json | undefined, inner: U.Json | undefined;
    j.changes("step")!.changed[0].diff((at, b) => {
      kept = b; inner = (b as { x: U.Json }).x;
      eq(J(b), `{"x":{"y":1}}`, "那一下里能读");
      throwsRe(() => { (b as Record<string, U.Json>).w = 1; }, /read-only/, "改它");
    });
    throwsRe(() => J(kept), /revoked/, "之后读 before");
    throwsRe(() => J(inner), /revoked/, "之后读 before 里面的一块");
    st.commit();
  });
});
