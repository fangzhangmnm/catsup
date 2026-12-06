import type { AssetReader, AssetWriter, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type ColumnSpec, type WritePass } from "../../document-model/undo/index.ts";
import type { BaseDomain } from "./base.ts";
import type { EditMesh, MeshComment, MeshView } from "./edit-mesh.ts";
import { type ActiveSelection } from "../../document-model/geometry-type/index.ts";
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
        /** 读值：这几行这一列现在的值；列不在 = null（上岸表第 127 件：格没有空着的，null 只剩这一种意思）。 */
        read(domain: Domain3, column: string, rows: readonly number[]): (number | null)[];
        /** 写值：点名写某一列（不走来历，照写）。六列不许走这里。
         *  spec = 这一列完整的声明（内置的列拿 lib/mesh/columns.ts 的；上岸表第 114 件），列不在、又要写的数里有不是默认值的 = 照它加（别的行填默认值）；
         *  列不在、要写的都是这一列的默认值 = 什么都不加（照 Blender：属性用到才建，没有 = 都是默认值）。 */
        write(domain: BaseDomain, spec: ColumnSpec, rows: readonly number[], values: readonly number[]): void;
    };
    /** Active Selection（上岸表第 126 件，2026-12-02；住处 = 定义上内置的表 active，声明在元婴的几何类型里）。
     *  get = 现在指着谁，没有 = null。set = 指过去（null = 清空）；表和那一行在建定义时就有，没有的这里补建；指着的行得是选中的（mesh 的规矩在这条命令之后查）。
     *  settle = 命令收尾（commands.ts 的 def 每条命令跑完叫一次，命令里不各写一遍）：指着的行这一条命令里没了、或者不再是选中的 → 清空。 */
    readonly active: {
        get(): ActiveSelection | null;
        set(to: ActiveSelection | null): void;
        settle(): void;
    };
    /** 这条命令的账：新长了哪些（这一条命令里新生、现在还活着的行）、算法记下的抱怨。 */
    readonly book: {
        born(domain: Domain3): number[];
        readonly comments: readonly MeshComment[];
    };
}
/** 只读的一份（工具读几何的口 ToolCtx.meshView）：直接读这一刻的表；几何类型不是 mesh = null。 */
export declare function meshViewOf(r: AssetReader, g: Guid): MeshView | null;
/** 开一份（一条命令一份）：交给算法的 mesh、交给胶水的 glue。几何认不出 = unreadable。 */
export declare function openEditMesh(w: AssetWriter, pass: WritePass, g: Guid): {
    readonly kind: "ok";
    readonly mesh: EditMesh;
    readonly glue: MeshGlue;
} | {
    readonly kind: "unreadable";
    readonly detail: string;
};
export type CopiedAcross = {
    readonly kind: "ok";
    readonly points: number[];
    readonly edges: number[];
    readonly faces: number[];
} | {
    readonly kind: "columnMismatch";
    readonly table: BaseDomain;
    readonly column: string;
};
export declare function copyRowsAcross(w: AssetWriter, pass: WritePass, src: Guid, dst: Guid, picked: {
    readonly points: readonly number[];
    readonly edges: readonly number[];
    readonly faces: readonly number[];
}): CopiedAcross;
export {};
