// src/user-space/input-abstraction/central/press.ts —— 中心化抽象层的核心：一个工具指针（鼠标左键 / 笔 / 画画开关下的手指）进来的按下、移动、抬起，翻成工具读得懂的
//   悬停 / 按下 / 点 / 开始拖 / 拖 / 松手（外加原样转手的右键、移出、取消；笔按住当中又重按了一下 = 重按）。
// created 2026-11-30 by Claude Opus 5.5（UX 表第 2 件；user 11-30「我们的输入抽象层必须非常好的区分点击和拖动，特别是笔的误滑」「对了，不支持压感的笔我们也需要兜住」）。
//
// 点和拖（手势基座图第三节「定」：点击和拖动要分得非常清楚，归输入抽象层）：
//   · 按下先悬着：不告诉工具「开始了」，只发一个「按下」（底座拿它做键盘起手的落定，别的不看）。
//   · 走出点按容差（手感表 TAP_RULES[设备].slop，按视口高折成 CSS px）= 拖：先发「开始拖」，位置是按下那一点；再发「拖」，位置是现在。之后每次移动发「拖」，抬起发「松手」。
//   · 没走出容差就抬起 = 点：发一个「点」，位置是按下那一点（笔落下时手滑出去的那几 px 不算）。
//   · 连着点了几下也在这里数（原来在 src/app/boot.ts countClicks）：同一种设备、上一下是点、上一下抬起到这一下按下 ≤ windowMs、离得 ≤ reach。
//   所以工具不再自己量容差：PointerSample.motion 说这一下是点还是拖（"tap" / "drag"；悬停、键盘起手 = null）。
// 笔（笔的设计稿 ai-docs/20261113-freeform-pen-grammar.md 第二、三节）：
//   · 重按判在哪、这支笔报不报压感，是硬件驱动层的事（hardware-driver/pen.ts，2026-12-11 从这里拆出去）；这里只读它交的两样特征（PenFeatures）。
//   · 音系（交互内核这一刻答，central/phonology.ts）说笔的轻按是悬停（刀、环切、面……；哪把工具算这一类眼下只在立场表 controller/stance.ts PEN_PRESS）：
//     轻按 = 发「悬停」，判到重按那一刻才算按下，按下的点 = 特征里的 hardAt。默认（轻重并成一个）：笔尖碰到就算按下，和鼠标一样。
//   · 不报压感的笔：分不出轻重，音系说轻按是悬停也退回「碰到就算按下」——原来这种笔在新程序里点了没反应。
//   · 抬笔宽限（feel.ts LIFT_GRACE_MS，设计稿第三节，user 同意要有、嫌 0.2 秒长）：只在轻按是悬停的那一下、报压感的笔：抬起先等这么久，期间笔又落下 = 当没断过。
//     等的时候要调用方定个闹钟叫 wake（wakeAt 说什么时候）。等不等由音系定，所以留在这一层（施工单第三节）。
//   · 按住之后再来的重按（轻按是悬停的那一下、已经按下了、特征里又报了 hardAt）= 发「重按」，位置 = hardAt。
//     这里只报，算不算落定归底座（是最后一步才落定，2026-12-02 user「数位笔模式时，抬起commit，重按也可以是commit，如果是最后一步的话」）。
// 纯状态机：不认识 DOM、工具、底座；样本形状由调用方定（只要有下面 RawSample 那几栏），原样带出去，只改 x / y 和加 clicks / motion。
import { LIFT_GRACE_MS, tapRulePx } from "../../../controller/feel.ts";
import { hypot } from "../../../utilities/exact-math/index.ts";
import type { Device, PenFeatures, RawKind, RawSample } from "../hardware-driver/device-model.ts";
import type { Phonology } from "./phonology.ts";

/** 这一下是点还是拖；悬停、移出、键盘起手 = null。 */
export type Motion = "tap" | "drag" | null;
export type InputKind = "hover" | "press" | "repress" | "tap" | "dragStart" | "drag" | "release" | "cancel" | "leave" | "secondary";
/** hardPress（2026-12-11，user：「在笔输入范式，选择gizmos交互范式下……我们可以用对空白可选东西的重按来当多选」）：笔的轻按算点选的音系里（penLight = "press"），
 *  这一下在分出点还是拖之前判到过重按（特征 hardAt）。只报，意思归用的人（现在只有默认选择行为认它）；轻按是悬停的音系里不带（每一下都是重按）。 */
/** hard = 这一下是笔判到的重按（轻按是悬停的音系里的「按下」和「重按」；不报压感的笔、碰到就算的按下没有这一格）。界面拿它在笔尖闪一圈。 */
export type Classified<S extends RawSample> = S & { readonly kind: InputKind; readonly clicks: number; readonly motion: Motion; readonly hard?: true; readonly hardPress?: boolean };

interface Contact<S extends RawSample> {
  readonly device: Device;
  /** 这一下照「轻按 = 悬停、重按才算点选」走（音系说笔轻按是悬停、这支笔报压感）。 */
  readonly hard: boolean;
  /** 按下的那一点（null = 要重按的工具里还在轻按着找位置）。 */
  down: S | null;
  clicks: number;
  dragging: boolean;
  /** 笔的轻按算点选的音系里，分出点还是拖之前判到过重按。 */
  hardPress: boolean;
}

/** hard、hardPress 两格见 Classified。 */
type Emit<S extends RawSample> = (k: InputKind, at: S, clicks: number, motion: Motion, hardPress?: boolean, hard?: true) => void;
const sampleOf = <S extends RawSample>(k: InputKind, at: S, clicks: number, motion: Motion, hardPress?: boolean, hard?: true): Classified<S> =>
  ({ ...at, kind: k, clicks, motion, ...(hard ? { hard } : {}), ...(hardPress ? { hardPress } : {}) });

export class PressClassifier<S extends RawSample> {
  private c: Contact<S> | null = null;
  private lastTap: { t: number; x: number; y: number; device: Device; clicks: number } | null = null;
  /** 抬笔宽限里压着的那一下抬起。 */
  private grace: { at: S; until: number } | null = null;

  /** 抬笔宽限到什么时候（事件时间 ms）；没在等 = null。调用方到时叫 wake。 */
  get wakeAt(): number | null { return this.grace?.until ?? null; }
  /** 有一下按住着（含要重按的工具里轻按着找位置）。 */
  get contact(): boolean { return this.c !== null; }
  /** 按住着的这一下是哪种设备（含抬笔宽限里等着的）；没有 = null。接线那一处拿它定笔的硬件模型的这一下什么时候结束。 */
  get contactDevice(): Device | null { return this.c?.device ?? null; }

  /** pen = 笔的硬件模型判的区别特征（device 是笔时必须递；别的设备 = null）。 */
  feed(kind: RawKind, s: S, phonology: Pick<Phonology, "penLight">, pen: PenFeatures | null): Classified<S>[] {
    const out: Classified<S>[] = [];
    const emit: Emit<S> = (k, at, clicks, motion, hardPress, hard) => { out.push(sampleOf(k, at, clicks, motion, hardPress, hard)); };
    if (kind === "down" && this.grace && s.device === "pen") { this.grace = null; this.moved(s, pen, emit); return out; }   // 宽限里笔又落下 = 当没断过
    this.flush(emit);
    switch (kind) {
      case "down": {
        const hard = s.device === "pen" && phonology.penLight === "hover" && !!pen?.reportsPressure;
        this.c = { device: s.device, hard, down: null, clicks: 1, dragging: false, hardPress: !hard && !!pen?.hardAt && pen.reportsPressure };   // 落笔那一下就够重（hard-press ①）
        if (hard) { if (pen!.hardAt) this.press({ ...s, x: pen!.hardAt.x, y: pen!.hardAt.y }, emit); else emit("hover", s, 1, null); return out; }
        this.press(s, emit);
        return out;
      }
      case "move": this.moved(s, pen, emit); return out;
      case "up": {
        const c = this.c;
        if (!c) return out;
        if (c.hard) { this.grace = { at: s, until: s.t + LIFT_GRACE_MS }; return out; }
        this.finish(s, emit);
        return out;
      }
      case "cancel": this.c = null; this.grace = null; emit("cancel", s, 1, null); return out;
      case "leave": if (!this.c) emit("leave", s, 1, null); return out;   // 按着的时候移出画布不算（指针捕获着；原来的路由也是这样）
      case "secondary": emit("secondary", s, 1, null); return out;
    }
  }
  /** 抬笔宽限到点了：交出压着的那一下抬起。 */
  wake(now: number): Classified<S>[] {
    const out: Classified<S>[] = [];
    if (this.grace && now >= this.grace.until) this.flush((k, at, clicks, motion, hardPress, hard) => { out.push(sampleOf(k, at, clicks, motion, hardPress, hard)); });
    return out;
  }

  private flush(emit: Emit<S>): void {
    const g = this.grace;
    if (!g) return;
    this.grace = null;
    this.finish(g.at, emit);
  }
  private press(at: S, emit: Emit<S>): void {
    const c = this.c!, rule = tapRulePx(at.device, at.vp), lt = this.lastTap;
    c.clicks = lt && lt.device === at.device && at.t - lt.t <= rule.windowMs && hypot(at.x - lt.x, at.y - lt.y) <= rule.reach ? lt.clicks + 1 : 1;
    c.down = at;
    emit("press", at, c.clicks, null, c.hardPress, c.hard || undefined);
  }
  private moved(s: S, pen: PenFeatures | null, emit: Emit<S>): void {
    const c = this.c;
    if (!c) { emit("hover", s, 1, null); return; }
    if (!c.hard && pen?.hardAt && !c.dragging && pen.reportsPressure) c.hardPress = true;   // 轻按算点选的音系里：还没分出点还是拖时重按了一下 = 这一下带「重按」
    if (c.hard) {
      const hit = pen?.hardAt ?? null;
      if (!c.down) { if (hit) this.press({ ...s, x: hit.x, y: hit.y }, emit); else { emit("hover", s, 1, null); return; } }
      else if (hit) {   // 按住当中又重按了一下：先把挪到猛升之前那一刻的位置交掉，再报「重按」
        const at = { ...s, x: hit.x, y: hit.y };
        this.dragTo(c, at, emit);
        emit("repress", at, c.clicks, c.dragging ? "drag" : "tap", false, true);
        return;
      }
    }
    this.dragTo(c, s, emit);
  }
  private dragTo(c: Contact<S>, s: S, emit: Emit<S>): void {
    const d = c.down!;
    if (!c.dragging) {
      if (hypot(s.x - d.x, s.y - d.y) <= tapRulePx(s.device, s.vp).slop) return;   // 还在容差里：不发东西
      c.dragging = true;
      emit("dragStart", d, c.clicks, "drag", c.hardPress);
    }
    emit("drag", s, c.clicks, "drag", c.hardPress);
  }
  private finish(s: S, emit: Emit<S>): void {
    const c = this.c;
    this.c = null;
    if (!c || !c.down) return;   // 轻按着找位置就抬起了 = 什么都没按下
    if (c.dragging) { this.lastTap = null; emit("release", s, c.clicks, "drag", c.hardPress); return; }
    this.lastTap = { t: s.t, x: c.down.x, y: c.down.y, device: c.down.device, clicks: c.clicks };
    emit("tap", c.down, c.clicks, "tap", c.hardPress);
  }
}
