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
}

/** 只要工件的这几个面（不 import workpiece.ts，免得绕圈）。第五刀第二段：不再挂回调，来读的时候自己拉。 */
export interface Followable {
  readonly changeSeq: number;
  changesSince(since: number): readonly Changes[] | null;
  readonly openSeq: number;
  openChanges(): Changes | null;
}

/** 跟着走：记下看到第几号；读的时候把那之后的清单一份份 mark，开着的那一段号变了（或者中间有落定、撤销这些）拉一次 openChanges，再 sync。
 *  拉到 null（留着的不够）：这个跟着的从此每次读都交 rebuilt()——Listener 的四个方法里没有「换成从头算的那一份」的口，接不回去了；结果一定对，代价是每次从头算（第五刀施工记录里报了，等统筹定要不要加口）。 */
export function follow<S>(wp: Followable, l: Listener<S>, same: (a: S, b: S) => boolean): { read(): S; check(): void; stop(): void } {
  let seen = wp.changeSeq, seenOpen = 0, seenOpenAt = seen, lost = false, stopped = false;
  const read = (): S => {
    if (stopped) throw new Error("follow: stopped");
    if (lost) return l.rebuilt();
    const cs = wp.changesSince(seen);
    if (cs === null) { lost = true; return l.rebuilt(); }
    for (const c of cs) l.mark(c);
    seen = wp.changeSeq;
    const os = wp.openSeq;
    if (os !== 0 && (os !== seenOpen || seenOpenAt !== seen)) { const o = wp.openChanges(); if (o) l.mark(o); }
    seenOpen = os; seenOpenAt = seen;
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
