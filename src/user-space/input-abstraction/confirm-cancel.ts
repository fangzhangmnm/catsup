// src/user-space/input-abstraction/confirm-cancel.ts —— 「确定」「取消」两个音位从哪几个键归出来（golden《输入模块的定义》第六节第 7、8 行，第七节）。
// created 2026-12-11 by Claude Opus 5.5（输入模块施工单 ai-docs/20261211-input-module-workorder.md 第 15 刀；user 12-11：「确定和取消变成音位，各交一次。回车交成「确定」，Esc 交成「取消」，不再当普通的键交」）。
// 中心化抽象层照这张表把一下键换成音位，交给 InputReceiver.confirm / cancel；这两个键不再经 key() 交（按下、抬起都不交）。按住不放的连发不算又一下。
// 修饰键不改音位（Shift+回车也是确定）。焦点在能打字的控件上的回车、Esc 归控件自己，不到这里（设备层的键盘路由先分走了）。
// 以后别的设备上的确定、取消（单指轻点、VR 的键）也归到这两个音位，交互内核不用改。

/** 两个音位。 */
export type ConfirmCancel = "confirm" | "cancel";
/** 交出去的一下「确定」或「取消」。beside = 键盘这一刻归旁边一个不模态的窗（参考窗、画布小窗），只是知会（同 KeyEvent.beside）。 */
export interface ConfirmCancelInput { readonly beside?: boolean }
/** 键（KeyboardEvent.key）→ 音位。键表、帮助页上给人看的键名（⎋、↵）在键表 src/controller/keymap.ts 的 PHONEME_CHORDS，和这张表对着。 */
export const PHONEME_OF_KEY: Readonly<Record<string, ConfirmCancel>> = { Enter: "confirm", Escape: "cancel" };
/** 这个键是不是确定、取消：是 = 音位，不是 = null。 */
export function confirmCancelOf(key: string): ConfirmCancel | null {
  return Object.prototype.hasOwnProperty.call(PHONEME_OF_KEY, key) ? PHONEME_OF_KEY[key] : null;
}
