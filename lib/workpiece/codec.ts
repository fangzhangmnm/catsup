// lib/workpiece/codec.ts —— 写法定死的 JSON，和几何（safetensors）的读写。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
// 定义第五稿第四节：同一份内存写出来的字节永远一样。JSON：两格缩进；一个值连着它前面的缩进、键、后面的逗号放得进 WIDTH 个 UTF-16 码元就写成一行（对象 `{ "k": v }`、数组 `[a, b]`），
// 放不下就一项一行；数用 JS 的最短写法（1.990e2 → 199）；没有结尾换行。几何：只写活着的行、重新编号，指着别的图元的列（说明里 index_of）跟着改号。
import { parseHeader, readSafetensors, writeSafetensors, type Tensor } from "../binary-layout/safetensors.ts";
import { NUMBER_TYPES, typeOfDtype, type NumberArray, type TableDecl, type LoadTable } from "../undo-tables/index.ts";
import type { ColumnInfo, Geometry, Json } from "./types.ts";
import type { GeoNotes } from "./attributes.ts";

export const WIDTH = 160;

function inline(v: Json): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(inline).join(", ")}]`;
  return inlineEntries(Object.entries(v));
}
function inlineEntries(es: readonly (readonly [string, Json])[]): string {
  return es.length ? `{ ${es.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(", ")} }` : "{}";
}
function fmt(v: Json, indent: number, pre: number, post: number): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) {
    const s = inline(v);
    if (!v.length || indent + pre + s.length + post <= WIDTH) return s;
    const pad = " ".repeat(indent + 2);
    return "[\n" + v.map((x, i) => pad + fmt(x, indent + 2, 0, i < v.length - 1 ? 1 : 0)).join(",\n") + "\n" + " ".repeat(indent) + "]";
  }
  return fmtEntries(Object.entries(v), indent, pre, post);
}
function fmtEntries(es: readonly (readonly [string, Json])[], indent: number, pre: number, post: number): string {
  const s = inlineEntries(es);
  if (!es.length || indent + pre + s.length + post <= WIDTH) return s;
  const pad = " ".repeat(indent + 2);
  return "{\n" + es.map(([k, x], i) => { const kp = JSON.stringify(k) + ": "; return pad + kp + fmt(x, indent + 2, kp.length, i < es.length - 1 ? 1 : 0); }).join(",\n") + "\n" + " ".repeat(indent) + "}";
}
/** 一个顶层对象（键的先后就是 entries 的先后）。 */
export function formatObject(entries: readonly (readonly [string, Json])[]): string { return fmtEntries(entries, 0, 0, 0); }

// ───────────── 几何 ─────────────


export interface ParsedGeometry {
  readonly notes: GeoNotes;
  readonly kinds: ReadonlyMap<string, { decl: TableDecl; data: LoadTable }>;
  /** 读进来的样子（打开时查规矩用；行全是活的）。 */
  readonly view: Geometry;
}

/** 字节 → 一种图元一张表。读不懂 = 抛（打开时当这个定义坏了）。 */
export function parseGeometry(bytes: Uint8Array): ParsedGeometry {
  // 第五刀第一段：先看头——列和「有没有」的 dtype 不在数的四种里 = 这份几何读不懂，点名哪一列、什么 dtype（不去解它的字节）。
  {
    const h = parseHeader(bytes, bytes.length);
    for (const [n, a] of h.arrays) {
      const isHas = n.endsWith(".has") && h.arrays.has(n.slice(0, -4));
      if (isHas ? a.dtype !== NUMBER_TYPES.bool.dtype : !typeOfDtype(a.dtype)) throw new Error(isHas ? `${n} is ${a.dtype}; a has must be ${NUMBER_TYPES.bool.dtype}` : `column ${n} is ${a.dtype}; this cut reads ${Object.values(NUMBER_TYPES).map((x) => x.dtype).join(" / ")}`);
    }
  }
  const { header, tensors } = readSafetensors(bytes);
  const cols = new Map<string, Map<string, { t: Tensor; has: Tensor | null }>>();
  const order: string[] = [];
  for (const n of tensors.keys()) {
    const dot = n.indexOf(".");
    if (dot <= 0) throw new Error(`column ${n} has no <kind>.<column> name`);
    if (n.endsWith(".has") && tensors.has(n.slice(0, -4))) continue;
    const kind = n.slice(0, dot), col = n.slice(dot + 1);
    if (col.includes(".")) throw new Error(`column ${n}: names with more than two segments are not read in this cut`);
    if (!cols.has(kind)) { cols.set(kind, new Map()); order.push(kind); }
    cols.get(kind)!.set(col, { t: tensors.get(n)!, has: tensors.get(n + ".has") ?? null });
  }
  const colNotes: Record<string, Json> = {}, note: Record<string, string> = {};
  for (const [k, v] of Object.entries(header.meta)) {
    const dot = k.indexOf(".");
    if (dot > 0 && cols.get(k.slice(0, dot))?.has(k.slice(dot + 1))) {
      try { colNotes[`${k.slice(0, dot)}\u0000${k.slice(dot + 1)}`] = JSON.parse(v) as Json; } catch { throw new Error(`the note of column ${k} is not JSON`); }
    } else note[k] = v;
  }
  const kinds = new Map<string, { decl: TableDecl; data: LoadTable }>();
  const info = new Map<string, { rows: number; cols: ColumnInfo[]; data: Map<string, Tensor>; has: Map<string, Tensor> }>();
  for (const kind of order) {
    let rows = -1;
    const columns: TableDecl["columns"][number][] = [], ci: ColumnInfo[] = [];
    const load = new Map<string, LoadTable["columns"] extends ReadonlyMap<string, infer C> ? C : never>();
    const data = new Map<string, Tensor>(), hasM = new Map<string, Tensor>();
    for (const [col, { t, has }] of cols.get(kind)!) {
      const type = typeOfDtype(t.dtype);
      if (!type) throw new Error(`column ${kind}.${col} is ${t.dtype}; this cut reads ${Object.values(NUMBER_TYPES).map((x) => x.dtype).join(" / ")}`);
      if (t.shape.length < 1 || t.shape.length > 2) throw new Error(`column ${kind}.${col} has rank ${t.shape.length}`);
      const n = t.shape[0], w = t.shape.length === 2 ? t.shape[1] : 1;
      if (rows >= 0 && n !== rows) throw new Error(`${kind} columns differ in length (${rows} vs ${n} at ${col})`);
      rows = n;
      if (has && (has.dtype !== NUMBER_TYPES.bool.dtype || has.shape.length !== 1 || has.shape[0] !== n)) throw new Error(`${kind}.${col}.has does not match ${kind}.${col} (it must be ${NUMBER_TYPES.bool.dtype} [${n}], is ${has.dtype} [${has.shape.join(", ")}])`);
      columns.push({ name: col, type, ...(w !== 1 ? { width: w } : {}), ...(has ? { optional: true } : {}) });
      ci.push({ name: col, type, width: w, optional: !!has, note: colNotes[`${kind}\u0000${col}`] ?? null });
      load.set(col, { num: t.data as NumberArray, ...(has ? { has: has.data as Uint8Array } : {}), token: "load" });
      data.set(col, t); if (has) hasM.set(col, has);
    }
    kinds.set(kind, { decl: { name: kind, guid: false, columns }, data: { rows: Math.max(rows, 0), columns: load, rowsToken: "load" } });
    info.set(kind, { rows: Math.max(rows, 0), cols: ci, data, has: hasM });
  }
  const view: Geometry = {
    note,
    kinds: () => order,
    rows: (k) => info.get(k)!.rows,
    alive: (k, r) => r >= 0 && r < info.get(k)!.rows,
    columns: (k) => info.get(k)!.cols,
    column: (k, c) => info.get(k)!.data.get(c)!.data as NumberArray,
    has: (k, c) => (info.get(k)!.has.get(c)?.data as Uint8Array | undefined) ?? null,
  };
  return { notes: { kinds: order, note, columns: colNotes }, kinds, view };
}

/** 内存里的几何 → 字节：只写活着的行、重新编号。 */
export function writeGeometry(g: Geometry): Uint8Array {
  const live = new Map<string, number[]>(), renum = new Map<string, Int32Array>();
  for (const k of g.kinds()) {
    const n = g.rows(k), ids = new Int32Array(n).fill(-1), keep: number[] = [];
    for (let r = 0; r < n; r++) if (g.alive(k, r)) { ids[r] = keep.length; keep.push(r); }
    live.set(k, keep); renum.set(k, ids);
  }
  const out = new Map<string, Tensor>(), meta: Record<string, string> = { ...(g.note as Record<string, string>) };
  for (const k of g.kinds()) {
    const keep = live.get(k)!;
    for (const c of g.columns(k)) {
      const src = g.column(k, c.name), w = c.width, n = keep.length;
      const to = c.note && typeof c.note === "object" && !Array.isArray(c.note) ? (c.note as { [x: string]: Json }).index_of : undefined;
      const map = typeof to === "string" ? renum.get(to) : undefined;
      const has = g.has(k, c.name);
      const xs = new Array<number>(n * w);
      for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) {
        const v = src[keep[i] * w + j];
        xs[i * w + j] = map && (!has || has[keep[i]] === 1) && v >= 0 && v < map.length ? map[v] : v;
      }
      const dtype = NUMBER_TYPES[c.type].dtype;
      const data = NUMBER_TYPES[c.type].array.from(xs);
      out.set(`${k}.${c.name}`, { dtype, shape: w === 1 ? [n] : [n, w], data });
      if (has) out.set(`${k}.${c.name}.has`, { dtype: NUMBER_TYPES.bool.dtype, shape: [n], data: Uint8Array.from(keep.map((r) => has[r])) });
      if (c.note !== null) meta[`${k}.${c.name}`] = JSON.stringify(c.note);
    }
  }
  return writeSafetensors(out, meta);
}
