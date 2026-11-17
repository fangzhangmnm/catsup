// lib/tables/timeline.ts —— 时间线（撤销栈）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 刀 1 只有脚手架：当画画内核 HostedSteps 的宿主（StepHost），收下封好的步，按顺序撤销、重做（攻击清单的跑法要用）。
// 刀 2 再加：配额和整步驱逐、整步事务的两段（先问后翻）、host、内容号、每一步的变动清单、成分注册（画接回来时用）。
// 接口提案 ai-docs/20261117-base-interface-proposal.md 1.6。只 import 画画内核那两个文件的类型。

import type { HostedSteps, StepHost } from "../../src/paint/kernel/src/backend/workpiece/hosted-steps.ts";
import type { UndoStep } from "../../src/paint/kernel/src/backend/workpiece/undo-stack.ts";

/** Doc 交给时间线的那几样（timeline.ts 不 import doc.ts）。 */
export interface TimelineDocHooks {
  /** 有一步开着 = 抛（第 39 条：什么都没动）。 */
  _assertNoOpenStep(what: "undo" | "redo"): void;
  /** 开发模式：翻之前表必须和上一次发布时一模一样（中间有没记账的写 = 抛）。 */
  _devBeforeFlip(): void;
  _devAfterFlip(): void;
}

export class Timeline implements StepHost {
  private _steps: UndoStep[] = [];
  private _cursor = 0;
  private _hosted: HostedSteps | null = null;
  private _doc: TimelineDocHooks;

  constructor(doc: TimelineDocHooks) { this._doc = doc; }
  /** @internal Doc 建好 HostedSteps 之后接上。 */
  _bind(hosted: HostedSteps): void { this._hosted = hosted; }

  // —— 画画内核调的那一面（StepHost）——
  onStep(step: UndoStep): void {
    const dropped = this._steps.splice(this._cursor);
    for (const s of dropped) this._hosted!.drop(s);
    this._steps.push(step);
    this._cursor = this._steps.length;
  }
  onReset(): void { this._steps = []; this._cursor = 0; }

  // —— 上层用的那一面 ——
  /** 撤销一步。有一步开着 = 抛、什么都没动；没得撤 = false。 */
  undo(): boolean {
    this._doc._assertNoOpenStep("undo");
    if (this._cursor === 0) return false;
    const s = this._steps[this._cursor - 1];
    this._doc._devBeforeFlip();
    this._hosted!.flip(s);
    this._cursor--;
    this._doc._devAfterFlip();
    return true;
  }
  redo(): boolean {
    this._doc._assertNoOpenStep("redo");
    if (this._cursor === this._steps.length) return false;
    const s = this._steps[this._cursor];
    this._doc._devBeforeFlip();
    this._hosted!.flip(s);
    this._cursor++;
    this._doc._devAfterFlip();
    return true;
  }
  canUndo(): boolean { return this._cursor > 0; }
  canRedo(): boolean { return this._cursor < this._steps.length; }
  /** 栈里的步数（撤销过的也算，直到被新的一步截掉）。 */
  get depth(): number { return this._steps.length; }
  /** 现在停在第几步之后（0 = 最开始）。 */
  get position(): number { return this._cursor; }
  /** 下一次撤销 / 重做要翻的那一步（调试、测试用）。 */
  peek(dir: "undo" | "redo"): UndoStep | undefined { return dir === "undo" ? this._steps[this._cursor - 1] : this._steps[this._cursor]; }
}
