// background-component —— 一幅画的背景这个部件（ORA 4 工单第 4 刀，2026-12-15 Claude Fable 5.2）。
// substrate = PaintingBackground（一个颜色、一个眼睛；形状见 common/painting-background.ts）。进文件（stack.xml 的 <image> 上），进撤销。
//
// 写纪律：三个写口都要令牌（无令牌 → _componentWrite 抛）。令牌的标签由开令牌的人给：
//   改颜色 = "backgroundColor"（内容），开关眼睛 = "backgroundVisible"（看法，进文件）——两个入口在 LayersFace。
//   整份装入（load）由 PaintingWorkpiece.load 在它自己的令牌里调 replace。
// record = 令牌前的那一份整包；swap 纯引用交换、自反。

import type { RecordData } from "./undo-stack.ts";
import type { Workpiece, CollectorComponent } from "./workpiece.ts";
import { NO_BACKGROUND, cleanBackground, isBackgroundColor, sameBackground, type PaintingBackground } from "../../common/painting-background.ts";

interface BackgroundRecord { v: PaintingBackground }

export class BackgroundComponent implements CollectorComponent {
  readonly kind = "background";
  private _wp: Workpiece;
  private _cur: PaintingBackground = NO_BACKGROUND;
  private _origin: BackgroundRecord | null = null;   // collector：这个令牌之前的那一份（第一次写的时候记）

  constructor(wp: Workpiece) { this._wp = wp; }

  /** 现在的背景（冻住的值；每次写换一份新的）。 */
  view(): PaintingBackground { return this._cur; }

  private _write(next: PaintingBackground): boolean {
    if (sameBackground(next, this._cur)) return false;   // 没变 = 不摸、不占撤销的步
    this._wp._componentWrite(this);
    if (!this._origin) this._origin = { v: this._cur };
    this._cur = cleanBackground(next);
    return true;
  }

  /** 改颜色（"#rrggbb"；不是这个写法 = 抛）。文件里读不了的颜色原文从此没了。返回变了没有。 */
  setColor(color: string): boolean {
    if (!isBackgroundColor(color)) throw new Error(`BackgroundComponent.setColor: not a "#rrggbb" color (${String(color)})`);
    const { unreadColor: _drop, ...rest } = this._cur;
    return this._write({ ...rest, color });
  }

  /** 开关眼睛。文件里读不了的 visibility 原文从此没了。返回变了没有。 */
  setVisible(visible: boolean): boolean {
    const { unreadVisibility: _drop, ...rest } = this._cur;
    return this._write({ ...rest, visible: !!visible });
  }

  /** 整份换掉（装入一幅画时用；没给 = 文件里没有背景 = 不显示、没有颜色）。 */
  replace(bg: PaintingBackground | null | undefined): boolean {
    if (bg && bg.color !== undefined && !isBackgroundColor(bg.color)) throw new Error(`BackgroundComponent.replace: not a "#rrggbb" color (${String(bg.color)})`);
    return this._write(bg ?? NO_BACKGROUND);
  }

  // ── CollectorComponent ──

  sealRecord(): RecordData | null {
    const o = this._origin;
    this._origin = null;
    if (!o) return null;
    if (sameBackground(o.v, this._cur)) return null;   // 净变化为零 → 不占撤销的步
    return o;
  }

  swapRecord(data: RecordData): RecordData {
    const r = data as BackgroundRecord;
    const cur = this._cur;
    this._cur = r.v;
    return { v: cur } satisfies BackgroundRecord;
  }

  recordBytes(): number { return 96; }
  disposeRecord(): void { /* 纯字符串，没有资源 */ }
  /** 子步合并（undo-stack.ts 的 mergeRecords）：留最早的那一份。 */
  mergeRecords(older: RecordData | null, newer: RecordData): RecordData { return older ?? newer; }
}
