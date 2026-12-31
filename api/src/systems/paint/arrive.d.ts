import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
/** from 的一行带 image 的语义到了 dest 会怎样：target = dest 里对着的那张 image；null = 要新建一张；"otherUvMap" = dest 的这个语义照的是另一个 UV map，画不跟。 */
export interface ArrivalPair {
    readonly semantic: string;
    readonly column: string;
    readonly source: Guid;
    readonly target: Guid | null | "otherUvMap";
}
/** from 的画到了 dest 各对着谁（只读 image_mapping 的值）。dest = null：dest 还没建（分出来、新建的子物体）= 每一行都要新建。from、dest 有一个不是 mesh = 空。 */
export declare function arrivalPairs(r: AssetReader, from: Guid, dest: Guid | null): readonly ArrivalPair[];
/** 给用户态先解开用：from 的 face 到了 dest，搬画要用到的每一张 image（源那边跟着走的，加上 dest 画着的）。每张一次。dest 照它现在的样子读。 */
export declare function arrivalImages(r: AssetReader, from: Guid, dest: Guid): readonly Guid[];
/** 给用户态数 GUID：from 的 face 到了 dest，最多要新建几张 image（options.new_images 给这么多个就够；到来的 face 没有位置的那几张不建，多的不用）。 */
export declare function arrivalNewImages(r: AssetReader, from: Guid, dest: Guid | null): number;
/** 给用户态「做之前问一句」：from 的画并进 dest 现成的 image 时，照名字配上了而混合模式、不透明度或者剪贴蒙版不一样的图层的名字（照 dest 那一层的设置并）。
 *  有一张没摊开 = 那一对不算，所以问之前先把 arrivalImages 解开（解不开的命令自己会说 imageNotReady）。 */
export declare function arrivalLayerDifferences(r: AssetReader, from: Guid, dest: Guid): readonly string[];
/** face 到了另一个定义之后画跟过去的那一条命令。 */
export declare const ARRIVE_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.faces_arrived", {
    readonly from: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition the faces came from.";
    };
    readonly dest: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition they are in now.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "number";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The faces in dest (element indices).";
    };
    readonly moved: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly doc: "true = the faces are gone from the source (separate); false = the source still has them (duplicate, explode).";
    };
    readonly options: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "{ new_images?: guids for images that have to be made in dest; layers?: by_name (default) or all_new }.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof ARRIVE_COMMANDS> {
    }
}
