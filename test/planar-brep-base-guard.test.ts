// test/planar-brep-base-guard.test.ts —— 只有 planar-brep 的底座从开着的一段的把手上拿 planar-brep 的表（BRep 工单第 31 刀）。
// created 2026-12-25 by Claude Code（BRep 工单第 31 刀）。user 2026-12-24 定；理由 = ai-docs/20261222-planar-brep-engine-proposal.md 第二节。
// 扫 src（撤销库自己除外）：
//   · 把手的类型（OpenTables、OpenTable、OpenColumn、BoundReferrers）只许名单上的文件写到；
//   · 名单之外叫 openCommand / runOpen 的，程序是当场写的箭头函数，它那个把手只许原样递给 writePlanarBrep(…)。类型不用写也拿得到把手，所以这一条单独查；
//   · 自由建模的两个文件有自己的底座，不许提 planar-brep。
import { describe, it, eq, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { recursive: true }): string[]; readFileSync(u: URL, enc: string): string };
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const SRC = new URL("../src/", import.meta.url);
const files = fs.readdirSync(SRC, { recursive: true }).filter((f) => f.endsWith(".ts") && !f.startsWith("document-model/undo/")).map((f) => ({ f, src: strip(fs.readFileSync(new URL(f, SRC), "utf8")) }));

const BASE = "systems/planar-brep/base.ts";
/** 元婴里只转手的三处（和 test/open-command-guard.test.ts 的 PASS_THROUGH 同一份名单）。 */
const PASS_THROUGH = ["document-model/asset-workpiece/index.ts", "document-model/document/index.ts", "systems/api/registry.ts"];
const FREEFORM = ["freeform/kernel/edit-mesh-on-asset.ts", "freeform/commands.ts"];
const ALLOWED = new Set([BASE, ...PASS_THROUGH, ...FREEFORM]);

/** 从左括号起到配对的右括号为止，里面的字。 */
function inside(src: string, open: number): string {
  let depth = 0;
  for (let i = open; i < src.length; i++) { if ("([{".includes(src[i])) depth++; else if (")]}".includes(src[i]) && --depth === 0) return src.slice(open + 1, i); }
  return src.slice(open + 1);
}
/** 名单之外的一个文件违反了哪几条。 */
function offences(src: string): string[] {
  const out: string[] = [];
  const type = src.match(/\b(OpenTables|OpenTable|OpenColumn|BoundReferrers)\b/);
  if (type) out.push(`提到把手的类型 ${type[0]}`);
  // 第 35 刀的接口头文件搬进 src。Pick 点名上下文成员没有取走函数。
  src = src.replace(/Pick<CommandContext, "reader" \| "openCommand" \| "derivedData">/g, "");
  for (const m of src.matchAll(/\b(openCommand|runOpen)\b/g)) {
    const after = src.slice(m.index + m[0].length), call = after.match(/^\s*(?:<[^()]*>)?\s*\(/);
    if (!call) { out.push(`${m[0]} 不是当场叫`); continue; }
    const args = inside(src, m.index + m[0].length + call[0].length - 1), arrow = args.match(/,\s*(?:\(\s*(\w+)\s*\)|(\w+))\s*=>/);
    if (!arrow) { out.push(`${m[0]} 的程序不是当场写的、收一个把手的箭头函数`); continue; }
    const handle = arrow[1] ?? arrow[2];
    // 递给底座的那一处拿掉之后，这个名字不许再出现
    const rest = args.slice(arrow.index! + arrow[0].length).replace(new RegExp(`\\bwritePlanarBrep\\(\\s*[\\w.]+\\s*,\\s*${handle}\\s*,`, "g"), "writePlanarBrep(");
    if (new RegExp(`\\b${handle}\\b`).test(rest)) out.push(`${m[0]} 的把手 ${handle} 没有只递给 writePlanarBrep`);
  }
  return out;
}

describe("只有 planar-brep 的底座从把手上拿 planar-brep 的表", () => {
  it("名单之外不提把手的类型；开一段的，把手只递给 writePlanarBrep", () => {
    eq(files.filter(({ f }) => !ALLOWED.has(f)).flatMap(({ f, src }) => offences(src).map((x) => `src/${f}: ${x}`)).join("\n"), "");
  });
  it("自由建模的两个文件不提 planar-brep；名单上的文件都在、都还用着把手", () => {
    for (const f of FREEFORM) assert(!/planar[_-]?brep/i.test(files.find((x) => x.f === f)!.src), `src/${f} 提到了 planar-brep`);
    for (const f of ALLOWED) assert(/\b(OpenTables|openCommand|runOpen)\b/.test(files.find((x) => x.f === f)?.src ?? ""), `src/${f} 不用把手了，从名单里拿掉`);
  });
  it("守卫自己抓得到", () => {
    const good = "ctx.openCommand([g], (tables) => { const w = writePlanarBrep(ctx.reader, tables, g); return settle(w); }); g.runOpen<number>([a], (t) => f(writePlanarBrep(r, t, a), writePlanarBrep(r, t, b)));";
    eq(offences(strip(good)).join(), "");
    const bad: readonly [string, string][] = [
      ['import type { OpenTables } from "x";', "提到把手的类型 OpenTables"],
      ['ctx.openCommand([g], (t) => { t.table(g, "point"); });', "openCommand 的把手 t 没有只递给 writePlanarBrep"],
      ["ctx.openCommand([g], (t) => { const w = writePlanarBrep(r, t, g); keep(t); });", "openCommand 的把手 t 没有只递给 writePlanarBrep"],
      ["ctx.openCommand([g], (t) => ({ t }));", "openCommand 的把手 t 没有只递给 writePlanarBrep"],
      ["ctx.openCommand([g], program);", "openCommand 的程序不是当场写的、收一个把手的箭头函数"],
      ["ctx.openCommand([g], ({ table }) => table(g));", "openCommand 的程序不是当场写的、收一个把手的箭头函数"],
      ["ctx.openCommand([g], function (t) { t.table(g); });", "openCommand 的程序不是当场写的、收一个把手的箭头函数"],
      ["const { openCommand } = ctx;", "openCommand 不是当场叫"],
      ["const open = ctx.openCommand;", "openCommand 不是当场叫"],
    ];
    for (const [src, what] of bad) eq(offences(strip(src)).join(), what, src);
  });
});
