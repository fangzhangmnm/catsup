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

/** 只要工件的这两个面（不 import workpiece.ts，免得绕圈）。 */
export interface Followable {
  onChanges(cb: (c: Changes) => void): () => void;
  openChanges(): Changes | null;
}

export function follow<S>(wp: Followable, l: Listener<S>, same: (a: S, b: S) => boolean): { read(): S; check(): void; stop(): void } {
  const off = wp.onChanges((c) => l.mark(c));
  const read = (): S => {
    const o = wp.openChanges();
    if (o) l.mark(o);
    l.sync();
    return l.state();
  };
  return {
    read,
    check(): void {
      const a = read(), b = l.rebuilt();
      if (!same(a, b)) throw new Error("follow: what the listener kept differs from rebuilding it from scratch");
    },
    stop: off,
  };
}
