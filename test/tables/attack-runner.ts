// test/tables/attack-runner.ts —— 攻击清单的跑法（底座，第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单 ai-docs/20261117-episode2-base-workorder.md 第八节：同一个跑法跑每一条——
//   每一步之后跑完整的自检（下一步写了 expectIssues 的，由它对）；走完之后全部撤销，和开始时逐格相等；全部重做，和走完时逐格相等。
//   （「中间存一次、读回来逐格相等」是刀 3 的事，到时候加进来。）
// 清单是数据（attacks.ts）；随机的那一段（tables-random.ts）也用这里的 exec / snapshot。
// 不是 .test.ts：给测试文件和随机脚本 import 的工具。

import { Doc, Step, type Table, type TouchView } from "../../lib/tables/index.ts";
import type { CellValue, ColumnDecl, Issue, TableDecl } from "../../lib/tables/index.ts";

/** 行号在运行时才有：加行时起个名字（as），后面用名字指。 */
export type RowRef = number | string;
/** 一格的值；{ ref: 名字 } = 那个名字的行号（写引用列用）。 */
export type Val = CellValue | { ref: string };
interface At { table: string; piece?: string }

export type AttackOp =
  | { do: "piece"; id?: string; kind?: string; tables: readonly TableDecl[] }
  | { do: "removePiece"; id: string }
  | { do: "begin"; command?: string }
  | { do: "dropStep" }                                                            // 手上不拿任何一步（「没有令牌就写」用）
  | ({ do: "add"; as?: string; values?: Record<string, Val> } & At)
  | ({ do: "delete"; row: RowRef } & At)
  | ({ do: "set"; column: string; row: RowRef; value: Val } & At)
  | ({ do: "setMany"; column: string; rows: readonly RowRef[]; values: readonly (number | { ref: string })[] } & At)
  | ({ do: "touch"; column: string; rows: readonly RowRef[]; as: string } & At)
  | { do: "write"; view: string; row: RowRef; values: readonly number[]; raw?: boolean }   // raw = 拿 touch 时存下的裸数组写
  | ({ do: "addColumn"; decl: ColumnDecl } & At)
  | ({ do: "removeColumn"; column: string } & At)
  | { do: "rewind" }
  | { do: "commit"; counts?: boolean }
  | { do: "cancel" }
  | { do: "undo" }
  | { do: "redo" }
  | { do: "mark"; as: string }                                                    // 记下现在的样子
  | { do: "expectSame"; as: string }                                              // 和记下的样子逐格相等
  | { do: "expectThrow"; op: AttackOp; match: string; untouched?: boolean }       // 这一步必须当场抛；untouched = 表一格没变
  | { do: "expectIssues"; codes: readonly Issue["code"][] }                       // 上一步之后自检应该报这些（种类一样，不管几条）
  | { do: "markLogBytes"; as: string }
  | { do: "expectLogBytesSame"; as: string }                                      // 第 9 条：日志缓冲区没涨
  | { do: "expectSteps"; count: number }                                          // 时间线里有几步
  | { do: "expectRecord"; cells?: number; structure?: number }                    // 下一次撤销要翻的那一步：记录里几格、几处换列
  | ({ do: "expectValue"; column: string; row: RowRef; value: Val } & At)
  | ({ do: "expectAlive"; row: RowRef; alive: boolean } & At)
  | ({ do: "expectRow"; row: RowRef; equals: RowRef } & At)
  | ({ do: "expectColumn"; column: string; exists: boolean } & At)
  | ({ do: "expectRefCount"; row: RowRef; count: number } & At)
  | { do: "expectViewRows"; view: string; count: number }
  | { do: "repeat"; times: number; ops: readonly AttackOp[] };

export interface AttackCase {
  readonly id: number;
  readonly name: string;
  /** 这一条专门要查的事（人话）。 */
  readonly checks: string;
  /** 走到这里之前的准备；全部撤销只撤到准备之后。 */
  readonly setup: readonly AttackOp[];
  readonly ops: readonly AttackOp[];
  /** 这一条故意把表弄坏（没记账的写），抓到之后就停，不做撤销、重做的比对。 */
  readonly stopsAfterCatch?: boolean;
}

const CHECK_OPS = new Set(["mark", "expectSame", "expectIssues", "markLogBytes", "expectLogBytesSame", "expectSteps", "expectRecord", "expectValue", "expectAlive", "expectRow", "expectColumn", "expectRefCount", "expectViewRows"]);

/** 一个文件 + 跑清单时的名字表。随机脚本也用它。 */
export class Ctx {
  readonly doc = new Doc({ devChecks: true });
  step: Step | null = null;
  readonly rows = new Map<string, number>();
  readonly views = new Map<string, { v: TouchView; raw: Float64Array }>();
  readonly marks = new Map<string, string[]>();
  readonly logMarks = new Map<string, number>();

  table(at: At): Table {
    const p = this.doc.piece(at.piece ?? "p");
    if (!p) throw new RunnerError(`no piece ${at.piece ?? "p"}`);
    const t = p.tables.get(at.table);
    if (!t) throw new RunnerError(`no table ${at.table}`);
    return t;
  }
  row(r: RowRef): number {
    if (typeof r === "number") return r;
    const x = this.rows.get(r);
    if (x === undefined) throw new RunnerError(`no row named ${r}`);
    return x;
  }
  val(v: Val): CellValue { return v !== null && typeof v === "object" && !Array.isArray(v) ? this.row((v as { ref: string }).ref) : (v as CellValue); }

  /** 跑一步操作（不含检查类的）。 */
  exec(op: AttackOp): void {
    const d = this.doc;
    switch (op.do) {
      case "piece": d.addPiece(this.step!, op.id ?? "p", op.kind ?? "test", op.tables); return;
      case "removePiece": d.removePiece(this.step!, op.id); return;
      case "begin": this.step = d.begin({ name: op.command ?? "test" }); return;
      case "dropStep": this.step = null; return;
      case "add": {
        const vals: Record<string, CellValue> = {};
        for (const [k, v] of Object.entries(op.values ?? {})) vals[k] = this.val(v);
        const r = this.table(op).addRow(this.step, vals);
        if (op.as) this.rows.set(op.as, r);
        return;
      }
      case "delete": this.table(op).deleteRow(this.step, this.row(op.row)); return;
      case "set": this.table(op).set(this.step, op.column, this.row(op.row), this.val(op.value)); return;
      case "setMany": this.table(op).setMany(this.step, op.column, op.rows.map((r) => this.row(r)), op.values.map((v) => (typeof v === "number" ? v : this.row(v.ref)))); return;
      case "touch": { const v = this.table(op).touch(this.step, op.column, op.rows.map((r) => this.row(r))); this.views.set(op.as, { v, raw: v.data }); return; }
      case "write": {
        const x = this.views.get(op.view);
        if (!x) throw new RunnerError(`no view ${op.view}`);
        const r = this.row(op.row);
        if (op.raw) { const w = x.v.width; for (let k = 0; k < w; k++) x.raw[r * w + k] = op.values[k]; }
        else x.v.set(r, op.values);
        return;
      }
      case "addColumn": this.table(op).addColumn(this.step, op.decl); return;
      case "removeColumn": this.table(op).removeColumn(this.step, op.column); return;
      case "rewind": this.step!.rewind(); return;
      case "commit": this.step!.commit({ counts: op.counts }); return;
      case "cancel": this.step!.cancel(); return;
      case "undo": if (!d.timeline.undo()) throw new RunnerError("nothing to undo"); return;
      case "redo": if (!d.timeline.redo()) throw new RunnerError("nothing to redo"); return;
      default: throw new RunnerError(`not an operation: ${op.do}`);
    }
  }

  /** 检查类的操作；不对 = RunnerError。 */
  check(op: AttackOp, lastIssues: readonly Issue[]): void {
    const d = this.doc;
    switch (op.do) {
      case "mark": this.marks.set(op.as, snapshot(d)); return;
      case "expectSame": { const m = this.marks.get(op.as); if (!m) throw new RunnerError(`no mark ${op.as}`); const diff = firstDiff(m, snapshot(d)); if (diff) throw new RunnerError(`not the same as mark ${op.as}: ${diff}`); return; }
      case "expectIssues": {
        const want = [...new Set(op.codes)].sort().join(","), got = [...new Set(lastIssues.map((i) => i.code))].sort().join(",");
        if (want !== got) throw new RunnerError(`self-check: expected [${want}], got [${got}]: ${lastIssues.map(describeIssue).join("; ")}`);
        return;
      }
      case "markLogBytes": this.logMarks.set(op.as, d.debugLogBytes()); return;
      case "expectLogBytesSame": { const b = this.logMarks.get(op.as)!, now = d.debugLogBytes(); if (b !== now) throw new RunnerError(`log buffers grew: ${b} → ${now} bytes`); return; }
      case "expectSteps": if (d.timeline.depth !== op.count) throw new RunnerError(`timeline has ${d.timeline.depth} steps, expected ${op.count}`); return;
      case "expectRecord": {
        const s = d.debugRecordStats("undo");
        if (!s) throw new RunnerError("no step to undo");
        if (op.cells !== undefined && s.cells !== op.cells) throw new RunnerError(`record has ${s.cells} cells, expected ${op.cells}`);
        if (op.structure !== undefined && s.structure !== op.structure) throw new RunnerError(`record changes columns in ${s.structure} tables, expected ${op.structure}`);
        return;
      }
      case "expectValue": {
        const t = this.table(op), r = this.row(op.row), want = this.val(op.value);
        const got = readCell(t, op.column, r);
        if (fmt(got) !== fmt(want)) throw new RunnerError(`${op.table}.${op.column} row ${r} = ${fmt(got)}, expected ${fmt(want)}`);
        return;
      }
      case "expectAlive": { const r = this.row(op.row); if (this.table(op).alive(r) !== op.alive) throw new RunnerError(`${op.table} row ${r} alive=${!op.alive}, expected ${op.alive}`); return; }
      case "expectRow": { const a = this.row(op.row), b = this.row(op.equals); if (a !== b) throw new RunnerError(`row ${String(op.row)}=${a} is not row ${String(op.equals)}=${b}`); return; }
      case "expectColumn": if (this.table(op).hasColumn(op.column) !== op.exists) throw new RunnerError(`${op.table}.${op.column} exists=${!op.exists}, expected ${op.exists}`); return;
      case "expectRefCount": { const r = this.row(op.row), n = this.table(op).refCount(r); if (n !== op.count) throw new RunnerError(`${op.table} row ${r} refCount ${n}, expected ${op.count}`); return; }
      case "expectViewRows": { const x = this.views.get(op.view); if (!x) throw new RunnerError(`no view ${op.view}`); if (x.v.rows.length !== op.count) throw new RunnerError(`view ${op.view} has ${x.v.rows.length} rows, expected ${op.count}`); return; }
      default: throw new RunnerError(`not a check: ${op.do}`);
    }
  }
}

/** 跑清单本身出的错（不是表抛的）。 */
export class RunnerError extends Error { constructor(m: string) { super(m); this.name = "RunnerError"; } }

function flatten(ops: readonly AttackOp[], out: AttackOp[] = []): AttackOp[] {
  for (const op of ops) {
    if (op.do === "repeat") for (let i = 0; i < op.times; i++) flatten(op.ops, out);
    else out.push(op);
  }
  return out;
}

export function describeIssue(i: Issue): string { return `${i.code} ${i.piece}/${i.table}${i.row !== undefined ? ` row ${i.row}` : ""}${i.column ? ` ${i.column}` : ""}: ${i.detail}`; }

/**
 * 跑一串操作：每一步之后自检（下一步是 expectIssues 的由它对，否则必须干净）。
 * expectThrow 包着的那一步必须抛、信息里有 match；untouched = 抛完表一格没变。
 * 返回第一处不对的描述；全对 = null。
 */
export function runOps(ctx: Ctx, ops: readonly AttackOp[], label: string): string | null {
  const flat = flatten(ops);
  let issues: readonly Issue[] = [];
  for (let i = 0; i < flat.length; i++) {
    const op = flat[i];
    const where = `${label} op ${i} (${op.do}${op.do === "expectThrow" ? ` ${op.op.do}` : ""})`;
    try {
      if (CHECK_OPS.has(op.do)) { ctx.check(op, issues); continue; }
      if (op.do === "expectThrow") {
        const before = op.untouched ? snapshot(ctx.doc) : null;
        let threw: unknown = null;
        try { ctx.exec(op.op); } catch (e) { threw = e; }
        if (threw === null) return `${where}: expected a throw matching "${op.match}", nothing was thrown`;
        if (threw instanceof RunnerError) return `${where}: runner error ${threw.message}`;
        const msg = threw instanceof Error ? threw.message : String(threw);
        if (!msg.toLowerCase().includes(op.match.toLowerCase())) return `${where}: threw "${msg}", expected it to mention "${op.match}"`;
        if (before) { const diff = firstDiff(before, snapshot(ctx.doc)); if (diff) return `${where}: threw but the tables changed: ${diff}`; }
      } else ctx.exec(op);
    } catch (e) {
      return `${where}: ${e instanceof Error ? e.message : String(e)}`;
    }
    issues = ctx.doc.selfCheck();
    const next = flat[i + 1];
    if (issues.length && !(next && next.do === "expectIssues")) return `${where}: self-check after this op: ${issues.slice(0, 4).map(describeIssue).join("; ")}`;
  }
  return null;
}

/** 全部撤销到 pos0、比 s0；全部重做到 pos1、比 s1；每一步之后自检。 */
export function undoRedoAll(ctx: Ctx, pos0: number, s0: string[], label: string): string | null {
  const d = ctx.doc, tl = d.timeline;
  const pos1 = tl.position, s1 = snapshot(d);
  try {
    while (tl.position > pos0) {
      tl.undo();
      const is = d.selfCheck();
      if (is.length) return `${label} undo-all at position ${tl.position}: self-check: ${is.slice(0, 4).map(describeIssue).join("; ")}`;
    }
    const a = firstDiff(s0, snapshot(d));
    if (a) return `${label} after undoing everything, not the same as at the start: ${a}`;
    while (tl.position < pos1) {
      tl.redo();
      const is = d.selfCheck();
      if (is.length) return `${label} redo-all at position ${tl.position}: self-check: ${is.slice(0, 4).map(describeIssue).join("; ")}`;
    }
    const b = firstDiff(s1, snapshot(d));
    if (b) return `${label} after redoing everything, not the same as at the end: ${b}`;
  } catch (e) {
    return `${label} undo/redo-all threw: ${e instanceof Error ? e.message : String(e)}`;
  }
  return null;
}

/** 同一个跑法跑一条（施工单第八节）。 */
export function runAttack(c: AttackCase): { ok: boolean; failures: string[] } {
  const ctx = new Ctx();
  const fail = (m: string) => ({ ok: false, failures: [`#${c.id} ${c.name}: ${m}`] });
  const s = runOps(ctx, c.setup, "setup");
  if (s) return fail(s);
  if (ctx.doc.openStep) return fail("setup leaves a step open");
  const s0 = snapshot(ctx.doc), pos0 = ctx.doc.timeline.position;
  const o = runOps(ctx, c.ops, "ops");
  if (o) return fail(o);
  if (c.stopsAfterCatch) return { ok: true, failures: [] };
  if (ctx.doc.openStep) return fail("ops leave a step open");
  const u = undoRedoAll(ctx, pos0, s0, "ops");
  if (u) return fail(u);
  return { ok: true, failures: [] };
}

// ───────────── 现在的样子（逐格）─────────────

/** 一格的值（读出来，给比较和打印用）。 */
export function readCell(t: Table, column: string, r: number): CellValue {
  const decl = t.columns.find((c) => c.name === column);
  if (!decl) throw new RunnerError(`${t.name} has no column ${column}`);
  if (decl.optional && t.has(column)[r] === 0) return null;
  if (decl.type === "text") return t.text(column, r);
  if (decl.type === "ints") return [...t.ints(column, r)];
  if (decl.type === "guid") return t.guidAt(column, r);
  const w = decl.width ?? 1, col = t.col(column);
  if (w === 1) return col[r];
  const out: number[] = [];
  for (let k = 0; k < w; k++) out.push(col[r * w + k]);
  return out;
}

/** 数按位写（−0 写成 -0）。 */
export function fmt(v: unknown): string {
  if (typeof v === "number") return Object.is(v, -0) ? "-0" : String(v);
  if (Array.isArray(v)) return `[${v.map(fmt).join(",")}]`;
  return JSON.stringify(v);
}

/** 整个文件现在的样子，一行一项：加工件、表、列、end / count、每个活着的行的每一格、每个位置被几处指着。空位里的值不算格。 */
export function snapshot(d: Doc): string[] {
  const out: string[] = [];
  for (const p of d.pieces.values()) {
    out.push(`piece ${p.id} ${p.kind}`);
    for (const t of p.tables.values()) {
      const cols = t.columns;
      out.push(`table ${p.id}/${t.name} columns ${cols.map((c) => `${c.name}:${c.type}${c.width ? "x" + c.width : ""}${c.optional ? "?" : ""}`).join(" ")} end ${t.end} count ${t.count}`);
      for (let r = 0; r < t.end; r++) {
        const rc = t.refCount(r);
        if (!t.alive(r)) { out.push(`  ${t.name}[${r}] dead rc=${rc}`); continue; }
        out.push(`  ${t.name}[${r}] ${cols.map((c) => fmt(readCell(t, c.name, r))).join(" | ")} rc=${rc}`);
      }
    }
  }
  return out;
}

export function firstDiff(a: string[], b: string[]): string | null {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return `line ${i}: was «${a[i] ?? "(none)"}», now «${b[i] ?? "(none)"}»`;
  return null;
}
