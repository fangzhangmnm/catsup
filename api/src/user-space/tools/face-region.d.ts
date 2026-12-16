import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
/** 从存着的面 face 出发的一片（存着的面，从小到大；带 face 自己）。
 *  stopsAt 给了 = 越过不用停的边走到挨着的面；null = 连着的全部（共着一个点也算连着，同「选连着的」）。这一层不是这一家的几何 = null。 */
export type FaceRegion = (reader: AssetReader, asset: Guid, face: number, stopsAt: ((edge: number) => boolean) | null) => readonly number[] | null;
/** 「一片」是多大（油漆桶的「范围」三档；绘制工单第 84 刀，user 2026-12-15 定）。三档都越过 auxiliary 的边：那种边在宿主里不存在，只因为 mesh 得把宿主的一张面拆成几张。
 *    face = 这一张面（宿主的一张面：越过 auxiliary 连着的几张）；
 *    connected = 连着的一片：往外走，停在点了名的那几种边上，碰到任何一种就停；
 *    all = 连着的全部，什么边都不停。 */
export type FaceRange = {
    readonly kind: "face";
} | {
    readonly kind: "connected";
    readonly stopAt: {
        readonly sharp: boolean;
        readonly uvSeam: boolean;
    };
} | {
    readonly kind: "all";
};
