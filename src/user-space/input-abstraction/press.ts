// src/user-space/input-abstraction/press.ts —— 输入抽象层的核心：一个工具指针（鼠标左键 / 笔 / 画画开关下的手指）进来的按下、移动、抬起，翻成工具读得懂的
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
//   · 要先找位置的工具（调用方每次按下时递 penPress = "hard"；哪把工具算这一类只在立场表 controller/stance.ts PEN_PRESS）：轻按 = 找位置（发「悬停」），
//     重按那一刻才算按下，按下的点 = 压力开始猛升之前那一刻（判法 controller/hard-press.ts，原样）。别的工具（"contact"）：笔尖碰到就算按下，和鼠标一样。
//   · 不报压感的笔（压力恒报 0 / 0.5 / 1，判法 hard-press.ts pressureKnown）：分不出轻重，在要重按的工具里也退回「碰到就算按下」——原来这种笔在新程序里点了没反应。
//     这一次落笔看不出报不报（落笔那个数正好是 0.5）就先按不报处理；这一下里压力变过 = 记住「这支笔报压感」，下一次落笔起照重按。
//   · 抬笔宽限（feel.ts LIFT_GRACE_MS，设计稿第三节，user 同意要有、嫌 0.2 秒长）：只在要重按的工具里、报压感的笔：抬起先等这么久，期间笔又落下 = 当没断过。
//     等的时候要调用方定个闹钟叫 wake（wakeAt 说什么时候）。
//   · 按住之后再来的重按（要重按的工具里、已经按下了、压力退下去又猛地变重；判法 hard-press.ts ④）= 发「重按」，位置 = 这一次压力开始猛升之前那一刻。
//     这里只报，算不算落定归底座（是最后一步才落定，2026-12-02 user「数位笔模式时，抬起commit，重按也可以是commit，如果是最后一步的话」）。
// 纯状态机：不认识 DOM、工具、底座；样本形状由调用方定（只要有下面 RawSample 那几栏），原样带出去，只改 x / y 和加 clicks / motion。
import { LIFT_GRACE_MS, tapRulePx } from "../../controller/feel.ts";
import { pressDown, pressMove, pressureKnown, type PressState } from "../../controller/hard-press.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

/** 设备（指针的种类；手指 = 触屏）。 */
export type Device = "mouse" | "pen" | "touch";
/** 这一下是点还是拖；悬停、移出、键盘起手 = null。 */
export type Motion = "tap" | "drag" | null;
/** 输入抽象层要的那几栏：画布本地 CSS px、事件时间 ms、设备、压力 0..1、视口高（换算点按容差）。 */
export interface RawSample { readonly x: number; readonly y: number; readonly t: number; readonly device: Device; readonly pressure: number; readonly vp: { readonly h: number } }
export type RawKind = "down" | "move" | "up" | "cancel" | "leave" | "secondary";
export type InputKind = "hover" | "press" | "repress" | "tap" | "dragStart" | "drag" | "release" | "cancel" | "leave" | "secondary";
/** hardPress（2026-12-11，user：「在笔输入范式，选择gizmos交互范式下……我们可以用对空白可选东西的重按来当多选」）：笔尖碰到就算的工具里（penPress = "contact"），
 *  这一下在分出点还是拖之前判到过重按（判法 hard-press.ts，原样）。只报，意思归用的人（现在只有默认选择行为认它）；要重按才算按下的工具里不带（每一下都是重按）。 */
/** hard = 这一下是笔判到的重按（要重按的工具里的「按下」和「重按」；不报压感的笔、碰到就算的按下没有这一格）。界面拿它在笔尖闪一圈。 */
export type Classified<S extends RawSample> = S & { readonly kind: InputKind; readonly clicks: number; readonly motion: Motion; readonly hard?: true; readonly hardPress?: boolean };
/** 这一下按下时调用方说的：笔在这把工具里是不是要重按才算按下。 */
export interface PressEnv { readonly penPress: "contact" | "hard" }

interface Contact<S extends RawSample> {
  readonly hard: boolean;
  /** 笔的压力（每一下笔都记：判重按、学「这支笔报不报压感」）。 */
  pen: PressState | null;
  /** 按下的那一点（null = 要重按的工具里还在轻按着找位置）。 */
  down: S | null;
  clicks: number;
  dragging: boolean;
  /** 笔尖碰到就算的工具里，分出点还是拖之前判到过重按。 */
  hardPress: boolean;
}

/** hard、hardPress 两格见 Classified。 */
type Emit<S extends RawSample> = (k: InputKind, at: S, clicks: number, motion: Motion, hardPress?: boolean, hard?: true) => void;
const sampleOf = <S extends RawSample>(k: InputKind, at: S, clicks: number, motion: Motion, hardPress?: boolean, hard?: true): Classified<S> =>
  ({ ...at, kind: k, clicks, motion, ...(hard ? { hard } : {}), ...(hardPress ? { hardPress } : {}) });
/** 不报压感的笔、鼠标报的那几个数。 */
const blankPressure = (p: number): boolean => !Number.isFinite(p) || p === 0 || p === 0.5 || p === 1;

export class PressClassifier<S extends RawSample> {
  private c: Contact<S> | null = null;
  private lastTap: { t: number; x: number; y: number; device: Device; clicks: number } | null = null;
  /** 这支笔报压感（整个会话记一次）。 */
  private penPressure = false;
  /** 抬笔宽限里压着的那一下抬起。 */
  private grace: { at: S; until: number } | null = null;

  /** 抬笔宽限到什么时候（事件时间 ms）；没在等 = null。调用方到时叫 wake。 */
  get wakeAt(): number | null { return this.grace?.until ?? null; }
  /** 有一下按住着（含要重按的工具里轻按着找位置）。 */
  get contact(): boolean { return this.c !== null; }

  feed(kind: RawKind, s: S, env: PressEnv): Classified<S>[] {
    const out: Classified<S>[] = [];
    const emit: Emit<S> = (k, at, clicks, motion, hardPress, hard) => { out.push(sampleOf(k, at, clicks, motion, hardPress, hard)); };
    if (kind === "down" && this.grace && s.device === "pen") { this.grace = null; this.moved(s, emit); return out; }   // 宽限里笔又落下 = 当没断过
    this.flush(emit);
    switch (kind) {
      case "down": {
        const hard = s.device === "pen" && env.penPress === "hard" && (this.penPressure || !blankPressure(s.pressure));
        const c: Contact<S> = { hard, pen: null, down: null, clicks: 1, dragging: false, hardPress: false };
        this.c = c;
        if (s.device === "pen") {
          const st = pressDown({ t: s.t, p: s.pressure, x: s.x, y: s.y });
          c.pen = st.state;
          if (!hard && st.hit && (this.penPressure || !blankPressure(s.pressure))) c.hardPress = true;   // 落笔那一下就够重（hard-press ①）
          if (hard) { if (st.hit) this.press({ ...s, x: st.hit.x, y: st.hit.y }, emit); else emit("hover", s, 1, null); return out; }
        }
        this.press(s, emit);
        return out;
      }
      case "move": this.moved(s, emit); return out;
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
  private moved(s: S, emit: Emit<S>): void {
    const c = this.c;
    if (!c) { emit("hover", s, 1, null); return; }
    if (c.pen) {
      const st = pressMove(c.pen, { t: s.t, p: s.pressure, x: s.x, y: s.y });
      c.pen = st.state;
      if (pressureKnown(st.state)) this.penPressure = true;
      if (!c.hard && st.hit && !c.dragging && this.penPressure) c.hardPress = true;   // 碰到就算的工具里：还没分出点还是拖时重按了一下 = 这一下带「重按」
      if (c.hard && !c.down) { if (st.hit) this.press({ ...s, x: st.hit.x, y: st.hit.y }, emit); else { emit("hover", s, 1, null); return; } }
      else if (c.hard && st.hit) {   // 按住当中又重按了一下：先把挪到猛升之前那一刻的位置交掉，再报「重按」
        const at = { ...s, x: st.hit.x, y: st.hit.y };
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
    if (c.pen && pressureKnown(c.pen)) this.penPressure = true;
    if (c.dragging) { this.lastTap = null; emit("release", s, c.clicks, "drag", c.hardPress); return; }
    this.lastTap = { t: s.t, x: c.down.x, y: c.down.y, device: c.down.device, clicks: c.clicks };
    emit("tap", c.down, c.clicks, "tap", c.hardPress);
  }
}
