import type { Device } from "../input-abstraction/index.ts";
import type { KeyHint, ToolKeys, Under } from "./tool.ts";
export interface KeyHintInput {
    readonly device: Device;
    /** 没在手势里时：光标下是什么、手上那把工具的表。 */
    readonly under: Under;
    readonly toolKeys: ToolKeys | undefined;
    /** 在手势里时这一下的样子；没在手势里 = null。 */
    readonly gesture: null | {
        readonly phase: "drag" | "wait";
        readonly keyed: boolean;
        readonly own: readonly KeyHint[];
        /** 这一下工具读过锁 / 问过吸不吸 / 收不收打数 / 有没有自己的右键。 */
        readonly usesLock: boolean;
        readonly usesSnap: boolean;
        readonly typed: boolean;
        /** 打数认份数（ToolGesture.typedRepeats）。 */
        readonly repeats?: boolean;
        readonly secondary: boolean;
    };
}
export declare function composeKeys(s: KeyHintInput): readonly KeyHint[];
