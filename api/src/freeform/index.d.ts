import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../document-model/command-registry/index.ts";
import type { Tool } from "../interface/tools/tool.ts";
import type { Rule } from "../document-model/asset-workpiece/index.ts";
export interface FreeformRegistration {
    readonly name: string;
    /** 内置列（2026-11-28）：真相六列（上岸表第 95 件加了 corner.edge），按类型。工件照它拒删。 */
    readonly builtinColumns: Readonly<Record<string, readonly string[]>>;
    commands(reg: CommandRegistry<AssetWriter>): void;
    /** 第 64 刀：几何规矩不拦落定（user 1.920），交回空的；网格认不认得出由 lib/mesh 的 readMesh 说，开发时乱走对账。 */
    rules(): readonly Rule[];
}
export declare const FREEFORM: {
    readonly registration: FreeformRegistration;
    readonly tools: readonly Tool[];
};
