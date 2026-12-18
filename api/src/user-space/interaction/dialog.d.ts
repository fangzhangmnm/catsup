import { type ApiGesture } from "../../systems/api/index.ts";
import type { CommandComment } from "../../document-model/undo/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import type { ComputedField, LastStepEdit, YesNoQuestion } from "../tools/tool.ts";
/** 弹窗用到的文档的口（都是文档现成的手势的口）。 */
export interface DialogDoc {
    readonly gestureOpen: boolean;
    /** 开一步，交回票：之后往里加命令、落定、取消都经它。 */
    beginGesture(label: string): ApiGesture;
    /** 上一条命令说的话。 */
    lastComments(): readonly CommandComment[];
}
/** 弹窗这一刻的样子（交互内核照它拼 display.dialog）。 */
export interface DialogNow {
    /** 每开一扇换一个数。 */
    readonly n: number;
    readonly title: string;
    readonly fields: LastStepEdit["fields"];
    readonly values: Readonly<Record<string, OptionValue>>;
    /** 照现在这组值做不成时的一句为什么；做得成 = null。 */
    readonly note: string | null;
    /** 要人点头才往下做的一句和那颗钮上的字（ask 开的；或者这组值太大）；没有 = null。有它时确定照收。 */
    readonly question: {
        readonly text: string;
        readonly yes: string;
    } | null;
    /** 照现在这组值算出来、只给人看的几格；声明没写 = 空。 */
    readonly computed: readonly ComputedField[];
}
export interface DialogModule {
    /** 现在的样子；没开 = null。 */
    now(): DialogNow | null;
    /** 开一扇。交回 null = 开了；开不了 = 一句为什么（已经有手势开着、已经有一扇开着；这时 edit.release 不叫，归叫的人）。afterDone = 确定并且真的落定了一步之后叫一次。
     *  edit.release（LastStepEdit）：取消、确定了没落定、落定了但没给 afterDone = 这里叫；落定了又给了 afterDone = 这一份归 afterDone 接着拿（交给马后炮）。 */
    open(edit: LastStepEdit, afterDone?: () => void): string | null;
    /** 做之前问一句：按「继续」= 关窗、叫 run；取消 = 什么都没发生。已经有一扇开着 = 交回一句为什么。 */
    ask(q: YesNoQuestion, run: () => void): string | null;
    /** 人改了一格：回到记号、换参数重跑、发布一帧。没开、值没变 = 什么都不做。 */
    change(key: string, value: OptionValue): void;
    /** 确定。交回 { closed, said }：closed = 弹窗关了没有；said = 要在提示行说的一句（"" = 不说）。 */
    confirm(): {
        readonly closed: boolean;
        readonly said: string;
    };
    /** 取消：像没做过。交回要在提示行说的一句。 */
    cancel(): string;
}
export declare function openDialogModule(doc: DialogDoc): DialogModule;
