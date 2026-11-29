import type { AssetReader, AssetWriter, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { WritePass } from "../../document-model/undo/index.ts";
import type { BaseDomain } from "./base.ts";
import type { EditMesh, MeshComment, MeshView } from "./edit-mesh.ts";
/** 真相六列，按表分（上岸表第 95 件加了 corner.edge）：底座自己写，中层的规则不管、不继承、不许点名写。
 *  有哪几列只在 lib/mesh 的 MESH_COLUMNS 说一次，这里照它分组，不另抄一份。 */
export declare const STRUCTURE: Readonly<Record<BaseDomain, readonly string[]>>;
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
/** 只读的一份（工具读几何的口 ToolCtx.meshView）：直接读这一刻的表；六列缺了 = null（整份认不认得出不在这里查）。 */
export declare function meshViewOf(r: AssetReader, g: Guid): MeshView | null;
/** 只读的读，交回读不懂的原因（显示用）：六列缺了 = 原因那一句。底座开的时候不整份查：圈和角起头的边认不认得出，显示从三角形的缓存那里知道（它问 readMesh）；
 *  边表自己的三条显示自己问 lib/mesh 的 edgeRowsProblem（src/freeform/display.ts）。 */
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
