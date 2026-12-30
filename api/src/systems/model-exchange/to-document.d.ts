import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../api/index.ts";
import { type ExchangeScene, type Notes } from "../../model-exchange/index.ts";
/** 解好码的一张图：RGBA，逐行，不预乘。 */
export interface Picture {
    readonly width: number;
    readonly height: number;
    readonly data: Uint8ClampedArray;
}
export interface ToDocumentOptions {
    /** 放进谁下面。 */
    readonly owner: Guid;
    /** 这一次导入叫什么（文件名）。 */
    readonly name: string;
    /** 原点落在场景里的哪一点（米，枢纽的坐标）。 */
    readonly origin: readonly [number, number, number];
    /** 场景里的第几张图 → 像素；没有的 = 不带。 */
    readonly pictures: ReadonlyMap<number, Picture>;
    /** 同一个 key 每次都交同一个 GUID：改一格重跑，出来的还是那几样东西。 */
    id(key: string): Guid;
    /** 没带法向的网格生来带着什么（按角度平滑）。 */
    smoothByAngle(asset: Guid): readonly ApiCall[];
}
export declare function documentCallsOf(scene: ExchangeScene, o: ToDocumentOptions, notes: Notes): readonly ApiCall[];
/** n 张图并排摆几列：接近正方形。 */
export declare const canvasColumns: (n: number) => number;
