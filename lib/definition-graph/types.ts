// lib/definition-graph/types.ts —— 展开对外的小类型（提案第九节 9.1）。created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// 这一刀只有一份文件里的展开；跨文件（World、AlienState、HomePath 的造法）是刀 4，那时候 Placeholder 里「从别处来的」换成 AlienState。

/** 家里的身份（刀 4 的 homePath() 造）。这一段只用来填 Where.file：一份文件里的展开由调的人给它自己的路径。 */
export type HomePath = string & { readonly __homePath: unique symbol };
export interface Where { readonly file: HomePath; readonly guid: string }

/**
 * 物体的句柄 = 行号 + 这一行用过几次 × 2^28（行号 < 2^28，次数 < 2^25，拼起来不超过 2^53）。会话里不复用、不回绕：
 * 一行用满 2^25 次就退休、不再进空位链（第三十三节 QE-5）。行号不是身份，句柄才是。
 */
export type Handle = number & { readonly __handle: unique symbol };
/** 定义号：这一份展开的图里每个 GUID 一个小整数；会话里不变、不复用。 */
export type DefIndex = number & { readonly __defIndex: unique symbol };

/**
 * flags 的位。VISIBLE / LOCKED 是一路传下来的结果（9.7）。后四个 = 这个物体的孩子不全：
 * CYCLE 它摆的定义在它上面那条路上已经出现过（绕回来了）；PLACEHOLDER 定义没到、断了、没装；COLLAPSED 调的人收起来的；OVER_BUDGET 物体数到了上限。
 */
export const VISIBLE = 1, LOCKED = 2, CYCLE = 4, PLACEHOLDER = 8, COLLAPSED = 16, OVER_BUDGET = 32;

export interface ExpandOptions {
  /** 最多展开几个物体（含根）。必给，没有默认（第三十二节第 4 条；默认值到做画出来那一集由 user 定）。整数，1 ≤ maxObjects ≤ 2^28。 */
  readonly maxObjects: number;
}

/**
 * 定义为什么只能摆一个占位的物体（这一刀的说法；刀 4 起 alien 换成 AlienState）：
 * · unloaded：自己的定义，它的部件所在的那一块没装；
 * · alien：从别的文件来的（链接、嵌入），这一刀不跟过去；
 * · broken：这份文件里没有这个 GUID、它不是定义、身份重了、种类不认识、部件该住哪一块说不清。
 */
export type Placeholder =
  | { readonly state: "unloaded"; readonly block: string }
  | { readonly state: "alien"; readonly how: string; readonly why: string }
  | { readonly state: "broken"; readonly why: string };

export interface DefinitionInfo {
  readonly where: Where;
  /** 占位的（从别处来的、断了的）不知道是哪一种 = null。 */
  readonly kind: "mesh" | "brep" | "empty" | null;
  /** 有几何的定义：几何那一块的身份（不读字节）。空的、占位的 = null。 */
  readonly geometry: { readonly file: HomePath; readonly block: string } | null;
  readonly placeholder: Placeholder | null;
}

/**
 * 一个部件自己写的。layer = 它的 in_layer 指着的那个 GUID（不管那边是不是一层：断的引用照样给出来，看得见）。
 * 往下传的时候，那个 GUID 不在 common 里 = 当没写（跟上一级）；在 common 里但不是一层 = 一直开着。
 */
export interface PartInfo { readonly where: Where; readonly layer: Where | null; readonly hidden: boolean; readonly locked: boolean }

/**
 * sync() 交回的（提案 9.1；9.12 第 3 段，created by Claude Opus 5.5 2026-11-18）。四个成片的数组是复用的、到下一次 sync() 前有效：
 * 从上一次 sync()（或展开刚建好）到现在，按行比出来的差。一行在一次里只进每张表一次；先放掉又拿来用的行，removed 和 added 里都有（先看 removed）。
 * moved / restyled 不列 added 里的行。expandChildren / collapse 改的也算在下一次 sync() 里。
 */
export interface SyncResult {
  readonly added: Int32Array;
  readonly removed: Int32Array;
  /** 世界矩阵变了（逐个数比，Object.is）。 */
  readonly moved: Int32Array;
  /** flags、传下来的层或摆的定义变了（摆的定义变了行号不变；这一条是这一段的读法，报统筹）。 */
  readonly restyled: Int32Array;
  /** 上一次 sync() 之后有人 compact() 过：上面四个是空的，整张单子重读。 */
  readonly renumbered: boolean;
  readonly stats: SyncStats;
}
export interface SyncStats {
  /** 收进来的格的标记：新格、没了的格、别的变了的格（换主人的格算一个没了加一个新的）。 */
  readonly slotsAdded: number; readonly slotsRemoved: number; readonly slotsChanged: number;
  readonly objectsAdded: number; readonly objectsRemoved: number; readonly objectsMoved: number; readonly objectsRestyled: number;
  /** 这一次拉了开着的那一步（9.4 末）。 */
  readonly pulledOpen: boolean;
  /** 上一次 sync() 之后一步开着时拉的变动清单里一共有几张表（含指着别人的那一份；施工单第三十八节第 3 件）。雕几何这种只写别的块的步应是 0。 */
  readonly pulledTables: number;
  /** 上一次 sync() 之后图问了几次索引（referrerIn、referrersIn、rowOf；收单子的时候问的也算）。一步挪一万个部件时应是 0。 */
  readonly lookups: number;
  /** 上一次 sync() 之后数组按倍数长了几次（层池、定义表、单子、标记、交回的数组）。 */
  readonly grown: number;
}
