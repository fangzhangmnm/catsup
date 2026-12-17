import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { Painting, type MergeDownRefusal, type PaintingBackgroundView, type PaintingLayer, type PaintingUnreadableNode } from "../../paint-blob/painting.ts";
/** 一个图层给外面看的几样（= 画的包装 Painting.layers() 的一行）。 */
export type PaintLayer = PaintingLayer;
/** 一个定义的一个语义的 image 现在有哪几个图层，从最底下到最上面。这个语义没有 image、image 的内容不是一张画、画还收着 = null。只读。 */
export declare function paintLayers(reader: AssetReader, asset: Guid, semantic?: string): readonly PaintLayer[] | null;
/** 图层能用的混合模式，照画画软件的先后（"source-over" = 正常）；paintLayers 的 mode、paint.set_layer 的 mode 都是这里的词。 */
export declare const LAYER_BLEND_MODES: readonly string[];
/** 一个图层是不是空白的、能不能向下合并（能 = null）。没有这个图层 = null。只读。 */
export declare function paintLayerState(reader: AssetReader, asset: Guid, semantic: string, layer: number): {
    readonly blank: boolean;
    readonly mergeDown: MergeDownRefusal | null;
} | null;
/** 图层栈里这一版的画画内核读不了的一个节点（= 画的包装 Painting.unreadableNodes() 的一行）：不是图层，命令不认它；above = 排在它下面的图层有几个。 */
export type PaintUnreadableNode = PaintingUnreadableNode;
/** 一个定义的一个语义的 image 的图层栈里读不了的节点（没有 = 空；绘制工单第 58 刀）。和 paintLayers 同样的时候交 null。只读。 */
export declare function paintUnreadableNodes(reader: AssetReader, asset: Guid, semantic?: string): readonly PaintUnreadableNode[] | null;
/** 一张画的背景给外面看的两样（= 画的包装 Painting.background()）：color = "#rrggbb"，没有颜色 = null；visible = 眼睛。 */
export type PaintBackground = PaintingBackgroundView;
/** 一个定义的一个语义的 image 的背景。和 paintLayers 同样的时候交 null。只读。 */
export declare function paintBackground(reader: AssetReader, asset: Guid, semantic?: string): PaintBackground | null;
/** 新建一张画时背景的初值（paint.add_image 写进画里；之后只认画自己的）：白、显示着。物体色当初值 = 第 74 刀。 */
export declare const NEW_IMAGE_BACKGROUND: Readonly<{
    color: "#ffffff";
    visible: true;
}>;
/** 是不是背景色的写法（"#rrggbb"）。 */
export declare const isBackgroundColor: (s: string) => boolean;
/** 一张画最多几个图层（三维自己定的，住画的包装；paint.add_layer 到了就说 tooManyLayers）。给用户态把「新建图层」灰掉用。 */
export declare const MAX_LAYERS = 64;
/** 一张画最上面的那个图层的 id（paint.stroke 没点名时落在这一层）。 */
export declare const topLayer: (painting: Painting) => number;
/** 这个定义的这个语义的 image 和它的画（能画的那几样都成立；不成立 = 这条命令不做、说一句）。 */
export declare function imageToPaint(cmd: string, r: AssetReader, guid: Guid, semantic: string): {
    readonly image: Guid;
    readonly painting: Painting;
};
/** layer 是这张画的一个图层；不是 = 这条命令不做、说 layerNotFound。 */
export declare function layerOf(cmd: string, painting: Painting, image: Guid, layer: number): PaintLayer;
/** 图层的八条命令，和背景的一条。 */
export declare const LAYER_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.add_layer", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The name of the new layer (not empty; names need not be unique).";
    };
    readonly above: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Put the new layer right above this layer. Default: on top of all layers.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.remove_layer", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly layer: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.set_layer", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly layer: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).";
    };
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The new name (not empty).";
    };
    readonly visible: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Whether the layer shows in the composited image.";
    };
    readonly opacity: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "0 to 1.";
    };
    readonly mode: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: `How its colors mix with what is below it in the same image (the words of W3C Compositing and Blending; source-over = normal): ${string}.`;
    };
    readonly clipping_mask: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = the layer shows only where the layer it is clipped to has paint: the first one below it that has no clipping mask itself, is visible and is not blank. With no such layer it does not show at all.";
    };
    readonly lock_alpha: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = painting (paint.stroke, paint.fill) recolors what is already on the layer and never changes its alpha, so blank texels stay blank; the eraser still erases. Commands that move or rescale texels, clear or merge do not look at it.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.move_layer", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly layer: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).";
    };
    readonly to: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The place it ends up at, counted from the bottom: 0 = the bottom layer, (number of layers − 1) = the top layer. (In an image that has layer groups: the place among the layers of its own group.)";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.duplicate_layer", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly layer: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.clear_layer", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly layer: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.merge_layer_down", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly layer: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.merge_all_to_new_layer", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The name of the new layer (not empty; names need not be unique).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.set_background", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly color: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The color, sRGB, as \"#rrggbb\".";
    };
    readonly visible: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Whether the background shows.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof LAYER_COMMANDS> {
    }
}
