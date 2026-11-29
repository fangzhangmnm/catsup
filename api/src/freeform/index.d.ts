import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../document-model/command-registry/index.ts";
import type { Tool } from "../interface/tools/tool.ts";
import type { DerivedEditTimeSpec, Rule } from "../document-model/asset-workpiece/index.ts";
import { openShapeDisplay } from "./display.ts";
import { openSnapTargets } from "../derived-data/snap-target/index.ts";
import { openDerivedTriMeshes } from "../derived-data/tri-mesh/index.ts";
/** derived 钩子拿到的 src 里这个模块用的那几样：读的面、订阅变动、名单（三角形的缓存和吸附对象都是派生数据基类的子类，要的是同一个 src；
 *  上岸表第 78 件拿掉了照戳留一份的 addPerAsset，edited 2026-11-29 by Claude Fable 5.2）。 */
type DerivedSrc = Parameters<typeof openDerivedTriMeshes>[0] & Parameters<typeof openSnapTargets>[0];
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
        readonly SnapTargets: ReturnType<typeof openSnapTargets>;
    };
}
export declare const FREEFORM: {
    readonly registration: FreeformRegistration;
    readonly tools: readonly Tool[];
};
export {};
