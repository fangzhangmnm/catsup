import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { InstancedObjects } from "../../derived-data/instanced-objects/index.ts";
export interface ResourceManagement {
    /** 壳报时机：一步落定了。 */
    stepSettled(): void;
}
/** 开这份文档的财政部。doc = 文档；root = 部件树的根（现在只配壳开着的那一个场景的根；多场景到时候再处理）。 */
export declare function openResourceManagement(doc: {
    instances(root: Guid): InstancedObjects;
    readonly derived: object;
}, root: Guid): ResourceManagement;
