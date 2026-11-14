// attr/reserved.ts —— 保留名：一张表管两个种类（自由网格 mesh、硬表面 brep）。created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 1：声明从 mesh/reserved-columns.ts 搬来；
//   施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.1、3.3；规程 ai-docs/20261112-attribute-protocol.md 第二½节、第八¾节）。
// · 一行一个名字。类型、缺省值两个种类公认一份；挂在哪、并成时怎么取、新长的跟不跟旁边可以按种类不一样（写在 per 里；某个种类没有这个名字 = per 里没有它）。
// · 是不是保留名只看名字在不在这张表里（声明上不另带「内置」记号，统筹 11-13）。名字在整个物体里不重复：照 Blender 把类别写进名字（hide_poly / hide_edge；Blender 原名带前导点，我们不带）。
// · 刀 1 填了自由网格的七个；刀 2（2026-11-14）填硬表面那几格，并成都照硬表面现在的行为（施工单 3.3）：边上的五个都有才留；hide_poly 有一个就留
//   （和自由网格的「都藏才藏」不一样，等 user 定）；material_index 挂在面的一侧（面号 × 2 + 哪一侧），有一个就留。curve、fold 只有硬表面有。
// · 核心（各内核、列、合并点、边上的位）不 import 这里（守卫 test/reserved-columns.test.ts）；读写某个保留名的小函数住各内核自己的那一层（mesh/reserved-columns.ts）。
import type { ColumnDef, ColumnType, Domain, MergeRule } from "./column-def.ts";

/** 几何的种类。 */
export type GeometryKind = "mesh" | "brep";
/** 一个保留名在某个种类里挂在哪、怎么并、跟不跟旁边。 */
export interface ReservedPlace { readonly on: Domain; readonly merge: MergeRule; readonly followNeighbor?: boolean }
export interface ReservedRow {
  readonly id: string;
  readonly type: ColumnType;
  readonly continuous: boolean;
  readonly fill: number;
  /** 每个种类各自的那几格；没有 = 这个种类没有这个名字。 */
  readonly per: Readonly<Partial<Record<GeometryKind, ReservedPlace>>>;
  /** 这一列是什么意思（给人看；用的那一层照它做）。 */
  readonly means: string;
}

export const RESERVED: readonly ReservedRow[] = Object.freeze([
  { id: "hide_poly", type: "bool", continuous: false, fill: 0, per: { mesh: { on: "face", merge: "defaultIfMixed" }, brep: { on: "face", merge: "firstNonDefault" } },
    means: "面上的隐藏：不画、不吸、点不中、导出不出。自由网格：都藏才藏（并面一藏一不藏 = 看得见，统筹 11-13）；新长的不跟旁边。" },
  { id: "material_index", type: "int", continuous: false, fill: -1, per: { mesh: { on: "face", merge: "first", followNeighbor: true }, brep: { on: "faceSide", merge: "firstNonDefault" } },
    means: "用材质槽表的第几个：缺省 −1 = 没有槽 = 缺省材质（我们的物体可以一个槽都没有，−1 是一个真的状态，不照 Blender 的 0）。自由网格：并面留排在最前的那张的；新长的跟旁边（挤出的侧面、倒角的补片照抄被挤 / 被倒的那张面）。硬表面：挂在面的一侧（0 = 平面法向那一侧），并面取第一个有槽的；新面跟邻面的规矩在 kernel/face-sides.ts，不在声明里。" },
  { id: "sharp_edge", type: "bool", continuous: false, fill: 0, per: { mesh: { on: "edge", merge: "defaultIfMixed" } },
    means: "强制是棱（手标的棱）：明暗断开；画不画线由 soft 推（mesh/edge-smooth.ts）。Blender 的 sharp_edge。都有才留。" },
  { id: "smooth", type: "bool", continuous: false, fill: 0, per: { mesh: { on: "edge", merge: "defaultIfMixed" }, brep: { on: "edge", merge: "defaultIfMixed" } },
    means: "平滑：明暗跨过这条边连续——压过物体的「默认平滑」的覆盖（SketchUp 的 smooth 是全部真相，硬表面归一时定，规程第九½节）。都有才留。" },
  { id: "soft", type: "bool", continuous: false, fill: 0, per: { mesh: { on: "edge", merge: "defaultIfMixed" }, brep: { on: "edge", merge: "defaultIfMixed" } },
    means: "柔边：不画线。SketchUp 的 soft 还有「两边的面算一整块」那一半，网格体的工具现在只读不画线那一半（选面连带一片按明暗判，归一时两个引擎定成一样）。都有才留。" },
  { id: "uv_seam", type: "bool", continuous: false, fill: 0, per: { mesh: { on: "edge", merge: "firstNonDefault" } },
    means: "展开的接缝（自动标接缝写、展开在这里剪开、画成红线）。Blender 的 uv_seam。有一个就留。" },
  { id: "hide_edge", type: "bool", continuous: false, fill: 0, per: { mesh: { on: "edge", merge: "defaultIfMixed" }, brep: { on: "edge", merge: "defaultIfMixed" } },
    means: "边上的隐藏：不画、不导出成线、点不中、扩选跳过；读的人按这一列单独判，不从面推（规程第九½节）。都有才留。" },
  { id: "curve", type: "bool", continuous: false, fill: 0, per: { brep: { on: "edge", merge: "defaultIfMixed" } },
    means: "硬表面：这条边是一条曲线（圆 / 弧 / 折线实体）的成员——画线，推拉出的侧棱软 + 平滑。和内核里的曲线登记处是同一件事存了两处（结构问题，硬表面归一时只留一份）。都有才留。" },
  { id: "fold", type: "bool", continuous: false, fill: 0, per: { brep: { on: "edge", merge: "defaultIfMixed" } },
    means: "硬表面：折线 = 一张面内部的折痕，不是边——不画、点不中、不当吸附的边，两侧算一个面、明暗连续、导出 OBJ 并回一个多边形。每步检查：恰好两张不共面的面，不然退回普通边。都有才留。" },
] satisfies readonly ReservedRow[]);

const cache = new Map<string, ColumnDef | null>();
/** 某个种类里这个保留名的声明（同一个种类、同一个名字永远是同一个冻住的对象）；不是保留名 / 这个种类没有 = null。 */
export function reservedColumn(kind: GeometryKind, id: string): ColumnDef | null {
  const key = `${kind}:${id}`;
  let d = cache.get(key);
  if (d === undefined) {
    const row = RESERVED.find((r) => r.id === id), at = row?.per[kind];
    d = row && at ? Object.freeze({ id: row.id, on: at.on, type: row.type, continuous: row.continuous, fill: row.fill, merge: at.merge, ...(at.followNeighbor ? { followNeighbor: true } : {}) }) : null;
    cache.set(key, d);
  }
  return d;
}
/** 同上，没有 = 抛（各内核那一层拿自己一定有的名字用）。 */
export function mustReserved(kind: GeometryKind, id: string): ColumnDef {
  const d = reservedColumn(kind, id);
  if (!d) throw new Error(`reserved column ${id} is not defined for ${kind}`);
  return d;
}
/** 这个名字是不是保留名（不管哪个种类）。 */
export const isReservedName = (id: string): boolean => RESERVED.some((r) => r.id === id);
