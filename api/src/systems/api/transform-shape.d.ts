import type { Shape } from "./shape.ts";
export type Vec3Arg = readonly [number, number, number];
/** 一块变换：不给的那一样不做。先后 = 先缩、再转、再挪，缩和转都绕同一个中心（各条命令的 pivot）。 */
export interface TransformArg {
    readonly translation?: Vec3Arg;
    readonly rotation?: {
        readonly axis: Vec3Arg;
        readonly angle: number;
    };
    readonly scale?: Vec3Arg;
    /** 缩放沿哪三根轴（部件引擎工单第 6 刀，2026-12-05）：主人的三根轴照这个旋转转过去之后的那三根。不给 = 主人自己的三根轴。没给 scale 时不看。 */
    readonly scale_axes_rotation?: {
        readonly axis: Vec3Arg;
        readonly angle: number;
    };
}
export declare const VEC3_SHAPE: Shape;
export declare const TRANSFORM_SHAPE: Shape;
/** 一份摆放：不给的那一样 = 不挪 / 不转 / 不缩。 */
export interface PlacementArg {
    readonly position?: Vec3Arg;
    readonly rotation?: {
        readonly axis: Vec3Arg;
        readonly angle: number;
    };
    readonly scale?: Vec3Arg;
}
export interface RouteArg {
    readonly up?: readonly PlacementArg[];
    readonly down?: readonly PlacementArg[];
}
/** 一份摆放的样子（路线的每一段；part.set_transform 的参数，2026-12-07）。 */
export declare const PLACEMENT_SHAPE: Shape;
export declare const ROUTE_SHAPE: Shape;
