// src/derived-data/display-geometry/index.ts —— 交给显示的三角形和线（DisplayGeometry）：一样东西一份，这份几何自己的坐标。地基里的派生数据，和三角形的缓存（../tri-mesh）、吸附对象（../snap-target）并排。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 96 件；user 11-28：「显示用的几何不应该归自由建模引擎管」，11-29 定：算派生数据）。
//   原来：做法住在编辑引擎里（src/freeform/display-geometry.ts + display.ts），每次问现算、不留、不听变动；「哪几份几何要重拿」是显示入口（src/workpiece-view/scene-source.ts）
//   在元婴上开一本账替它记的。现在：它是一样派生数据——按几何一份，听元婴（它自己直接读的那几处）和三角形的缓存；显示入口只订阅它。
// 这是什么：画的引擎要的那一份——每个三角形三个不共用的顶点（位置、扇内法向）、照材质槽分的段、每条边一段线（两头、两侧往里的方向、旗、缝）、每个点一格（位置），外加每个三角形来自哪张面、每段线来自哪条边、每格点是哪一行。
//   edited 2026-11-29 by Claude Opus 5.5（上岸表第 104 件）：加上点。画不画、画成什么样由标记和画风定，这里每份几何都带上全部活着的点。
//   不进文件、不进撤销记录；名单上叫 DisplayGeometry，随时能扔。拾取读的也是它（经显示入口）：点得中的 = 画出来的（开了细分的定义除外，见下面 2026-12-08 那一条）。
// 样子在这里定（和画的引擎的接口 src/minccino/contract/scene-source.ts 的 PoolGeometry 形状相同，结构上对得上）：这个目录不 import 任何一家系统，也不 import 画的引擎。
// 这个文件不 import 做法（不认识任何一种几何的表）；「多边形网格怎么变成它」= ./from-mesh.ts。哪几种几何、各用哪份做法 = ../of-document.ts。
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
//   三角形读「最后那一份」（光滑的形状），线和点读「回得到存着的那一份」（粗笼子的线框：点得中、吸得到的就是这一份）。做法各叫一次，这里各取一半。
//   两份表是同一个对象的（没有修改器、只有 mirror）照旧只叫一次。所以开了细分的定义：画的面是光滑的，画的线和点、吸得到的、点得中的是粗的那一份。

type Numbers = Float32Array | Float64Array | Uint8Array;
/** 一个属性：每顶点（或每段线）size 格。 */
export interface DisplayAttribute { readonly array: Numbers; readonly size: number; readonly normalized?: boolean }
export interface DisplayGeometry {
  /** 三角形，每个三个顶点，不共用顶点：position（3，米，双精度）、normal（3，单精度）。face = 每个三角形来自哪张面（面那张表的行号）。 */
  readonly tris: { readonly count: number; readonly attributes: Readonly<Record<string, DisplayAttribute>>; readonly face: Int32Array };
  /** 三角形按面上的材质槽号分的段（没有槽 = -1）。start、count 的单位是顶点。段按槽号从小到大。 */
  readonly groups: readonly { readonly slot: number; readonly start: number; readonly count: number }[];
  /** 线段，一条边一段：a、b（各 3，双精度）、w1、w2（各 3）、flag（1）、seam（1）。edge = 每段线来自哪条边（边那张表的行号）。 */
  readonly lines: { readonly count: number; readonly attributes: Readonly<Record<string, DisplayAttribute>>; readonly edge: Int32Array };
  /** 点，一个点一格：position（3，米，双精度）。point = 每格是点那张表的哪一行（点的标记的 rows 指的就是这个行号）。上岸表第 104 件。 */
  readonly points: { readonly count: number; readonly attributes: Readonly<Record<string, DisplayAttribute>>; readonly point: Int32Array };
}

/** 一种几何交的做法：一份递进来的只读的表 + 这样东西的三角形（三角形的缓存里那一份）+ 它点名要读的 property 的值（keys 里那几个；没写 = undefined）
 *  → 交给显示的那一份；读不懂 = 原因。只许读递进来的这三样。不抛。
 *  修改器工单第 1 刀（2026-12-07 Claude Fable 5.2）：原来拿读的面和 GUID 自己去读元婴。 */
export type DisplayGeometryFrom = (tables: AttributeTables, tris: DerivedTriMesh | string, properties: Readonly<Record<string, unknown>>) => DisplayGeometry | string;
/** 一种几何的那一份：它的三角形缓存 + 它的做法 + 做法自己直接读真相的那几处。
 *  touched：账上这样东西的表和说明写过的这些地方，留着的那一份还对不对（true = 得重算）。只用说做法自己读的（三角形缓存读的由三角形缓存报）。可以多报，不许漏。
 *  keys：做法读的 property（顶上那一层的键）；哪一个被写过 = 重算。 */
export interface DisplayGeometryKind { readonly tris: DerivedTriMeshes; /** 照「回得到存着的那一份」切的三角形缓存（线和点那一半用）。 */ readonly traceableTris: DerivedTriMeshes; readonly from: DisplayGeometryFrom; touched(a: AssetTouched): boolean; readonly keys: ReadonlySet<string> }

function photoOf(v: DisplayGeometry | string | null): Json {
  if (v === null || typeof v === "string") return v;
  const attrs = (a: Readonly<Record<string, DisplayAttribute>>): Json => Object.keys(a).sort().map((k) => [k, a[k].size, a[k].normalized ? 1 : 0, Array.from(a[k].array)]);
  return { tris: [v.tris.count, attrs(v.tris.attributes), Array.from(v.tris.face)], groups: v.groups.map((x) => [x.slot, x.start, x.count]),
    lines: [v.lines.count, attrs(v.lines.attributes), Array.from(v.lines.edge)], points: [v.points.count, attrs(v.points.attributes), Array.from(v.points.point)] };
}

/** 一格一格的行号照来历翻成存着的行号（原地改；做法每次交的是新的数组）。来历 = null = 行原样不动。 */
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
        if (all.some((k) => [...j.keys].some((x) => k.keys.has(x)))) mark(g, "rebuild");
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
    const a = read(this.#attributes, asset), out = kind.from(a.final, read(kind.tris, asset), properties);
    if (typeof out === "string") return out;
    toStoredRows(out.tris.face, a.origin("final", "face"));
    if (a.traceable === a.final) { toStoredRows(out.lines.edge, a.origin("final", "edge")); toStoredRows(out.points.point, a.origin("final", "point")); return out; }
    // 两份表不一样：线和点从「回得到存着的那一份」来
    const cage = kind.from(a.traceable, read(kind.traceableTris, asset), properties);
    if (typeof cage === "string") return cage;
    toStoredRows(cage.lines.edge, a.origin("traceable", "edge")); toStoredRows(cage.points.point, a.origin("traceable", "point"));
    return { tris: out.tris, groups: out.groups, lines: cage.lines, points: cage.points };
  }
  protected photo(v: DisplayGeometry | string | null): Json { return photoOf(v); }
}
