import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../document-model/command-registry/index.ts";
import type { ToolClass } from "../user-space/tools/tool.ts";
import type { Rule } from "../document-model/asset-workpiece/index.ts";
import { freeformContextMenu, freeformKeyItems } from "./tools/context-menu.ts";
import type { ShelfEntry } from "../user-space/command-shelf.ts";
export interface FreeformRegistration {
    readonly name: string;
    commands(reg: CommandRegistry<AssetWriter>): void;
    /** 交回空的：网格的规矩（真相六列、圈、角的边、边）归元婴里的几何类型，落定前它查（上岸表第 99 件）；自由建模自己没有规矩。 */
    rules(): readonly Rule[];
}
export declare const FREEFORM: {
    readonly registration: FreeformRegistration;
    readonly tools: readonly ToolClass[];
    readonly contextMenu: typeof freeformContextMenu;
    readonly keyItems: typeof freeformKeyItems;
    readonly shelf: readonly ShelfEntry[];
};
