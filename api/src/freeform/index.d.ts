import type { AssetReader, AssetWriter } from "../../lib/asset-workpiece/index.ts";
import type { CommandRegistry } from "../../lib/command-registry/index.ts";
import type { Tool } from "../tools/tool.ts";
import type { DerivedEditTimeSpec, Rule } from "../../lib/asset-workpiece/index.ts";
import { openShapeDisplay } from "./display.ts";
import { openSnapShapes } from "./snap-shape.ts";
type AddPerAsset = Parameters<typeof openSnapShapes>[0]["addPerAsset"];
export interface FreeformRegistration {
    readonly name: string;
    /** 第 62 刀：derivedEditTime 列（网格体的三圈；不进文件，打开时从真相建）。按类型。 */
    readonly derivedEditTime: Readonly<Record<string, DerivedEditTimeSpec>>;
    commands(reg: CommandRegistry<AssetWriter>): void;
    /** 第 64 刀：几何规矩不拦落定（user 1.920），交回空的；三圈对不对只在开发时由名单那一行查。 */
    rules(): readonly Rule[];
    derived(src: {
        readonly reader: AssetReader;
        readonly addPerAsset: AddPerAsset;
    }): {
        readonly ShapeDisplay: ReturnType<typeof openShapeDisplay>;
        readonly SnapShapes: ReturnType<typeof openSnapShapes>;
    };
}
export declare const FREEFORM: {
    readonly registration: FreeformRegistration;
    readonly tools: readonly Tool[];
};
export {};
