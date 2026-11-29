import type { UiPart } from "./ui-sync.ts";
import type { ToolCursor } from "../interface/tools/base.ts";
import type { Workbench } from "../interface/workbench/index.ts";
import { type SelectionShape } from "../controller/tool-config.ts";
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
    /** 选区现在是哪一种样子（有面 / 有边 / 只有点 / 空；配置表的 forSelection 照它挑）。user 11-28「让工具条跟着这一下要做的事换」。 */
    readonly selection: () => SelectionShape;
    /** 文档的账（选中记在文档的列里）：账上有东西 = 重算选区的样子，样子变了才重画。 */
    readonly docCursor: {
        take(): unknown;
        close(): void;
    };
}
export declare function toolStripPart(d: ToolStripDeps): UiPart;
