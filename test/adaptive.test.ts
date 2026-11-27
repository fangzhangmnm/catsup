// test/adaptive.test.ts —— 第五十九刀：自适应的规则（src/adaptive，user 说的「财政部」）+ 壳里照办的那一小段（src/tools/adaptive-step.ts）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。场景 = 成文定义第八节 8.4 第 15 条；数调小来走到（约束 2）。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Call } from "../lib/undo/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, type Document } from "../lib/document/index.ts";
import { ADAPTIVE_CONFIG, describeRules, ordersFor, type AdaptiveConfig } from "../src/adaptive/index.ts";
import { followAdaptive } from "../src/tools/adaptive-step.ts";

const fs = (await import("node:fs" as string)) as { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };
const { readFileSync, readdirSync, statSync } = fs;
const join = (a: string, b: string): string => `${a}/${b}`;
const J = (v: unknown) => JSON.stringify(v);
const A = "00000000-0000-4000-8000-000000000001";
const SMALL: AdaptiveConfig = { ...ADAPTIVE_CONFIG, packIdle: { on: true, minDead: 4, fraction: 0.5 } };
function make(n: number): Document {
  let k = 0;
  const d = createDocument({ sources: { mintEtag: () => `e${++k}`, now: () => `t${k}` }, registrations: STANDARD_REGISTRATIONS }, { conventions: {}, writtenBy: "adaptive.test" });
  d.runGesture([{ name: "asset.add", args: { guid: A, type: "definitions", properties: { name: "a" } } }, { name: "asset.addAttribute", args: { guid: A, domain: "pt", spec: { name: "x", type: "f64" } } }, { name: "asset.addElements", args: { guid: A, domain: "pt", count: n, values: { x: Array.from({ length: n }, (_, i) => i) } } }]);
  return d;
}
const del = (rows: number[]): Call => ({ name: "asset.deleteElements", args: { guid: A, domain: "pt", rows } });
const rows = (d: Document) => { const t = d.reader.table(A, "pt")!; return [t.end, t.dead]; };
function depth(d: Document): number { let u = 0; while (d.canUndo()) { d.undo(); u++; } for (let k = 0; k < u; k++) d.redo(); return u; }

describe("第五十九刀：自适应的规则（场景 15）", () => {
  it("离开物体编辑之后那样东西死行是 0；接在离开那一步后面，撤一次一起退", () => {
    const d = make(10); d.runGesture([del([1])]);
    const top = d.topHistoryStep(), u = depth(d);
    eq(J(ordersFor("afterCommit", d.reader, [A], SMALL)), "[]", "落定之后：1 / 10 没过线");
    const r = followAdaptive(d, "leaveObjectEdit", [A], { config: SMALL });
    eq(J(r.ran.map((o) => [o.rule, o.guid, o.dead, o.end])), J([["packOnLeave", A, 1, 10]]), "离开：有死行就填，说出规则、东西、数");
    eq(J(rows(d)), J([9, 0]), "死行 0"); eq(d.topHistoryStep(), top, "接在最上面那一条后面"); eq(depth(d), u, "历史不多一步");
    d.undo(); eq(J(rows(d)), J([10, 0]), "撤一次 = 删和填一起退");
  });
  it("死行过半触发一次、不连着触发（自己叫出来的那一步不再过线；下一步落定也不过）", () => {
    const d = make(10);
    d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    const said: string[] = [];
    const r = followAdaptive(d, "afterCommit", [A], { config: SMALL, tell: (s) => said.push(s) });
    eq(J(r.ran.map((o) => [o.rule, o.dead, o.end])), J([["packIdle", 6, 10]]), "6 / 10、不少于 4：触发");
    eq(said.length, 1, "说了一句"); eq(J(rows(d)), J([4, 0]), "填了");
    eq(J(ordersFor("afterCommit", d.reader, [A], SMALL)), "[]", "填完再问 = 不过线");
    d.runGesture([del([0])]);
    eq(J(followAdaptive(d, "afterCommit", [A], { config: SMALL }).ran), "[]", "下一步只死 1 / 4 行：不过线（门槛只量浪费）");
  });
  it("没到门槛不填：死行过半但少于最少行数；死行够数但没过半", () => {
    const a = make(6); a.runGesture([del([0, 1, 2])]);
    eq(J(ordersFor("afterCommit", a.reader, [A], SMALL)), "[]", "3 / 6 过半但少于 4");
    const b = make(20); b.runGesture([del([0, 1, 2, 3, 4])]);
    eq(J(ordersFor("afterCommit", b.reader, [A], SMALL)), "[]", "5 / 20 够数但没过半");
    eq(J(ordersFor("afterCommit", b.reader, [A])), "[]", "出厂的数（4096）更不过");
  });
  it("站在历史中间时不动：被拒、一条命令没跑", () => {
    const d = make(10); d.runGesture([del([0, 1, 2, 3, 4, 5])]); d.runGesture([del([6])]); d.undo();
    const before = J(rows(d));
    const r = followAdaptive(d, "afterCommit", [A], { config: SMALL });
    eq(r.refused, "notAtHistoryTop", "被拒"); eq(J(rows(d)), before, "没动"); eq(d.canRedo(), true, "重做那一条还在");
  });
  it("作品锁着：填洞被门拒，当被拒，什么都没改（过渡：锁着时不问等统筹定）", () => {
    const d = make(10); d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    const top = d.topHistoryStep(), before = J(rows(d));
    d.setWriteLock(() => "作品锁着");
    eq(followAdaptive(d, "leaveObjectEdit", [A], { config: SMALL }).refused, "locked", "被拒");
    eq(J(rows(d)), before, "没动"); eq(d.topHistoryStep(), top, "号不变"); eq(d.gestureOpen, false, "没留着开着的手势");
  });
  it("总开关关掉 = 什么都不交；规则说得出来", () => {
    const d = make(10); d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    eq(J(ordersFor("leaveObjectEdit", d.reader, [A], { ...SMALL, on: false })), "[]", "关了");
    assert(describeRules().length === 3 && describeRules().some((s) => s.includes("4096")), "出厂的数说得出来");
  });
});

describe("第五十九刀：守卫（规则只住 src/adaptive）", () => {
  const walk = function* (dir: string): Generator<string> { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) yield* walk(p); else if (/\.(ts|mjs|js)$/.test(f)) yield p; } };
  it("lib/ 里搜不到它", () => {
    const hits = [...walk("lib")].filter((p) => /adaptive/.test(readFileSync(p, "utf8")));
    eq(J(hits), "[]", "lib/ 不认识自适应的规则");
  });
  it("它不 import 壳和页面的代码（只 import lib 的类型）", () => {
    for (const p of walk("src/adaptive")) {
      const imps = [...readFileSync(p, "utf8").matchAll(/^import[^\n]*from\s+"([^"]+)"/gm)].map((m) => m[1]);
      for (const i of imps) assert(i.startsWith("../../lib/") || i.startsWith("./"), `${p} import 了 ${i}`);
    }
  });
  it("填洞那条命令只在 src/adaptive 里点名（别处不判该不该填）", () => {
    const hits = [...walk("src")].filter((p) => !p.startsWith(join("src", "adaptive")) && readFileSync(p, "utf8").includes("asset.packRows"));
    eq(J(hits), "[]", "src/ 别处不叫填洞");
  });
});
