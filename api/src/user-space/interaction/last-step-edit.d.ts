import type { ApiCall } from "../../systems/api/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import type { LastStepEdit, YesNoQuestion } from "../tools/tool.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
/** 马后炮用到的文档的四个口（都是文档现成的）。 */
export interface LastStepEditDoc {
    readonly gestureOpen: boolean;
    topHistoryStep(): number | null;
    /** 把历史最上面那一步换成这一串命令重做：交回新的那一步；重跑什么都没变 = null；命令拒了 = 抛。 */
    adjustLastGesture(step: number, commands: readonly ApiCall[]): number | null;
    lastComments(): readonly unknown[];
    /** 接一步新的（马后炮还没有那一步时用：按距离合并第一次什么都没并上）。 */
    runGesture(commands: readonly ApiCall[], opts: {
        readonly label: string;
    }): unknown;
}
/** 马后炮这一刻的样子（交互内核照它拼 display.lastStepEdit）。 */
export interface LastStepEditNow {
    readonly title: string;
    readonly fields: LastStepEdit["fields"];
    readonly values: Readonly<Record<string, OptionValue>>;
    /** 「…」展开着没有。 */
    readonly open: boolean;
    /** 要界面打开第一格打字的记号：每要一次换一个更大的序号；0 = 这一份马后炮还没要过。 */
    readonly typing: number;
    /** 这一步做了什么的一句（来路的 LastStepEdit.note 照命令说的话写的）；没有 = null。 */
    readonly note: string | null;
}
export interface LastStepEditModule {
    /** 现在的样子；没有 = null。 */
    now(): LastStepEditNow | null;
    /** 刚落定了一步，来路交了这一份：换成它（折叠着）。step = null = 这一下什么都没变、没有那一步（按距离合并一个都没并上）：
     *  马后炮照样出，第一次改值 = 接一步新的；在那之前别人落定了一步 = 收起。 */
    offer(step: number | null, edit: LastStepEdit): void;
    /** 人做了别的事 / 点了关：收起。 */
    dismiss(): void;
    /** 文档变了：最上面不是记下的那一步了 = 收起。交回 true = 收了。 */
    check(): boolean;
    /** 展开 / 折叠「…」。没有马后炮 = 什么都不做。 */
    setOpen(open: boolean): void;
    /** F9：要界面打开条上第一格的输入框。没有马后炮 = false。 */
    typeInto(): boolean;
    /** 人改了一个值。交回要在提示行说的一句（"" = 清掉提示行；null = 不说）。 */
    change(key: string, value: OptionValue): string | null;
    /** 再做一次上一步（UX 表第 68 件，2026-12-02；Blender 的 Repeat Last，Shift+R）：历史最上面还是记下的那一步（来路交的、马后炮改过值的、上一次「再做一次」做出来的）
     *  = 问那一份的 repeat（现在的参数、现在在哪一层），交回的那串接一步新的。马后炮那一条收起（它的 changed 认的是原来那批图元），再按还是接着做。
     *  交回要在提示行说的一句。 */
    repeat(layer: Guid): string;
}
/** ask = 问人一句 yes / no，答应了叫 run（交互内核递；不给 = 要问的值当成没改成）。 */
export declare function openLastStepEdit(doc: LastStepEditDoc, ask?: (q: YesNoQuestion, run: () => string | null) => void): LastStepEditModule;
