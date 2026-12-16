import { type PartPath } from "../../controller/field-parts.ts";
import type { ColorPanelDisplay, InteractionField } from "./ui-interface.ts";
export interface ColorPanel {
    readonly open: boolean;
    setOpen(on: boolean): void;
    /** 指着这个字段（path = 值里的哪一部分，空 = 整个值）、开窗。 */
    point(group: string, key: string, path?: PartPath): void;
    /** 这个字段里点着的换成了这一部分（null = 没有点着的）：指针本来就在它身上才跟过去，不开窗。 */
    follow(group: string, key: string, path: PartPath | null): void;
    /** 这一刻的样子。all = 界面上这一刻露着的全部字段；tool = 工具仪表盘那一栏的字段（照先后）。窗没开 = null。 */
    display(all: () => Iterable<InteractionField>, tool: () => Iterable<InteractionField>): ColorPanelDisplay | null;
}
export declare function openColorPanel(): ColorPanel;
