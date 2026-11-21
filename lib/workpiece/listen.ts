// lib/workpiece/listen.ts —— 听（第二刀施工单 2.3）：算出来的东西用同一个办法跟着工件走。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第二刀）
// 四条：① 收到清单只记账（标旧），不干活；② 有人来读之前先补齐，一步开着时补之前先拉一次 openChanges；③ 自己带一个从头算的笨办法；④ 不写回工件。
import type { Changes } from "./types.ts";

export interface Listener<S> {
  /** 第 1 条：只记账。 */
  mark(changes: Changes): void;
  /** 第 2 条里「补」的那一下；调它的时候清单已经都 mark 过了。 */
  sync(): void;
  /** 现在跟出来的样子。 */
  state(): S;
  /** 从头算的样子。 */
  rebuilt(): S;
  /** 把自己留着的换成照工件现在的样子从头算的（弥补刀第一段第 6 条：跟丢了用它接回来）。 */
  reset(): void;
}
// 弥补刀第一段第 5、6 条配套的两句（edited 2026-11-21 by Claude Opus 5.5）：
// · 同一份清单标两次不算错（跟着走的会把上一次开着时标过的那一份再标一遍）。
// · 清单里说加进来的东西，补的时候可能已经不在了（后来又删了、退回了）：以工件现在的样子为准。

/** 只要工件的这几个面（不 import workpiece.ts，免得绕圈）。第五刀第二段：不再挂回调，来读的时候自己拉。 */
export interface Followable {
  readonly changeSeq: number;
  changesSince(since: number): readonly Changes[] | null;
  readonly openSeq: number;
  openChanges(): Changes | null;
}

/** 跟着走：记下看到第几号；读的时候把那之后的清单一份份 mark，开着的那一段号变了（或者中间有落定、撤销这些）拉一次 openChanges，再 sync。
 *  弥补刀第一段（edited 2026-11-21 by Claude Opus 5.5）：
 *  第 5 条：上一次读时标过一份开着的清单，就留着它；下一次读，openSeq 或者 changeSeq 变了，先把它再 mark 一遍（退回不进留着的清单，它碰过的只能靠这一份补），再标新的。
 *  第 6 条：拉到 null（留着的不够）：叫一次 l.reset()，看到的号记成现在的，这一次交 l.state()；之后照常跟（一步开着时把这一刻的开着的清单当成「上一次标过的」留着）。 */
export function follow<S>(wp: Followable, l: Listener<S>, same: (a: S, b: S) => boolean): { read(): S; check(): void; stop(): void } {
  let seen = wp.changeSeq, seenOpen = 0, lastOpen: Changes | null = null, stopped = false;
  const read = (): S => {
    if (stopped) throw new Error("follow: stopped");
    const cs = wp.changesSince(seen);
    if (cs === null) {
      l.reset();
      seen = wp.changeSeq; seenOpen = wp.openSeq; lastOpen = seenOpen ? wp.openChanges() : null;
      return l.state();
    }
    const os = wp.openSeq;
    if (cs.length || os !== seenOpen) {
      if (lastOpen) l.mark(lastOpen);
      for (const c of cs) l.mark(c);
      lastOpen = os !== 0 ? wp.openChanges() : null;
      if (lastOpen) l.mark(lastOpen);
    }
    seen = wp.changeSeq; seenOpen = os;
    l.sync();
    return l.state();
  };
  return {
    read,
    check(): void {
      const a = read(), b = l.rebuilt();
      if (!same(a, b)) throw new Error("follow: what the listener kept differs from rebuilding it from scratch");
    },
    stop(): void { stopped = true; },
  };
}
