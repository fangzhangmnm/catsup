// hosted-substeps —— 子步：宿主的一步里可以有这幅画的好几步，能退回其中任何一步之后，落定时并成一条撤销记录。
// created 2026-12-16 by Claude Opus 5.5（三维绘制返工工单第 7 刀；设计 = CatsUp ai-docs/20261216-paint-rework-workorder.md 第二十一节，Claude Fable 5.2，user 12-16 批）
//
// 插件：画画软件自己不用（它用内核自带的 UndoStack）。只在常驻分支 catsup-version 上。
//
// 一句话：这幅画的真相住进别人的撤销历史时，一步里退到哪个子步、落定时交哪一条撤销记录，由这幅画自己答，宿主不替它记账。
// 账只有一份：步和步的先后 = HostedSteps；这里只记「这一步里封过哪几步、子步立在哪」和「上次问起到现在走过哪几步」。
//
// 子步 = 两个写令牌之间的位置，不是令牌里面的：令牌照旧一个操作开一次、关一次。令牌开着时立子步、回到子步、落定、对调 = 当场抛 StepOrderError，什么都没碰。
// 子步从 1 数；0 = 这一步的开头。同一个位置可以立好几个。
//
// 子步合并（落定时）：挨着的、同一个组件的两条记录，组件说能并就并成一条（undo-stack.ts 的 mergeRecords）。同一个图块写了很多次 = 只留最早换下来的那一块。
//   · 并 = 把后一条挪到前一条的位置上，所以它越过了中间别的组件的记录。能这么做，靠的是各组件的记录两两可以换先后（ADR-0008 第 6 节）。
//   · 有的记录不守这一条：图块的翻转、旋转、整幅平移是照「那一刻图层树上有哪几叶」走的。组件对这种记录答 null，这里就把它当成一道隔断：
//     它前面的记录谁都不再往里并。没写 mergeRecords 的组件同样当隔断。所以并得少一点，但不会并错。不追「还能再并」的。
//
// 变了什么：交组件的名字（kind）。走过又走回来的不算（撤销再重做回到同一步 = 没变）。作废过 = "all"（账断了，什么都可能变了）。可以多报，不漏。

import { HostedSteps, StepOrderError, type StepHost } from "../workpiece/hosted-steps.ts";
import type { UndoStep } from "../workpiece/undo-stack.ts";

export interface HostedSubstepsOpts {
  /** 封好一步、还没记进这一步时问：交回一句原因 = 不收，翻回去、丢掉、从 commit 那里抛出来（画和没写一样）。 */
  refuse?: (step: UndoStep) => string | null;
  /** 以前的步全部作废了（装载了别的内容，或者状态不可信）。 */
  onReset?: () => void;
  /** 翻步的时候组件抛了：这幅画的状态不可信。宿主在这里作废它（steps.clear() 或者自己的做法）；之后照样把那个错抛出去。 */
  onUnrecoverable: (err: unknown) => void;
}
/** 变了的组件的名字；"all" = 账断了，照全变了算；null = 没变。 */
export type SubstepChanges = ReadonlySet<string> | "all" | null;

/** 走过的一段：哪一步、往哪边、碰了哪几个组件。 */
interface Leg { readonly id: number; readonly dir: "undo" | "redo"; readonly kinds: readonly string[] }
const NEVER = -1;   // 步的编号从 1 起：这个数对不上任何一步

export class HostedSubsteps {
  /** 内核封好一步 / 作废以前的步时告诉这里。两种装法，步的账都只有一份：
   *    · 自己建 Workpiece：把 steps 递给它的 undo，attach(wp)。账是这里建的。
   *    · 用装配根 WeebPaintBackend：把 host 递给它的 stepHost，attach(backend.wp2, backend.hostedSteps)。账是装配根建的（2026-12-17，三维绘制返工工单第 19 刀）。 */
  readonly host: StepHost = { onStep: (s) => this._onStep(s), onReset: () => this._onReset() };
  private _steps: HostedSteps | null = null;
  private _opts: HostedSubstepsOpts;
  private _wp: { readonly tokenOpen: boolean } | null = null;
  private _open: UndoStep[] = [];      // 宿主这一步里封过、还在的步，旧到新
  private _marks: number[] = [];       // 第 k 个子步立的时候 _open 有几步
  private _stepUnknown = false;        // 这一步里作废过
  private _legs: Leg[] = [];           // 上次问起到现在走过的路（走回头的当场消掉，所以剩下的就是两个位置之间的那一段）
  private _legsUnknown = false;        // 上次问起到现在作废过

  constructor(opts: HostedSubstepsOpts) {
    this._opts = opts;
  }

  /** 步的账。第一次要的时候还没认过别人的 = 在这里建。 */
  get steps(): HostedSteps { return (this._steps ??= new HostedSteps(this.host)); }

  /** 建好 Workpiece、装载完之后叫一次：认这幅画（问它令牌开着没有），账从这一刻重新算起（装载封的那一步不算）。
   *  steps = 别人用 host 建的那一份账（装配根的）；这里已经有另一份 = 抛。 */
  attach(wp: { readonly tokenOpen: boolean }, steps?: HostedSteps): void {
    if (steps) {
      if (this._steps && this._steps !== steps) throw new Error("HostedSubsteps: already has its own steps (one workpiece has one set of steps)");
      this._steps = steps;
    }
    this._wp = wp;
    this._open = []; this._marks = []; this._stepUnknown = false; this._legs = []; this._legsUnknown = false;
  }

  // —— 宿主的一步 ——

  /** 现在能不能立子步。能 = null；令牌开着 = 一句原因。 */
  refusal(): string | null {
    if (!this._wp) return "HostedSubsteps: not attached to a workpiece";
    return this._wp.tokenOpen ? "HostedSubsteps: a write token is open (commit or cancel it first)" : null;
  }
  /** 宿主这一步里有没有立过子步或者封过步。 */
  get inStep(): boolean { return this._open.length > 0 || this._marks.length > 0; }

  /** 立一个子步。 */
  mark(): void { this._closed(); this._marks.push(this._open.length); }

  /** 回到第 k 个子步刚立好时的样子（0 = 这一步的开头）：后面的步倒着翻回去、丢掉，比 k 晚的子步作废，第 k 个留着。 */
  rewindTo(k: number): void {
    this._closed();
    const to = k === 0 ? 0 : this._marks[k - 1];
    if (to === undefined) throw new StepOrderError(`no substep ${k}`);
    while (this._open.length > to) {
      const s = this._open[this._open.length - 1];
      this._flip(s);
      this._open.pop();
      this.steps.drop(s);
    }
    this._marks.length = k;
  }

  /** 落定：这一步里封过的步并成一步交出来（宿主收进自己的历史，之后拿它 swap / bytes / dispose），子步全部作废。一步都没封过 = null。 */
  seal(): UndoStep | null {
    this._closed();
    const open = this._open, step = open.length ? this.steps.joinTail(open) : null;   // 抛 = 什么都没碰
    this._open = []; this._marks = []; this._stepUnknown = false;
    if (step === null || open.length === 1) return step;
    try { mergeNeighbours(step); }
    catch (e) { this._opts.onUnrecoverable(e); throw e; }   // 并到一半抛：两条记录各归谁说不清了
    // 走过的路末尾正好是这几步 = 换成并好的这一步。不是 = 上次问起停在这几步中间，那个位置没有了：
    //   剩下的路以后不许和并好的这一步对消（对消 = 把没退回去的说成退回去了）。
    const at = this._legs.length - open.length;
    this._legs = at >= 0 && open.every((s, i) => this._legs[at + i].id === s.id && this._legs[at + i].dir === "redo")
      ? [...this._legs.slice(0, at), { id: step.id, dir: "redo", kinds: kindsOf(step) }]
      : this._legs.map((l) => ({ ...l, id: NEVER }));
    return step;
  }

  // —— 宿主历史里的一条 ——

  /** 宿主的撤销 / 重做走到这一条：方向自己认。顺序不对 = StepOrderError，什么都没碰。 */
  swap(step: UndoStep): void { this._closed(); this._flip(step); }
  bytes(step: UndoStep): number { return this.steps.bytes(step); }
  dispose(step: UndoStep): void { this.steps.drop(step); }

  // —— 变了什么 ——

  /** "step" = 这一步的开头到现在；"substep" = 最近一个子步到现在（没立过 = 这一步的开头）；"asked" = 上次问 "asked" 到现在（问完清账）。令牌开着 = "all"。 */
  changes(since: "step" | "substep" | "asked"): SubstepChanges {
    const writing = !!this._wp?.tokenOpen;
    if (since === "asked") {
      const legs = this._legs, unknown = this._legsUnknown;
      this._legs = []; this._legsUnknown = false;
      return unknown || writing ? "all" : namesIn(legs.map((l) => l.kinds));
    }
    if (this._stepUnknown || writing) return "all";
    const from = since === "substep" && this._marks.length ? this._marks[this._marks.length - 1] : 0;
    return namesIn(this._open.slice(from).map(kindsOf));
  }

  // —— 内部 ——

  private _closed(): void { const why = this.refusal(); if (why !== null) throw new StepOrderError(why); }

  private _onStep(step: UndoStep): void {
    const why = this._opts.refuse?.(step) ?? null;
    if (why !== null) { this._apply(step); this.steps.drop(step); throw new Error(why); }
    this._open.push(step);
    this._walk({ id: step.id, dir: "redo", kinds: kindsOf(step) });
  }
  private _onReset(): void {
    if (this.inStep) this._stepUnknown = true;   // 这一步里之前的改动回不去了
    this._open = []; this._marks = this._marks.map(() => 0);
    this._legs = []; this._legsUnknown = true;
    this._opts.onReset?.();
  }
  /** 翻一步。组件抛了（不是顺序不对）= 状态不可信，先告诉宿主、再抛。 */
  private _apply(step: UndoStep): "undo" | "redo" {
    try { return this.steps.flip(step); }
    catch (e) { if (!(e instanceof StepOrderError)) this._opts.onUnrecoverable(e); throw e; }
  }
  private _flip(step: UndoStep): void { const dir = this._apply(step); this._walk({ id: step.id, dir, kinds: kindsOf(step) }); }
  private _walk(leg: Leg): void {
    const last = this._legs[this._legs.length - 1];
    if (last && last.id === leg.id && last.dir !== leg.dir) this._legs.pop(); else this._legs.push(leg);
  }
}

const kindsOf = (s: UndoStep): string[] => s.entries.map((e) => e.c.kind);
const namesIn = (lists: readonly (readonly string[])[]): ReadonlySet<string> | null => { const out = new Set(lists.flat()); return out.size ? out : null; };

/** 子步合并（文件头）。step 是刚接好的、已经应用的：每条记录都在「放回去 = 往回退」的那一面。 */
function mergeNeighbours(step: UndoStep): void {
  const out: UndoStep["entries"] = [];
  const last = new Map<UndoStep["entries"][number]["c"], UndoStep["entries"][number]>();   // 每个组件最近的一条，从上一道隔断起
  for (const e of step.entries) {
    const before = last.get(e.c) ?? null;
    const merged = e.c.mergeRecords?.(before ? before.data : null, e.data) ?? null;
    if (merged !== null && before) { before.data = merged; continue; }
    if (merged === null) last.clear();   // 隔断
    out.push(e);
    last.set(e.c, e);
  }
  step.entries = out;
}
