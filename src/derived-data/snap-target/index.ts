// src/derived-data/snap-target/index.ts —— 吸附对象（SnapTarget；2026-11-29 之前叫「能吸的样子」SnapShape）：一样东西一份，本地坐标，很平。地基里的派生数据，和三角形的缓存（../tri-mesh）并排。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十六刀；原来是 src/systems/snap/shape.ts）。
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 64 件，加第 66 件里属于这样东西的那一半；user：「网格怎么变成吸附对象这份做法，搬出编辑引擎」）：
//   样子的定义（原 src/systems/snap/shape.ts）、照戳留着的那一份（原 src/systems/snap/cache.ts 的 SnapTargets + src/freeform/snap-shape.ts 的 openSnapTargets）搬到这里；
//   「怎么算」的做法 = ./from-mesh.ts、./from-planar-brep.ts，两种共用的算法 = ./boundary.ts（原 src/freeform/snap-shape.ts 的前一半）。目录规矩 = user 11-28：src/derived-data/<一样派生数据>/，缓存本身和它的做法住一起。
//   内容一格不变。这个文件不 import 做法（不认识任何一种几何的表），不认识吸附、拾取、编辑引擎：谁读它，它不知道。
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 78 件；user：「能吸的样子 那应该叫吸附对象，叫snap-target」）：改名（目录 snap-shape → snap-target、类型 SnapShape → SnapTarget、名单上 SnapShape → SnapTarget），
//   接上派生数据的基类（../base.ts）。它是第一样「上游是另一样派生数据」的：听两头——文档模型（它自己直接读的那几处）和三角形的缓存；三角形的缓存动了，它自己知道。
//   移走的：照戳留一份（文档注册单上的 addPerAsset + 名单库里的 KeepByStamp，只有它在用，user 11-29 同意拿掉）、多露的 fresh（= 基类的 fromScratch）、
//   手递的「留着的三角形 / 从头算的三角形」两个读法（= 基类交给 compute 的 read）。样子的内容、做法（现在在 ./boundary.ts）的算法没动。
//   别弄混：吸附里另有一份「对齐的目标表」（src/systems/snap/align/targets.ts）——那是工具这一下候选的落点（一串约束），每次现排；
//   这里的吸附对象是一样东西的几何本身（点、线段、面、三角形），一样东西留一份。
// 这是什么：吸附和拾取都读的一份「点、线段、面、三角形」，从三角形的缓存和真相算出来，不进文件、不进撤销记录；名单上叫 SnapTarget，随时能扔。交出去的那一份下一次写表之后可能换成新的一份：拿到就用，不留着。
// 规矩（做法照着交的；算法 = ./boundary.ts）：
//   · 藏着的图元不进：藏着的面（face.hidden）没有三角形、不进面；藏着的边（edge.hidden）不进线段。点：活着的都进。
//   · 补出来的边（面的环上有、边那张表里没有的）不进线段：没有行号。
//   · 三角形和显示同一份切法：都读三角形的缓存（吸得到的 = 画出来的 = 点得中的）。
//   · 下标只在这一份里有意思；往外交的是 ElementRef（asset + domain + 行号）。
//   · 面的平面：法向 = 环的绕向（Newell），过形心；planar = 环上每个点离这个平面都在 coplanarTol 之内。
//   · 面界保留外圈和各洞。圆心以后由 edge_chain 提供。
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 81 件；user：不立「挨着的关系」这样派生数据，「这个只是用来吸附的确实可以放一起」）：多两张表——点自己的面、线段自己的面
//   （points.faceStart / face、segments.faceStart / face）。用途只有一个：拾取和对齐吸附判遮挡时的免检名单（一个点不被它自己长在上面的面挡；一条边上的点不被这条边两侧的面挡）。
//   它不是通用的拓扑邻接（那个问元婴的反查）：下标是这一份里的，藏着的面 / 边不在里面。每种几何的做法用 ownFaces 从面的圈填。
//   移走的：对齐吸附里每次问现算的 adjacencyOf、facesOfSeg，拾取里现走的 sideOf。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 111 件）：不再听部件图的细账；放不放由外面叫基类的 releaseUnless（照问法放），这里只保新鲜。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";   // 这个定义写着哪一种几何类型，问元婴里的几何类型（上岸表第 99 件）
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../tri-mesh/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）：吸附对象读 derived attributes 的「回得到存着的那一份」和照它切的三角形（kinds 里递进来的那个缓存）。
//   做法交的行号是递进来的那份表的行号；这里照来历翻成存着的行号再交出去（points / segments / faces 的 row）：同一个行号可能出现两次（存着的和镜出来的）。
//   所以修改器镜出来的另一半吸得到、点得中，点中的是存着的那一行。

/** 哪份几何的哪个点 / 边 / 面（存着的行号）。motion（2026-12-09）= 说的是这一行的哪一次出现：那一次出现的位移换算（下面 SnapTarget.motion 里的那一行）；
 *  没有这一格 = 存着的那一次。只有要说「画在哪、落在哪」的人读它（拾取高亮）；问「是不是这一行」的人只看前三格。 */
export interface ElementRef { readonly asset: Guid; readonly domain: "point" | "edge" | "face"; readonly row: number; readonly motion?: Float64Array }
const IDENTITY_AT = (k: number): number => (k === 0 || k === 5 || k === 10 ? 1 : 0);
/** 吸附对象里第 i 个的位移换算（motions = SnapTarget.motion 里的一种）：单位阵、没有 = 不交（就是存着的那一行）。往外说「哪一次出现」的人（拾取、吸附）都用这一份。 */
export function motionAt(motions: Float64Array | null, i: number): { readonly motion?: Float64Array } {
  if (!motions) return {};
  const o = 12 * i;
  for (let k = 0; k < 12; k++) if (motions[o + k] !== IDENTITY_AT(k)) return { motion: motions.slice(o, o + 12) };
  return {};
}
/** ref 说的那一次出现在这个吸附对象里是第几个（points / segments / faces 里的下标，照 ref.domain）：ref.motion 没有 = 存着的那一次。找不到 = −1。
 *  同一个行号可以出现两次（存着的和镜出来的），所以拿行号找「画在哪、落在哪」的人都经这里，不自己取第一个；叫的人只原样递拾取、吸附交的那一样，不读位移换算。 */
export function occurrenceIn(target: Pick<SnapTarget, "points" | "segments" | "faces" | "motion">, ref: Pick<ElementRef, "domain" | "row" | "motion">): number {
  const rows = ref.domain === "point" ? target.points.row : ref.domain === "edge" ? target.segments.row : target.faces.row;
  const motions = ref.domain === "point" ? target.motion.points : ref.domain === "edge" ? target.motion.segments : target.motion.faces, motion = ref.motion;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i] !== ref.row) continue;
    if (!motions) { if (!motion) return i; continue; }
    let same = true;
    for (let k = 0, o = 12 * i; k < 12 && same; k++) same = motions[o + k] === (motion ? motion[k] : IDENTITY_AT(k));
    if (same) return i;
  }
  return -1;
}
export interface FaceBoundary {
  readonly loopStart: Int32Array;
  readonly loop: Int32Array;
  readonly firstHole?: Int32Array;
  readonly holeAt?: Int32Array;
}

export function outerLoopEnd(b: FaceBoundary, f: number): number {
  const h = b.firstHole;
  return h && h[f] < h[f + 1] ? b.holeAt![h[f]] : b.loopStart[f + 1];
}

export function forEachBoundaryLoop(b: FaceBoundary, f: number, visit: (start: number, end: number) => void): void {
  let start = b.loopStart[f];
  const end = b.loopStart[f + 1];
  for (let h = b.firstHole?.[f] ?? 0; h < (b.firstHole?.[f + 1] ?? 0); h++) {
    const next = b.holeAt![h];
    visit(start, next);
    start = next;
  }
  if (start < end) visit(start, end);
}

export interface SnapTarget {
  readonly asset: Guid;
  /** 点：position = 米，xyz；row = 点那张表的行号。
   *  自己的面：第 i 个点长在 face[faceStart[i] .. faceStart[i + 1]) 这几张面的圈上（faces 里的下标，升序；一张面的圈过它两次就记两次）。 */
  readonly points: { readonly snapExcluded?: Uint8Array; readonly count: number; readonly position: Float64Array; readonly row: Int32Array; readonly faceStart: Int32Array; readonly face: Int32Array };
  /** 线段：ends = 两头在 points 里的下标；row = 边那张表的行号。
   *  自己的面：第 s 条线段两侧的面 = face[faceStart[s] .. faceStart[s + 1])（faces 里的下标，升序，一张面只记一次）；「在一侧」= 两头在这张面的圈上相邻（首尾也算）。 */
  readonly segments: { readonly soft?: Uint8Array; readonly count: number; readonly ends: Int32Array; readonly row: Int32Array; readonly faceStart: Int32Array; readonly face: Int32Array };
  /** 面：第 i 张的环 = loop[loopStart[i] .. loopStart[i + 1])，points 里的下标；plane = nx ny nz d（n·p = d）；planar = 1 / 0；row = 面那张表的行号。 */
  readonly faces: FaceBoundary & { readonly count: number;
                    readonly plane: Float64Array; readonly planeOrigin?: Float64Array; readonly planar: Uint8Array; readonly row: Int32Array };
  /** 三角形：corners = 三个角在 points 里的下标；face = 在 faces 里的下标（按面的先后排，同一张面的挨着）。 */
  readonly tris: { readonly count: number; readonly corners: Int32Array; readonly face: Int32Array };
  /** 显式软边的端点及其相邻面，含隐藏边。交线查询用它排除恰好沿软边的区间。 */
  readonly softBoundaries?: {
    readonly ends: Int32Array;
    readonly faceStart: Int32Array;
    readonly face: Int32Array;
  };
  /** 硬表面选面和对齐使用真实三角形覆盖。 */
  readonly planarBrep?: true;
  /** 共面容差，米。 */
  readonly coplanarTol: number;
  /** 位移换算（修改器工单第 4 刀，2026-12-07）：points / segments / faces 里的第 i 个 = 存着的那一行（row）照这个矩阵摆过去的样子。
   *  每样一行 12 个数，3 × 4、一行一行排，这样东西自己的坐标。null = 那一种的每一个都在存着的那一行原来的地方（没有步骤的定义都是 null）。
   *  同一个行号出现两次（存着的和镜出来的）时，哪一次出现就看这里：单位阵 = 存着的那一次。做法（from-*.ts）不交这一格，由缓存本身照 derived attributes 的位移换算填。 */
  readonly motion: { readonly points: Float64Array | null; readonly segments: Float64Array | null; readonly faces: Float64Array | null };
}

/** 三角形按面连续排列。 */
export function faceTriangleRange(tris: SnapTarget["tris"], face: number): [number, number] {
  const rows = tris.face;
  let lo = 0, hi = tris.count;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (rows[m] < face) lo = m + 1; else hi = m;
  }
  let end = lo;
  while (end < tris.count && rows[end] === face) end++;
  return [lo, end];
}

/** 点自己的面、线段自己的面：从面的圈数出来（两趟：先数、再填）。每种几何的做法拼吸附对象时叫它；只看下标，不认识任何一种几何。 */
export function ownFaces(pointCount: number, ends: Int32Array, loopStart: Int32Array, loop: Int32Array, holes: Pick<FaceBoundary, "firstHole" | "holeAt"> = {}): {
  readonly points: { readonly faceStart: Int32Array; readonly face: Int32Array }; readonly segments: { readonly faceStart: Int32Array; readonly face: Int32Array };
} {
  const nF = loopStart.length - 1, nS = ends.length >> 1;
  // 点
  const ps = new Int32Array(pointCount + 1);
  for (let j = 0; j < loop.length; j++) ps[loop[j] + 1]++;
  for (let i = 0; i < pointCount; i++) ps[i + 1] += ps[i];
  const pf = new Int32Array(loop.length), fill = ps.slice(0, pointCount);
  for (let f = 0; f < nF; f++) for (let j = loopStart[f]; j < loopStart[f + 1]; j++) pf[fill[loop[j]]++] = f;
  // 线段：一对点 → 哪几条线段（同一对点上有两条的也都算）
  const key = (a: number, b: number): number => (a < b ? a * pointCount + b : b * pointCount + a);
  const byPair = new Map<number, number[]>();
  for (let s = 0; s < nS; s++) { const k = key(ends[2 * s], ends[2 * s + 1]); const l = byPair.get(k); if (l) l.push(s); else byPair.set(k, [s]); }
  const last = new Int32Array(nS).fill(-1), ss = new Int32Array(nS + 1);
  const walk = (each: (s: number, f: number) => void): void => {
    last.fill(-1);
    const boundary = { loopStart, loop, ...holes };
    for (let f = 0; f < nF; f++) forEachBoundaryLoop(boundary, f, (start, end) => {
      for (let j = start; j < end; j++) {
        const l = byPair.get(key(loop[j], loop[j + 1 < end ? j + 1 : start]));
        if (l) for (const s of l) if (last[s] !== f) { last[s] = f; each(s, f); }
      }
    });
  };
  walk((s) => { ss[s + 1]++; });
  for (let s = 0; s < nS; s++) ss[s + 1] += ss[s];
  const sf = new Int32Array(ss[nS]), sfill = ss.slice(0, nS);
  walk((s, f) => { sf[sfill[s]++] = f; });
  return { points: { faceStart: ps, face: pf }, segments: { faceStart: ss, face: sf } };
}

/** 一种几何交的做法：一份递进来的只读的表 + 这样东西的三角形（三角形的缓存里那一份）→ 吸附对象（是哪样东西由这里盖上，做法不知道）。只许读这份表。
 *  修改器工单第 1 刀（2026-12-07 Claude Fable 5.2）：原来拿读的面和 GUID 自己去读元婴。 */
export type SnapTargetFrom = (tables: AttributeTables, tris: DerivedTriMesh) => Omit<SnapTarget, "asset" | "motion"> | null;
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
  const m = (x: Float64Array | null): Json => (x ? Array.from(x) : null);
  return { asset: s.asset, coplanarTol: s.coplanarTol, motion: { points: m(s.motion.points), segments: m(s.motion.segments), faces: m(s.motion.faces) },
    points: { count: s.points.count, position: a(s.points.position), row: a(s.points.row), faceStart: a(s.points.faceStart), face: a(s.points.face) },
    segments: { count: s.segments.count, ends: a(s.segments.ends), row: a(s.segments.row), faceStart: a(s.segments.faceStart), face: a(s.segments.face) },
    faces: { count: s.faces.count, loopStart: a(s.faces.loopStart), loop: a(s.faces.loop), plane: a(s.faces.plane), planar: a(s.faces.planar), row: a(s.faces.row) },
    tris: { count: s.tris.count, corners: a(s.tris.corners), face: a(s.tris.face) },
    ...targetBoundaryPhoto(s),
  };
}

/** 多圈与显式软边的对账照片，吸附对象和吸附世界共用。 */
export function targetBoundaryPhoto(s: SnapTarget): Record<string, Json> {
  const a = (x: ArrayLike<number>): number[] => Array.from(x);
  return {
    ...(s.planarBrep ? { planarBrep: true } : {}),
    ...(s.faces.planeOrigin ? { planeOrigin: a(s.faces.planeOrigin) } : {}),
    ...(s.faces.firstHole ? { firstHole: a(s.faces.firstHole), holeAt: a(s.faces.holeAt!) } : {}),
    ...(s.points.snapExcluded ? { snapExcluded: a(s.points.snapExcluded) } : {}),
    ...(s.segments.soft ? { soft: a(s.segments.soft) } : {}),
    ...(s.softBoundaries ? { softBoundaries: {
      ends: a(s.softBoundaries.ends), faceStart: a(s.softBoundaries.faceStart), face: a(s.softBoundaries.face),
    } } : {}),
  };
}

/** 一格一格的行号照来历翻成存着的行号（原地改；做法每次交的是新的数组）。来历 = null = 行原样不动。 */
function toStoredRows(rows: Int32Array, origin: Int32Array | null): void {
  if (!origin) return;
  for (let i = 0; i < rows.length; i++) { const r = rows[i]; rows[i] = r >= 0 && r < origin.length ? origin[r] : -1; }
}

/** 一格一格的行号（还没翻成存着的行号时）各取那一行的位移换算。那一种的位移换算 = null = 交 null。 */
function motionsOf(rows: Int32Array, motion: Float64Array | null): Float64Array | null {
  if (!motion) return null;
  const out = new Float64Array(12 * rows.length);
  for (let i = 0; i < rows.length; i++) { const r = rows[i], o = 12 * i; if (r >= 0 && 12 * r + 12 <= motion.length) out.set(motion.subarray(12 * r, 12 * r + 12), o); else out[o] = out[o + 5] = out[o + 10] = 1; }
  return out;
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList };

/** 一样东西一份。听谁 = 文档模型（种类那一格、做法自己读的列）+ 每种几何的三角形缓存；怎么派生 = 照种类找做法，三角形经 read 读。没有原地补：动了就从头算。 */
class Targets extends DerivedData<Guid, SnapTarget | null> {
  readonly #r: AssetReader;
  readonly #attributes: DerivedAttributes;
  readonly #kinds: Readonly<Record<string, SnapTargetKind>>;
  constructor(src: Src, attributes: DerivedAttributes, kinds: Readonly<Record<string, SnapTargetKind>>) {
    super("SnapTarget", src.derived);
    const r = this.#r = src.reader;
    this.#attributes = attributes;
    this.#kinds = kinds;
    const all = Object.values(kinds);
    // 文档模型：东西没了 = 放掉；JSON 写过（种类那一格在里面）= 重算。
    this.listen({ subscribe: () => src.subscribeChanges({ json: true }) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        if (!mark.kept(g)) continue;
        if (!r.has(g)) { mark(g, "gone"); continue; }
        if (a.json.length) mark(g, "rebuild");
      }
    });
    // derived attributes 的账（交出去的表哪里写过）：问各种几何的做法（哪一种读的被写了都算；种类换了的也接得住）。
    this.listen(attributes.tablesTouched, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        if (!mark.kept(g)) continue;
        if (!r.has(g)) { mark(g, "gone"); continue; }
        if (all.some((k) => k.touched(a))) mark(g, "rebuild");
      }
    });
    // 三角形的缓存：它哪几份动过，这里的那几份跟着重算。
    for (const tris of new Set(all.map((k) => k.tris))) {
      this.listen(tris, (keys, mark) => {
        if (keys === "all") { mark.all("rebuild"); return; }
        for (const g of keys) mark(g, r.has(g) ? "rebuild" : "gone");
      });
    }
    // 孤儿几何 = 放（上岸表第 106 件）：三角形的缓存放掉一份时这里只听到「动过」（上面会标成重算），放不放归这一句。
  }
  /** 读不出来（不是登记了的种类、三角形的缓存说读不懂）= null：显示读不懂的，这里也不出（同一份三角形说的）。 */
  protected compute(asset: Guid, read: DerivedDataRead): SnapTarget | null {
    const type = geometryTypeName(this.#r, asset);
    const kind = type !== null && Object.hasOwn(this.#kinds, type) ? this.#kinds[type] : undefined;
    if (!kind) return null;
    const tm = read(kind.tris, asset);
    if (typeof tm === "string") return null;
    const a = read(this.#attributes, asset), body = kind.from(a.traceable, tm);
    if (!body) return null;
    const motion = { points: motionsOf(body.points.row, a.motion("traceable", "point")), segments: motionsOf(body.segments.row, a.motion("traceable", "edge")), faces: motionsOf(body.faces.row, a.motion("traceable", "face")) };
    toStoredRows(body.points.row, a.origin("traceable", "point")); toStoredRows(body.segments.row, a.origin("traceable", "edge")); toStoredRows(body.faces.row, a.origin("traceable", "face"));
    return { asset, ...body, motion };
  }
  protected photo(s: SnapTarget | null): Json { return targetPhoto(s); }
}

/** 开这份 document 的吸附对象：一份 document 只开一次（名单上叫 SnapTarget，名字重了 = 抛）。随时能扔。
 *  src = 文档（读的面、订阅变动、名单）；attributes = 这份文档的 derived attributes（做法读的表和表的账从它来）。kinds = 按 geometry_type 登记的几种几何（各带自己的三角形缓存和做法）。 */
export function openSnapTargets(src: Src, attributes: DerivedAttributes, kinds: Readonly<Record<string, SnapTargetKind>>): SnapTargets {
  return new Targets(src, attributes, kinds);
}
