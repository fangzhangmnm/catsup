import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";
import { type CommandRegistry } from "../document-model/command-registry/index.ts";
/** 命令（mesh.* 19 条）登记进一本登记册。 */
export declare function registerFreeformCommands(reg: CommandRegistry<AssetWriter>): void;
/** 自由建模的登记：只登命令（mesh.* 19 条），不交规矩、不建表。形状就是 src/document-model/document 的 Registration（新的线里别的库不许 import src/document-model/document，这里照形状写）。 */
export declare const FREEFORM_REGISTRATION: {
    readonly name: "freeform";
    commands(reg: CommandRegistry<AssetWriter>): void;
};
