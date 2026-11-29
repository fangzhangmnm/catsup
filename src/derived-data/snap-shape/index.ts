// src/derived-data/snap-shape/index.ts —— 能吸的样子：一样东西一份，本地坐标，很平。地基里的派生数据，和三角形的缓存（../tri-mesh）并排。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十六刀；原来是 src/systems/snap/shape.ts）。
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 64 件，加第 66 件里属于这样东西的那一半；user：「网格怎么变成能吸的样子这份做法，搬出编辑引擎」）：
//   样子的定义（原 src/systems/snap/shape.ts）、照戳留着的那一份（原 src/systems/snap/cache.ts 的 SnapShapes + src/freeform/snap-shape.ts 的 openSnapShapes）搬到这里；
//   「从多边形网格怎么算」的做法 = ./from-mesh.ts（原 src/freeform/snap-shape.ts 的前一半）。目录规矩 = user 11-28：src/derived-data/<一样派生数据>/，缓存本身和它的做法住一起。
//   内容一格不变。这个文件不 import 做法（不认识任何一种几何的表），不认识吸附、拾取、编辑引擎：谁读它，它不知道。
// 这是什么：吸附和拾取都读的一份「点、线段、面、三角形」，从三角形的缓存和真相算出来，不进文件、不进撤销记录；名单上叫 SnapShape，随时能扔。
// 规矩（做法照着交的；多边形网格那一份 = ./from-mesh.ts）：
//   · 藏着的图元不进：藏着的面（face.hide_poly）没有三角形、不进面；藏着的边（edge.hide_edge）不进线段。点：活着的都进。
//   · 补出来的边（面的环上有、边那张表里没有的）不进线段：没有行号。
//   · 三角形和显示同一份切法：都读三角形的缓存（吸得到的 = 画出来的 = 点得中的）。
//   · 下标只在这一份里有意思；往外交的是 ElementRef（asset + domain + 行号）。
//   · 面的平面：法向 = 环的绕向（Newell），过形心；planar = 环上每个点离这个平面都在 coplanarTol 之内。
//   · 没有洞、没有圆心这两列（新的几何里还没有）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../tri-mesh/index.ts";

export interface ElementRef { readonly asset: Guid; readonly domain: "point" | "edge" | "face"; readonly row: number }
export interface SnapShape {
  readonly asset: Guid;
  /** 点：position = 米，xyz；row = 点那张表的行号。 */
  readonly points: { readonly count: number; readonly position: Float64Array; readonly row: Int32Array };
  /** 线段：ends = 两头在 points 里的下标；row = 边那张表的行号。 */
  readonly segments: { readonly count: number; readonly ends: Int32Array; readonly row: Int32Array };
  /** 面：第 i 张的环 = loop[loopStart[i] .. loopStart[i + 1])，points 里的下标；plane = nx ny nz d（n·p = d）；planar = 1 / 0；row = 面那张表的行号。 */
  readonly faces: { readonly count: number; readonly loopStart: Int32Array; readonly loop: Int32Array;
                    readonly plane: Float64Array; readonly planar: Uint8Array; readonly row: Int32Array };
  /** 三角形：corners = 三个角在 points 里的下标；face = 在 faces 里的下标（按面的先后排，同一张面的挨着）。 */
  readonly tris: { readonly count: number; readonly corners: Int32Array; readonly face: Int32Array };
  /** 共面容差，米。 */
  readonly coplanarTol: number;
}

/** 一种几何交的做法：这样东西的三角形（三角形的缓存里那一份）+ 真相 → 能吸的样子。只许读这样东西算改过的地方。 */
export type SnapShapeFrom = (reader: AssetReader, asset: Guid, tris: DerivedTriMesh) => SnapShape | null;
/** 一种几何的那一份：它的三角形缓存 + 它的做法。 */
export interface SnapShapeKind { readonly tris: DerivedTriMeshes; readonly from: SnapShapeFrom }

/** 一份 document 上照戳留着的能吸的样子（名单上叫 SnapShape）。 */
export interface SnapShapes {
  get(guid: Guid): SnapShape | null; close(): void;
  /** 现切一份、不留（别人拍「从头算的」照片用）。 */
  fresh(guid: Guid): SnapShape | null;
}

/** 读不出来（不是登记了的种类、三角形的缓存说读不懂）= null：显示读不懂的，这里也不出（同一份三角形说的）。 */
function shapeOf(reader: AssetReader, asset: Guid, kinds: Readonly<Record<string, SnapShapeKind>>, tris: (k: SnapShapeKind, g: Guid) => DerivedTriMesh | string): SnapShape | null {
  const type = reader.find(asset, ["definition_type"]);   // 照路读（照戳留着的时候拿到的是窄的读法，整份 JSON 不给读）
  const kind = typeof type === "string" && Object.hasOwn(kinds, type) ? kinds[type] : undefined;
  if (!kind) return null;
  const tm = tris(kind, asset);
  return typeof tm === "string" ? null : kind.from(reader, asset, tm);
}

type AddPerAsset = <V>(name: string, spec: { compute(reader: AssetReader, guid: Guid): V; photo(value: V): Json; readonly loadBearing: boolean }) => { get(guid: Guid): V; close(): void };
/** 样子拍成普通 JSON（名单拍照用）：数组照原样一个一个数。 */
function shapePhoto(s: SnapShape | null): Json {
  if (!s) return null;
  const a = (x: ArrayLike<number>): number[] => Array.from(x);
  return { asset: s.asset, coplanarTol: s.coplanarTol,
    points: { count: s.points.count, position: a(s.points.position), row: a(s.points.row) },
    segments: { count: s.segments.count, ends: a(s.segments.ends), row: a(s.segments.row) },
    faces: { count: s.faces.count, loopStart: a(s.faces.loopStart), loop: a(s.faces.loop), plane: a(s.faces.plane), planar: a(s.faces.planar), row: a(s.faces.row) },
    tris: { count: s.tris.count, corners: a(s.tris.corners), face: a(s.tris.face) } };
}
/** 开这份 document 的样子：一份 document 只开一次（名字重了 = 抛）。不承重：规矩和写之前都不问它。
 *  kinds = 按 definition_type 登记的几种几何（各带自己的三角形缓存和做法）。留着的样子（get）从留着的三角形出——显示也读那一份；
 *  fresh（别人拍「从头算的」照片用）从从头算的三角形出。
 *  名单上 SnapShape 这一行自己「从头算的」那张照片，三角形读的也是留着的那一份（照戳留一份的机制只收一个算法，分不出是哪一头在问）：
 *  三角形留着的对不对，由名单上 DerivedTriMesh:<种类> 那一行自己对。 */
export function openSnapShapes(src: { readonly reader: AssetReader; readonly addPerAsset: AddPerAsset }, kinds: Readonly<Record<string, SnapShapeKind>>): SnapShapes {
  const kept = src.addPerAsset<SnapShape | null>("SnapShape", { compute: (r, g) => shapeOf(r, g, kinds, (k, a) => k.tris.get(a)), photo: shapePhoto, loadBearing: false });
  return { get: (g) => kept.get(g), close: () => kept.close(), fresh: (g) => shapeOf(src.reader, g, kinds, (k, a) => k.tris.fresh(a)) };
}
