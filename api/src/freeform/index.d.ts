import type { AssetReader, AssetWriter } from "../document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../document-model/command-registry/index.ts";
import type { Tool } from "../interface/tools/tool.ts";
import type { DerivedEditTimeSpec, Rule } from "../document-model/asset-workpiece/index.ts";
import { openShapeDisplay } from "./display.ts";
import { openSnapShapes } from "../derived-data/snap-shape/index.ts";
import { openDerivedTriMeshes } from "../derived-data/tri-mesh/index.ts";
type AddPerAsset = Parameters<typeof openSnapShapes>[0]["addPerAsset"];
/** derived 钩子拿到的 src 里这个模块用的那几样：读的面、照戳留一份、开账、名单（三角形的缓存 src/derived-data/tri-mesh 用后两样；上岸表第 10 件，edited 2026-11-28 by Claude Fable 5.2）。 */
type DerivedSrc = {
    readonly reader: AssetReader;
    readonly addPerAsset: AddPerAsset;
} & Parameters<typeof openDerivedTriMeshes>[0];
export interface FreeformRegistration {
    readonly name: string;
    /** 第 62 刀：derivedEditTime 列（网格体的三圈；不进文件，打开时从真相建）。按类型。 */
    readonly derivedEditTime: Readonly<Record<string, DerivedEditTimeSpec>>;
    /** 内置列（2026-11-28）：真相五列，按类型。工件照它拒删。 */
    readonly builtinColumns: Readonly<Record<string, readonly string[]>>;
    commands(reg: CommandRegistry<AssetWriter>): void;
    /** 第 64 刀：几何规矩不拦落定（user 1.920），交回空的；三圈对不对只在开发时由名单那一行查。 */
    rules(): readonly Rule[];
    derived(src: DerivedSrc): {
        readonly ShapeDisplay: ReturnType<typeof openShapeDisplay>;
        readonly SnapShapes: ReturnType<typeof openSnapShapes>;
    };
}
export declare const FREEFORM: {
    readonly registration: FreeformRegistration;
    readonly tools: readonly Tool[];
};
export {};
