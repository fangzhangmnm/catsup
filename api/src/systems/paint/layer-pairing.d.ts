/** 图层树的一个节点给配对用的几样（= 画的底座 Painting.tree() 的一个节点）；有 children = 组。 */
export interface PairingLayer {
    readonly id: number;
    readonly name: string;
    readonly mode: string;
    readonly opacity: number;
    readonly visible: boolean;
    readonly clippingMask: boolean;
    readonly lockAlpha: boolean;
    readonly children?: readonly PairingLayer[];
}
/** 新建的照着写的设置（组没有 lock_alpha）。 */
export interface PairingSettings {
    readonly name: string;
    readonly mode: string;
    readonly opacity: number;
    readonly visible: boolean;
    readonly clipping_mask: boolean;
    readonly lock_alpha?: boolean;
}
/** 配对表的一行：对上目的现成的一个，或者新建一个。group = 这一行是组；into = 新建在源的哪个组对着的那个组里（源的组的 id；没有 = 最外面一级）。 */
export type LayerPairingRow = {
    readonly from: number;
    readonly group?: true;
    readonly to: number;
} | {
    readonly from: number;
    readonly group?: true;
    readonly into?: number;
    readonly new: PairingSettings;
};
export interface LayerPairing {
    /** 组在它里面的前面，同一级从下到上；照这个先后新建，先后就和源一样。 */
    readonly rows: readonly LayerPairingRow[];
    /** 进了目的现成的图层的有几层、新建的有几层（只数图层，不数组）。 */
    readonly matched: number;
    readonly created: number;
    /** 配上了而混合模式、不透明度或者剪贴蒙版不一样的几对（照目的那一个的设置并）；name = 整条路。 */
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
/** 源的图层树、目的的图层树（都是从下到上）→ 配对表。 */
export declare function pairLayers(source: readonly PairingLayer[], target: readonly PairingLayer[], how?: LayerPairingHow): LayerPairing;
