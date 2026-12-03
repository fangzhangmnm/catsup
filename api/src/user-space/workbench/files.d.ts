import type { Json, Workbench } from "./index.ts";
/** 没读的一样：at = 哪里（模块的文件名，后面可以跟配置组、键），why = 为什么。 */
export interface WorkbenchUnread {
    readonly at: string;
    readonly why: string;
}
/** 三个模块的名字（包里 workbench/<名字>.json）。 */
export declare const WORKBENCH_MODULES: readonly string[];
/** 存的时候叫：三个模块各一份（模块名 → JSON）。不动工作台。 */
export declare function exportWorkbenchFiles(wb: Workbench): Record<string, Json>;
/** 开文件时叫：住文件的那几样整份换成读进来的（没有那个模块的文件 = 照默认）。交回没读的每一条。 */
export declare function importWorkbenchFiles(wb: Workbench, files: ReadonlyMap<string, Json>): readonly WorkbenchUnread[];
