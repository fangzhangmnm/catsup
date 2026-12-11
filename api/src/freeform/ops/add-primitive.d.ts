import type { EditMesh } from "../kernel/edit-mesh.ts";
type Pt = {
    readonly x: number;
    readonly y: number;
    readonly z: number;
};
export type PrimitiveKind = "circle_loop" | "square_loop" | "box" | "cylinder" | "cone" | "sphere" | "plane";
export declare const KINDS: readonly PrimitiveKind[];
/** 平的（第三个尺寸不用给）：照老的 src/mesh/ops/primitives.ts isFlatPrimitive。 */
export declare const isFlat: (kind: PrimitiveKind) => boolean;
/** 参数（胶水查过的）：落在哪（原点 o + 三根轴，米）、尺寸（米；平的第三个是 0）、一圈几段（3 到 1024）。 */
export interface PrimitiveArgs {
    readonly kind: PrimitiveKind;
    readonly frame: {
        readonly o: Pt;
        readonly x: Pt;
        readonly y: Pt;
        readonly z: Pt;
    };
    readonly size: readonly [number, number, number];
    readonly segments: number;
}
/** 加点 + 建面（全是新长）；圈 / 框 = 加点 + 补边。交回新长出来的 { points, edges, faces }。 */
export declare function addPrimitive(m: EditMesh, a: PrimitiveArgs): {
    readonly points: number[];
    readonly edges: number[];
    readonly faces: number[];
};
export {};
