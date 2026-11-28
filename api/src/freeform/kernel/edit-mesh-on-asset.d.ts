import type { AssetReader, AssetWriter, Guid } from "../../../lib/asset-workpiece/index.ts";
import type { WritePass } from "../../../lib/undo/index.ts";
import type { BaseDomain } from "./base.ts";
import type { EditMesh, MeshComment, MeshView } from "./edit-mesh.ts";
export declare const MICRO = 1000000;
/** 真相五列：底座自己写，中层的规则不管。（第 63 刀：corner.face 搬进三圈那一类，edited 2026-11-27 by Claude Opus 5.5） */
export declare const STRUCTURE: Readonly<Record<BaseDomain, readonly string[]>>;
/** 派生列（derivedEditTime，见 ../adjacency.ts；现在只有 corner.edge）：也是底座自己写，中层的规则不管、不继承、不许点名写。 */
export declare const LOOPS: Readonly<Record<BaseDomain, readonly string[]>>;
/** 第 7.1 节的原子 → 接口（edit-mesh.ts EditMesh）上的方法名；done = 做了没有。没做的五个是现成动作（第六十一刀乙）。 */
export declare const ATOMS: readonly {
    readonly name: string;
    readonly method: string;
    readonly done: boolean;
}[];
type Domain3 = "point" | "edge" | "face";
/** 胶水拿到的（算法拿不到）：写列的口、这条命令的账。 */
export interface MeshGlue {
    readonly columns: {
        /** 读值：这几行这一列现在的值；空着（列不在 / 「有没有」说没有）= null。不是活的行 = 抛。 */
        read(domain: Domain3, column: string, rows: readonly number[]): (number | null)[];
        /** 写值：点名写某一列（不走来历，照写）。六列不许走这里。null = 空着（「没有」；不可以空着的列 = 抛）。
         *  type = 这一列不在、又要写数时加的那种（可以空着）；列不在时写 null = 本来就空着，什么都不加。 */
        write(domain: BaseDomain, column: string, type: "bool" | "i32" | "u8" | "f64", rows: readonly number[], values: readonly (number | null)[]): void;
    };
    /** 这条命令的账：新长了哪些（这一条命令里新生、现在还活着的行）、算法记下的抱怨。 */
    readonly book: {
        born(domain: Domain3): number[];
        readonly comments: readonly MeshComment[];
    };
}
/** 只读的一份（工具读几何的口 ToolCtx.meshView）：直接读这一刻的表；读不懂 = null。反过来查是开的时候数的，文档改了结构就要再拿一份。 */
export declare function meshViewOf(r: AssetReader, g: Guid): MeshView | null;
/** 只读的读，交回读不懂的原因（显示、能吸的样子用；第 62 刀第 5 步，退场）：读不懂 = 原因那一句（不在编辑态时现问 buildAdjacency）。 */
export declare function meshViewOrWhy(r: AssetReader, g: Guid): MeshView | string;
/** 开一份（一条命令一份）：交给算法的 mesh、交给胶水的 glue。几何认不出 = unreadable。 */
export declare function openEditMesh(w: AssetWriter, pass: WritePass, g: Guid): {
    readonly kind: "ok";
    readonly mesh: EditMesh;
    readonly glue: MeshGlue;
} | {
    readonly kind: "unreadable";
    readonly detail: string;
};
export {};
