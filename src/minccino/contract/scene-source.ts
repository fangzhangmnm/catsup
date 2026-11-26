// src/minccino/contract/scene-source.ts —— 第六刀第一段：上游交给引擎的那道接口（只有类型，不 import 任何东西）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）。形状照 ai-docs/20261121-knife6-display-rewrite-workorder.md 第二节；为什么长这样 = ai-docs/20261121-render-seam-design.md。
// 引擎只认自己的类型；GUID 在这里就是 string。位置过这道接口一律双精度的米；法线、方向单精度。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十三刀）：号、changedSince、留着的日志拿掉，改成开一本账（cursor / take）；几何加 tris.face、lines.edge 两个行号的对照；加 placementOf。

export type PoolId = string;   // 一份几何 = 一个 asset 的 GUID

/** 上游给引擎的全部内容。引擎来拉；变了上游只记在开着的账上，不通知谁。 */
export interface SceneSource {
  /** 开一本账：从开账起哪几份几何、哪几份放置要重拿，记在这本账上。可以开好几本，各记各的；不用了 close。 */
  cursor(): SceneCursor;
  /** 现在要画的几何 = 放置不是零个的那些。全部重拿时用。 */
  pools(): readonly PoolId[];
  /** 一份几何的顶点数据。现算；交出去之后上游不留、不再碰。这个 asset 现在画不了 = null。 */
  geometry(pool: PoolId): PoolGeometry | null;
  /** 一份几何的全部放置。零个 = 这份几何不画了，引擎可以放掉。 */
  placements(pool: PoolId): PoolPlacements;
  /** 第 i 个放置是哪个物体：从根下来的部件 GUID。 */
  pathOf(pool: PoolId, i: number): string[];
  /** 反查：这条路径（从根下来的部件 GUID）现在是哪一份几何的第几个放置。不在、不画 = null。 */
  placementOf(path: readonly string[]): { readonly pool: PoolId; readonly index: number } | null;
}
export interface SceneCursor {
  /** 上一次 take（或开账）到现在要重拿的。什么都没变 = 两个空的。null = 全部重拿（开账后的第一次；上游从头重算过）。
   *  放置从零个变成有、引擎手上没有这份顶点的，引擎自己拿；上游不为这个答 geometry。 */
  take(): SceneDelta | null;
  /** 不再记。之后 take 会抛。 */
  close(): void;
}
export interface SceneDelta {
  /** 顶点数据要重拿的。一样东西只出现一次。 */
  readonly geometry: readonly PoolId[];
  /** 放置要重拿的。不再画的也在这里面：重拿回来是零个。 */
  readonly placements: readonly PoolId[];
}
export interface AttrArray { readonly array: Float64Array | Float32Array | Int8Array | Int16Array | Uint8Array | Uint16Array; readonly size: number; readonly normalized?: boolean }
export interface PoolGeometry {
  /** 三角形，每个三个顶点，不共用顶点。属性按名字带，每顶点一格。这一刀有 position（3，米，这份几何自己的坐标，双精度）和 normal（3，单精度）。位置过这道接口一律双精度；怎么变成显卡要的单精度是引擎里面的事。 */
  readonly tris: { readonly count: number; readonly attributes: Readonly<Record<string, AttrArray>>;
    /** 每个三角形来自这份几何的哪张面（面那张表的行号）；count 个。 */
    readonly face: Int32Array };
  /** 三角形按面上的材质槽号分的段（没有槽 = -1）。start、count 的单位是顶点。段按槽号从小到大。 */
  readonly groups: readonly { readonly slot: number; readonly start: number; readonly count: number }[];
  /** 线段，一条边一段。属性按名字带，每段一格。这一刀有 a、b（各 3，双精度）、w1、w2（各 3）、flag（1）、seam（1）。 */
  readonly lines: { readonly count: number; readonly attributes: Readonly<Record<string, AttrArray>>;
    /** 每段线来自这份几何的哪条边（边那张表的行号）；count 个。 */
    readonly edge: Int32Array };
}
export interface PoolPlacements {
  readonly count: number;
  /** 世界矩阵，每个 12 个双精度（3×4 行优先）。先后 = 走法走到的先后。每次交回新开的数组。 */
  readonly matrices: Float64Array;
}
