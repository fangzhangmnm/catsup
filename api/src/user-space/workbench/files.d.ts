import { type AnyClient, type Damaged, type Notice } from "../../backward-compatibility/index.ts";
import type { Json, Workbench, WorkbenchSubmodule } from "./index.ts";
import type { ConfigDevicePort, ConfigGroupDecl } from "./config.ts";
/** 没读的一样：at = 哪里（模块，后面可以跟配置组、键），why = 为什么。 */
export interface WorkbenchUnread {
    readonly at: string;
    readonly why: string;
}
/** 工作台存进文件的值：模块（是谁）→ 这个模块的值。文件里没有、没读的模块不在里面。 */
export type WorkbenchStored = Readonly<Record<string, unknown>>;
/** 工作台在容器里占的目录。 */
export declare const WORKBENCH_PLACE = "workbench/";
/** 工作台的客户（交给容器转租）。keys = 工作台登记的配置组和视图、AppState 的子模块。 */
export declare function workbenchClient(keys: {
    readonly config: readonly ConfigGroupDecl[];
    readonly view: readonly WorkbenchSubmodule[];
    readonly appState: readonly WorkbenchSubmodule[];
}): AnyClient;
/** 存的时候叫：三个模块现在的值。不动工作台。 */
export declare function exportWorkbench(wb: Workbench): WorkbenchStored;
/** 开文件时叫：住文件的那几样整份换成读进来的（没有那个模块 = 照默认）。交回值不合法、没读的每一条。 */
export declare function importWorkbench(wb: Workbench, stored: WorkbenchStored): readonly WorkbenchUnread[];
/** 配置里住本机的那一家：把一格本机键值（读出、写进一个 JSON）接成配置要的小口。那一格里存的 = 配置这个模块的文件的样子 { version, content }。
 *  版本不对的（号这个程序不认识、读不出来）= 照默认，那一格不动（之后也不往里写），onNotice 说一句。坏了的 = 照默认，说一句，下次写的时候换成这一版的。
 *  大号比这个程序老的（older-major）= 照默认，不说，下次写的时候换成这一版的（user 2026-12-11：「不回退号，然后也不用说，因为只有我一个人的设备，我又还没有正式开始用，然后它也不是作品，而只是一些看法」）。
 *  带着的（不认识的配置组、键）写的时候原样放回。 */
export declare function deviceConfigPort(cell: {
    read(): Json | null;
    write(stored: Json): void;
}, groups: readonly ConfigGroupDecl[], onNotice: (notices: readonly Notice[], damaged: readonly Damaged[]) => void): ConfigDevicePort;
