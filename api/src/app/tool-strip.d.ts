import type { UiPart } from "./ui-sync.ts";
import type { ToolCursor } from "../tools/base.ts";
import type { Workbench } from "../workbench/index.ts";
export interface ToolStripDeps {
    /** 画这一条的地方（index.html 的 #toolStrip）。 */
    readonly root: HTMLElement;
    /** 装它的右下小窗（#vcb）：小窗里还有落定后的小窗那一段（afterthought-panel.ts）；几段全藏着 = 小窗也藏。 */
    readonly panel: HTMLElement;
    readonly workbench: Workbench;
    /** 这一页的编辑器场景（工作台的键按它分开记）。 */
    readonly scene: string;
    /** 底座：只看手上是哪把工具、开它的账。 */
    readonly base: {
        readonly state: {
            readonly tool: string;
        };
        cursor(): ToolCursor;
    };
}
export declare function toolStripPart(d: ToolStripDeps): UiPart;
