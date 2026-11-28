import type { AssetReader, AssetWriter, Guid, DerivedEditTimeCells, DerivedEditTimeSpec } from "../../lib/asset-workpiece/index.ts";
import type { ColumnInit, Json, WritePass } from "../../lib/undo/index.ts";
/** derivedEditTime 列："<domain>.<列名>"（工件的 derivedEditTime 登记用）。 */
export declare const ADJACENCY_COLUMNS: readonly string[];
/** 每一列的样子（全都是可以空着的行号列：填洞改号跟着改，「号指着活着的行」那条规矩也查它们）。 */
export declare const ADJACENCY_SPECS: Readonly<{
    point: readonly {
        name: string;
        type: "index";
        of: string;
        width: number;
        optional: true;
    }[];
    edge: readonly {
        name: string;
        type: "index";
        of: string;
        width: number;
        optional: true;
    }[];
    corner: readonly {
        name: string;
        type: "index";
        of: string;
        width: number;
        optional: true;
    }[];
}>;
/** 从真相从头建三圈。一张几何的表（点 / 边 / 角 / 面）都没有 = null（这一样没有这几列：根、空网格）。读不懂、违反两条新规矩 = 交回原因。
 *  缺的表 = 那一种图元零行（统筹 11-27 定，第 62 刀第 5 步）：只交在的表的列；只有点、只有点和边 = 读得懂；有面却没有角表 / 边表 = 照现成的规矩读不懂。
 *  只看表，不看 definition_type：三圈是表的事，跟着一个 JSON 属性变的话，属性改了列不会跟着走（随机走里有：几何放在不是 mesh 的定义上）。
 *  对什么样的真相都不抛（统筹 11-27：打开时直接叫它，抛了整份文件开不了）：先查列在不在、号在不在范围里，最外面再兜一层。 */
export declare function buildAdjacency(r: AssetReader, g: Guid): Readonly<Record<string, readonly ColumnInit[]>> | string | null;
/** 拍照：只拍集合，不拍圈里的先后。点 → 绕它一圈走到的边（排好）；边 → 绕它一圈走到的角（排好）；角 → [起头的边, 上一个角]。
 *  圈走不回来、prev 和 next 对不上 = 那一项写 "broken"。表 / 列不在 = 那一类不拍。 */
export declare function photoAdjacency(r: AssetReader, g: Guid, cells: (domain: string, column: string) => DerivedEditTimeCells | null): Json;
/** 转接写完真相之后、同一步里照真相重建三圈（第 62 刀第 2 步：转接直接写表，不走底座的写口）。只写和现在不一样的格；列不在先加。
 *  真相违反两条新规矩（面上的边没有边的行、一对点两行边）= 抛：这一条命令不成（跟着这一步一起撤）。 */
export declare function rewriteAdjacency(w: AssetWriter, pass: WritePass, g: Guid): void;
/** 工件的 derivedEditTime 登记（按类型 "definitions"；没有几何的表的定义 build 交 null）。 */
export declare const ADJACENCY_DERIVED_EDIT_TIME: DerivedEditTimeSpec;
