// lib/undo-tables/token.ts —— 记号（第 2 集刀 3 第二段乙）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 提案 ai-docs/20261117-episode2-segment-b-proposal.md 第八节；施工单第二十五节第 1 条、第二十七节。
// 记号是字符串，只能比相等，不解释。保证的方向：同记号 ⇒ 同内容（反过来不保证）。
// 铸出来的写成 m<n>，n 是整个进程一个计数（两份文件的记号也不会撞）。文件的戳（z:<crc>:<长度>…）由 lib/file-format 算好递进来。
// 本文件不 import 任何东西。

export type Token = string;

let seq = 0;
/** 铸一个新的记号：整个进程里不会再出现第二次。 */
export function mintToken(): Token { return `m${++seq}`; }

/** 锁着时碰了工件（家族修改锁标准；施工单第二十一节第 2 条）。抛的那一下什么都没动。 */
export class LockedError extends Error {
  /** 被拒的是什么（英文短语，给开发看）。 */
  readonly what: string;
  constructor(what: string) {
    super(`locked: ${what} is refused while the file is locked (unlock first; workbench-only steps still work)`);
    this.name = "LockedError";
    this.what = what;
  }
}
