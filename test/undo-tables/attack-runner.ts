// test/undo-tables/attack-runner.ts —— 攻击清单的跑法（数据层，第 2 集刀 1）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单 ai-docs/20261117-episode2-base-workorder.md 第八节：同一个跑法跑每一条——
//   每一步之后跑完整的自检（下一步写了 expectIssues 的，由它对）；走完之后全部撤销，和开始时逐格相等；全部重做，和走完时逐格相等。
//   （「中间存一次、读回来逐格相等」是刀 3 的事，到时候加进来。）
// 刀 2 起每一步还自动查（不用每条清单写）：
//   · 每次发布（落定、取消、退回、撤销、重做）给的变动清单 = 前后逐格比出来的（第 23 条），而且 onChanges 正好发了这一份；
//     清单里的 referrers 盖住前后逐格比出来的「引用格换了指着谁」（旧的、新的两头），整块进出的块不出现（施工单第三十二节；edited by Claude Opus 5.5 2026-11-18）；
//   · 存过盘、现在没有开着的步、又说「没改过」的时候，工件（工作台以外的块）和存盘那一刻逐格相等。
// 第二段乙（提案第八、九节、十三节第 89 条）：计数换成记号，「只增」那两处改成：
//   · 每次发布：和这一段开始时（撤销、重做 = 翻之前）比，每一列、每张表的行、每一块、整份工件——内容变了 ⇔ 记号变了；
//     清单里的 tokens / docToken 就是这些变了的（退回、取消 = 空：记号回到开始时的）。
//   · 任何时刻：同一个记号对应的内容逐格一样（记着每个见过的记号当时的内容，再见到时比）。
//     一步当中要不要也去问（问会铸新的）：probeMidStep 开着才问；清单里的 markTokens 不管开没开都问。
// 清单是数据（attacks.ts）；随机的那一段（undo-tables-random.ts）也用这里的 exec / snapshot。
// 不是 .test.ts：给测试文件和随机脚本 import 的工具。

import { Doc, Step, WORKBENCH_KIND, type Table, type TouchView } from "../../lib/undo-tables/index.ts";
import type { CellValue, Changes, ColumnDecl, Issue, Block, TableDecl, Token, TokenChange } from "../../lib/undo-tables/index.ts";

/** 行号在运行时才有：加行时起个名字（as），后面用名字指。 */
export type RowRef = number | string;
/** 一格的值；{ ref: 名字 } = 那个名字的行号（写引用列用）。 */
export type Val = CellValue | { ref: string };
interface At { table: string; block?: string }

export type AttackOp =
  | { do: "block"; id?: string; kind?: string; tables: readonly TableDecl[] }
  | { do: "removeBlock"; id: string }
  | { do: "begin"; command?: string; host?: unknown }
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
  | { do: "savepoint" }                                                           // 立一个保存点（第六刀之三）
  | { do: "rewindTo"; to: number }                                                // 退到第 to 个保存点（0 = 这一步开始）
  | { do: "commit"; counts?: boolean; hostAfter?: unknown }
  | { do: "cancel" }
  | { do: "undo" }
  | { do: "redo" }
  | { do: "save" }                                                                // 存盘（只记整份工件的记号：markSaved(doc.token)；真的写文件在 lib/file-format）
  | { do: "fault"; kind: "undo" | "redo"; nth: number }                           // 下一次撤销 / 重做翻到第 nth 张表之前出错（只给测试用的口子）
  | { do: "noFault" }
  | { do: "quotaSteps"; steps: number }                                           // 配额换成「上一次落定进栈的那一步的字节 × steps」
  | { do: "expectDirty"; dirty: boolean }
  | { do: "markTokens"; as: string }                                               // 记下现在所有的记号（一步当中也问：会铸新的）
  | { do: "expectTokens"; as: string; changed?: readonly string[]; same?: readonly string[] }   // 键：doc / 块 / 块/表#rows / 块/表.列；same ["*"] = 全部一样
  | { do: "setLocked"; locked: boolean }
  | { do: "expectChanges"; changes: ChangesSpec }                                  // 上一次发布的清单（写死的期望，和自动比的互相印证）
  | { do: "expectHost"; host: unknown }                                           // 上一次撤销 / 重做交回来的 host
  | { do: "expectPosition"; position: number }
  | { do: "expectCan"; undo?: boolean; redo?: boolean }
  | { do: "expectEvicted"; count: number }
  | { do: "expectBlock"; id: string; exists: boolean }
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

/** 写死的清单期望：表用「块/表」当键，行用名字或行号。没写的表 = 不在清单里。 */
export interface ChangesSpec {
  readonly why: Changes["why"];
  readonly tables?: Record<string, { rows?: readonly RowRef[]; added?: readonly RowRef[]; removed?: readonly RowRef[]; columns?: readonly string[]; columnsAdded?: readonly string[]; columnsRemoved?: readonly string[] }>;
  readonly blocksAdded?: readonly string[];
  readonly blocksRemoved?: readonly string[];
}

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
  /** 撤销栈的配额（字节）；不给 = 默认。 */
  readonly quotaBytes?: number;
}

const CHECK_OPS = new Set(["mark", "expectSame", "expectIssues", "markLogBytes", "expectLogBytesSame", "expectSteps", "expectRecord", "expectValue", "expectAlive", "expectRow", "expectColumn", "expectRefCount", "expectViewRows",
  "expectDirty", "markTokens", "expectTokens", "expectChanges", "expectHost", "expectPosition", "expectCan", "expectEvicted", "expectBlock"]);

/** 一个文件 + 跑清单时的名字表。随机脚本也用它。 */
export class Ctx {
  readonly doc: Doc;
  step: Step | null = null;
  readonly rows = new Map<string, number>();
  readonly views = new Map<string, { v: TouchView; raw: Float64Array }>();
  readonly marks = new Map<string, string[]>();
  readonly logMarks = new Map<string, number>();
  readonly tokenMarks = new Map<string, Map<string, Token>>();
  /** 一步开着的时候也去问记号（问会铸新的；随机测试一半的案子开着）。 */
  probeMidStep = false;
  /** 查「同记号 ⇒ 同内容」。故意绕过记账写的条目（stopsAfterCatch）关掉：那种写本来就让记号说不准，要抓它的是开发模式的比对。 */
  tokenContent = true;
  /** 只给测试用的出错口子：现在装着的。 */
  fault: { kind: "undo" | "redo"; nth: number } | null = null;
  /** 这一段（开一步或上一次退回之后）开始时的样子：落定的清单拿它比。 */
  private _segStart: Struct | null = null;
  /** 每个保存点立好那一刻的样子（退到它时清单的「之后」拿它比）。 */
  private _spSnaps: Struct[] = [];
  private _published: Changes[] = [];
  lastChanges: Changes | null = null;
  lastHost: unknown = undefined;
  /** 上一次落定进栈的那一步占多少字节（栈顶没截、没丢步的时候量得出来）。 */
  lastStepBytes = 0;
  /** 存盘那一刻工作台以外的样子（没存过 = null）。 */
  saved: string[] | null = null;
  /** 见过的每个记号当时的内容（同记号 ⇒ 同内容）。 */
  private _tokSeen = new Map<Token, string>();

  constructor(opts: { quotaBytes?: number } = {}) {
    this.doc = new Doc({
      devChecks: true, quotaBytes: opts.quotaBytes,
      testFault: (w) => { const f = this.fault; if (f && f.kind === w.kind && f.nth === w.nth) throw new Error(`test fault at ${w.table} (${w.kind} #${w.nth})`); },
    });
    this.doc.onChanges((c) => { this._published.push(c); });
  }

  table(at: At): Table {
    const p = this.doc.block(at.block ?? "p");
    if (!p) throw new RunnerError(`no block ${at.block ?? "p"}`);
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
      case "block": d.addBlock(this.step!, op.id ?? "p", op.kind ?? "test", op.tables); return;
      case "removeBlock": d.removeBlock(this.step!, op.id); return;
      case "begin": this.step = d.begin({ name: op.command ?? "test" }, op.host); this._segStart = structSnap(d); this._spSnaps = []; return;
      case "savepoint": { const n = this.step!.savepoint(); if (n !== this._spSnaps.length + 1) throw new CheckFailed("savepoint", `savepoint() returned ${n}, expected ${this._spSnaps.length + 1}`); this._spSnaps.push(structSnap(d)); return; }
      case "rewindTo": {
        if (op.to === 0) { this._publish("rewind", null, () => this.step!.rewind(0), this._segStart); this._segStart = structSnap(d); this._spSnaps = []; return; }
        const base = this._spSnaps[op.to - 1];
        this._publish("rewind", null, () => this.step!.rewind(op.to), base ?? null, true);
        this._spSnaps.length = op.to;
        return;
      }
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
      case "rewind": this._publish("rewind", null, () => this.step!.rewind(), this._segStart); this._segStart = structSnap(d); this._spSnaps = []; return;
      case "commit": {
        const tl = d.timeline, u0 = tl.usageBytes(), n0 = tl.depth, e0 = tl.evictedSteps, linear = !tl.canRedo();
        this._publish("commit", this._segStart, () => this.step!.commit({ counts: op.counts, hostAfter: op.hostAfter }));
        this._segStart = null;
        if (linear && tl.depth === n0 + 1 && tl.evictedSteps === e0) this.lastStepBytes = tl.usageBytes() - u0;
        return;
      }
      case "cancel": this._publish("cancel", null, () => this.step!.cancel(), this._segStart); this._segStart = null; return;
      case "undo": case "redo": {
        const dir = op.do;
        this._publish(dir, null, () => {
          const r = dir === "undo" ? d.timeline.undo() : d.timeline.redo();
          if (!r) throw new RunnerError(`nothing to ${dir}`);
          this.lastHost = r.host;
          return r.changes;
        });
        return;
      }
      case "save": d.markSaved(d.token); this.saved = snapshot(d, true); return;
      case "setLocked": d.setLocked(op.locked); return;
      case "fault": this.fault = { kind: op.kind, nth: op.nth }; return;
      case "noFault": this.fault = null; return;
      case "quotaSteps": {
        if (!this.lastStepBytes) throw new RunnerError("quotaSteps: no measured step yet");
        d.timeline.setQuotaBytes(Math.max(1, Math.floor(this.lastStepBytes * op.steps)));
        return;
      }
      default: throw new RunnerError(`not an operation: ${op.do}`);
    }
  }

  /**
   * 跑一次发布，查它给的清单：正好发了一份、就是返回的那一份、和前后逐格比的一样；记号：内容变了 ⇔ 记号变了，清单里的记号变化就是这些。
   * before = 「前」的样子（落定 = 这一段开始时；别的 = 现在）。tokBase = 记号比的「前」（退回、取消 = 这一段开始时；不给 = before）。
   * 抛了 = 一份都不许发。
   */
  /** midStepDoc = 退到保存点（k ≥ 1）：一步开着、写过工件时整份工件的记号每问一次都铸新的（doc.ts token），退回之后不可能等于立保存点时问到的那个，这一样不比；各块、各表、各列的照比。 */
  private _publish(why: Changes["why"], before: Struct | null, run: () => Changes, tokBase?: Struct | null, midStepDoc = false): void {
    const d = this.doc;
    const b = before ?? structSnap(d);
    let tb = tokBase ?? b;
    this._published = [];
    let got: Changes;
    try { got = run(); }
    catch (e) {
      if (this._published.length) throw new CheckFailed("changes", `${why} threw (${e instanceof Error ? e.message : String(e)}) but still published a change list`);
      throw e;
    }
    if (this._published.length !== 1 || this._published[0] !== got) throw new CheckFailed("changes", `${why}: onChanges got ${this._published.length} lists, expected exactly the one returned`);
    if (got.why !== why) throw new CheckFailed("changes", `${why}: change list says why=${got.why}`);
    const a = structSnap(d);
    if (midStepDoc) tb = { ...tb, dt: a.dt };
    const want = canonRaw(actualChanges(why, b, a)), have = canonChanges(got);
    if (want !== have) throw new CheckFailed("changes", `${why}: change list is not what changed.\n  list:   ${have}\n  actual: ${want}`);
    const rp = referrersProblem(got, b, a, tb);
    if (rp) throw new CheckFailed("changes", `${why}: ${rp}`);
    const bad = tokensVsContent(tb, a);
    if (bad) throw new CheckFailed("tokens", `${why}: ${bad}`);
    const wantT = canonTokens(expectedTokenChanges(tb, a)), haveT = canonTokens(got.tokens);
    if (wantT !== haveT) throw new CheckFailed("tokens", `${why}: token changes in the list are not what changed.\n  list:   ${haveT}\n  actual: ${wantT}`);
    const wantD = tb.dt !== a.dt ? `${tb.dt}→${a.dt}` : "none", haveD = got.docToken ? `${got.docToken.from}→${got.docToken.to}` : "none";
    if (wantD !== haveD) throw new CheckFailed("tokens", `${why}: docToken in the list is ${haveD}, the doc token went ${wantD}`);
    this.lastChanges = got;
  }

  /** 每一步之后：同一个记号的内容逐格一样；存过盘、没有开着的步、说没改过 = 和存盘时逐格相等。 */
  invariants(): string | null {
    const d = this.doc;
    if (this.tokenContent && (!d.openStep || this.probeMidStep)) {
      const seen = (tok: Token, content: string, what: string): string | null => {
        const was = this._tokSeen.get(tok);
        if (was === undefined) { this._tokSeen.set(tok, content); return null; }
        return was === content ? null : `${what}: token ${tok} came back with different content\n  then: ${was.slice(0, 300)}\n  now:  ${content.slice(0, 300)}`;
      };
      const e0 = seen(d.token, docContent(d), "doc");
      if (e0) return e0;
      for (const p of d.blocks.values()) {
        if (p.bytes) continue;
        const e = seen(p.token, blockContent(p), `block ${p.id}`);
        if (e) return e;
        for (const t of p.tables.values()) {
          const e2 = seen(t.rowsToken, rowsContent(t), `${p.id}/${t.name}#rows`);
          if (e2) return e2;
          for (const c of t.columns) { const e3 = seen(t.token(c.name), columnContent(t, c.name), `${p.id}/${t.name}.${c.name}`); if (e3) return e3; }
        }
      }
    }
    if (this.saved && !d.openStep && !d.isDirty()) {
      const diff = firstDiff(this.saved, snapshot(d, true));
      if (diff) return `says not changed since saving, but differs from the saved state: ${diff}`;
    }
    return null;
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
      case "expectDirty": if (d.isDirty() !== op.dirty) throw new RunnerError(`isDirty() = ${!op.dirty}, expected ${op.dirty} (doc token ${d.token})`); return;
      case "markTokens": this.tokenMarks.set(op.as, tokensOf(d)); return;
      case "expectTokens": {
        const m = this.tokenMarks.get(op.as);
        if (!m) throw new RunnerError(`no token mark ${op.as}`);
        const now = tokensOf(d);
        for (const k of op.changed ?? []) { const a = m.get(k), b = now.get(k); if (a === undefined || b === undefined) throw new RunnerError(`no token ${k}`); if (a === b) throw new RunnerError(`${k} token stayed ${a}, expected it to change`); }
        const same = op.same ?? [];
        if (same.length === 1 && same[0] === "*") {
          const keys = new Set([...m.keys(), ...now.keys()]);
          for (const k of keys) if (m.get(k) !== now.get(k)) throw new RunnerError(`${k} token ${m.get(k) ?? "(none)"} → ${now.get(k) ?? "(none)"}, expected every token as at mark ${op.as}`);
        } else for (const k of same) { const a = m.get(k), b = now.get(k); if (a === undefined || b === undefined) throw new RunnerError(`no token ${k}`); if (a !== b) throw new RunnerError(`${k} token ${a} → ${b}, expected it unchanged`); }
        return;
      }
      case "expectChanges": {
        if (!this.lastChanges) throw new RunnerError("nothing was published yet");
        const want = canonSpec(op.changes, (r) => this.row(r)), have = canonChanges(this.lastChanges);
        if (want !== have) throw new RunnerError(`last change list:\n  got:      ${have}\n  expected: ${want}`);
        return;
      }
      case "expectHost": if (JSON.stringify(this.lastHost) !== JSON.stringify(op.host)) throw new RunnerError(`host ${JSON.stringify(this.lastHost)}, expected ${JSON.stringify(op.host)}`); return;
      case "expectPosition": if (d.timeline.position !== op.position) throw new RunnerError(`timeline position ${d.timeline.position}, expected ${op.position}`); return;
      case "expectCan": {
        if (op.undo !== undefined && d.timeline.canUndo() !== op.undo) throw new RunnerError(`canUndo ${!op.undo}, expected ${op.undo}`);
        if (op.redo !== undefined && d.timeline.canRedo() !== op.redo) throw new RunnerError(`canRedo ${!op.redo}, expected ${op.redo}`);
        return;
      }
      case "expectEvicted": if (d.timeline.evictedSteps !== op.count) throw new RunnerError(`evicted ${d.timeline.evictedSteps} steps, expected ${op.count}`); return;
      case "expectBlock": if ((d.block(op.id) !== undefined) !== op.exists) throw new RunnerError(`block ${op.id} exists=${!op.exists}, expected ${op.exists}`); return;
      default: throw new RunnerError(`not a check: ${op.do}`);
    }
  }
}

/** 跑清单本身出的错（不是表抛的）。 */
export class RunnerError extends Error { constructor(m: string) { super(m); this.name = "RunnerError"; } }
/** 跑法自动查的那几样（变动清单、计数）不对：这是红，不是「这一步被拒了」。 */
export class CheckFailed extends Error { readonly tag: string; constructor(tag: string, m: string) { super(m); this.name = "CheckFailed"; this.tag = tag; } }

function flatten(ops: readonly AttackOp[], out: AttackOp[] = []): AttackOp[] {
  for (const op of ops) {
    if (op.do === "repeat") for (let i = 0; i < op.times; i++) flatten(op.ops, out);
    else out.push(op);
  }
  return out;
}

export function describeIssue(i: Issue): string { return `${i.code} ${i.block}/${i.table}${i.row !== undefined ? ` row ${i.row}` : ""}${i.column ? ` ${i.column}` : ""}: ${i.detail}`; }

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
        if (threw instanceof RunnerError || threw instanceof CheckFailed) return `${where}: ${threw.name} ${threw.message}`;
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
    const inv = ctx.invariants();
    if (inv) return `${where}: ${inv}`;
  }
  return null;
}

/** 全部撤销到 pos0、比 s0（s0 = null 不比：开始的样子已经被配额丢掉了）；全部重做到 pos1、比 s1；每一步之后自检。 */
export function undoRedoAll(ctx: Ctx, pos0: number, s0: string[] | null, label: string): string | null {
  const d = ctx.doc, tl = d.timeline;
  const pos1 = tl.position, s1 = snapshot(d);
  try {
    while (tl.position > pos0) {
      ctx.exec({ do: "undo" });
      const is = d.selfCheck();
      if (is.length) return `${label} undo-all at position ${tl.position}: self-check: ${is.slice(0, 4).map(describeIssue).join("; ")}`;
      const inv = ctx.invariants();
      if (inv) return `${label} undo-all at position ${tl.position}: ${inv}`;
    }
    const a = s0 ? firstDiff(s0, snapshot(d)) : null;
    if (a) return `${label} after undoing everything, not the same as at the start: ${a}`;
    while (tl.position < pos1) {
      ctx.exec({ do: "redo" });
      const is = d.selfCheck();
      if (is.length) return `${label} redo-all at position ${tl.position}: self-check: ${is.slice(0, 4).map(describeIssue).join("; ")}`;
      const inv = ctx.invariants();
      if (inv) return `${label} redo-all at position ${tl.position}: ${inv}`;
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
  const ctx = new Ctx({ quotaBytes: c.quotaBytes });
  ctx.tokenContent = !c.stopsAfterCatch;
  const fail = (m: string) => ({ ok: false, failures: [`#${c.id} ${c.name}: ${m}`] });
  const s = runOps(ctx, c.setup, "setup");
  if (s) return fail(s);
  if (ctx.doc.openStep) return fail("setup leaves a step open");
  const s0 = snapshot(ctx.doc), pos0 = ctx.doc.timeline.position;
  const o = runOps(ctx, c.ops, "ops");
  if (o) return fail(o);
  if (c.stopsAfterCatch) return { ok: true, failures: [] };
  if (ctx.doc.openStep) return fail("ops leave a step open");
  // 走的时候配额丢过步：开始的样子够不着了，撤到栈底（不比开始），再重做到顶比走完时。
  const u = ctx.doc.timeline.evictedSteps ? undoRedoAll(ctx, 0, null, "ops") : undoRedoAll(ctx, pos0, s0, "ops");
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

/**
 * 整个文件现在的样子，一行一项：块、表、列、end / count、每个活着的行的每一格、每个位置被几处指着。空位里的值不算格。
 * onlyDoc = 只看工件（工作台以外的块）（「改过了没有」比的那一份）。
 */
export function snapshot(d: Doc, onlyDoc = false): string[] {
  const out: string[] = [];
  // 块在名单里的先后不是内容（刀 3：撤销放回来的排到后面），按 id 排了再比。
  for (const p of [...d.blocks.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (onlyDoc && p.kind === WORKBENCH_KIND) continue;
    out.push(`block ${p.id} ${p.kind}`);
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

// ───────────── 变动清单：前后逐格比出来的（第 23 条的对照）─────────────

interface TSnap { readonly cols: readonly object[]; readonly names: ReadonlyMap<object, string>; readonly refTo: ReadonlyMap<object, string>; readonly cap: number; readonly alive: readonly boolean[]; readonly cells: ReadonlyMap<string, readonly string[]>; readonly rt: Token; readonly ct: ReadonlyMap<object, Token> }
interface PSnap { readonly id: string; readonly kind: string; readonly bt: Token; readonly tables: ReadonlyMap<Table, TSnap> }
/** 前后比用的样子：按对象认块、表、列（删了又加回一个同名的 = 两样东西）。 */
export interface Struct { readonly blocks: ReadonlyMap<Block, PSnap>; readonly dt: Token }

export function structSnap(d: Doc): Struct {
  const blocks = new Map<Block, PSnap>();
  for (const p of d.blocks.values()) {
    const tables = new Map<Table, TSnap>();
    for (const t of p.tables.values()) {
      const cols = t._cols.slice(), names = new Map<object, string>(), ct = new Map<object, Token>(), refTo = new Map<object, string>();
      for (const c of cols) { names.set(c, c.name); ct.set(c, t.token(c.name)); if (c.isRef) refTo.set(c, c.target!.name); }
      const alive: boolean[] = [], cells = new Map<string, string[]>();
      for (const c of t.columns) cells.set(c.name, []);
      for (let r = 0; r < t.end; r++) {
        alive.push(t.alive(r));
        for (const c of t.columns) cells.get(c.name)!.push(t.alive(r) ? fmt(readCell(t, c.name, r)) : "");
      }
      tables.set(t, { cols, names, refTo, cap: t._cap, alive, cells, rt: t.rowsToken, ct });
    }
    blocks.set(p, { id: p.id, kind: p.kind, bt: p.token, tables });
  }
  return { blocks, dt: d.token };
}

interface RawChanges { why: string; tables: Map<string, { rows: number[]; added: number[]; removed: number[]; columns: string[]; columnsAdded: string[]; columnsRemoved: string[] }>; blocksAdded: string[]; blocksRemoved: string[] }

/** 前后两个样子逐格比：清单该是什么。 */
export function actualChanges(why: string, b: Struct, a: Struct): RawChanges {
  const out: RawChanges = { why, tables: new Map(), blocksAdded: [], blocksRemoved: [] };
  for (const [p, ps] of a.blocks) if (!b.blocks.has(p)) out.blocksAdded.push(ps.id);
  for (const [p, ps] of b.blocks) if (!a.blocks.has(p)) out.blocksRemoved.push(ps.id);
  for (const [p, pa] of a.blocks) {
    const pb = b.blocks.get(p);
    if (!pb) continue;
    for (const [t, ta] of pa.tables) {
      const tb = pb.tables.get(t)!;
      const n = Math.max(ta.alive.length, tb.alive.length);
      const added: number[] = [], removed: number[] = [], rows: number[] = [];
      const both = ta.cols.filter((c) => tb.cols.includes(c));
      const names = new Set<string>();
      for (let r = 0; r < n; r++) {
        const x = tb.alive[r] ?? false, y = ta.alive[r] ?? false;
        if (!x && y) added.push(r);
        else if (x && !y) removed.push(r);
        else if (x && y) {
          let any = false;
          for (const c of both) { const nm = ta.names.get(c)!; if (tb.cells.get(nm)![r] !== ta.cells.get(nm)![r]) { any = true; names.add(nm); } }
          if (any) rows.push(r);
        }
      }
      const columnsAdded = ta.cols.filter((c) => !tb.cols.includes(c)).map((c) => ta.names.get(c)!);
      const columnsRemoved = tb.cols.filter((c) => !ta.cols.includes(c)).map((c) => tb.names.get(c)!);
      if (rows.length || added.length || removed.length || columnsAdded.length || columnsRemoved.length)
        out.tables.set(`${pa.id}/${t.name}`, { rows, added, removed, columns: [...names], columnsAdded, columnsRemoved });
    }
  }
  return out;
}

/**
 * 前后两个样子逐格比：哪些引用格换了指着谁（施工单第三十二节）。一条 = 「被指着的表 被指着的行 来源表.来源栏」；旧的、新的两头各一条。
 * 只看前后都在的块（整块进出的不列）；只算指着 [0, 那张表的容量) 的——容量取这一段开始、发布前、发布后三处最小的（容量只涨不缩，
 * 这以下的值写的时候一定过了索引；那以上的垃圾值索引可能记也可能不记，不要求）。被指着的行活不活不管（索引也不管：删了被指着的行，引用格没变）。
 */
export function actualReferrers(b: Struct, a: Struct, start: Struct = b): Set<string> {
  const out = new Set<string>();
  for (const [p, pa] of a.blocks) {
    const pb = b.blocks.get(p);
    if (!pb) continue;
    const ps0 = start.blocks.get(p);
    const capOf = (name: string): number => {
      let m = Infinity;
      for (const ps of [pb, pa, ps0]) if (ps) for (const [t, ts] of ps.tables) if (t.name === name) m = Math.min(m, ts.cap);
      return m === Infinity ? 0 : m;
    };
    for (const [t, ta] of pa.tables) {
      const tb = pb.tables.get(t)!;
      for (const c of new Set([...tb.cols, ...ta.cols])) {
        const target = ta.refTo.get(c) ?? tb.refTo.get(c);
        if (target === undefined) continue;
        const cap = capOf(target);
        const points = (ts: TSnap, r: number): number => {
          if (!ts.cols.includes(c) || !ts.alive[r]) return -1;
          const cell = ts.cells.get(ts.names.get(c)!)![r];
          if (cell === "null") return -1;
          const x = Number(cell);
          return x >= 0 && x < cap ? x : -1;
        };
        const n = Math.max(ta.alive.length, tb.alive.length), name = (ta.names.get(c) ?? tb.names.get(c))!;
        for (let r = 0; r < n; r++) {
          const x = points(tb, r), y = points(ta, r);
          if (x === y) continue;
          if (x >= 0) out.add(`${pa.id}/${target} ${x} ${t.name}.${name}`);
          if (y >= 0) out.add(`${pa.id}/${target} ${y} ${t.name}.${name}`);
        }
      }
    }
  }
  return out;
}
/** 清单里的 referrers：盖住逐格比出来的；整块进出的块不出现；每条的来源是那一块里一张表指着这张表的引用栏。不对 = 说哪里不对。 */
function referrersProblem(got: Changes, b: Struct, a: Struct, start: Struct): string | null {
  const have = new Set<string>();
  for (const [t, rc] of got.referrers) {
    const pb = b.blocks.get(t.block), pa = a.blocks.get(t.block);
    if (!pb || !pa) return `referrers lists ${t.block.id}/${t.name}, but its block came or went whole in this publish`;
    if (rc.rows.length !== rc.source.length) return `referrers for ${t.block.id}/${t.name}: ${rc.rows.length} rows but ${rc.source.length} sources`;
    for (let i = 0; i < rc.rows.length; i++) {
      const src = rc.sources[rc.source[i]];
      if (!src) return `referrers for ${t.block.id}/${t.name}: source ${rc.source[i]} is not in its source list`;
      if (rc.rows[i] < 0) return `referrers for ${t.block.id}/${t.name}: row ${rc.rows[i]}`;
      let ok = false;
      for (const ps of [pb, pa]) for (const [st, ts] of ps.tables) if (st.name === src.table) for (const [c, to] of ts.refTo) if (to === t.name && ts.names.get(c) === src.column) ok = true;
      if (!ok) return `referrers for ${t.block.id}/${t.name} names ${src.table}.${src.column}, which does not point at it`;
      have.add(`${t.block.id}/${t.name} ${rc.rows[i]} ${src.table}.${src.column}`);
    }
  }
  const missing = [...actualReferrers(b, a, start)].filter((x) => !have.has(x));
  return missing.length ? `referrers miss ${missing.length} change(s) the cells show: ${missing.slice(0, 6).join("; ")}` : null;
}

const list = (xs: Iterable<number | string>): string => [...xs].map(String).sort((x, y) => (/^-?\d+$/.test(x) && /^-?\d+$/.test(y) ? Number(x) - Number(y) : x < y ? -1 : x > y ? 1 : 0)).join(",");
function canonRaw(c: RawChanges): string {
  const lines: string[] = [`why=${c.why}`];
  if (c.blocksAdded.length) lines.push(`+blocks ${list(c.blocksAdded)}`);
  if (c.blocksRemoved.length) lines.push(`-blocks ${list(c.blocksRemoved)}`);
  for (const k of [...c.tables.keys()].sort()) {
    const t = c.tables.get(k)!;
    lines.push(`${k}: rows[${list(t.rows)}] added[${list(t.added)}] removed[${list(t.removed)}] cols[${list(t.columns)}] +cols[${list(t.columnsAdded)}] -cols[${list(t.columnsRemoved)}]`);
  }
  return lines.join(" ; ");
}
export function canonChanges(c: Changes): string {
  const raw: RawChanges = { why: c.why, tables: new Map(), blocksAdded: c.blocksAdded.map((p) => p.id), blocksRemoved: c.blocksRemoved.map((p) => p.id) };
  for (const [t, tc] of c.tables) raw.tables.set(`${t.block.id}/${t.name}`, { rows: [...tc.rows], added: [...tc.added], removed: [...tc.removed], columns: [...tc.columns], columnsAdded: [...tc.columnsAdded], columnsRemoved: [...tc.columnsRemoved] });
  return canonRaw(raw);
}
function canonSpec(s: ChangesSpec, row: (r: RowRef) => number): string {
  const raw: RawChanges = { why: s.why, tables: new Map(), blocksAdded: [...(s.blocksAdded ?? [])], blocksRemoved: [...(s.blocksRemoved ?? [])] };
  for (const [k, t] of Object.entries(s.tables ?? {})) raw.tables.set(k, { rows: (t.rows ?? []).map(row), added: (t.added ?? []).map(row), removed: (t.removed ?? []).map(row), columns: [...(t.columns ?? [])], columnsAdded: [...(t.columnsAdded ?? [])], columnsRemoved: [...(t.columnsRemoved ?? [])] });
  return canonRaw(raw);
}

/** 两个样子之间一张表的格变了没有（按名字认列；只比两边都有的列）。 */
function tableDiff(tb: TSnap, ta: TSnap): { aliveChanged: boolean; changed: Set<object>; structure: boolean } {
  const changed = new Set<object>();
  const n = Math.max(ta.alive.length, tb.alive.length);
  let aliveChanged = false;
  for (let r = 0; r < n; r++) if ((ta.alive[r] ?? false) !== (tb.alive[r] ?? false)) aliveChanged = true;
  for (const c of ta.cols) {
    if (!tb.cols.includes(c)) continue;
    if (aliveChanged) { changed.add(c); continue; }
    const nm = ta.names.get(c)!, x = tb.cells.get(nm)!, y = ta.cells.get(nm)!;
    for (let r = 0; r < n; r++) if ((x[r] ?? "") !== (y[r] ?? "")) { changed.add(c); break; }
  }
  const structure = ta.cols.length !== tb.cols.length || ta.cols.some((c, i) => tb.cols[i] !== c);
  return { aliveChanged, changed, structure };
}

/** 内容变了 ⇔ 记号变了：两边都有的列、表的行、块，和整份工件（工作台不算）。 */
function tokensVsContent(b: Struct, a: Struct): string | null {
  let docChanged = false;
  for (const [p, pa] of a.blocks) {
    const pb = b.blocks.get(p);
    if (!pb) { if (pa.kind !== WORKBENCH_KIND) docChanged = true; continue; }
    let blockChanged = false;
    for (const [t, ta] of pa.tables) {
      const tb = pb.tables.get(t)!;
      const { aliveChanged, changed, structure } = tableDiff(tb, ta);
      if ((ta.rt !== tb.rt) !== aliveChanged) return `${pa.id}/${t.name} rows ${aliveChanged ? "changed" : "did not change"} but the rows token ${ta.rt !== tb.rt ? `changed ${tb.rt} → ${ta.rt}` : `stayed ${ta.rt}`}`;
      for (const c of ta.cols) {
        if (!tb.cols.includes(c)) continue;
        const was = tb.ct.get(c)!, now = ta.ct.get(c)!;
        if ((was !== now) !== changed.has(c)) return `${pa.id}/${t.name}.${ta.names.get(c)} ${changed.has(c) ? "changed" : "did not change"} but its token ${was !== now ? `changed ${was} → ${now}` : `stayed ${now}`}`;
      }
      if (changed.size || aliveChanged || structure) blockChanged = true;
    }
    if ((pa.bt !== pb.bt) !== blockChanged) return `block ${pa.id} ${blockChanged ? "changed" : "did not change"} but its token ${pa.bt !== pb.bt ? `changed ${pb.bt} → ${pa.bt}` : `stayed ${pa.bt}`}`;
    if (blockChanged && pa.kind !== WORKBENCH_KIND) docChanged = true;
  }
  for (const [p, pb] of b.blocks) if (!a.blocks.has(p) && pb.kind !== WORKBENCH_KIND) docChanged = true;
  if ((a.dt !== b.dt) !== docChanged) return `the workpiece ${docChanged ? "changed" : "did not change"} but the doc token ${a.dt !== b.dt ? `changed ${b.dt} → ${a.dt}` : `stayed ${a.dt}`}`;
  return null;
}

/** 清单里该有的记号变化：两边都有的块、表的行、两边都有的列，变了的。 */
function expectedTokenChanges(b: Struct, a: Struct): { block: string; table: string | null; column: string | null; from: Token; to: Token }[] {
  const out: { block: string; table: string | null; column: string | null; from: Token; to: Token }[] = [];
  for (const [p, pa] of a.blocks) {
    const pb = b.blocks.get(p);
    if (!pb) continue;
    if (pa.bt !== pb.bt) out.push({ block: pa.id, table: null, column: null, from: pb.bt, to: pa.bt });
    for (const [t, ta] of pa.tables) {
      const tb = pb.tables.get(t)!;
      if (ta.rt !== tb.rt) out.push({ block: pa.id, table: t.name, column: null, from: tb.rt, to: ta.rt });
      for (const c of ta.cols) {
        if (!tb.cols.includes(c)) continue;
        const was = tb.ct.get(c)!, now = ta.ct.get(c)!;
        if (was !== now) out.push({ block: pa.id, table: t.name, column: ta.names.get(c)!, from: was, to: now });
      }
    }
  }
  return out;
}
function canonTokens(xs: readonly ({ block: string | Block; table: string | null; column: string | null; from: Token; to: Token } | TokenChange)[]): string {
  return xs.map((x) => `${typeof x.block === "string" ? x.block : x.block.id}${x.table ? `/${x.table}` : ""}${x.table ? (x.column ? `.${x.column}` : "#rows") : ""} ${x.from}→${x.to}`).sort().join(" ; ") || "(none)";
}

/** 现在所有的记号，键 = doc / 块 / 块/表#rows / 块/表.列。问 = 会铸新的（一步当中）。 */
export function tokensOf(d: Doc): Map<string, Token> {
  const m = new Map<string, Token>([["doc", d.token]]);
  for (const p of d.blocks.values()) {
    m.set(p.id, p.token);
    for (const t of p.tables.values()) {
      m.set(`${p.id}/${t.name}#rows`, t.rowsToken);
      for (const c of t.columns) m.set(`${p.id}/${t.name}.${c.name}`, t.token(c.name));
    }
  }
  return m;
}

// 记号说的内容：一列 = 活着的行上的值（「活着」变了也算变）；表的行 = 哪几行活着；块 = 每张表的列的名单 + 这些；整份工件 = 工作台以外的块。
function rowsContent(t: Table): string { const out: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r); return out.join(","); }
function columnContent(t: Table, name: string): string {
  const out: string[] = [];
  for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(`${r}:${fmt(readCell(t, name, r))}`);
  return out.join(" ");
}
function blockContent(p: Block): string {
  if (p.bytes) return `bytes ${p.bytes.length}`;
  const out: string[] = [`${p.id} ${p.kind}`];
  for (const t of p.tables.values()) {
    out.push(`${t.name}(${t.columns.map((c) => `${c.name}:${c.type}${c.width ? "x" + c.width : ""}${c.optional ? "?" : ""}`).join(" ")}) rows ${rowsContent(t)}`);
    for (const c of t.columns) out.push(`  ${c.name} ${columnContent(t, c.name)}`);
  }
  return out.join("\n");
}
function docContent(d: Doc): string {
  return [...d.blocks.values()].filter((p) => p.kind !== WORKBENCH_KIND).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map(blockContent).join("\n");
}
