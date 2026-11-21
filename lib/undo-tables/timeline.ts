// lib/undo-tables/timeline.ts —— 时间线（撤销栈）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 一个文件一条（施工单第六节）。当画画内核 HostedSteps 的宿主（StepHost），收下封好的步，按顺序撤销、重做。
// 刀 2：每一步带着指令的描述、上层交来的 host（落定前后各一份）、碰没碰工件（工作台以外的块）、前后整份工件的记号（第二段乙：取代内容号）；
//       锁着时碰工件的步不能撤销、重做（第二段乙，家族修改锁标准第三½节第 7 条：翻到内容那一步就停，游标不动）；
//       配额（照三维：整步驱逐，最老的先走，最新的一直在）；撤销 / 重做要么全做完、要么一点没做（做在 Doc 的组件里，见 doc.ts _applyRecord）。
// 接口提案 ai-docs/20261117-base-interface-proposal.md 1.6。只 import 画画内核那两个文件的类型、changes.ts 的类型。
// 没做（第 6 集画接回来时再做）：成分注册（画画内核那边的注册口、commitRecords / dropRecords；内核的词只在 doc.ts 里出现）、撤销前「先问」那一段。

import type { HostedSteps, StepHost } from "../../src/paint/kernel/src/backend/workpiece/hosted-steps.ts";
import type { UndoStep } from "../../src/paint/kernel/src/backend/workpiece/undo-stack.ts";
import type { Changes } from "./changes.ts";
import type { Token } from "./token.ts";

/** 指令的描述：给复现和脚本用，不是真相。参数要能写成 JSON。 */
export interface Command { readonly name: string; readonly args?: unknown }

/** 时间线上的一步（对外只读）。 */
export interface TimelineStep<H = unknown> {
  /** 单调、永不复用。 */
  readonly id: number;
  readonly label: string | undefined;
  readonly commands: readonly Command[];
  readonly hostBefore: H | undefined;
  readonly hostAfter: H | undefined;
  /** 碰没碰工件（工作台以外的块；整份工件的记号看它；锁着时碰工件的步不能翻）。 */
  readonly touchesDoc: boolean;
}

/** 撤销、重做没做成：翻到一半出了错，已经翻回去了。表、游标、记号都没动。 */
export class StepFlipError extends Error {
  readonly reason: "rolled-back";
  readonly cause: unknown;
  constructor(dir: "undo" | "redo", cause: unknown) {
    super(`${dir} failed part way and was rolled back; nothing changed (${cause instanceof Error ? cause.message : String(cause)})`);
    this.name = "StepFlipError";
    this.reason = "rolled-back";
    this.cause = cause;
  }
}

/** @internal Doc 落定时交给时间线的那一份（内核把步交过来时配上）。 */
export interface StepMeta<H> {
  readonly label: string | undefined;
  readonly commands: readonly Command[];
  readonly hostBefore: H | undefined;
  readonly hostAfter: H | undefined;
  readonly touchesDoc: boolean;
  readonly tokenBefore: Token;
  readonly tokenAfter: Token;
}

/** Doc 交给时间线的那几样（timeline.ts 不 import doc.ts）。 */
export interface TimelineDocHooks {
  /** 有一步开着 = 抛（第 39 条：什么都没动）。 */
  _assertNoOpenStep(what: "undo" | "redo"): void;
  /** 锁着、这一步碰了工件 = 抛 LockedError（什么都没动）。 */
  _assertMayFlip(what: "undo" | "redo", touchesDoc: boolean): void;
  /** 翻一步：run 里调内核翻；翻到一半出错 = 已经翻回去、抛 StepFlipError。返回这一下的变动清单（还没发布）。 */
  _flip(dir: "undo" | "redo", run: () => void): Changes;
  /** 翻完、游标挪好之后：整份工件的记号换成 token、开发模式记影子、发布清单。返回发布的那一份（带上整份工件的记号）。 */
  _afterFlip(token: Token, changes: Changes): Changes;
}

/** 命令清单写成 JSON 的长度乘二（JS 的字一个两字节）。写不成 JSON 的参数不该走到这里（上层查过）；走到了按 0 算。 */
function commandsBytes(cs: readonly Command[]): number { try { return 2 * JSON.stringify(cs).length; } catch { return 0; } }

interface Entry<H> { pub: TimelineStep<H>; k: UndoStep; bytes: number; tokenBefore: Token; tokenAfter: Token }

export class Timeline<H = unknown> implements StepHost {
  private _steps: Entry<H>[] = [];
  private _cursor = 0;
  private _hosted: HostedSteps | null = null;
  private _doc: TimelineDocHooks;
  private _quota: number;
  private _usage = 0;
  private _evicted = 0;
  private _nextId = 1;
  private _pending: StepMeta<H> | null = null;

  constructor(doc: TimelineDocHooks, quotaBytes: number) { this._doc = doc; this._quota = quotaBytes; }
  /** @internal Doc 建好 HostedSteps 之后接上。 */
  _bind(hosted: HostedSteps): void { this._hosted = hosted; }
  /** @internal Doc 落定前说：内核等一下交过来的那一步配这一份。 */
  _expect(meta: StepMeta<H> | null): void { this._pending = meta; }

  // —— 画画内核调的那一面（StepHost）——
  onStep(step: UndoStep): void {
    const meta = this._pending;
    this._pending = null;
    if (!meta) throw new Error("timeline: the kernel handed over a step the doc did not announce");
    const dropped = this._steps.splice(this._cursor);
    for (const e of dropped) { this._usage -= e.bytes; this._hosted!.drop(e.k); }
    // 弥补刀第一段第 7 条（edited 2026-11-21 by Claude Opus 5.5）：一条历史占多少 = 记录的，加上它的命令清单写成 JSON 的长度乘二；落定时估一次
    const bytes = this._hosted!.bytes(step) + commandsBytes(meta.commands);
    const pub: TimelineStep<H> = { id: this._nextId++, label: meta.label, commands: meta.commands, hostBefore: meta.hostBefore, hostAfter: meta.hostAfter, touchesDoc: meta.touchesDoc };
    this._steps.push({ pub, k: step, bytes, tokenBefore: meta.tokenBefore, tokenAfter: meta.tokenAfter });
    this._usage += bytes;
    this._cursor = this._steps.length;
    this._evict();
  }
  /**
   * 配额：整步驱逐，最老的先走；最新的一步一直在（第 45 条）。
   * 只从游标下面丢（丢掉游标上面的第一步，后面那几步就重做不出来了）；游标在栈底还超（设置里把配额调小时会有），
   * 就从等着重做的那一头最远的丢起。
   */
  private _evict(): void {
    while (this._usage > this._quota && this._steps.length > 1) {
      let e: Entry<H>;
      if (this._cursor > 0) { e = this._steps.shift()!; this._cursor--; this._evicted++; }
      else e = this._steps.pop()!;
      this._usage -= e.bytes;
      this._hosted!.drop(e.k);
    }
  }
  onReset(): void { this._steps = []; this._cursor = 0; this._usage = 0; }
  /** 挤掉最老的一步（工件的嵌着的工件超了上限时用；edited by Claude Opus 5.5 2026-11-20 刀一之二）。游标在栈底 = 从重做那一头最远的丢。没有步 = false。 */
  dropOldest(): boolean {
    if (!this._steps.length) return false;
    let e: Entry<H>;
    if (this._cursor > 0) { e = this._steps.shift()!; this._cursor--; this._evicted++; }
    else e = this._steps.pop()!;
    this._usage -= e.bytes;
    this._hosted!.drop(e.k);
    return true;
  }

  // —— 上层用的那一面 ——
  /** 撤销一步。有一步开着 = 抛、什么都没动；锁着、这一步碰了工件 = LockedError、什么都没动；翻到一半出错 = StepFlipError（已翻回去）；没得撤 = null。返回 host = 这一步开始前上层交来的那一份。 */
  undo(): { step: TimelineStep<H>; host: H | undefined; changes: Changes } | null {
    this._doc._assertNoOpenStep("undo");
    if (this._cursor === 0) return null;
    const e = this._steps[this._cursor - 1];
    this._doc._assertMayFlip("undo", e.pub.touchesDoc);
    const flipped = this._doc._flip("undo", () => { this._hosted!.flip(e.k); });
    this._cursor--;
    const changes = this._doc._afterFlip(e.tokenBefore, flipped);
    return { step: e.pub, host: e.pub.hostBefore, changes };
  }
  /** 重做一步。返回 host = 这一步落定时上层交来的那一份。 */
  redo(): { step: TimelineStep<H>; host: H | undefined; changes: Changes } | null {
    this._doc._assertNoOpenStep("redo");
    if (this._cursor === this._steps.length) return null;
    const e = this._steps[this._cursor];
    this._doc._assertMayFlip("redo", e.pub.touchesDoc);
    const flipped = this._doc._flip("redo", () => { this._hosted!.flip(e.k); });
    this._cursor++;
    const changes = this._doc._afterFlip(e.tokenAfter, flipped);
    return { step: e.pub, host: e.pub.hostAfter, changes };
  }
  canUndo(): boolean { return this._cursor > 0; }
  canRedo(): boolean { return this._cursor < this._steps.length; }
  /** 栈里的步数（撤销过的也算，直到被新的一步截掉）。 */
  get depth(): number { return this._steps.length; }
  /** 现在停在第几步之后（0 = 栈底；被配额丢掉的步不算）。 */
  get position(): number { return this._cursor; }
  /** 被配额丢掉的步数（「撤到头了，更早的 N 步超过配额」）。 */
  get evictedSteps(): number { return this._evicted; }
  /** 栈里的记录占的字节（配额看它）。 */
  usageBytes(): number { return this._usage; }
  /** 配额（字节）。 */
  get quotaBytes(): number { return this._quota; }
  /** 换配额（设置里改了内存额度）：马上按新的配额丢最老的步，最新的一步一直在。 */
  setQuotaBytes(bytes: number): void {
    if (!(bytes > 0)) throw new Error(`quota must be a positive number of bytes, got ${bytes}`);
    this._quota = bytes;
    this._evict();
  }
  /** 整条 undo history，从最老到最新（游标 = position）。只读。edited by Claude Opus 5.5 2026-11-20（刀一之二：工件的 history） */
  steps(): readonly TimelineStep<H>[] { return this._steps.map((s) => s.pub); }
  /** 下一次撤销 / 重做要翻的那一步。 */
  peek(dir: "undo" | "redo"): TimelineStep<H> | undefined { return (dir === "undo" ? this._steps[this._cursor - 1] : this._steps[this._cursor])?.pub; }
  /** @internal 调试：那一步在内核里的样子。 */
  _peekKernel(dir: "undo" | "redo"): UndoStep | undefined { return (dir === "undo" ? this._steps[this._cursor - 1] : this._steps[this._cursor])?.k; }
}
