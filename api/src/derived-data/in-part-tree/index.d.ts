import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { InstancedObjects } from "../instanced-objects/index.ts";
/** 开这一条 derived query：src = 文档（给一个根，交这个根的实例化物体的表）；root = 哪一棵部件树的根。交回问法：这样东西在不在这棵部件树里。 */
export declare function inPartTree(src: {
    instances(root: Guid): InstancedObjects;
}, root: Guid): (thing: Guid) => boolean;
