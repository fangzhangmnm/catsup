import type { AssetReader, Guid, DerivedEditTimeCells, DerivedEditTimeSpec } from "../document-model/asset-workpiece/index.ts";
import type { ColumnInit, Json } from "../document-model/undo/index.ts";
/** derivedEditTime 列："<domain>.<列名>"（工件的 derivedEditTime 登记用）。 */
export declare const ADJACENCY_COLUMNS: readonly string[];
/** 每一列的样子（可以空着的行号列：填洞改号跟着改）。 */
export declare const ADJACENCY_SPECS: Readonly<{
    point: readonly {
        readonly name: string;
        readonly type: "index";
        readonly of: string;
        readonly width: number;
        readonly optional: true;
    }[];
    edge: readonly {
        readonly name: string;
        readonly type: "index";
        readonly of: string;
        readonly width: number;
        readonly optional: true;
    }[];
    corner: readonly {
        name: string;
        type: "index";
        of: string;
        width: number;
        optional: true;
        excludedInUndoHistory: true;
    }[];
}>;
/** 从真相从头建派生列（现在只有 corner.edge）。一张几何的表（点 / 边 / 角 / 面）都没有 = null（这一样没有这几列：根、空网格）。读不懂、违反两条新规矩 = 交回原因。
 *  缺的表 = 那一种图元零行（统筹 11-27 定，第 62 刀第 5 步）：只交在的表的列；只有点、只有点和边 = 读得懂；有面却没有角表 / 边表 = 照现成的规矩读不懂。
 *  只看表，不看 definition_type：派生列是表的事，跟着一个 JSON 属性变的话，属性改了列不会跟着走（随机走里有：几何放在不是 mesh 的定义上）。
 *  对什么样的真相都不抛（统筹 11-27：打开时直接叫它，抛了整份文件开不了）：先查列在不在、号在不在范围里，最外面再兜一层。 */
export declare function buildAdjacency(r: AssetReader, g: Guid): Readonly<Record<string, readonly ColumnInit[]>> | string | null;
/** 拍照：角 → 起头的边（空着 = null）。列不在 = 不拍。 */
export declare function photoAdjacency(r: AssetReader, g: Guid, cells: (domain: string, column: string) => DerivedEditTimeCells | null): Json;
/** 工件的 derivedEditTime 登记（按类型 "definitions"；没有几何的表的定义 build 交 null）。 */
export declare const ADJACENCY_DERIVED_EDIT_TIME: DerivedEditTimeSpec;
