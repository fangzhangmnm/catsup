import type { ColorPanelDisplay, InteractionField } from "./ui-interface.ts";
export interface ColorPanel {
    readonly open: boolean;
    setOpen(on: boolean): void;
    /** 指着这个字段、开窗。 */
    point(group: string, key: string): void;
    /** 这一刻的样子。all = 界面上这一刻露着的全部字段；tool = 工具仪表盘那一栏的字段（照先后）。窗没开 = null。 */
    display(all: () => Iterable<InteractionField>, tool: () => Iterable<InteractionField>): ColorPanelDisplay | null;
}
export declare function openColorPanel(): ColorPanel;
