// src/user-space/input-abstraction/hardware-driver/pen.ts —— 笔的驱动：从笔的压力判出两样区别特征交给中心化抽象层（device-model.ts PenFeatures）。
// created 2026-12-11 by Claude Opus 5.5（施工单 ai-docs/20261211-input-module-workorder.md 第 2 刀）：原来在 central/press.ts 里和点、拖混着，判法原样搬过来。
// 同日第 9 刀：PenModel → PenDriver（user「Pen Model 改 Pen Driver 可以」）；判到重按时笔尖闪一圈也从这里交出的 hardAt 当场报（index.ts 的接线），不问音系、不问工具。
//   · 重按（hardAt）：判法在 controller/hard-press.ts（老程序也用，不搬）——落笔那一段够重、或者之后短时间里猛地变重；点 = 开始猛升之前那一刻。
//     一次重按只出一个点，压力退下去才认下一次。这里每个样本都判，用不用、怎么用（轻按算悬停还是点选）归中心化抽象层照音系定。
//   · 报不报压感（reportsPressure）：不报压感的笔按着恒报 0 / 0.5 / 1。这一下里压力变过、或者落笔那个数不是这几个 = 记住「这支笔报压感」（整个会话记一次）。
//     落笔那一下看不出来（正好是 0.5）就先按不报处理，下一次落笔起照报。
// 不认识工具、音系；只认笔。别的设备不进这里。
import { pressDown, pressMove, pressureKnown, type PressState } from "../../../controller/hard-press.ts";
import type { PenFeatures, DeviceSample } from "./device-model.ts";

/** 不报压感的笔、鼠标报的那几个数。 */
const blankPressure = (p: number): boolean => !Number.isFinite(p) || p === 0 || p === 0.5 || p === 1;

export class PenDriver {
  /** 这支笔报压感（整个会话记一次）。 */
  private learned = false;
  /** 这一下（落笔到这一下结束）的压力状态；没有这一下 = null。 */
  private st: PressState | null = null;
  /** 抬起来了、这一下还没结束（中心化抽象层在抬笔宽限里等着）。 */
  private lifted = false;

  /** 落笔。抬起来了、这一下还没结束（宽限里又落下）= 接着这一下判，不重来。 */
  down(s: DeviceSample): PenFeatures {
    if (this.st && this.lifted) { this.lifted = false; return this.step(s); }
    const reportsPressure = this.learned || !blankPressure(s.pressure);
    const step = pressDown({ t: s.t, p: s.pressure, x: s.x, y: s.y });
    this.st = step.state;
    this.lifted = false;
    return { hardAt: step.hit ? { x: step.hit.x, y: step.hit.y } : null, reportsPressure };
  }
  /** 动了一下。按着 = 判；没按着（悬停、抬起来在宽限里）= 不判。 */
  move(s: DeviceSample): PenFeatures {
    if (!this.st || this.lifted) return { hardAt: null, reportsPressure: this.learned };
    return this.step(s);
  }
  /** 抬笔。 */
  up(): void { if (this.st && pressureKnown(this.st)) this.learned = true; this.lifted = true; }
  /** 这一下结束了（中心化抽象层说的：真的抬起、宽限到点、取消）：丢掉压力状态。 */
  end(): void { this.st = null; this.lifted = false; }

  private step(s: DeviceSample): PenFeatures {
    const step = pressMove(this.st!, { t: s.t, p: s.pressure, x: s.x, y: s.y });
    this.st = step.state;
    if (pressureKnown(step.state)) this.learned = true;
    return { hardAt: step.hit ? { x: step.hit.x, y: step.hit.y } : null, reportsPressure: this.learned };
  }
}
