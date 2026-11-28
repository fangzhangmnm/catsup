import type { AssetReader, AssetWriter, Guid } from "../../lib/asset-workpiece/index.ts";
import type { WritePass } from "../../lib/undo/index.ts";
import { MeshKernel } from "../mesh/mesh-kernel.ts";
/** 工作副本：老内核 + 内核的号和表的行号怎么对上 + 读进来时的样子。调的人在 kernel 上随便跑老内核的操作。 */
export interface KernelWork {
    readonly kernel: MeshKernel;
    /** 读进来时内核的这个号是表里哪一行（不是读进来的 = −1）。给测试和以后的命令查身份用。 */
    rowAtLoad(domain: "point" | "edge" | "face", id: number): number;
    /** 表的行号是内核的哪个号（不是活的行、没读进来的 = −1）。表里同一对点的第二、三…行指着同一条边。 */
    idOfRow(domain: "point" | "edge" | "face", row: number): number;
    /** 内部：读进来时的样子。 */
    readonly _at: LoadState;
}
/** 写回这一次新加的行（加的先后）。内核删了又在同一个号上造的不算新的（转接看成「改了」，写进原来那一行）。 */
export interface AddedRows {
    readonly points: readonly number[];
    readonly edges: readonly number[];
    readonly faces: readonly number[];
}
interface LoadState {
    readonly vRow: Int32Array;
    readonly fRow: Int32Array;
    readonly eRow: Int32Array;
    readonly pos: Float64Array;
    /** 读进来时每张面（按面的行号）：点的行号 → 角的行号。 */
    readonly cornersOf: Map<number, Map<number, number>>;
    /** 读进来时边上没有表里那一行的（面的环推出来的），按点的行号对的键。 */
    readonly implicit: Set<number>;
    /** 表里同一对点的第二、三…行：跟着那一条边走（边没了、端点没了就删）。 */
    readonly dupRows: readonly {
        readonly row: number;
        readonly e: number;
    }[];
}
/** 一样东西的几何读成老内核的一份工作副本。认不出（lib/mesh 的 readMesh 说的）= 交回原因，不抛。
 *  老内核装不下的也交回原因：一张面不到三个不同的点、一条边两头是同一个点或指着不在的点。 */
export declare function loadKernel(reader: AssetReader, guid: Guid): {
    readonly kind: "loaded";
    readonly work: KernelWork;
} | {
    readonly kind: "unreadable";
    readonly detail: string;
};
/** 按表里的名字写内核里一格接的列（sharp_edge、smooth、soft、hide_edge、uv_seam、hide_poly、material_slot）。 */
export declare function setCarried(work: KernelWork, domain: "edge" | "face", name: string, id: number, value: number): void;
/** 把副本现在的样子和读进来时的差写回表（在一步里叫，用写的面）。没变的东西一格都不写。写完表认得出（readMesh）而且再读进来和副本一样。
 *  抛（表一格没动）：表里有转接不认识、又不可以空着的列，而这一次要给那张表加行；角上有别的列（贴图坐标那一类），而有面的角变了。 */
export declare function writeBack(writer: AssetWriter, pass: WritePass, guid: Guid, work: KernelWork): AddedRows;
export {};
