import type { Shape } from "./shape.ts";
export type Vec3Arg = readonly [number, number, number];
/** 一块变换：不给的那一样不做。先后 = 先缩、再转、再挪，缩和转都绕同一个中心（各条命令的 pivot）。 */
export interface TransformArg {
    readonly position?: Vec3Arg;
    readonly rotation?: {
        readonly axis: Vec3Arg;
        readonly angle: number;
    };
    readonly scale?: Vec3Arg;
}
export declare const VEC3_SHAPE: Shape;
export declare const TRANSFORM_SHAPE: Shape;
