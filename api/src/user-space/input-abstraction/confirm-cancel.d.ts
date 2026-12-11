/** 两个音位。 */
export type ConfirmCancel = "confirm" | "cancel";
/** 交出去的一下「确定」或「取消」。beside = 键盘这一刻归旁边一个不模态的窗（参考窗、画布小窗），只是知会（同 KeyEvent.beside）。 */
export interface ConfirmCancelInput {
    readonly beside?: boolean;
}
/** 键（KeyboardEvent.key）→ 音位。键表、帮助页上给人看的键名（⎋、↵）在键表 src/controller/keymap.ts 的 PHONEME_CHORDS，和这张表对着。 */
export declare const PHONEME_OF_KEY: Readonly<Record<string, ConfirmCancel>>;
/** 这个键是不是确定、取消：是 = 音位，不是 = null。 */
export declare function confirmCancelOf(key: string): ConfirmCancel | null;
