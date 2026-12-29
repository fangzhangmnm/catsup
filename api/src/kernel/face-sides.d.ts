import type { FaceEvent } from "./face-lifecycle.ts";
import type { FaceId, Kernel, Pt3 } from "./kernel.ts";
import type { BrepColumns } from "./columns.ts";
type Side = 0 | 1;
/** 这张面哪一侧是默认背面（0 = +n、1 = −n）；两侧都不是或都是 = null（没有朝向信息）。 */
export declare function backSideOf(k: Pick<Kernel, "faceMaterialOf">, f: FaceId, back: number): Side | null;
/** 这一批事件之后还活着的新面（BIRTH，含同一批里被再切开的）。 */
export declare function bornFaces(events: readonly FaceEvent[]): FaceId[];
export interface NewFaceSides {
    /** 现在的默认背面槽号（这个定义还没开过 = −1）。 */
    readonly back: number;
    /** 要写时才开槽（槽表归调用方）。 */
    openBack(): number;
    /** 指令里带的方向（池本地坐标）。 */
    readonly front?: Pt3;
    /** 先按 front 定朝向的面（推拉的那张面）。 */
    readonly seed?: FaceId;
}
/** 给这批新面定两侧。只碰两侧都没写的新面（载荷自带的层不动），也只写默认背面、永不写默认正面（默认正面 = 槽缺）。 */
export declare function settleNewFaceSides(k: Kernel, born: readonly FaceId[], o: NewFaceSides): void;
/**
 * 并面时两侧的默认背面（计划书 §9.2-D；2026-11-14 刀 2a 从 kernel/layers.ts 的 FaceLayers.mergeSides 原样搬来，Claude Opus 5.5）：
 * 朝向相反的两张面并起来，逐侧取第一个有槽的会得到两侧都是默认背面 = 这张面导出时整个没了。
 * 朝向跟第一张有朝向的面走，别的面反方向的默认背面不算数（死面的环到这里已经没了，按边长投票做不到；和「取第一个有槽的」同一个规矩）。
 * Kernel.emit 在每个 MERGE 之前调（BrepColumns.applyEvents 的 beforeMerge）；back < 0 = 这个定义还没开过默认背面，什么都不做。
 */
export declare function mergeDefaultBack(cols: BrepColumns, back: number, from: readonly FaceId[]): void;
export {};
