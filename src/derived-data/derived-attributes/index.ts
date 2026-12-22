// src/derived-data/derived-attributes/index.ts —— derived attributes：一个定义一份，「存着的 attribute → 别人看到的 attribute」。
// created 2026-12-07 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 1 刀；名字 user 12-07 定：「叫 derived attributes，简单一点」）。
//
// 这是什么：读几何的三样派生数据（三角形的缓存、吸附对象、交给显示的三角形和线）不再自己拿读的面去读元婴的表，改成读这里交的表。
//   修改器纪元里，存着的表和别人看到的表之间要插进一串步骤（mirror、细分……）；插的地方就是这里。
// 这一刀（第 1 刀）是空壳：没有步骤，原样递过去——交出去的表读到的就是元婴里存着的，两份表（traceable、final）是同一个对象，来历 = 行原样不动。
//   照清单一步一步算、合成来历是第 2 刀；两份表分开是第 6 刀。
// 第 2 刀（edited 2026-12-07 by Claude Fable 5.2）：照清单一步一步算。清单由别家交的 StepSource 读出来（./step.ts；修改器系统交一个），这里只认识「一步」的形状：
//   · 一样东西没有步骤 = 和第 1 刀一样原样递过去，账原样往下传。
//   · 有步骤 = 每次整串从头算（照 Blender；12-02「物体这一级先照整批设计」）。每一步交整份表和来历，这里把来历合成一层（指回存着的行，照 Blender 的 CD_ORIGINDEX）。
//     一步声明的来历的档和它交的结果对不上 = 抛。
//   · 账：有步骤的定义、清单从哪来的那几个 property 被写过的定义，通常报成每张表整张换了。声明了列依赖且表的结构没动时，按列报告（BRep 第 12 刀）。
// 这里不认识：修改器、任何一个 property 的名字、任何一种几何类型、谁读它。
//
// 往下游交两样：
//   · 表：get(定义) → DerivedAttributesOf。
//   · 账：tablesTouched —— 交出去的表哪里写过（和元婴的账同一个形状：哪张表、哪几列、加删过行没有）。下游拿它分「没关系 / 能补 / 得重来」，
//     所以「只挪点时只补碰到的面」这条路照旧。这一刀里它就是元婴的账原样往下传；有步骤的定义怎么报是第 2 刀的事（整份重算的 = 报成每张表整张换了）。
//     下游订的时候可以说要行号（subscribe({ rows: true })，BRep 工单第 23 刀，2026-12-22 Claude Code）：元婴报来的行号往下传。没有步骤 = 原样；
//     有步骤的，声明了逐行算（elementwise）的步骤才照列依赖传行号、行有加删时也照样报到行，别的步骤那几列交 null、行有加删时报成整张换了。
//     下游听这本账，不听「哪几份动过」（那样每写一次表就只能整份重来）。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid, RowsTouched, TableTouched } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { attributeTablesOf, type AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { DerivedData, type DerivedDataInput, type DerivedDataList, type DerivedDataSubscription } from "../base.ts";
import { jsonTouched } from "../json-touched.ts";
import { unionRows } from "../touched-rows.ts";
import type { Step, StepSource } from "./step.ts";

export type { OriginGrade, Step, StepResult, StepSource } from "./step.ts";

/** 一个定义的那一份。 */
export interface DerivedAttributesOf {
  /** 回得到存着的那一份：从头数，每一步给的来历都是「行原样不动」或者「每一行照着一个」的最长那一段的结果。 */
  readonly traceable: AttributeTables;
  /** 最后那一份：清单走完的结果。和 traceable 是同一个对象 = 没有「有新造的行」的步骤。 */
  readonly final: AttributeTables;
  /** 这一份表的这种图元每一行的来历：存着的哪一行（回不到 = −1）。null = 行原样不动（行号就是存着的行号）。 */
  origin(which: "traceable" | "final", domain: string): Int32Array | null;
  /** 位移换算（修改器工单第 4 刀）：这一份表的这种图元的每一行 = 存着的那一行照这个矩阵摆过去的样子（整串的乘起来的）。一行 12 个数，3 × 4、一行一行排。
   *  回不到存着的行（来历 −1）那 12 格是 0。null = 每一行都在存着的那一行原来的地方。 */
  motion(which: "traceable" | "final", domain: string): Float64Array | null;
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean; readonly rows?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList };

const NO_ORIGIN = (): null => null;
const NO_JSON: AssetTouched["json"] = Object.freeze([]);
const WHOLE: TableTouched = Object.freeze({ whole: true, rows: true, columnsChanged: true, columns: Object.freeze([]) as readonly string[] });

/** 一份表拍成普通 JSON（名单对账用）：每种表的行数、哪些行活着、每一列的说明和数。 */
function tablesPhoto(t: AttributeTables): Json {
  const out: Record<string, Json> = {};
  for (const d of [...t.domains()].sort()) {
    const rows = t.rows(d), alive: number[] = [];
    for (let r = 0; r < rows; r++) alive.push(t.alive(d, r) ? 1 : 0);
    const columns: Record<string, Json> = {};
    for (const c of t.columns(d)) {
      const v = t.column(d, c.name), n = rows * c.tuple_size, a: (number | string)[] = new Array(n);
      for (let i = 0; i < n; i++) { const x = v[i]; a[i] = x !== x ? "nan" : x; }   // NaN（default_value 里有 null 的列里 = 「没有」）拍成一个词：普通 JSON 里没有 NaN，两张照片也比不出一样（同 display-geometry 的照片）
      columns[c.name] = { width: c.tuple_size, unit: c.unit ?? null, values: a };
    }
    out[d] = { rows, alive, columns };
  }
  return out;
}

/** 两层来历合成一层：outer = 这一步的（指着这一步吃进来的行），inner = 这一步吃进来的那份的（指着存着的行）。null = 行原样不动。 */
function composed(inner: Int32Array | null, outer: Int32Array | null): Int32Array | null {
  if (outer === null) return inner;
  if (inner === null) return outer;
  const out = new Int32Array(outer.length);
  for (let i = 0; i < outer.length; i++) { const r = outer[i]; out[i] = r >= 0 && r < inner.length ? inner[r] : -1; }
  return out;
}

/** 两层位移换算合成一层：outer = 这一步的（一行 12 格，对着这一步吐出来的行），inner = 这一步吃进来的那份的（对着吃进来的行），origin = 这一步的来历（null = 行原样不动）。
 *  rows = 这一步吐出来几行。结果 = outer ∘ inner（先照 inner 摆，再照 outer 摆）。 */
function composedMotion(inner: Float64Array | null, outer: Float64Array | null, origin: Int32Array | null, rows: number): Float64Array | null {
  if (inner === null && outer === null) return null;
  const out = new Float64Array(12 * rows);
  for (let i = 0; i < rows; i++) {
    const r = origin ? origin[i] : i, o = 12 * i;
    if (r < 0) continue;
    const a = outer ? outer.subarray(o, o + 12) : null, b = inner && 12 * r + 12 <= inner.length ? inner.subarray(12 * r, 12 * r + 12) : null;
    if (!a && !b) { out[o] = out[o + 5] = out[o + 10] = 1; continue; }
    if (!a) { out.set(b!, o); continue; }
    if (!b) { out.set(a, o); continue; }
    for (let row = 0; row < 3; row++) {
      const a0 = a[4 * row], a1 = a[4 * row + 1], a2 = a[4 * row + 2];
      for (let c = 0; c < 4; c++) out[o + 4 * row + c] = a0 * b[c] + a1 * b[4 + c] + a2 * b[8 + c] + (c === 3 ? a[4 * row + 3] : 0);
    }
  }
  return out;
}

const NO_ROWS = new Int32Array(0);
/** 上游的账照步骤翻成下游的账；说不准 = null（每张表整张重看）。withRows = 下游要行号。 */
function preciseTables(a: AssetTouched, steps: readonly Step[], withRows: boolean): AssetTouched["tables"] | null {
  if (!steps.length) return a.tables;
  // 行有加删：下游要行号、每一步都逐行算 = 照样报到行（新活过来的行下游每一列都看，算出来的列不用另报）
  const rowsPass = withRows && steps.every((s) => s.elementwise === true);
  if (a.notes || [...a.tables.values()].some((t) => t.whole || (t.rows && !rowsPass) || t.columnsChanged)) return null;
  const tables = new Map(a.tables);
  for (const step of steps) {
    if (step.origin !== "rows-unchanged" || !step.columnDependencies) return null;
    const input = new Map(tables);
    for (const { output: [domain, column], inputs } of step.columnDependencies) {
      const hit = inputs.filter(([d, c]) => input.get(d)?.columns.includes(c));
      if (!hit.length) continue;
      const had = tables.get(domain), columns = [...new Set([...(had?.columns ?? []), column])].sort();
      let rowsTouched: RowsTouched | undefined;
      if (withRows) {
        // 逐行算 = 吃进来的那几列（同一张表的）动过的行；不是 = 说不出
        let rows: Int32Array | null = had?.rowsTouched ? had.rowsTouched.cells(column) : NO_ROWS;
        for (const [d, c] of hit) rows = step.elementwise && d === domain ? unionRows(rows, input.get(d)!.rowsTouched?.cells(c) ?? null) : null;
        const before = had?.rowsTouched;
        rowsTouched = Object.freeze({ cells: (c: string): Int32Array | null => c === column ? rows : before ? before.cells(c) : NO_ROWS, alive: before ? before.alive : NO_ROWS });
      }
      tables.set(domain, { whole: false, rows: had?.rows ?? false, columnsChanged: false, columns, ...(rowsTouched ? { rowsTouched } : {}) });
    }
  }
  return tables;
}

/** 一份文档上的 derived attributes = 一样派生数据（名单上叫 DerivedAttributes）。一个定义一份。
 *  听谁 = 文档模型的表、清单从哪来的那几个 property；怎么派生 = 没有步骤原样递过去，有步骤照清单一步一步算。 */
export class DerivedAttributes extends DerivedData<Guid, DerivedAttributesOf> {
  readonly #r: AssetReader;
  readonly #sources: readonly StepSource[];
  /** 账：交出去的表哪里写过（见文件头）。别的派生数据 listen(它, …)，拿到的是一样东西一个 AssetTouched。
   *  subscribe({ rows: true }) = 这一本账还要行号（TableTouched.rowsTouched）；下游各有一本，各说各的。 */
  readonly tablesTouched: DerivedDataInput<ReadonlyMap<Guid, AssetTouched>> & { subscribe(want?: { readonly rows?: boolean }): DerivedDataSubscription<ReadonlyMap<Guid, AssetTouched>> };
  constructor(src: Src, sources: readonly StepSource[] = []) {
    if (!src || !src.reader || typeof src.subscribeChanges !== "function" || !src.derived) throw new Error("DerivedAttributes: src is the document (reader, subscribeChanges, derived)");
    for (const s of sources) if (!s || !(s.keys instanceof Set) || typeof s.stepsOf !== "function") throw new Error("DerivedAttributes: a step source is { keys, stepsOf }");
    super("DerivedAttributes", src.derived);
    const r = this.#r = src.reader;
    this.#sources = Object.freeze(sources.slice());
    const stepKeyTouched = (a: AssetTouched): boolean => {
      if (!sources.length || !a.json.length) return false;
      const j = jsonTouched(a);
      return j.root || sources.some((s) => [...j.keys].some((k) => s.keys.has(k)));
    };
    const want = { tables: true, json: sources.length > 0 };
    // 没有清单的来源 = 元婴的账原样往下传（第 1 刀的样子）。
    this.tablesTouched = Object.freeze({ subscribe: (ask: { readonly rows?: boolean } = {}) => {
      const withRows = ask.rows === true, sub = src.subscribeChanges(withRows ? { ...want, rows: true } : want);
      if (!sources.length) return sub;
      return { close: () => sub.close(), take: (): ReadonlyMap<Guid, AssetTouched> | null => {
        const m = sub.take();
        if (!m) return null;
        const out = new Map<Guid, AssetTouched>();
        for (const [g, a] of m) {
          const tabled = a.tables.size > 0 || a.notes;
          if (!r.has(g)) { if (tabled || a.json.length) out.set(g, a); continue; }
          const changedSteps = stepKeyTouched(a);
          if (!changedSteps && !tabled) continue;
          const precise = changedSteps ? null : preciseTables(a, this.#steps(g), withRows);
          if (precise === null) {
            const tables = new Map<string, TableTouched>();
            for (const d of [...new Set([...r.domains(g), ...a.tables.keys()])].sort()) tables.set(d, WHOLE);
            out.set(g, Object.freeze({ json: NO_JSON, tables, notes: true, blob: false }));
          } else out.set(g, Object.freeze({ json: NO_JSON, tables: precise, notes: a.notes, blob: false }));
        }
        return out.size ? out : null;
      } };
    } });
    // 表写过、清单变了 = 留着的那一份换新的（拼出来的表只在表没被写过的这一段里用）；东西没了 = 放掉。
    this.listen({ subscribe: () => src.subscribeChanges(want) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        if (!r.has(g)) { mark(g, "gone"); continue; }
        if (a.tables.size > 0 || a.notes || stepKeyTouched(a)) mark(g, "rebuild");
      }
    });
  }
  #steps(g: Guid): Step[] {
    const out: Step[] = [];
    for (const s of this.#sources) out.push(...s.stepsOf(this.#r, g));
    return out;
  }
  protected compute(g: Guid): DerivedAttributesOf {
    const stored = attributeTablesOf(this.#r, g), steps = this.#steps(g);
    if (!steps.length) return Object.freeze({ traceable: stored, final: stored, origin: NO_ORIGIN, motion: NO_ORIGIN });
    let cur = stored, origins = new Map<string, Int32Array | null>(), traceable = stored, traceableOrigins = origins, tracing = true;
    let motions = new Map<string, Float64Array | null>(), traceableMotions = motions;
    for (const step of steps) {
      const res = step.evaluate(cur), next = new Map<string, Int32Array | null>(), nextMotions = new Map<string, Float64Array | null>();
      for (const d of res.tables.domains()) {
        const o = res.origin(d);
        if (o !== null && o.length < res.tables.rows(d)) throw new Error(`DerivedAttributes: a step gave ${o.length} origins for ${res.tables.rows(d)} ${d} rows`);
        if (step.origin === "rows-unchanged" && o !== null) throw new Error(`DerivedAttributes: a step declared "rows-unchanged" but gave an origin for ${d}`);
        if (step.origin === "each-from-one" && o !== null) for (let i = 0, n = res.tables.rows(d); i < n; i++) if (o[i] < 0 && res.tables.alive(d, i)) throw new Error(`DerivedAttributes: a step declared "each-from-one" but ${d} row ${i} has no origin`);
        next.set(d, composed(origins.get(d) ?? null, o));
        const m = res.motion?.(d) ?? null;
        if (m !== null && m.length < 12 * res.tables.rows(d)) throw new Error(`DerivedAttributes: a step gave a motion of ${m.length} numbers for ${res.tables.rows(d)} ${d} rows (12 per row)`);
        nextMotions.set(d, composedMotion(motions.get(d) ?? null, m, o, res.tables.rows(d)));
      }
      cur = res.tables; origins = next; motions = nextMotions;
      if (tracing && (step.origin === "rows-unchanged" || step.origin === "each-from-one")) { traceable = cur; traceableOrigins = origins; traceableMotions = motions; } else tracing = false;
    }
    const finalOrigins = origins, finalMotions = motions;
    return Object.freeze({ traceable, final: cur, origin: (which: "traceable" | "final", d: string) => (which === "final" ? finalOrigins : traceableOrigins).get(d) ?? null,
      motion: (which: "traceable" | "final", d: string) => (which === "final" ? finalMotions : traceableMotions).get(d) ?? null });
  }
  protected photo(v: DerivedAttributesOf): Json {
    const origins = (which: "traceable" | "final", t: AttributeTables): Json => Object.fromEntries([...t.domains()].sort().map((d) => { const o = v.origin(which, d); return [d, o ? Array.from(o.subarray(0, t.rows(d))) : null]; }));
    const motions = (which: "traceable" | "final", t: AttributeTables): Json => Object.fromEntries([...t.domains()].sort().map((d) => { const m = v.motion(which, d); return [d, m ? Array.from(m.subarray(0, 12 * t.rows(d))) : null]; }));
    if (v.final === v.traceable) return { same: true, tables: tablesPhoto(v.final), origin: origins("final", v.final), motion: motions("final", v.final) };
    return { same: false, traceable: tablesPhoto(v.traceable), final: tablesPhoto(v.final), origin: { traceable: origins("traceable", v.traceable), final: origins("final", v.final) }, motion: { traceable: motions("traceable", v.traceable), final: motions("final", v.final) } };
  }
}
