// src/app/edit-lock.ts —— 修改锁（无地的一半）：开着的这一份文档此刻让不让改。「这一份锁着吗」只有这一处回答。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 134 件；user 2026-12-02 晚：「修改锁拆两半，无地要做的正确」）。
// 家族标准 = 家族根 ai-docs/20261108-edit-lock-standard.md；硬盘上的单个文件照写歌仓 src/app/edit-lock.ts 的做法。
// 规矩：
//   · 家是硬盘上的一个文件（拿得到句柄）= 打开默认锁着。锁跟着「这一次打开的这个文件」（按句柄认）：人点了「接着改」才解，
//     管到关掉这一份、换开别的为止；不往任何地方记（单个文件没有可靠的身份，只有文件名）。
//   · 还没有家的（新建的、拿不到句柄时打开的）= 这把锁不管。新文档存成的文件生来解着（keepUnlocked）。
//   · 每次问都现算：记着的只有「解着的那个句柄」，锁着没有是拿它和现在的家比出来的。
//   · 解锁只许由人的手势发起：unlock() 只许文档的生命周期在 doc.unlock 这个动作里叫（守卫 test/edit-lock.test.ts）。
//   · 图库里的作品（上岸表第 138 件「修改锁：库的一半」，2026-12-09 Claude Opus 5.5）：锁着没有由同步库回答（lockByDefault 开着 ∧ 这台设备上没有活着的解锁）。
//     一天过期、跟设备走、记在同步库自己的那一份里；这里只问（library.unlocked），不记。解、锁、存一版再解的口在同步库那一侧（LibraryLocks），
//     只由文档的生命周期在人点的那一下叫。还没安家的（等着安家的新文档）= 不管。
// **锁只管文件，不管内存**（user 2026-12-02：「关键是以后如果blender那样脚本动画，就很麻烦。防误触可以锁模式提供revert」；
//   修改锁的定义：锁着的文件「可以打开，拆开来给别人演示，以及拷东西走」）：锁着时内存里的这一份照常能改，改了不会存。
//   元婴写入的门、工具的底座、交互内核都不为这把锁拦东西；没有「锁着时哪些地方能动」的表。问这一处的只有两道：
//   · 界面：交互内核把 state() 算进 display.document（牌子、「接着改」、保存钮上的话）；
//   · 存：src/app/home.ts 的 save（锁着一个字节都不写）。
//   防误触 = 回到文件的样子（revert：重读硬盘上的文件 / 图库里存着的那一份；上岸表第 154 件，2026-12-09 做了，在文档的生命周期里）。
// 纯模块：不碰 DOM、不碰持久化；node 里能跑。
import type { Home } from "./home.ts";

/** none = 这把锁不管（还没有家）；locked = 锁着；unlocked = 这一次打开解着。 */
export type LockState = "none" | "locked" | "unlocked";

export interface EditLock {
  state(): LockState;
  /** 「接着改」：解开现在开着的这个硬盘上的文件。只许在人的手势里叫。开着的不是硬盘上的文件、已经解着 = false。图库里的作品不经这里（同步库的口）。 */
  unlock(): boolean;
  /** 这个句柄算解着：新文档刚存成的文件（人自己那一下保存建出来的）。不是解锁的口：只许家的安家那一处叫，而且要在把家换成它之前、同一个同步段里叫。 */
  keepUnlocked(handle: object): void;
  /** 「锁上（先不改了）」。叫之前叫的人已经把改动存回去了。 */
  lock(): void;
  /** 换了一份文档：上一份的解锁到此为止。 */
  reset(): void;
}

/** 图库里的作品的锁：同步库回答（上岸表第 138 件）。 */
export interface LibraryLockState {
  /** 这个图库的作品默认锁着没有（同步库的 lockByDefault）。没开 = 图库里的作品不归锁管。 */
  byDefault(): boolean;
  /** 这一份此刻有没有活着的解锁（这台设备上、没过期）。 */
  unlocked(identifier: string): boolean;
}

export function createEditLock(d: { /** 开着的这一份的家。 */ home(): Home; /** 图库里的作品的锁。不给 = 图库里的不归锁管。 */ readonly library?: LibraryLockState }): EditLock {
  /** 这一次打开解着的那个句柄。 */
  let unlocked: object | null = null;
  const state = (): LockState => {
    const h = d.home();
    if (h.kind === "library") return !d.library?.byDefault() ? "none" : d.library.unlocked(h.identifier) ? "unlocked" : "locked";
    return h.kind !== "file" ? "none" : unlocked === h.handle ? "unlocked" : "locked";
  };
  return {
    state,
    unlock() { const h = d.home(); if (h.kind !== "file" || unlocked === h.handle) return false; unlocked = h.handle; return true; },
    keepUnlocked(handle) { unlocked = handle; },
    lock() { unlocked = null; },
    reset() { unlocked = null; },
  };
}
