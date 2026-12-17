/** 一个图层给配对用的几样（= 画的包装 Painting.layers() 的一行）。 */
export interface PairingLayer {
    readonly id: number;
    readonly name: string;
    readonly mode: string;
    readonly opacity: number;
    readonly visible: boolean;
    readonly clippingMask: boolean;
    readonly lockAlpha: boolean;
}
/** 配对表的一行：进目的现成的一层，或者在目的最上面新建一层。样子 = 画的包装 warp 的 from.layers 的一行。 */
export type LayerPairingRow = {
    readonly from: number;
    readonly to: number;
} | {
    readonly from: number;
    readonly new: {
        readonly name: string;
        readonly mode: string;
        readonly opacity: number;
        readonly visible: boolean;
        readonly clipping_mask: boolean;
        readonly lock_alpha: boolean;
    };
};
export interface LayerPairing {
    /** 照源的图层从下到上，一层一行。 */
    readonly rows: readonly LayerPairingRow[];
    /** 进了目的现成的图层的有几层、新建的有几层。 */
    readonly matched: number;
    readonly created: number;
    /** 配上了而混合模式、不透明度或者剪贴蒙版不一样的几对（照目的那一层的设置并）。 */
    readonly differing: readonly {
        readonly from: number;
        readonly to: number;
        readonly name: string;
        readonly source: {
            readonly mode: string;
            readonly opacity: number;
            readonly clippingMask: boolean;
        };
        readonly target: {
            readonly mode: string;
            readonly opacity: number;
            readonly clippingMask: boolean;
        };
    }[];
}
/** 图层怎么配的两档：照名字合（默认）、全部新建图层。 */
export type LayerPairingHow = "by_name" | "all_new";
export declare const LAYER_PAIRING_HOWS: readonly LayerPairingHow[];
/** 源的图层、目的的图层（都是从下到上）→ 配对表。 */
export declare function pairLayers(source: readonly PairingLayer[], target: readonly PairingLayer[], how?: LayerPairingHow): LayerPairing;
