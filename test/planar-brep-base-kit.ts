// test/planar-brep-base-kit.ts —— planar-brep 系统的底座的测试用的台子。不叫 .test.ts。
// created 2026-12-25 by Claude Code（BRep 工单第 31 刀）。
// 台子上的文档：几何类型的规矩每次把「只查碰过的行」和「整份查」各跑一遍、比结论；开发检查开着（反查、落定、发布都对账）。
// 2026-12-25 第 32 刀：文档带上产品的读法那张表（点边的空间索引、面包围盒问得到）。
// 样本用字母写：一个字母一个点，一圈一个词，全部只用底座的原子建出来。
import { eq, assert } from "./runner.mjs";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type DocumentGesture, type OpenTables, type Registration } from "../src/document-model/document/index.ts";
import { EMPTY_GEOMETRY_TYPE, GeometryTypes, geometryTypeRegistration, MESH_GEOMETRY_TYPE, PLANAR_BREP_GEOMETRY_TYPE, type GeometryTypeEntry } from "../src/document-model/geometry-type/index.ts";
import type { AssetWriter } from "../src/document-model/asset-workpiece/index.ts";
import { CommandCanceled, isCanceledComment, type CommandRegistry } from "../src/document-model/command-registry/index.ts";
import type { ColumnSpec } from "../src/document-model/undo/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { readPlanarBrep, writePlanarBrep, type Domain, type Grid, type PlanarBrepRead, type PlanarBrepWrite, type Plane, type Reference } from "../src/systems/planar-brep/index.ts";

export const G = "00000000-0000-4000-8000-0000000000b1";
export const J = (v: unknown): string => JSON.stringify(v);
export const same = (actual: unknown, expected: unknown, msg?: string): void => eq(J(actual), J(expected), msg);
export const up = (xs: Iterable<number>): number[] => [...xs].sort((a, b) => a - b);
export const PLANE: Plane = [[0, 0, 0], [4000, 0, 0], [0, 4000, 0]];
export const DOMAINS: readonly Domain[] = ["point", "edge", "corner", "face", "hole"];

export interface Bench {
  readonly d: Document;
  /** 只查碰过的行和整份查各跑过几次、结论不一样的有哪些。 */
  readonly seen: { compared: number; readonly disagreed: string[] };
  /** 一步一段：跑完查规矩、落定。抛了 = 整步取消、原样往外抛。 */
  run<T>(program: (w: PlanarBrepWrite) => T): T;
  /** 在一步里一段一段地跑，交回之后取消。 */
  trying<T>(program: (segment: <R>(p: (w: PlanarBrepWrite) => R) => R) => T): T;
  read(): PlanarBrepRead;
  /** 自己开的一段的把手 → 底座。 */
  writing(tables: OpenTables): PlanarBrepWrite;
}
/** devChecks: false = 发布之后没有人替你把派生数据问一遍：要验「攒了几次账才补」的用它（BRep 第 34 刀）。registrations = 另外登记的命令。 */
export function bench(options: { readonly devChecks?: boolean; readonly registrations?: readonly Registration[] } = {}): Bench {
  const seen = { compared: 0, disagreed: [] as string[] };
  const attempt = (check: () => string | null): string | null => { try { return check(); } catch (e) { return `threw ${String(e)}`; } };
  const comparing: GeometryTypeEntry = {
    ...PLANAR_BREP_GEOMETRY_TYPE,
    check(r, g, a, before) {
      const touched = attempt(() => PLANAR_BREP_GEOMETRY_TYPE.check!(r, g, a, before));
      if (a === null) return touched;
      const all = attempt(() => PLANAR_BREP_GEOMETRY_TYPE.check!(r, g, null));
      seen.compared++;
      if ((touched === null) !== (all === null)) seen.disagreed.push(`touched: ${touched} | all: ${all}`);
      return touched ?? all;
    },
  };
  const types = new GeometryTypes().register(MESH_GEOMETRY_TYPE).register(comparing).register(EMPTY_GEOMETRY_TYPE);
  let n = 0;
  const d = withGeometryReadings(createDocument({
    types: STANDARD_TYPES, unstamped: STANDARD_UNSTAMPED, devChecks: options.devChecks ?? true, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` },
    registrations: [
      ...STANDARD_REGISTRATIONS.map((r) => (r.name === "geometry-type" ? geometryTypeRegistration(types) : r)),
      { name: "test-remove-table", commands(reg: CommandRegistry<AssetWriter>): void { reg.define({ name: "test.remove_table", run(w, p, a) { w.removeTable(p, G, (a as { domain: string }).domain); return null; } }); } },
      ...(options.registrations ?? []),
    ],
  }));
  d.runGesture([{ name: "document.asset.add", args: { asset: G, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
  const writing = (tables: OpenTables): PlanarBrepWrite => writePlanarBrep(d.reader, tables, G);
  const segment = <T>(g: DocumentGesture, program: (w: PlanarBrepWrite) => T): T => g.runOpen([G], (tables) => program(writing(tables)));
  return {
    d, seen, writing, read: () => readPlanarBrep(d.reader, G),
    run(program) {
      const g = d.beginGesture("brep");
      try { const out = segment(g, program); g.commit(); return out; } catch (e) { if (g.open) g.cancel(); throw e; }
    },
    trying(program) { const g = d.beginGesture("brep"); try { return program((p) => segment(g, p)); } finally { if (g.open) g.cancel(); } },
  };
}

/** 开一步、跑、收口（commit = 落定，cancel = 照样跑完再取消）。交回 null = 做了；一句话 = 命令说做不了，整步取消。抛别的 = 取消、原样往外抛。
 *  做不了有两种：命令一格没写就说 = 不抛，那一句留在 lastComments（command-registry 文件头）；写过了才说 = 抛 CommandCanceled。 */
export function step(d: Document, label: string, run: (g: DocumentGesture) => void, end: "commit" | "cancel" = "commit"): string | null {
  const g = d.beginGesture(label);
  try {
    run(g);
    const no = d.lastComments().find(isCanceledComment);
    if (no || end === "cancel") { g.cancel(); return no ? new CommandCanceled(no).message : null; }
    g.commit();
    return null;
  } catch (e) { if (g.open) g.cancel(); if (e instanceof CommandCanceled) return e.message; throw e; }
}

/** 每一张表的每一格，一列一行字，列照名字排。dead = 死行的格也算（默认算；不算 = 写成 x）。 */
export function photo(d: Document, dead = true): string {
  return [...d.reader.domains(G)].sort().flatMap((domain) => {
    const t = d.reader.table(G, domain)!, alive = Array.from({ length: t.end }, (_, i) => +t.alive(i));
    return [`${domain}: ${alive.join("")}`, ...t.columns().map((c) => {
      const w = c.tuple_size ?? 1;
      return `${domain}.${c.name} ${J(c)}: ${Array.from(t.column(c.name)).map((x, i) => (dead || alive[Math.floor(i / w)] ? x : "x")).join()}`;
    }).sort()];
  }).join("\n");
}
/** 两张照片一样；不一样 = 说头一处。 */
export function samePhoto(actual: string, expected: string, msg = "照片"): void {
  if (actual === expected) return;
  const a = actual.split("\n"), e = expected.split("\n"), i = e.findIndex((x, k) => x !== a[k]);
  throw new Error(`${msg}不一样：\n        期望 ${e[i]}\n        实得 ${a[i < 0 ? e.length : i]}`);
}
/** 段里：这一下抛、话对得上，而且抛完每一格和之前一样。 */
export function refuses(b: Bench, w: PlanarBrepWrite, reason: RegExp, action: (w: PlanarBrepWrite) => unknown): void {
  const before = photo(b.d);
  let error: unknown = null;
  try { action(w); } catch (e) { error = e; }
  assert(error instanceof Error && reason.test(error.message), `该拒：${reason}，得到 ${String(error)}`);
  samePhoto(photo(b.d), before, `拒了 ${reason} 之后，照片`);
}

export interface FaceWords { readonly outer: string; readonly holes?: readonly string[]; readonly clockwise?: boolean }
export interface Sample { /** 字母 → 点的行。 */ readonly p: Readonly<Record<string, number>>; readonly faces: readonly number[] }
const spot = (i: number): Grid => [i * 100, i * i * 10, 0];
/** 用原子建一份：points = 字母的先后；wires = 面以外的边（两个字母一条）。圈上要的边照头一次出现的方向加。 */
export function build(w: PlanarBrepWrite, points: string, faces: readonly FaceWords[], wires: readonly string[] = []): Sample {
  const first = w.addPoints([...points].flatMap((_, i) => [...spot(i)]), -1), p: Record<string, number> = {};
  [...points].forEach((c, i) => { p[c] = first + i; });
  const pairs: string[] = [];
  const want = (a: string, b: string): void => { if (!pairs.includes(a + b) && !pairs.includes(b + a)) pairs.push(a + b); };
  for (const f of faces) for (const word of [f.outer, ...(f.holes ?? [])]) [...word].forEach((c, i) => want(c, word[(i + 1) % word.length]));
  for (const x of wires) want(x[0], x[1]);
  w.addEdges(pairs.flatMap((x) => [p[x[0]], p[x[1]]]));
  const loop = (word: string) => ({ corners: [...word].map((c) => ({ point: p[c] })) });
  const written = w.setLoops(faces.map((f) => ({ face: -1, outer: loop(f.outer), holes: (f.holes ?? []).map((h) => ({ hole: -1, loop: loop(h) })), plane: PLANE, frontClockwise: f.clockwise ?? false })));
  return { p, faces: written.faces };
}
/** 一圈的角，从 first 起沿 next。 */
export function ringOf(r: PlanarBrepRead, first: number): number[] { const out: number[] = []; let c = first; do { out.push(c); c = r.corner(c).next; } while (c !== first); return out; }
export const letters = (s: Sample) => { const by = new Map(Object.entries(s.p).map(([c, row]) => [row, c])); return (point: number): string => by.get(point) ?? `#${point}`; };
/** 一圈写成词，从首角起。 */
export const word = (r: PlanarBrepRead, s: Sample, first: number): string => { const name = letters(s); return ringOf(r, first).map((c) => name(r.corner(c).point)).join(""); };
export const outerWord = (r: PlanarBrepRead, s: Sample, face: number): string => word(r, s, r.outer(face));
export const edgeWords = (r: PlanarBrepRead, s: Sample): string => { const name = letters(s); return rows(r, "edge").map((e) => r.ends(e).map(name).join("")).join(" "); };
export const rows = (r: PlanarBrepRead, domain: Domain | "group"): number[] => Array.from({ length: r.end(domain) }, (_, i) => i).filter((i) => r.alive(domain, i));

/** 段外的一份和段里的一份读出来一样，而且和把表从头扫一遍数出来的一样。 */
export function sameReads(a: PlanarBrepRead, b: PlanarBrepRead): void {
  const all = (r: PlanarBrepRead): string => J({
    rows: DOMAINS.map((d) => [d, r.end(d), rows(r, d)]), columns: DOMAINS.map((d) => r.columns(d).map((c) => [c.name, r.cells(d, c.name, rows(r, d))])), active: r.active(),
    points: rows(r, "point").map((p) => [r.position(p), r.group(p), r.edgesAt(p), r.cornersAt(p)]),
    edges: rows(r, "edge").map((e) => [r.ends(e), r.uses(e), r.edgeBetween(...r.ends(e)), r.edgeBetween(r.ends(e)[1], r.ends(e)[0])]),
    corners: rows(r, "corner").map((c) => [r.corner(c), r.previous(c), r.owner(c)]),
    faces: rows(r, "face").map((f) => [r.plane(f), r.frontClockwise(f), r.outer(f), r.holes(f)]),
    holes: rows(r, "hole").map((h) => r.hole(h)), groups: rows(r, "group").map((g) => r.axes(g)),
  });
  eq(all(a), all(b), "段外和段里读出来不一样");
  const corners = rows(a, "corner"), edges = rows(a, "edge");
  for (const p of rows(a, "point")) {
    same(a.edgesAt(p), edges.filter((e) => a.ends(e).includes(p)), `点 ${p} 上的边`);
    same(a.cornersAt(p), corners.filter((c) => a.corner(c).point === p), `点 ${p} 上的角`);
    for (const q of rows(a, "point")) { const e = edges.find((x) => a.ends(x).includes(p) && a.ends(x).includes(q) && p !== q) ?? -1; eq(a.edgeBetween(p, q), e, `${p}–${q}`); eq(b.edgeBetween(p, q), e, `${p}–${q}`); }
  }
  for (const e of edges) same(a.uses(e), corners.filter((c) => a.corner(c).edge === e), `边 ${e} 上的角`);
  for (const c of corners) eq(a.corner(a.previous(c)).next, c);
  for (const f of rows(a, "face")) {
    const starts = [[-1, a.outer(f)], ...rows(a, "hole").filter((h) => a.hole(h).face === f).map((h) => [h, a.hole(h).corner])];
    same(a.holes(f), starts.slice(1).map(([h]) => h));
    for (const [hole, first] of starts) for (const c of ringOf(a, first)) same(a.owner(c), { face: f, hole });
  }
}

/** 一列带行号、宽 width 的列的声明；points / faces … 这四张表上要有继承规则。 */
export const indexColumn = (name: string, of: string, width = 1): ColumnSpec => ({ name, type: "index", of, tuple_size: width, inheritance: { merge: "first", grown: "default_value", differ: "say", interpolation: "nearest" } });
export const marks = (name: string): ColumnSpec => ({ name, type: "bool", inheritance: { merge: "any", grown: "neighbour", differ: "say", interpolation: "nearest" } });
export const numbers = (name: string): ColumnSpec => ({ name, type: "generic_float", inheritance: { merge: "first", grown: "neighbour", differ: "say", interpolation: "linear" } });
/** 不认识的一张表 notes：一行指着两个角、一个面。文件里可以带来这样的表。 */
export function addNotes(b: Bench, cornerPairs: readonly (readonly [number, number])[], faces: readonly number[]): void {
  const g = b.d.beginGesture("notes");
  g.runOpen([G], (tables) => {
    const t = tables.table(G, "notes") ?? tables.addTable(G, "notes", [{ name: "corners", type: "index", of: "corner", tuple_size: 2 }, { name: "face", type: "index", of: "face" }]);
    t.addRows(cornerPairs.length, { corners: cornerPairs.flat(), face: faces });
  });
  g.commit();
}
export const noteCells = (b: Bench, column: string): number[] => Array.from(b.d.reader.table(G, "notes")!.column(column));
export const refs = (xs: readonly Reference[]): string => xs.map((x) => `${x.domain}.${x.column} ${x.index}[${x.part}]→${x.of} ${x.was}`).join(" | ");
