import type { AssetReader, Guid, OpenTables } from "../../document-model/asset-workpiece/index.ts";
import { type ColumnSpec } from "../../document-model/undo/index.ts";
import type { BaseDomain } from "./base.ts";
import { type EditMeshOptions } from "./edit-mesh-core.ts";
import type { EditMesh, JoinedFace, MeshComment, MeshView } from "./edit-mesh.ts";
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
    /** 开的是哪样东西。 */
    readonly asset: Guid;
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
    /** 开引擎时递的夹住的面；free = 这一段里挪点不夹（命令收尾时把整块新几何翻到留的那一侧用：翻过去要穿过面）。
     *  place = 刚建出来的点第一次落位（copyRowsAcross 建的行先是默认值，也就是原点）：不是挪动，不夹；落在不留的那一侧归命令收尾（../ops/keep-side.ts）。
     *    size = 算这批位置时经手的数有多大（米；0 = 位置是照抄的、没算过）：坐标面那个坐标剩下的不到它的 ARRIVED 那么多 = 换算的舍入误差，写成恰好是 0。2026-12-30 */
    readonly clip: {
        readonly planes: readonly ClipPlane[];
        free<T>(fn: () => T): T;
        place(rows: readonly number[], meters: ArrayLike<number>, size: number): void;
    };
    /** 这条命令的账：新长了哪些（这一条命令里新生、现在还活着的行）、算法记下的抱怨。 */
    /** 命令做完那一下叫一次（commands.ts 的 def 叫，命令里不各写一遍）：开引擎时递了 correctFaceAttributes = 被挪过的 point 上的 corner 照位置重新取值（./edit-mesh-core.ts 的 finish）；没递 = 什么都不做。 */
    readonly faceAttributes: {
        correct(): void;
    };
    readonly book: {
        born(domain: Domain3): number[]; /** 这条命令里几张面并成的、现在还活着的面，各是哪几块并成的（./edit-mesh.ts 的 JoinedFace）。命令做完那一下问。 */
        joined(): readonly JoinedFace[];
        readonly comments: readonly MeshComment[]; /** 这条命令里被夹在坐标面上的挪动有几下（ClipPlane；一个点挪两回算两下）。 */
        clipped(): number;
    };
}
/** 一条命令写一份 mesh 时手上的两样（元婴返工工单第 6 刀）：元婴的读的面、开着的命令给的把手（只绑着这条命令点名的那几样东西）。 */
export interface MeshTables {
    readonly reader: AssetReader;
    readonly tables: OpenTables;
}
/** 底座、胶水、抄到另一个定义看一张表的样子：读的一份（元婴的读的面）、写的一份（开着的命令的把手）照同一个样子交。
 *  有哪几列（columns）各问各的：读的一份问元婴的读的面，写的一份问把手（元婴返工工单第 10 刀）。 */
export interface BaseTable {
    readonly end: number;
    alive(row: number): boolean;
    columns(): readonly ColumnSpec[];
    /** 读：这一列现在的整列（只保到这张表下一次加行、加列）。没有这一列 = 抛。 */
    column(name: string): ArrayLike<number>;
    /** 写一批行：values 一行 width 个数，照 rows 的先后。读的一份 = 抛。 */
    set(name: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
    /** 加 count 行，交回行号（从 end 往后连着发）。 */
    addRows(count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[];
    removeRows(rows: ArrayLike<number>): void;
    addColumn(spec: ColumnSpec): void;
    /** 这张表的 column 那一列里指着 target 表第 row 行的那些行（照行号升序、不重），放进 out（先清空）。 */
    referrers(column: string, target: BaseDomain, row: number, out: number[]): void;
}
/** 这样东西的这张表（没有 = undefined）：S 给了 = 写的一份，没给 = 读的一份。 */
export declare function meshTable(r: AssetReader, S: MeshTables | null, g: Guid, d: string): BaseTable | undefined;
/** 只读的一份（工具读几何的口 ToolCtx.meshView）：直接读这一刻的表；几何类型不是 mesh = null。 */
export declare function meshViewOf(r: AssetReader, g: Guid): MeshView | null;
/** 开一份（一条命令一份）：交给算法的 mesh、交给胶水的 glue。几何认不出 = unreadable。 */
/** 夹住（Blender 镜像修改器的 Clipping；2026-12-08，考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第三节的 R1、R3）：这样东西自己坐标架的一个坐标面（第 axis 个坐标是 0）。
 *  开引擎时递了几个面，这一条命令里每一下挪点（movePoints：算法直接挪的、焊点落位的）照两条办，别的原样：
 *    · 挪之前就在面上的点（那个坐标恰好是 0）留在面上（那个坐标还是 0，沿着面照常滑）；
 *    · 挪完到了面的另一侧的点停在面上（那个坐标写成 0）；
 *    · 挪完落在面上、只差这一下挪动自己的舍入误差的点（那个坐标剩下的不到挪之前的十亿分之一：吸附到面上的点、边时，世界和这一层的坐标来回换算留下的 1e-17 这种数）写成恰好是 0。
 *      这一条是比例，不是距离：从一米外挪到离面一微米的点照样不算在面上；它只认「这一下是照着面上去的」。
 *  在不在面上 = 恰好是 0，没有容差。新加的点（addPoints）、抄进来的点第一次落位（MeshGlue 的 clip.place）不管；拷贝出来的点落在原来的位置上，之后再挪就照上面两条。
 *  这几个面从哪来引擎不知道（总接线递给登记命令的那一层）。 */
export interface ClipPlane {
    readonly axis: 0 | 1 | 2;
    /** 留哪一侧（2026-12-09，修改器收尾，试行）：1 = 这个坐标是正的那一侧，−1 = 负的那一侧；没有 = 不分。
     *  给了的：这一条命令新造的几何落到另一侧，命令收尾时照 ../ops/keep-side.ts 办（整块在另一侧 = 翻过来；跨着面 = 沿面切开、清掉另一侧）。 */
    readonly keep?: 1 | -1;
}
/** 开一份写的（开着的命令里，S = 那一段的读的面和把手；g 得是点名的那几样之一）。 */
export declare function openEditMesh(S: MeshTables, g: Guid, clip?: readonly ClipPlane[], options?: EditMeshOptions): {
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
export declare function copyRowsAcross(M: MeshTables, src: Guid, dst: Guid, picked: {
    readonly points: readonly number[];
    readonly edges: readonly number[];
    readonly faces: readonly number[];
}): CopiedAcross;
export {};
