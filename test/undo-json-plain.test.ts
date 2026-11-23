// test/undo-json-plain.test.ts —— 数值的写用覆盖，只有结构的写用差（大刀第十五刀 4½；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）。只经 lib/undo/index.ts。
// touched 的每一条带 plain：并进去的每一下写都是「数换数」（数、字符串、真假、null、只装这些的数组）= true；只会从 true 变 false。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 4 段）：算差（diff）和 unpublished 拿掉；「diff 不报 plain」那一组跟着删，跨 flush 那条改问游标。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";

const J = (v: unknown) => JSON.stringify(v);
function rig(doc: U.Json) {
  const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
  j.load("a", doc);
  return { wp, j, st: wp.begin() };
}
const touched = (j: U.JsonStore) => j.changes("step")?.changed.find((c) => c.key === "a")?.touched ?? [];
const plains = (j: U.JsonStore) => J(touched(j).map((t) => [t.at, t.children ? [t.children.ids, t.children.sub] : null, t.plain]));

describe("大刀第十五刀 4½ 测试：plain 对不对", () => {
  it("数换数 = true；字符串、真假、null、只装数的数组（套着的也算）都算数", () => {
    const { j, st } = rig({ n: 1, s: "a", b: true, z: null, v: [1, 2], vv: [[1], [2, "x"]] });
    j.put(st.pass, ["a"], ["n", "s", "b", "z", "v", "vv"], [2, "b", false, 3, [3, 4, 5], [[null], [true]]]);
    eq(plains(j), J([[[], [["n", "s", "b", "z", "v", "vv"], []], true]]));
    st.commit();
  });
  it("加一个键、删一个键、值里有字典（换进来或者换走的）= false", () => {
    for (const [what, f] of [
      ["加一个键", (j: U.JsonStore, p: U.WritePass) => j.put(p, ["a"], ["new"], [1])],
      ["删一个键", (j: U.JsonStore, p: U.WritePass) => j.delete(p, ["a"], ["n"])],
      ["换进来的有字典", (j: U.JsonStore, p: U.WritePass) => j.put(p, ["a"], ["n"], [{ x: 1 }])],
      ["换走的有字典", (j: U.JsonStore, p: U.WritePass) => j.put(p, ["a"], ["d"], [1])],
      ["数组里有字典", (j: U.JsonStore, p: U.WritePass) => j.put(p, ["a"], ["v"], [[1, { x: 1 }]])],
      ["插一项", (j: U.JsonStore, p: U.WritePass) => j.insert(p, ["a", "l"], [{ id: 9 }], { by: "id" })],
      ["删一项", (j: U.JsonStore, p: U.WritePass) => j.delete(p, ["a", "l"], [1], { by: "id" })],
    ] as const) {
      const { j, st } = rig({ n: 1, d: { x: 1 }, v: [1], l: [{ id: 1 }] });
      f(j, st.pass);
      const t = touched(j);
      assert(t.length === 1 && t[0].plain === false, `${what}：${J(t)}`);
      st.commit();
    }
  });
  it("同一处先数的写、再结构的写 = false；倒回去再写数也不变回 true（只会从 true 变 false）；撤销、重做报的是落定时那一份", () => {
    const { wp, j, st } = rig({ n: 1, d: { x: 1 } });
    j.put(st.pass, ["a"], ["n"], [2]);
    eq(touched(j)[0].plain, true, "先数的写");
    const m = st.mark();
    j.put(st.pass, ["a"], ["n"], [{ y: 1 }]);
    eq(touched(j)[0].plain, false, "再结构的写");
    st.rewindTo(m);
    j.put(st.pass, ["a"], ["n"], [3]);
    eq(touched(j)[0].plain, false, "倒回去再写数：还是 false");
    st.rewindTo(0);
    j.put(st.pass, ["a"], ["n"], [4]);
    eq(touched(j)[0].plain, false, "倒回开头再写数：还是 false");
    const done = st.commit()!.reports.get("j") as U.JsonChanges;
    eq(done.changed[0].touched[0].plain, false, "落定那一份");
    eq((wp.history.undo()!.changes.reports.get("j") as U.JsonChanges).changed[0].touched[0].plain, false, "撤销");
    eq((wp.history.redo()!.changes.reports.get("j") as U.JsonChanges).changed[0].touched[0].plain, false, "重做");
    const st2 = wp.begin();
    j.put(st2.pass, ["a"], ["n"], [5]);
    eq(touched(j)[0].plain, true, "下一步重新算：数换数 = true");
    st2.commit();
  });
  it("发布前后：游标（一本账）跨了 flush 也带 plain，先数后结构的是 false", () => {
    const { j, st } = rig({ n: 1 });
    const c = j.openCursor();
    j.put(st.pass, ["a"], ["n"], [2]);
    st.flush();
    j.put(st.pass, ["a"], ["n"], [{ q: 1 }]);
    eq(J((c.take()?.get("a") ?? []).map((t) => t.plain)), J([false]), "游标");
    c.close();
    eq(J(touched(j).map((t) => t.plain)), J([false]), "这一步");
    st.commit();
  });
});
