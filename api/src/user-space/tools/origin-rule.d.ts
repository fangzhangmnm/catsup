import type { EnumOption } from "../../controller/tool-options.ts";
export type OriginHorizontal = "keep" | "center";
export type OriginVertical = "keep" | "bottom" | "middle";
export declare const ORIGIN_HORIZONTALS: readonly OriginHorizontal[];
export declare const ORIGIN_VERTICALS: readonly OriginVertical[];
/** 原点在来源的坐标架里的位置。points = 来源的坐标里的点；up = 朝上的那根轴（0 = x、1 = y、2 = z）。 */
export declare function originBy(points: readonly (readonly number[])[], up: 0 | 1 | 2, h: OriginHorizontal, v: OriginVertical): [number, number, number];
/** 马后炮、弹窗里的两格（声明照这一份，几处一样）。keepLabel = 「照原来的」这一处叫什么（分离成同级 = 跟原来的物体；图片 = 照图的左上角）。 */
export declare function originHorizontalOption(def: OriginHorizontal, keepLabel: string): EnumOption;
export declare function originVerticalOption(def: OriginVertical, keepLabel: string): EnumOption;
export declare const asOriginHorizontal: (x: unknown) => OriginHorizontal;
export declare const asOriginVertical: (x: unknown) => OriginVertical;
