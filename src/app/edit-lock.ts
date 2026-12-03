// src/app/edit-lock.ts —— 修改锁（无地的一半）：开着的这一份文档此刻让不让改。「这一份锁着吗」只有这一处回答。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 134 件；user 2026-12-02 晚：「修改锁拆两半，无地要做的正确」）。
// 家族标准 = 家族根 ai-docs/20261108-edit-lock-standard.md；硬盘上的单个文件照写歌仓 src/app/edit-lock.ts 的做法。
// 规矩：
//   · 家是硬盘上的一个文件（拿得到句柄）= 打开默认锁着。锁跟着「这一次打开的这个文件」（按句柄认）：人点了「接着改」才解，
//     管到关掉这一份、换开别的为止；不往任何地方记（单个文件没有可靠的身份，只有文件名）。
//   · 还没有家的（新建的、拿不到句柄时打开的）= 这把锁不管。新文档存成的文件生来解着（keepUnlocked）。
//   · 每次问都现算：记着的只有「解着的那个句柄」，锁着没有是拿它和现在的家比出来的。
//   · 解锁只许由人的手势发起：unlock() 只许文档的生命周期在 doc.unlock 这个动作里叫（守卫 test/edit-lock.test.ts）。
//   · 一天过期、跟设备走、存在浏览器的存储里的那一种解锁是库里的作品的（上岸表第 138 件），不在这里。
// 各道都来问这一处（不各写各的判断）：
//   ① 界面：交互内核把 state() 算进 display.document（门、灰着的工具）；
//   ② 交互：工具的底座在改模型的手势起手之前问（文档的口的 refuseEdit）；
//   ③ 元婴写入的门、撤销重做的门：总接线随锁装上、拿掉（src/app/boot.ts 的 lockDocument），放行的地方 = src/app/edit-lock-table.ts；
//   ④ 存：src/app/home.ts 的 save（锁着一个字节都不写，不看表）。
// 纯模块：不碰 DOM、不碰持久化；node 里能跑。
import type { Home } from "./home.ts";

/** none = 这把锁不管（还没有家）；locked = 锁着；unlocked = 这一次打开解着。 */
export type LockState = "none" | "locked" | "unlocked";

/** 锁着时改模型被拒，给人的那一句（提示行上说的、元婴的门交回的原因都是它）。 */
export const EDIT_LOCKED_SAY = "锁着，只能看：点「接着改」之后才能改";

export interface EditLock {
  state(): LockState;
  /** 「接着改」：解开现在开着的这个硬盘上的文件。只许在人的手势里叫。开着的不是硬盘上的文件、已经解着 = false。 */
  unlock(): boolean;
  /** 这个句柄算解着：新文档刚存成的文件（人自己那一下保存建出来的）。不是解锁的口：只许家的安家那一处叫，而且要在把家换成它之前、同一个同步段里叫。 */
  keepUnlocked(handle: object): void;
  /** 「锁上（先不改了）」。叫之前叫的人已经把改动存回去了。 */
  lock(): void;
  /** 换了一份文档：上一份的解锁到此为止。 */
  reset(): void;
}

export function createEditLock(d: { /** 开着的这一份的家。 */ home(): Home }): EditLock {
  /** 这一次打开解着的那个句柄。 */
  let unlocked: object | null = null;
  const state = (): LockState => { const h = d.home(); return h.kind !== "file" ? "none" : unlocked === h.handle ? "unlocked" : "locked"; };
  return {
    state,
    unlock() { const h = d.home(); if (h.kind !== "file" || unlocked === h.handle) return false; unlocked = h.handle; return true; },
    keepUnlocked(handle) { unlocked = handle; },
    lock() { unlocked = null; },
    reset() { unlocked = null; },
  };
}
