// src/derived-data/display-geometry/index.ts —— 交给显示的三角形和线（DisplayGeometry）：一样东西一份，这份几何自己的坐标。地基里的派生数据，和三角形的缓存（../tri-mesh）、吸附对象（../snap-target）并排。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 96 件；user 11-28：「显示用的几何不应该归自由建模引擎管」，11-29 定：算派生数据）。
//   原来：做法住在编辑引擎里（src/freeform/display-geometry.ts + display.ts），每次问现算、不留、不听变动；「哪几份几何要重拿」是显示入口（src/workpiece-view/scene-source.ts）
//   在元婴上开一本账替它记的。现在：它是一样派生数据——按几何一份，听元婴（它自己直接读的那几处）和三角形的缓存；显示入口只订阅它。
// 这是什么：画的引擎要的那一份——每个三角形三个不共用的顶点（位置、扇内法向）、照材质槽分的段、每条边一段线（两头、两侧往里的方向、旗、缝）、每个点一格（位置），外加每个三角形来自哪张面、每段线来自哪条边、每格点是哪一行。
//   edited 2026-11-29 by Claude Opus 5.5（上岸表第 104 件）：加上点。画不画、画成什么样由标记和画风定，这里每份几何都带上全部活着的点。
//   不进文件、不进撤销记录；名单上叫 DisplayGeometry，随时能扔。拾取读的也是它（经显示入口）：点得中的 = 画出来的（开了细分的定义除外，见下面 2026-12-08 那一条）。
// 样子在这里定（和画的引擎的接口 src/minccino/contract/scene-source.ts 的 PoolGeometry 形状相同，结构上对得上）：这个目录不 import 任何一家系统，也不 import 画的引擎。
// 这个文件不 import 做法（不认识任何一种几何的表）；「怎么变成它」= ./from-mesh.ts、./from-planar-brep.ts，两种共用的算法 = ./boundary.ts。哪几种几何、各用哪份做法 = ../of-document.ts。
// 值的三种：一份几何；一句话（读不懂的原因）；null（这样东西不是登记了的种类 = 不是形状）。
// 报给下游的（基类的「哪几份动过」）：留着的那一份脏了；还有——不管留没留着——这样东西整个加了 / 没了、种类那一格（geometry_type）被写过：
//   下游里有照「它是不是形状」办事的（显示入口：不是形状的不摆），这种变动它没问过也得知道。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { GEOMETRY_TYPE_KEY, geometryTypeName } from "../../document-model/geometry-type/index.ts";   // 这个定义写着哪一种几何类型，问元婴里的几何类型（上岸表第 99 件）
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 111 件）：不再听部件图的细账；放不放由外面叫基类的 releaseUnless（照问法放），这里只保新鲜。
import type { DerivedTriMesh, DerivedTriMeshes } from "../tri-mesh/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";
import { jsonTouched } from "../json-touched.ts";
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）：读 derived attributes 的「最后那一份」（修改器算过的）。做法交的行号是递进来的那份表的行号；
//   这里照 derived attributes 的来历翻成存着的行号再交出去（face / edge / point 三格）：同一个行号可能出现两次（存着的和镜出来的），回不到 = −1。

// edited 2026-12-08 by Claude Fable 5.2（修改器工单第 6 刀）：一样东西的两份表不一样时（清单里有「有新造的行」的步骤：细分），读的人分成两拨——
//   三角形读「最后那一份」（光滑的形状），线和点读「回得到存着的那一份」（粗笼子的线框：点得中、吸得到的就是这一份）；线是不是棱照来历问最后那一份（hardFromFinal，平滑工单第 6 刀）。做法各叫一次，这里各取一半。
//   两份表是同一个对象的（没有修改器、只有 mirror）照旧只叫一次。所以开了细分的定义：画的面是光滑的，画的线和点、吸得到的、点得中的是粗的那一份。

// edited 2026-12-09 by Claude Fable 5.2（绘制工单第 4 刀）：一份几何带上「哪个语义 → 哪张图、照哪一列 UV」的每一行（imageMapping）和行里写到的每一列 UV（uvs，照三角形的顶点排）。
//   行是怎么从 property 读出来的不归这里：总接线递一份读法（DisplayGeometryKind.imageMapping；产品里是绘制系统的 PAINT_IMAGE_MAPPING），这里只认识读出来的样子。
//   列在不在、是不是角上宽 2 的小数由做法看（它有表）；不在的那一列不带，写着它的行不交（数据契约第三节：uv 写的列不在 = 这一行断了，显示不画这个语义，不替人重连）。
//   照名字带全部的行，没有「第几张图」（user 12-09）。UV 坐标从「最后那一份」来（和三角形同一份；镜出来的、细分出来的角上的值由修改器照列的声明带）。

// edited 2026-12-14 by Claude Opus 5.5（绘制工单第 49 刀，第二版）：多交三样不认识画风的拓扑事实，倒角要的东西由渲染引擎用到时自己推——
//   三角形的 ring（每个顶点是面上一圈的第几个）、线的 faces（w1、w2 各是哪张面）、线的 flag 按位打包（多一位「着色平滑」）。
//   flag 不进文件，只在这里和渲染引擎之间传：打包规则可以每一版变，两头同一个提交里改（渲染引擎那一份 = src/minccino/contract/scene-source.ts 的 LINE_FLAG，同值；
//   两份值不一样 = 显示 src/workpiece-view/scene-source.ts 里那句类型上的相等编译不过）。
// edited 2026-12-15 by Claude Fable 5.2（绘制工单第 57 刀；审第 49 刀查出来的）：这份几何里面互相指的，一律用它自己的下标；face / edge / point 那三格存着的行号只当对外的身份。
//   起因：ring、线的 faces、faceEdges 用的是最后那一份表的行号，tris.face、lines.edge 交出去之前翻成了存着的行号，引擎拿前一套查后一套——
//   没有修改器时两套相等，开着 mirror 时查到别的面、别的线，倒角整个没有。
//   现在：ring、线的 faces 拿掉；三角形多 line（每条三角形的边落在第几段线、哪一侧）、polygon（这个三角形是第几张画出来的面）；
//   藏起来的边另交一份 hiddenLines（样子和 lines 一样，不画、不拾，只给要拓扑的人读）：面的每条边都指得到一段线。

type Numbers = Float32Array | Float64Array | Uint8Array;
/** 一个属性：每顶点（或每段线）size 格。 */
export interface DisplayAttribute { readonly array: Numbers; readonly size: number; readonly normalized?: boolean }
/** 线的 flag：低两位 = 这条边挨着几张面（0、1、2，3 = 三张以上）；LINE_FLAG_SMOOTH = 平滑（曲面在这条边上没有断、也没有结束：挨着两张面 = 法向跨过它是连着的、不是结构线；只挨着一张面 = 后面省略、不是轮廓线）。
 *  平滑工单第 3 刀（2026-12-15）以前另有一位 QUIET（安静的线），和 SMOOTH 判法不一样；两件事收成一个事实之后合成这一位。 */
export const LINE_FLAG_FACES = 3, LINE_FLAG_SMOOTH = 4;
export interface DisplayGeometry {
  /** 三角形，每个三个顶点，不共用顶点：position（3，米，双精度）、normal（3，单精度）。face = 每个三角形来自哪张面（面那张表的行号：对外的身份，同一个行号可以出现在几张画出来的面上）。
   *  下面两格用的是这份几何自己的下标（不是行号）；不给 = 这份几何说不出来（三角形和线不是从同一份表来的：开了细分的定义）。
   *  line（每个顶点一格）= 从这个顶点到三角形里下一个顶点的那条边落在哪段线上：2 × 第几段线 + 哪一侧（0 = 那段线的 w1 那一侧，1 = w2 那一侧）；不是面的边（面里切出来的对角线）= −1。
   *    第几段线：小于 lines.count = lines 里的那一段；不然 = hiddenLines 里的第（它 − lines.count）段。挨着三张以上面的边上「哪一侧」不作数。
   *  polygon（每个三角形一格）= 这个三角形是这份几何里第几张画出来的面（从 0 起连着数）。 */
  readonly tris: { readonly count: number; readonly attributes: Readonly<Record<string, DisplayAttribute>>; readonly face: Int32Array; readonly line?: Int32Array; readonly polygon?: Int32Array };
  /** 三角形按面上的材质槽号分的段（没有槽 = -1）。start、count 的单位是顶点。段按槽号从小到大。 */
  readonly groups: readonly { readonly slot: number; readonly start: number; readonly count: number }[];
  /** 线段，一条没藏的边一段：a、b（各 3，双精度）、w1、w2（各 3：两侧的面里、垂直于这条边往面里的方向）、flag（1，按位，LINE_FLAG_*）、seam（1）。edge = 每段线来自哪条边（边那张表的行号）。 */
  readonly lines: { readonly count: number; readonly attributes: Readonly<Record<string, DisplayAttribute>>; readonly edge: Int32Array };
  /** 藏起来的边，一条一段，样子和 lines 一样。不画、不拾、不算进外框；只给要拓扑的人读（三角形的 line 指得到它：倒角）。和 tris.line 一起给、一起不给。 */
  readonly hiddenLines?: { readonly count: number; readonly attributes: Readonly<Record<string, DisplayAttribute>>; readonly edge: Int32Array };
  /** 点，一个点一格：position（3，米，双精度）。point = 每格是点那张表的哪一行（点的标记的 rows 指的就是这个行号）。上岸表第 104 件。 */
  readonly points: { readonly count: number; readonly attributes: Readonly<Record<string, DisplayAttribute>>; readonly point: Int32Array };
  /** 每张面由哪几条边围成：面 f 的边 = edge[start[f]] 到 edge[start[f + 1] − 1]（边那张表的行号）。不给 = 这种几何说不出来（画风工单第 3 刀之后，2026-12-10）。 */
  readonly faceEdges?: { readonly start: Int32Array; readonly edge: Int32Array };
  /** image_mapping 里的每一行（照语义的名字排好；先后不作数）：这一行的图（不带图 = null）、照角上的哪一列。写的列不在的行不在里面。 */
  readonly imageMapping: readonly DisplayImageRow[];
  /** 上面写到的每一列（列名 → 每个三角形顶点的 UV 坐标，2，单精度；单位和原点是那一行自己说的；NaN = 这个角没有位置）。几行写同一列 = 只带一份。 */
  readonly uvs: Readonly<Record<string, DisplayAttribute>>;
  /** uvs 里每一列各一份：这个顶点的三角形在这一列上占着哪些 texel（4，含两头的整数：X0、Y0、X1、Y1；三个顶点写一样的）。没有位置的面 = 0。
   *  怎么算、里面一点取哪一格 = 小库 src/utilities/texel-range（texel 的映射第 1 刀，2026-12-16）。 */
  readonly uvTexels: Readonly<Record<string, DisplayAttribute>>;
}
/** image_mapping 读出来的一行。 */
export interface DisplayImageRow { readonly name: string; readonly image: Guid | null; readonly uv: string }
/** 总接线递的那份读法：它读哪几个 property（顶上那一层的键）、怎么读成一行一行。 */
export interface DisplayImageMapping { readonly keys: ReadonlySet<string>; read(properties: Readonly<Record<string, unknown>>): readonly DisplayImageRow[] }
/** 做法交的那一份：没有 imageMapping（行不归做法管）。 */
export type DisplayGeometryShape = Omit<DisplayGeometry, "imageMapping">;

/** 一种几何交的做法：一份递进来的只读的表 + 这样东西的三角形（三角形的缓存里那一份）+ 它点名要读的 property 的值（keys 里那几个；没写 = undefined）
 *  → 交给显示的那一份；读不懂 = 原因。只许读递进来的这三样。不抛。
 *  修改器工单第 1 刀（2026-12-07 Claude Fable 5.2）：原来拿读的面和 GUID 自己去读元婴。
 *  uvColumns（绘制工单第 4 刀）：要带上的角上的列（列名）；是角上宽 2 的小数的带进 uvs，别的不带。做法不知道这些列是谁要的。 */
export type DisplayGeometryFrom = (tables: AttributeTables, tris: DerivedTriMesh | string, properties: Readonly<Record<string, unknown>>, uvColumns: readonly string[]) => DisplayGeometryShape | string;
/** 一种几何的那一份：它的三角形缓存 + 它的做法 + 做法自己直接读真相的那几处。
 *  touched：账上这样东西的表和说明写过的这些地方，留着的那一份还对不对（true = 得重算）。只用说做法自己读的（三角形缓存读的由三角形缓存报）。可以多报，不许漏。
 *  keys：做法读的 property（顶上那一层的键）；哪一个被写过 = 重算。 */
export interface DisplayGeometryKind { readonly tris: DerivedTriMeshes; /** 照「回得到存着的那一份」切的三角形缓存（线和点那一半用）。 */ readonly traceableTris: DerivedTriMeshes; readonly from: DisplayGeometryFrom; touched(a: AssetTouched): boolean; readonly keys: ReadonlySet<string>;
  /** 这种几何的定义上「哪个语义 → 哪张图、照哪一列 UV」怎么读（绘制工单第 4 刀；总接线递）。不给 = 没有。 */
  readonly imageMapping?: DisplayImageMapping }

function photoOf(v: DisplayGeometry | string | null): Json {
  if (v === null || typeof v === "string") return v;
  const attrs = (a: Readonly<Record<string, DisplayAttribute>>): Json => Object.keys(a).sort().map((k) => [k, a[k].size, a[k].normalized ? 1 : 0, Array.from(a[k].array)]);
  return { tris: [v.tris.count, attrs(v.tris.attributes), Array.from(v.tris.face), v.tris.line ? Array.from(v.tris.line) : null, v.tris.polygon ? Array.from(v.tris.polygon) : null], groups: v.groups.map((x) => [x.slot, x.start, x.count]),
    lines: [v.lines.count, attrs(v.lines.attributes), Array.from(v.lines.edge)], hiddenLines: v.hiddenLines ? [v.hiddenLines.count, attrs(v.hiddenLines.attributes), Array.from(v.hiddenLines.edge)] : null, points: [v.points.count, attrs(v.points.attributes), Array.from(v.points.point)],
    // UV 里的 NaN（没有位置）拍成一个词：普通 JSON 里没有 NaN
    imageMapping: v.imageMapping.map((r) => [r.name, r.image, r.uv]), uvs: Object.keys(v.uvs).sort().map((k) => [k, v.uvs[k].size, Array.from(v.uvs[k].array, (x) => (Number.isNaN(x) ? "nan" : x))]), uvTexels: attrs(v.uvTexels) };
}

/** 一格一格的行号照来历翻成存着的行号（原地改；做法每次交的是新的数组）。来历 = null = 行原样不动。 */
/** 线是不是棱只认 evaluated sharp_edge（平滑工单第 6 刀，2026-12-15）：粗笼子的线（细分这类不回得到存着的行的步骤之前那一份）上的「平滑」那一位，
 *  照来历问最后那一份里由同一条存着的边长出来的线——有一条是棱 = 棱，都平滑 = 平滑；最后那一份里没有它长出来的线 = 照笼子自己的。
 *  两边的 edge 都已经换成存着的行号（toStoredRows 之后叫）。只动 LINE_FLAG_SMOOTH 那一位。 */
function hardFromFinal(cage: DisplayGeometry["lines"], fin: DisplayGeometry["lines"]): void {
  const cf = cage.attributes.flag?.array as { [i: number]: number; readonly length: number } | undefined, ff = fin.attributes.flag?.array;
  if (!cf || !ff) return;
  const hard = new Map<number, boolean>();
  for (let i = 0; i < fin.count; i++) { const e = fin.edge[i]; if (e >= 0) hard.set(e, (hard.get(e) ?? false) || (ff[i] & LINE_FLAG_SMOOTH) === 0); }
  for (let i = 0; i < cage.count; i++) {
    const h = hard.get(cage.edge[i]);
    if (h !== undefined) cf[i] = h ? cf[i] & ~LINE_FLAG_SMOOTH : cf[i] | LINE_FLAG_SMOOTH;
  }
}
function toStoredRows(rows: Int32Array, origin: Int32Array | null): void {
  if (!origin) return;
  for (let i = 0; i < rows.length; i++) { const r = rows[i]; rows[i] = r >= 0 && r < origin.length ? origin[r] : -1; }
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList };
const TYPE_KEY = GEOMETRY_TYPE_KEY;

/** 一份 document 上交给显示的三角形和线 = 一样派生数据（名单上叫 DisplayGeometry）。一样东西一份。
 *  听谁 = 文档模型（种类那一格、每种做法自己读的 property 和列）+ 每种几何的三角形缓存；怎么派生 = 照种类找做法，三角形经 read 读。没有原地补：动了就从头算。 */
export class DisplayGeometries extends DerivedData<Guid, DisplayGeometry | string | null> {
  readonly #r: AssetReader;
  readonly #attributes: DerivedAttributes;
  readonly #kinds: Readonly<Record<string, DisplayGeometryKind>>;
  constructor(src: Src, attributes: DerivedAttributes, kinds: Readonly<Record<string, DisplayGeometryKind>>) {
    super("DisplayGeometry", src.derived);
    const r = this.#r = src.reader;
    this.#attributes = attributes;
    this.#kinds = kinds;
    const all = Object.values(kinds);
    // 文档模型的 JSON：种类那一格、每种做法点名要读的 property。
    this.listen({ subscribe: () => src.subscribeChanges({ json: true }) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        const j = jsonTouched(a), here = r.has(g);
        // 是不是形状可能变了：留没留着都报（没留着的，记号笔只告诉下游）
        if (j.root || j.keys.has(TYPE_KEY) || !here) { mark(g, here ? "rebuild" : "gone"); continue; }
        if (!mark.kept(g)) continue;
        if (all.some((k) => [...j.keys].some((x) => k.keys.has(x) || !!k.imageMapping?.keys.has(x)))) mark(g, "rebuild");
      }
    });
    // derived attributes 的账（交出去的表哪里写过）：问各种几何的做法读的那几处被写到没有。
    this.listen(attributes.tablesTouched, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        if (!r.has(g)) { mark(g, "gone"); continue; }
        if (!mark.kept(g)) continue;
        if (all.some((k) => k.touched(a))) mark(g, "rebuild");
      }
    });
    for (const tris of new Set(all.flatMap((k) => [k.tris, k.traceableTris]))) {
      this.listen(tris, (keys, mark) => {
        if (keys === "all") { mark.all("rebuild"); return; }
        for (const g of keys) if (mark.kept(g)) mark(g, r.has(g) ? "rebuild" : "gone");
      });
    }
  }
  /** 这样东西是不是形状（登记了的种类；读得懂读不懂都算）。现问，不留。 */
  isShape(g: Guid): boolean { return this.#kind(g) !== undefined; }
  /** 这样东西现在交给显示的那一份；不是形状、读不懂 = null。 */
  geometry(g: Guid): DisplayGeometry | null { const v = this.get(g); return v !== null && typeof v === "object" ? v : null; }

  #kind(g: Guid): DisplayGeometryKind | undefined {
    const type = geometryTypeName(this.#r, g);
    return type !== null && Object.hasOwn(this.#kinds, type) ? this.#kinds[type] : undefined;
  }
  protected compute(asset: Guid, read: DerivedDataRead): DisplayGeometry | string | null {
    const kind = this.#kind(asset);
    if (!kind) return null;
    const doc = this.#r.find(asset, []) as { readonly [k: string]: unknown } | undefined, properties: Record<string, unknown> = {};
    for (const k of kind.keys) properties[k] = doc?.[k];
    // image_mapping 的每一行（读法是递进来的）；行里写到的列交给做法带上
    let rows: readonly DisplayImageRow[] = [];
    if (kind.imageMapping) {
      const own: Record<string, unknown> = {};
      for (const k of kind.imageMapping.keys) own[k] = doc?.[k];
      rows = kind.imageMapping.read(own);
    }
    const a = read(this.#attributes, asset), out = kind.from(a.final, read(kind.tris, asset), properties, [...new Set(rows.map((x) => x.uv))]);
    if (typeof out === "string") return out;
    const imageMapping = rows.filter((x) => Object.hasOwn(out.uvs, x.uv));   // 写的列不在 = 这一行断了，不交
    toStoredRows(out.tris.face, a.origin("final", "face"));
    if (a.traceable === a.final) {
      toStoredRows(out.lines.edge, a.origin("final", "edge")); toStoredRows(out.points.point, a.origin("final", "point"));
      if (out.hiddenLines) toStoredRows(out.hiddenLines.edge, a.origin("final", "edge"));
      return { ...out, imageMapping };
    }
    // 两份表不一样：线和点从「回得到存着的那一份」来
    const cage = kind.from(a.traceable, read(kind.traceableTris, asset), properties, []);
    if (typeof cage === "string") return cage;
    toStoredRows(cage.lines.edge, a.origin("traceable", "edge")); toStoredRows(cage.points.point, a.origin("traceable", "point"));
    hardFromFinal(cage.lines, out.lines);
    // 三角形和线不是同一份表的：三角形的 line 指的是最后那一份自己的线，对不上笼子的线，所以 line、polygon、hiddenLines 都不交（这种几何不倒角）
    return { tris: { count: out.tris.count, attributes: out.tris.attributes, face: out.tris.face }, groups: out.groups, lines: cage.lines, points: cage.points, imageMapping, uvs: out.uvs, uvTexels: out.uvTexels };
  }
  protected photo(v: DisplayGeometry | string | null): Json { return photoOf(v); }
}
