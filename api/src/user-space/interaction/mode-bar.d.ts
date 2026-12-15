import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { type EditMode } from "../workbench/keys.ts";
import { type ModeDisplay } from "./ui-interface.ts";
/** 每个模式给人看的名字和图标。 */
/** tool = 进这个模式拿哪一把（user 12-13「每个模式进去是选默认（鼠标，画笔），而不是记上次工具」）。 */
/** editOverlay = 这个模式里画不画编辑叠加层（正在编辑的那一层的编辑线、点、软边淡线，和选区的标记）：编辑拓扑的模式画，改像素的不画
 *  （user 12-14：绘制时「本层的线也不应该显示」「点和软边淡线…对」「「编辑线画不画」只有一处：由模式决定」）。总接线照它交给渲染引擎（FrameInput.editOverlay）。 */
/** picksOwnElements = 这个模式里拾取（点选、预选、框选）拾不拾正在编辑的这一层自己的点、边、面：自由建模拾；绘制不拾，绘制里的选择只用来层级导航
 *  （选部件、双击进出；user 12-14「现在选择只是用来层级导航的，等以后做了face mask的时候再加图元的选择」）。组装的那一处照它递给工具的底座。 */
export declare const MODE_FACES: {
    readonly [m in EditMode]: {
        readonly label: string;
        readonly icon: string;
        readonly tip: string;
        readonly tool: string;
        readonly editOverlay: boolean;
        readonly picksOwnElements: boolean;
    };
};
/** 进模式时这一刻用不了默认那一把（工具的前提不满足，比如这一层没有画布）时拿的那一把（user 12-14：进绘制模式红叉的笔不好看，「还是默认还是选择工具」）。 */
export declare const TOOL_WHEN_DEFAULT_BLOCKED = "select";
/** 进模式 m 拿哪一把：默认那一把，它的前提这一刻不满足 = 选择。判断只经工具的底座问工具类型声明的前提（ToolBase.premise），不另写一份。
 *  只管进模式那一下；进了模式之后在层级里走到有画布的部件，手上的工具不跟着换（自动只许拦，不许替人管）。 */
export declare function toolOnEntering(m: EditMode, premise: (tool: string) => unknown): string;
export interface ModeBarDeps {
    readonly wb: Workbench;
    readonly scene: Guid;
    say(text: string): void;
    /** 拿起一把模式工具（和左栏点的同一个口）。 */
    pickTool(id: string): void;
    /** 一把工具这一刻的前提（工具的底座的 premise）：null = 用得了。 */
    premise(id: string): unknown;
}
export interface ModeBar {
    mode(): ModeDisplay;
    /** 点了一项。不是这一格的 = false。 */
    act(id: string): boolean;
}
export declare function openModeBar(d: ModeBarDeps): ModeBar;
