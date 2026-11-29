import type { PoolGeometry } from "../minccino/contract/scene-source.ts";
import { type MeshTables } from "../../lib/mesh/index.ts";
import type { MeshView } from "./kernel/edit-mesh.ts";
import type { DerivedTriMesh } from "../derived-data/tri-mesh/index.ts";
/** 显示几何读的列（"<domain>.<列名>"）= 网格的那几列 + 标记。上游的那一头拿它判「显示读的列变了没有」。 */
export declare const READ_COLUMNS: readonly string[];
export type DisplayResult = {
    readonly kind: "drawn";
    readonly geometry: PoolGeometry;
} | {
    readonly kind: "unreadable";
    readonly detail: string;
};
/** geo = 一个自由建模的 asset 的几何；smoothDefault = 它的 property smooth_default，原样给；view = 同一样东西的底座的读（kernel/edit-mesh-on-asset.ts meshViewOrWhy；
 *  读不懂 = 原因那一句）；tris = 同一样东西此刻的三角形缓存（src/derived-data/tri-mesh；读不懂 = 原因那一句）。不抛：什么毛病都交回 unreadable。 */
export declare function displayGeometry(geo: MeshTables, smoothDefault: unknown, view: MeshView | string, tris: DerivedTriMesh | string): DisplayResult;
/** u8 / bool 的标记列（能吸的样子也用：藏着的面 / 边）：不是零就算标着；可以没有值的列，没有值当没标；表里没有这一列 = 都没标；行号 ≥ rows 什么都没标。 */
export declare function markerOf(geo: MeshTables, domain: string, name: string, rows: number): (r: number) => boolean;
