// test/commands-examples.ts —— 第七刀的例子命令（施工单第四节开头那十二条），放在测试旁边、不进产品。created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）
// 不是 .test.ts：好几个测试文件共用（test/test-tiers-guard.test.ts 不许测试文件互相 import）。
import { CommandTable, type CommandStep, type Reader } from "../lib/commands/index.ts";
import { encode, freeze, open, type Guid, type Json, type Workpiece } from "../lib/workpiece/index.ts";

const enc = new TextEncoder();
const MANIFEST = enc.encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`);
export const G = (i: number): Guid => `00000000-0000-4000-c000-${i.toString(16).padStart(12, "0")}`;
export const P = (i: number): Guid => `00000000-0000-4000-e000-${i.toString(16).padStart(12, "0")}`;
export const ROOT = G(1), MESH = G(2), MAT = G(3);

export function sources() { let n = 0, t = 0; return { mintEtag: () => `e${++n}`, now: () => `2026-11-21T00:00:${String(++t % 60).padStart(2, "0")}Z` }; }
/** 一份新工件：根、一块四个点的网格、一个材质、根里摆着一个部件 P(1)。同一个调法交出一样的工件（戳从同一处数起）。 */
export function freshWp(): Workpiece {
  const wp = open(new Map([["manifest.json", MANIFEST]]), [], { sources: sources(), devChecks: true });
  const s = wp.begin({ name: "搭" });
  s.addAsset("definitions", ROOT, { name: "根", scene: {} });
  s.addAsset("definitions", MESH, { name: "块", definition_type: "mesh" });
  s.addGeometryKind(MESH, "point", 4, [{ info: { name: "position", type: "f64", width: 3 }, data: Float64Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]) }]);
  s.addAsset("materials", MAT, { name: "木头" });
  s.addPart(ROOT, { guid: P(1), of: MESH, transform: { position: [0, 0, 0] } });
  s.commit();
  return wp;
}
export async function bytes(wp: Workpiece): Promise<string> {
  const m = await encode(freeze(wp, { writtenBy: "test" }));
  return [...m.keys()].sort().map((k) => `${k}:${Array.from(m.get(k)!).join(",")}`).join("|");
}
export const etags = (wp: Workpiece): string => [...wp.assets()].map((a) => `${a.guid}=${a.etag}`).sort().join(",");
export const bench = (wp: Workpiece): string => wp.workbenchNames().map((n) => `${n}=${JSON.stringify(wp.workbench(n))}`).join(";");
/** 历史逐条：命令、戳、时刻、记号。 */
export const hist = (wp: Workpiece): string => JSON.stringify(wp.history.map((h) => [h.commands, h.etag, h.at, h.session ?? null]));
export const posOf = (wp: Reader, part: Guid): [number, number, number] => {
  const r = wp.parts.rowOf(ROOT, part); if (r === undefined) throw new Error(`no part ${part}`);
  const c = wp.parts.column("position"); return [c[r * 3], c[r * 3 + 1], c[r * 3 + 2]];
};

type A = Record<string, Json>;
const arg = (a: Json | undefined): A => (a ?? {}) as A;
/** 十二条例子命令。 */
export function examples(): CommandTable {
  const t = new CommandTable();
  // 摆一个部件
  t.define("place", { run: (_wp, s, a) => s.addPart(ROOT, { guid: arg(a).guid as Guid, of: MESH, transform: { position: [arg(a).x as number, 0, 0] } }) });
  // 把部件挪到某处
  t.define("moveTo", { run: (wp, s, a) => { const r = wp.parts.rowOf(ROOT, arg(a).guid as Guid)!; s.setPartCells("position", [r], arg(a).to as number[]); return r; } });
  // 把部件挪一段：读现在的位置再加（专门抓漏退回）
  t.define("moveBy", { run: (wp, s, a) => { const g = arg(a).guid as Guid, d = arg(a).d as number[], p = posOf(wp, g); s.setPartCells("position", [wp.parts.rowOf(ROOT, g)!], [p[0] + d[0], p[1] + d[1], p[2] + d[2]]); return wp.parts.rowOf(ROOT, g); } });
  // 刷一串实例
  t.define("brush", { run: (_wp, s, a) => (arg(a).guids as Guid[]).map((g, i) => s.addPart(ROOT, { guid: g, of: MESH, transform: { position: [i, 1, 0] } })) });
  // 改一个 property
  t.define("setProp", { run: (_wp, s, a) => { s.setProperty(arg(a).guid as Guid, arg(a).name as string, arg(a).value); } });
  // 加一万行（或者 count 行）
  t.define("addRows", { run: (_wp, s, a) => Array.from(s.addRows(MESH, "point", arg(a).count as number)) });
  // 把某几行挪到位
  t.define("moveRows", { run: (_wp, s, a) => { const rows = arg(a).rows as number[], x = arg(a).x as number; s.setCells(MESH, "point", "position", rows, rows.flatMap((r) => [x, r, 0])); } });
  // 加行和删行
  t.define("addRemoveRows", { run: (_wp, s, a) => { const got = Array.from(s.addRows(MESH, "point", arg(a).add as number)); s.removeRows(MESH, "point", arg(a).remove as number[]); return got; } });
  // 加、删一个 asset
  t.define("addAsset", { run: (_wp, s, a) => { s.addAsset("materials", arg(a).guid as Guid, { name: arg(a).name as string }); } });
  t.define("removeAsset", { run: (_wp, s, a) => { s.removeAsset(arg(a).guid as Guid); } });
  // 选区换成这些（只写工作台的一个名字）
  t.define("select", { run: (_wp, s, a) => { s.setWorkbench("selection", arg(a).rows as number[]); } });
  // 写一半再抛
  t.define("throwHalf", { run: (_wp, s) => { s.setProperty(MAT, "half", 1); s.setWorkbench("half", true); throw new Error("half done"); } });
  // 一条重放不出来的
  t.define("stroke", { replay: "none", run: (_wp, s, a) => { s.setProperty(MAT, "stroke", arg(a).n as number); } });
  return t;
}
/** 越权的命令（3.7 第三行）：把拿到的一步 / 读面转型，调不该调的。 */
export function abusers(t: CommandTable): void {
  const real = (s: CommandStep) => s as unknown as Record<string, () => unknown>;
  for (const what of ["commit", "cancel", "savepoint", "rewind", "check"]) t.define(`abuse-${what}`, { run: (_wp, s) => { s.setProperty(MAT, "x", 1); return real(s)[what](); } });
  t.define("abuse-undo", { run: (wp, s) => { s.setProperty(MAT, "x", 1); return (wp as unknown as Workpiece).undo(); } });
  t.define("abuse-swallow", { run: (_wp, s) => { s.setProperty(MAT, "x", 1); try { real(s).savepoint(); } catch { /* 吞掉 */ } } });
}
