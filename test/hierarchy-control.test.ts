// test/hierarchy-control.test.ts —— 层次控件（src/user-space/interaction/lists/hierarchy-control.ts）：拿一页假的跑，只查层级页碰不到的几条；层级页自己的在 outliner-status.test.ts。
// created 2026-12-17 by Claude Opus 5.5（层次控件工单第 1 刀）。
import { describe, it, eq, assert } from "./runner.mjs";
import { openHierarchyControl, type HierarchyNode } from "../src/user-space/interaction/lists/hierarchy-control.ts";

/** 东西 → 它的孩子。东西能出现在几条路上，也能绕回自己。 */
function rig(kids: Record<string, string[]>) {
  const about = { subject: "一" };
  let expanded: string[] = [];
  const log: string[] = [];
  const node = (path: string[], count: number, index: number): HierarchyNode<string[]> => {
    const thing = path[path.length - 1], ks = kids[thing] ?? [];
    return { id: path.join("/"), ref: path, thing, row: { label: thing }, marks: [], hasChildren: ks.length > 0, children: () => ks.map((k, i) => node([...path, k], ks.length, i)), rename: true, drag: true, place: { index, count }, reorder: true, menu: [],
      drawer: () => [{ group: "list", key: thing, def: { kind: "bool", label: thing, def: false, scope: "session" }, value: true }] };
  };
  const list = openHierarchyControl<string[]>({
    frame: () => ({ title: "假", minDragDepth: 0, options: [], help: null, search: null, commands: [], empty: null }),
    top: () => kids.top.map((k, i) => node([k], kids.top.length, i)),
    changed: () => true, close() {}, subject: () => about.subject,   // 订阅不到的页：每次现排
    expansion: { read: () => expanded, write: (x) => { expanded = [...x]; } },
    everyRow() { const all = new Map<string, string | null>(); const go = (ks: string[], up: string[]): void => { for (const k of ks) { const p = [...up, k]; all.set(p.join("/"), up.length ? up.join("/") : null); if (!up.includes(k)) go(kids[k] ?? [], p); } }; go(kids.top, []); return all; },
    words: { noun: () => "", one: "这一个" }, switches: [], isOn: () => false, switchCalls: () => [], others: () => [], renameCalls: () => [],
    moveCalls: (r, to) => { log.push(`move ${r.join("/")} ${to}`); return []; }, refuseDrop: () => null,
    reparent: (r, onto, before) => { log.push(`reparent ${r.join("/")} → ${onto.join("/")} @${before}`); },
    tap: (r, _how, open) => { open.drawers.add(r.join("/")); }, context() {}, menu() {}, step: () => true, say() {}, refuse: (t) => { log.push(t); },
  });
  list.setOpen(true);
  const rows = () => { list.changed(); return list.display()!.rows; };
  return { list, rows, log, kids, about, expand: (row: string) => list.act({ kind: "expand", row, open: true }) };
}

describe("层次控件：几页共用的交互", () => {
  it("同一样东西在两条路上 = 两行，各自展开；在自己的祖先里 = 不再展开", () => {
    const r = rig({ top: ["a", "b"], a: ["c"], b: ["c"], c: ["a"] });
    r.rows(); r.expand("a"); r.expand("a/c");
    eq(r.rows().map((x) => `${x.id}:${x.caret}`).join(" "), "a:open a/c:open a/c/a:null b:closed");
  });
  it("拖：同一个父亲底下 = 换算成第几个；换父亲交给那一页；放进自己里面不行", () => {
    const r = rig({ top: ["a", "b", "d"], a: ["c"] });
    r.rows(); r.expand("a");
    r.list.act({ kind: "drop", row: "a/c", parent: "b", before: null });
    r.list.act({ kind: "drop", row: "b", parent: "a", before: "a/c" });
    r.list.act({ kind: "drop", row: "a", parent: "a/c", before: null });
    eq(r.log.join("；"), "reparent a/c → b @null；reparent b → a @0；放不进自己里面");
  });
  it("每次现排的页：没变 = 同一个对象；新出来的行一路展开到它、闪的记号留到下一次真的变", () => {
    const r = rig({ top: ["a"], a: ["c"] });
    const one = r.rows();
    assert(r.rows() === one, "没变 = 同一个对象");
    r.kids.a.push("n");
    const two = r.rows();
    eq(two.find((x) => x.marks.includes("fresh"))?.id, "a/n");
    assert(r.rows() === two, "没再变 = 还是那一份");
    r.kids.top.push("z");
    eq(r.rows().filter((x) => x.marks.includes("fresh")).map((x) => x.id).join(), "z");
  });
  it("整页换了一样东西 = 只记、不闪；之后新出来的照样闪", () => {
    const r = rig({ top: ["a"], a: ["c"] }), fresh = () => r.rows().filter((x) => x.marks.includes("fresh")).map((x) => x.id).join();
    r.rows(); r.about.subject = "二"; r.kids.top = ["d", "e"];
    eq(fresh(), ""); r.kids.top.push("f"); eq(fresh(), "f");
  });
  it("抽屉开在那一行下面", () => {
    const r = rig({ top: ["a", "b"] });
    r.rows(); r.list.act({ kind: "tap", row: "b", clicks: 1, shift: false, ctrl: false });
    eq(r.rows().filter((x) => x.drawer).map((x) => x.id).join(), "b");
  });
  it("公共层不 import 任何一家系统、数据基座（ApiCall 这个类型除外）", async () => {
    const fs = await import("node:fs" as string) as { readFileSync(p: URL, e: string): string };
    const src = fs.readFileSync(new URL("../src/user-space/interaction/lists/hierarchy-control.ts", import.meta.url), "utf8");
    const from = [...src.matchAll(/^import (type )?.*from "([^"]+)"/gm)].filter((m) => /systems\/|document-model|derived-data|lib\//.test(m[2]));
    eq(from.map((m) => `${m[1] ?? ""}${m[2]}`).join(), "type ../../../systems/api/index.ts");
  });
});
