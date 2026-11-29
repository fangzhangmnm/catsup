// src/derived-data/snap-target/index.ts —— 吸附对象（SnapTarget；2026-11-29 之前叫「能吸的样子」SnapShape）：一样东西一份，本地坐标，很平。地基里的派生数据，和三角形的缓存（../tri-mesh）并排。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十六刀；原来是 src/systems/snap/shape.ts）。
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 64 件，加第 66 件里属于这样东西的那一半；user：「网格怎么变成吸附对象这份做法，搬出编辑引擎」）：
//   样子的定义（原 src/systems/snap/shape.ts）、照戳留着的那一份（原 src/systems/snap/cache.ts 的 SnapTargets + src/freeform/snap-shape.ts 的 openSnapTargets）搬到这里；
//   「从多边形网格怎么算」的做法 = ./from-mesh.ts（原 src/freeform/snap-shape.ts 的前一半）。目录规矩 = user 11-28：src/derived-data/<一样派生数据>/，缓存本身和它的做法住一起。
//   内容一格不变。这个文件不 import 做法（不认识任何一种几何的表），不认识吸附、拾取、编辑引擎：谁读它，它不知道。
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 78 件；user：「能吸的样子 那应该叫吸附对象，叫snap-target」）：改名（目录 snap-shape → snap-target、类型 SnapShape → SnapTarget、名单上 SnapShape → SnapTarget），
//   接上派生数据的基类（../base.ts）。它是第一样「上游是另一样派生数据」的：听两头——文档模型（它自己直接读的那几处）和三角形的缓存；三角形的缓存动了，它自己知道。
//   移走的：照戳留一份（文档注册单上的 addPerAsset + 名单库里的 KeepByStamp，只有它在用，user 11-29 同意拿掉）、多露的 fresh（= 基类的 fromScratch）、
//   手递的「留着的三角形 / 从头算的三角形」两个读法（= 基类交给 compute 的 read）。样子的内容、做法（./from-mesh.ts）的算法没动。
//   别弄混：吸附里另有一份「对齐的目标表」（src/systems/snap/align/targets.ts）——那是工具这一下候选的落点（一串约束），每次现排；
//   这里的吸附对象是一样东西的几何本身（点、线段、面、三角形），一样东西留一份。
// 这是什么：吸附和拾取都读的一份「点、线段、面、三角形」，从三角形的缓存和真相算出来，不进文件、不进撤销记录；名单上叫 SnapTarget，随时能扔。交出去的那一份下一次写表之后可能换成新的一份：拿到就用，不留着。
// 规矩（做法照着交的；多边形网格那一份 = ./from-mesh.ts）：
//   · 藏着的图元不进：藏着的面（face.hide_poly）没有三角形、不进面；藏着的边（edge.hide_edge）不进线段。点：活着的都进。
//   · 补出来的边（面的环上有、边那张表里没有的）不进线段：没有行号。
//   · 三角形和显示同一份切法：都读三角形的缓存（吸得到的 = 画出来的 = 点得中的）。
//   · 下标只在这一份里有意思；往外交的是 ElementRef（asset + domain + 行号）。
//   · 面的平面：法向 = 环的绕向（Newell），过形心；planar = 环上每个点离这个平面都在 coplanarTol 之内。
//   · 没有洞、没有圆心这两列（新的几何里还没有）。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../tri-mesh/index.ts";

export interface ElementRef { readonly asset: Guid; readonly domain: "point" | "edge" | "face"; readonly row: number }
export interface SnapTarget {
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

/** 一种几何交的做法：这样东西的三角形（三角形的缓存里那一份）+ 真相 → 吸附对象。只许读这样东西算改过的地方。 */
export type SnapTargetFrom = (reader: AssetReader, asset: Guid, tris: DerivedTriMesh) => SnapTarget | null;
/** 一种几何的那一份：它的三角形缓存 + 它的做法 + 做法自己直接读真相的那几处被写过算不算数。
 *  touched：账上这样东西写过的这些地方，留着的那一份还对不对（true = 得重算）。只用说做法自己读的（三角形缓存读的那几处由三角形缓存报）。可以多报，不许漏。 */
export interface SnapTargetKind { readonly tris: DerivedTriMeshes; readonly from: SnapTargetFrom; touched(a: AssetTouched): boolean }

/** 一份 document 上的吸附对象 = 一样派生数据（基类的实例；名单上叫 SnapTarget）。get(g) = 这样东西现在的；读不出来 = null。
 *  别人拍「从头算的」照片时用 fromScratch(g)（基类的：连三角形也从头算）。 */
export type SnapTargets = DerivedData<Guid, SnapTarget | null>;

/** 吸附对象拍成普通 JSON（名单拍照用）：数组照原样一个一个数。 */
function targetPhoto(s: SnapTarget | null): Json {
  if (!s) return null;
  const a = (x: ArrayLike<number>): number[] => Array.from(x);
  return { asset: s.asset, coplanarTol: s.coplanarTol,
    points: { count: s.points.count, position: a(s.points.position), row: a(s.points.row) },
    segments: { count: s.segments.count, ends: a(s.segments.ends), row: a(s.segments.row) },
    faces: { count: s.faces.count, loopStart: a(s.faces.loopStart), loop: a(s.faces.loop), plane: a(s.faces.plane), planar: a(s.faces.planar), row: a(s.faces.row) },
    tris: { count: s.tris.count, corners: a(s.tris.corners), face: a(s.tris.face) } };
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList };

/** 一样东西一份。听谁 = 文档模型（种类那一格、做法自己读的列）+ 每种几何的三角形缓存；怎么派生 = 照种类找做法，三角形经 read 读。没有原地补：动了就从头算。 */
class Targets extends DerivedData<Guid, SnapTarget | null> {
  readonly #r: AssetReader;
  readonly #kinds: Readonly<Record<string, SnapTargetKind>>;
  constructor(src: Src, kinds: Readonly<Record<string, SnapTargetKind>>) {
    super("SnapTarget", src.derived, { loadBearing: false, discard: "anytime" });
    const r = this.#r = src.reader;
    this.#kinds = kinds;
    const all = Object.values(kinds);
    // 文档模型：东西没了 = 放掉；JSON 写过（种类那一格在里面）= 重算；表写过 = 问各种几何的做法（哪一种读的被写了都算；种类换了的也接得住）。
    this.listen({ subscribe: () => src.subscribeChanges({ json: true, tables: true }) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        if (!mark.kept(g)) continue;
        if (!r.has(g)) { mark(g, "gone"); continue; }
        if (a.json.length || all.some((k) => k.touched(a))) mark(g, "rebuild");
      }
    });
    // 三角形的缓存：它哪几份动过，这里的那几份跟着重算。
    for (const tris of new Set(all.map((k) => k.tris))) {
      this.listen(tris, (keys, mark) => {
        if (keys === "all") { mark.all("rebuild"); return; }
        for (const g of keys) mark(g, r.has(g) ? "rebuild" : "gone");
      });
    }
  }
  /** 读不出来（不是登记了的种类、三角形的缓存说读不懂）= null：显示读不懂的，这里也不出（同一份三角形说的）。 */
  protected compute(asset: Guid, read: DerivedDataRead): SnapTarget | null {
    const type = this.#r.find(asset, ["definition_type"]);
    const kind = typeof type === "string" && Object.hasOwn(this.#kinds, type) ? this.#kinds[type] : undefined;
    if (!kind) return null;
    const tm = read(kind.tris, asset);
    return typeof tm === "string" ? null : kind.from(this.#r, asset, tm);
  }
  protected photo(s: SnapTarget | null): Json { return targetPhoto(s); }
}

/** 开这份 document 的吸附对象：一份 document 只开一次（名单上叫 SnapTarget，名字重了 = 抛）。不承重：规矩和写之前都不问它。随时能扔。
 *  src = 注册单的 derived 钩子拿到的那个（读的面、订阅变动、名单）。kinds = 按 definition_type 登记的几种几何（各带自己的三角形缓存和做法）。 */
export function openSnapTargets(src: Src, kinds: Readonly<Record<string, SnapTargetKind>>): SnapTargets {
  return new Targets(src, kinds);
}
