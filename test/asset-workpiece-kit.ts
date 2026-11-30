// test/asset-workpiece-kit.ts —— 三维的工件的例子命令和样子（大刀第四刀第 6 节「kit」）。不叫 .test.ts：测试文件之间不互相 import。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）。只经 src/document-model/undo/index.ts 和 src/document-model/asset-workpiece/index.ts；
//   大刀第十五刀起例子命令 repoint 用 src/document-model/dependency/refs.ts 的 remapUsers（第三十一刀从 repoint 改名；工件写的面上没有了），refsLook 问一张依赖图的读法。
import * as U from "../src/document-model/undo/index.ts";
import { type AssetDoc, AssetWorkpiece, type AssetReader, type AssetWriter, type Rule } from "../src/document-model/asset-workpiece/index.ts";
import { remapUsers } from "../src/document-model/dependency/refs.ts";
import { CommandRegistry } from "../src/document-model/command-registry/index.ts";

/** 第 n 个 GUID（小写 8-4-4-4-12）。 */
export const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
/** 三种类型（第八刀：只是名字；哪种能带什么这一层不管，夹具里 geo 放表、pic 放 blob 只是习惯）。 */
export const TYPES = Object.freeze({ geo: { tables: true, blob: true }, pic: { tables: true, blob: true }, plain: { tables: true, blob: true } });   // 上岸表第 117 件：名单写明每种能带什么；这套夹具的三种都能带
/** 不算改过的地方（大刀第八刀第 3 节）：geo 的 pt.sel 一列、hl 一列、look 那条路（和带 by 的 parts 里每一项的 look）；pic 的画的选区。 */
export const UNSTAMPED: Record<string, { columns?: string[]; paths?: (string | { by: string })[][]; areas?: string[] }> = Object.freeze({
  geo: { columns: ["pt.sel", "pt.hl"], paths: [["look"], ["parts", { by: "id" }, "look"]] },
  pic: { areas: ["selection"] },
});
/** 这一样东西的这一列在不在清单里。 */
export const unstampedCol = (type: string, kind: string, col: string): boolean => UNSTAMPED[type]?.columns?.includes(`${kind}.${col}`) === true;

/** 原样字节的 blob，带一个放进去时给的号（样子里按号认）。 */
export class Tagged extends U.RawBytes {
  readonly tag: number;
  constructor(tag: number, format = "tag") { super(Uint8Array.of(tag & 255), format); this.tag = tag; }
  /** 抄出来的带同一个号。 */
  clone(): Tagged { return new Tagged(this.tag, this.format); }
}
export const tagOf = (b: U.WorkpieceBlob | undefined): number | string | null => (b === undefined ? null : b instanceof Tagged ? b.tag : "?");

type A = Record<string, U.Json>;
const num = (v: unknown, d = 0) => (typeof v === "number" ? v : d);
interface ColArg { name: string; type: "genericFloat" | "genericInt" | "bool"; width?: number; optional?: boolean; fill?: number }
const colsOf = (cols: ColArg[], rows: number): U.ColumnInit[] => cols.map((c) => {
  const w = c.width ?? 1, spec: U.ColumnSpec = { name: c.name, type: c.type, ...(c.width ? { width: c.width } : {}), ...(c.optional ? { optional: true } : {}) };
  const data = new Array<number>(rows * w).fill(c.optional ? 0 : (c.fill ?? 0));
  return c.optional ? { spec, data, has: new Array<number>(rows).fill(0) } : { spec, data };
});

/** 例子命令表：十几条。 */
/** 测试用的命令直接写进表里（只在测试里；lib、src 里只有登记册往表里登记）。t 没给 = 新的一张。 */
export function commands(t: U.CommandTable<AssetWriter> = new U.CommandTable<AssetWriter>()): U.CommandTable<AssetWriter> {
  const a = (x: unknown) => (x ?? {}) as A;
  t.define("add", { run: (w, p, x) => { const o = a(x); w.add(p, o.guid as string, o.type as string, o.props as Record<string, U.Json> | undefined); } });
  t.define("remove", { run: (w, p, x) => { w.remove(p, a(x).guid as string); } });
  // 改一个 property（大刀第七刀第 1 节：经 writer 的放 / 删；拿掉一个本来就没有的 = 什么都不删）
  t.define("setProp", { run: (w, p, x) => { const o = a(x), g = o.guid as string, n = o.name as string; if (o.del) w.delete(p, g, [], (w.find(g, []) as AssetDoc | undefined) && n in (w.find(g, []) as AssetDoc | undefined)! ? [n] : []); else w.put(p, g, [], [n], [o.value]); } });
  // 往里放 / 删一格：at = 字典的路，name = 那一格（以前叫 setIn，按下标走清单的那种第七刀拿掉了）
  t.define("setIn", { run: (w, p, x) => { const o = a(x), g = o.guid as string, at = o.at as string[]; if (o.del) w.delete(p, g, at, [o.name as string]); else w.put(p, g, at, [o.name as string], [o.value]); } });
  t.define("addGeo", { run: (w, p, x) => { const o = a(x), rows = num(o.rows); w.addTable(p, o.guid as string, o.kind as string, rows, colsOf(o.cols as unknown as ColArg[], rows)); } });
  t.define("removeGeo", { run: (w, p, x) => { const o = a(x); w.removeTable(p, o.guid as string, o.kind as string); } });
  /** 加几行，给一列填一个数。第二十六刀（表里没有默认数）：不可空的列都明着递值（点名的那一列 = 给的数，别的 = 0）；点名的可空列也递（= 有值），别的可空列空着。 */
  t.define("addRows", { run: (w, p, x) => {
    const o = a(x), tab = w.table(o.guid as string, o.kind as string)!, n = num(o.n, 1);
    return tab.addRows(p, n, valuesFor(tab, n, typeof o.column === "string" ? o.column : null, num(o.value)));
  } });
  /** 成批改：照给的行，每个数加 add。 */
  t.define("touch", { run: (w, p, x) => {
    const o = a(x), v = w.table(o.guid as string, o.kind as string)!.touch(p, o.column as string, o.rows as number[]);
    for (const r of v.rows) for (let j = 0; j < v.width; j++) v.data[r * v.width + j] += num(o.add, 1);
  } });
  /** 加行又删行：加 add 行，再删给的行和刚加的第一行。 */
  t.define("churnRows", { run: (w, p, x) => {
    const o = a(x), tab = w.table(o.guid as string, o.kind as string)!;
    const k = Math.max(1, num(o.add, 1)), fresh = tab.addRows(p, k, valuesFor(tab, k, null, 0));
    tab.removeRows(p, [...((o.remove as number[] | undefined) ?? []), fresh[0]]);
  } });
  t.define("setBlob", { run: (w, p, x) => { const o = a(x); w.setBlob(p, o.guid as string, typeof o.tag === "number" ? new Tagged(o.tag) : undefined); } });
  // 写清单里的路（第八刀：原来的 setView）：look，或者 part 给了 = parts 里 id 是它的那一项的 sub（默认 look；at 不在清单里）；del = 拿掉 look
  t.define("setLook", { run: (w, p, x) => { const o = a(x), g = o.guid as string;
    if (o.part !== undefined) { w.put(p, g, ["parts"], [o.part as number], [o.value ?? null], { by: "id", sub: [(o.sub as string | undefined) ?? "look"] }); return; }
    if (o.del) w.delete(p, g, [], (w.find(g, []) as AssetDoc | undefined)?.look !== undefined ? ["look"] : []); else w.put(p, g, [], ["look"], [o.value ?? null]); } });
  t.define("copy", { run: (w, p, x) => { const o = a(x); w.copy(p, o.from as string, o.to as string); } });
  t.define("repoint", { run: (w, p, x) => { const o = a(x); return remapUsers(w, p, new Map(o.map as [string, string][]), (o.within as string[] | undefined) ?? [...w.guids()]); } });
  /** 写一半再抛。 */
  t.define("halfThrow", { run: (w, p, x) => { const o = a(x); w.put(p, o.guid as string, [], [o.name as string], [o.value]); throw new Error("half and throw"); } });
  return t;
}

/** 样子：每样东西的 JSON（stamps = false 时不算戳和时刻）、每张表活着的行和每一列、blob 是哪一个、看法。 */
export function lookOf(r: AssetReader, stamps = true): string {
  const assets: unknown[] = [];
  for (const g of [...r.guids()].sort()) {
    const d = (r.find(g, []) as AssetDoc | undefined)!;
    let doc: Record<string, unknown> = d;
    if (!stamps) { doc = {}; for (const k of Object.keys(d)) if (k !== "_etag" && k !== "_timestamp") Object.defineProperty(doc, k, { value: d[k], enumerable: true }); }
    const tables = r.domains(g).map((k) => {
      const t = r.table(g, k)!, live: number[] = [];
      for (let i = 0; i < t.end; i++) if (t.alive(i)) live.push(i);
      return [k, live, t.columns().map((c) => {
        const w = c.width ?? 1, col = t.column(c.name), has = t.has(c.name);
        return [c.name, c.type, w, !!c.optional, live.map((i) => Array.from({ length: w }, (_, j) => col[i * w + j])), has ? live.map((i) => has[i]) : null];
      })];
    });
    assets.push([g, doc, tables, tagOf(r.blob(g))]);
  }
  return JSON.stringify({ assets });
}

/** reg = 这份工件的命令登记册（第十八刀）：测试用的命令已经写在它的表里；十条命令要用就 registerPartCommands(k.reg) 这样登记。 */
export interface Kit { aw: AssetWorkpiece; reg: CommandRegistry<AssetWriter>; minted: () => number; look: (stamps?: boolean) => string }
/** devChecks 默认开着（第七刀第 4 节：读出来的值是只读的壳）；false = 关。 */
export function fresh(opts: { rules?: readonly Rule[]; devChecks?: boolean; quotaBytes?: number; unstamped?: typeof UNSTAMPED } = {}): Kit {
  let n = 0;
  const reg = new CommandRegistry<AssetWriter>(); commands(reg.table);
  const aw = new AssetWorkpiece({
    sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` },
    types: TYPES, commands: reg.table, unstamped: opts.unstamped ?? UNSTAMPED,
    ...(opts.rules ? { rules: opts.rules } : {}), ...(opts.devChecks !== false ? { devChecks: true } : {}), ...(opts.quotaBytes !== undefined ? { quotaBytes: opts.quotaBytes } : {}),
  } as ConstructorParameters<typeof AssetWorkpiece>[0]);
  return { aw, reg, minted: () => n, look: (stamps = true) => lookOf(aw.reader, stamps) };
}
/** 一份放好了几样东西的：1 = geo（带两张表：pt 有列 p、清单里的列 sel、可选列 o；ed 一列 i），2 = pic（带 blob 7），3 = plain，4 = geo 空的。 */
export function seeded(opts: Parameters<typeof fresh>[0] = {}): Kit {
  const k = fresh(opts), L = k.aw.load;
  L.asset(gid(1), { _type: "geo", _etag: "e0", _timestamp: "t0", name: "box", mat: { ref: gid(3) }, list: [{ ref: gid(2) }, 5, { deep: { ref: gid(3) } }] });
  L.table(gid(1), "pt", 4, [
    { spec: { name: "p", type: "genericFloat", width: 2 }, data: [0, 0, 1, 1, 2, 2, 3, 3] },
    { spec: { name: "sel", type: "genericFloat" }, data: [1, 0, 1, 0] },
    { spec: { name: "o", type: "genericFloat", optional: true }, data: [5, 0, 7, 0], has: [1, 0, 1, 0] },
  ]);
  L.table(gid(1), "ed", 2, [{ spec: { name: "i", type: "genericInt" }, data: [10, 20] }]);
  L.asset(gid(2), { _type: "pic", _etag: "e0", _timestamp: "t0", name: "img" });
  L.blob(gid(2), new Tagged(7));
  L.asset(gid(3), { _type: "plain", _etag: null, _timestamp: null, name: "mat", tint: 3 });
  L.asset(gid(4), { _type: "geo", _etag: "e0", _timestamp: "t0" });
  return k;
}

/** 笨办法：从头数每样东西 property 里的引用（{ ref: 串 }、任何深度、头三个保留的键不算）。交回 from / to 两张表，排好序的串。 */
export function recount(r: AssetReader): { from: string; to: string } {
  const from = new Map<string, Map<string, number>>(), to = new Map<string, Map<string, number>>();
  const bump = (m: Map<string, Map<string, number>>, a: string, b: string) => { let x = m.get(a); if (!x) m.set(a, (x = new Map())); x.set(b, (x.get(b) ?? 0) + 1); };
  const walk = (g: string, v: unknown): void => {
    if (v === null || typeof v !== "object") return;
    if (!Array.isArray(v)) { const ks = Object.keys(v); if (ks.length === 1 && ks[0] === "ref" && typeof (v as { ref: unknown }).ref === "string") { const t = (v as { ref: string }).ref; bump(from, g, t); bump(to, t, g); return; } }
    for (const e of Array.isArray(v) ? v : Object.values(v)) walk(g, e);
  };
  for (const g of r.guids()) { const d = (r.find(g, []) as AssetDoc | undefined)!; for (const k of Object.keys(d)) if (k !== "_type" && k !== "_etag" && k !== "_timestamp") walk(g, d[k]); }
  const show = (m: Map<string, Map<string, number>>) => JSON.stringify([...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => [k, [...v].sort((a, b) => (a[0] < b[0] ? -1 : 1))]));
  return { from: show(from), to: show(to) };
}
/** 一张依赖图读法的样子，和 recount 同一个形状（问所有东西的 GUID 和 extra）。v = 依赖图。 */
export interface DepView { uses(g: string): readonly { guid: string; count: number }[]; usedBy(g: string): readonly { guid: string; count: number }[] }
export function refsLook(r: AssetReader, v: DepView, extra: Iterable<string> = []): { from: string; to: string } {
  const keys = new Set<string>([...r.guids(), ...extra]);
  const show = (side: "from" | "to") => JSON.stringify([...keys].sort().map((k) => [k, (side === "from" ? v.uses(k) : v.usedBy(k)).map((c) => [c.guid, c.count])] as const).filter(([, x]) => x.length));
  return { from: show("from"), to: show("to") };
}
/** recount 里提到过的所有 GUID（被指着的、可能已经不在了）。 */
export function mentioned(r: AssetReader): string[] {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (v === null || typeof v !== "object") return;
    if (!Array.isArray(v)) { const ks = Object.keys(v); if (ks.length === 1 && ks[0] === "ref" && typeof (v as { ref: unknown }).ref === "string") { out.add((v as { ref: string }).ref); return; } }
    for (const e of Array.isArray(v) ? v : Object.values(v)) walk(e);
  };
  for (const g of r.guids()) { const d = (r.find(g, []) as AssetDoc | undefined)!; for (const k of Object.keys(d)) if (k !== "_type" && k !== "_etag" && k !== "_timestamp") walk(d[k]); }
  return [...out];
}

/** 加 n 行时递给 addRows 的值：不可空的列一律给（named 那一列 = v，别的 = 0），named 是可空列也给。第二十六刀。 */
function valuesFor(tab: { columns(): readonly { name: string; width?: number; optional?: boolean }[] }, n: number, named: string | null, v: number): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const c of tab.columns()) if (!c.optional || c.name === named) out[c.name] = new Array(n * (c.width ?? 1)).fill(c.name === named ? v : 0);
  return out;
}
