import type { Pt3 } from "../kernel/geom.ts";
import type { ColumnDef } from "./column-def.ts";
/** 位置在多边形外面时怎么办（由几何的种类给）。 */
export type Outside = "clamp" | "extend";
/** 一个三角形 = 三个角号（在 pts / values 里第几个角）。 */
export type Tri = readonly [number, number, number];
/** 取整到格子（quantum 没有 = 不取整）。 */
export declare const quantize: (x: number, quantum: number | undefined) => number;
/**
 * 「之间」：几个来源角按权重混成一个角的值，写进 out[o …]（arity 个数）。weights 和 corners 一一对应、至少一个；values = 各角的值（角号 × arity）。
 * 连续：按权重相加，从第一项起头、照给的先后加；取整到格子。离散：权重最大的那个角（一样大取角号小的），逐位照抄。
 */
export declare function mixCorners(def: Pick<ColumnDef, "continuous" | "quantum">, weights: readonly number[], corners: readonly number[], values: ArrayLike<number>, arity: number, out: Float32Array, o: number): void;
/**
 * 在一张带角值的多边形上取位置 p 的值，写进 out[o …]。tris = 三角形（角号）；pts = 各角的位置（x y z × 角）；values = 各角的值（角号 × arity）。
 * 返回 false = 取不到（没有三角形）。
 */
export declare function samplePolygon(tris: readonly Tri[], pts: Float64Array, values: ArrayLike<number>, arity: number, p: Pt3, def: Pick<ColumnDef, "continuous" | "quantum">, outside: Outside, out: Float32Array, o: number): boolean;
