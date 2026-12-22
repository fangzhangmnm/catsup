// src/derived-data/tri-mesh/index.ts —— 三角形的缓存 derivedTriMesh：一项中间的服务（上岸表第 10 件；名字 user 11-27 定的，总账 1.885）。
// created 2026-11-28 by Claude Fable 5.2（user 11-28：「三角形的缓存：显示、吸附、拾取共用一份，只挪点时只补碰到的面」；同日「搬，是一个独立的模块，你看一下大局图应该放哪里，还记得我们说的中间层和官僚吗」）。
//
// 这是什么：一样东西的几何「切好的样子」——点在哪（米）、每张面的一段角（外圈和洞）、每张面的法向、每张面的三角形。从真相算出来，不进文件、不进撤销记录。
//   显示、吸附对象都从它出；拾取读的是吸附对象。清单里没有「有新造的行」的步骤的定义（没有修改器、只有 mirror）只切一份：画出来的 = 吸得到的 = 点得中的。
//   开了细分的定义切两份（修改器工单第 6 刀，2026-12-08）：显示的三角形读照「最后那一份」切的（光滑的），吸附对象、显示的线和点读照「回得到存着的那一份」切的（粗笼子）——
//   画的面和点得中、吸得到的不再是同一份。
//
// 放在哪、为什么（照 user 11-23 的分法）：它不是哪个建模部门自己的东西，是好几家读的人共用的服务，所以单独一个目录，在大局图「读的一侧」那一排。
//   · 服务（这里）管：交出去的样子长什么样（DerivedTriMesh）；每样东西留一份；听元婴的账；什么时候整份重算、什么时候叫部门补；登名单、拍照对账；东西不在了放掉。
//   · 部门交一份插座（TriMeshKind，三件事）：怎么从头切；账上写过的这些算「没关系 / 能补 / 得重来」哪一种；能补时怎么原地补。
//     多边形网格的那一份 = ./from-mesh.ts（上岸表第 63 件搬出编辑引擎；这个文件不 import 它）。硬表面的做法 = ./from-planar-brep.ts。两种做法共用读圈、换算和补算，按类型选切法。
//   · 这里不认识任何一种几何：不知道表里有哪几列、不知道底座、不知道怎么切面。也不知道编辑态、手势、撤销、戳。
//   · 没有总调度、没有登记处：哪个部门要用，就拿自己的插座开一份（名单上一种几何一行，叫 DerivedTriMesh:<种类>）。
//     「什么时候扔」登在名单上（随时能扔）；以后管装卸和性能的那一套从名单上看得到它，不用到这里面来找。
//
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 63 件）：从 src/derived-tri-mesh 搬到 src/derived-data/tri-mesh（user 同日定的目录规矩：src/derived-data/<一样派生数据>/，缓存本身和它的做法住一起），内容没动。
//
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 76 件，user：「三角形的缓存你一起做同意」）：接上派生数据的基类（../base.ts）。
//   取账、记脏、问到时补还是重算、登名单、两张照片、关订阅，都归基类；这里只剩两件事：听文档模型的表（账上写过的交给插座判轻重）、怎么派生（叫插座的 build / patch）。
//   对外的样子（DerivedTriMesh、TriMeshKind、DerivedTriMeshes、openDerivedTriMeshes 的参数）没变，只有 src 上开账的口跟着元婴改了名（cursor → subscribeChanges）。
//
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 78 件）：交出去的就是那一样派生数据本身（DerivedTriMeshes = 基类的一个实例），不再包一层。
//   所以别的派生数据（吸附对象）能拿它当输入：订阅它（subscribe）、算的时候经基类的 read 读它——「留着的 / 从头算的」由基类分，不再手递。
//   多露的 fresh 拿掉了（从头算一份 = 基类的 fromScratch）。部门补的时候用的东西（state）不再和样子包在一起留，改成在这里按样子记着（WeakMap），读的人看不到。
//
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 111 件）：不再听部件图的细账；放不放由外面叫基类的 releaseUnless（照问法放），这里只保新鲜。
//
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀）：上游从「文档模型的表」换成 derived attributes（../derived-attributes）。
//   插座的 build / patch 不再拿读的面和 GUID 自己去读元婴，改成吃一份递进来的只读的表（它不知道这份表是存着的还是算出来的）；
//   听的账 = derived attributes 往下传的那一本（交出去的表哪里写过），所以「只挪点时只补碰到的面」照旧。
//
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）：一种几何可以开两份——读 derived attributes 的「最后那一份」的（显示用），和读「回得到存着的那一份」的（吸附对象用）。
//   一样东西的两份表是同一个对象时（没有「有新造的行」的步骤：没有修改器、只有 mirror）：第二份不另切，直接交第一份留着的那一份（shareWith），只切一次，
//   两份表不一样 = 清单里有细分（第 6 刀，2026-12-08 做了）：两个缓存各切各的。
//
// edited 2026-12-22 by Claude Code（BRep 工单第 23 刀）：账订到行（元婴的行级订阅的第一个用户）。只挪点时补只看报来的那几个点，不再把全部点比一遍；
//   报不出是哪几个（太多）= 照旧全部比。取一次账到真的补之间可能又取过几次，报来的点在这里攒着（#moved）。
//
// 读的人只有一个问法 get(g)。问到才补，不问不花。
// 交出去的东西（DerivedTriMesh）下一次写表之后就可能被原地改掉：拿到就用，不留着。
import { NO_AREA, ringTwiceArea } from "../../utilities/place-on-canvas/index.ts";
import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { unionRows } from "../touched-rows.ts";
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";

/** 一样网格切好的样子。数组照表的行号排（点、面），一张面的东西在它自己那一段里。只读。 */
export interface DerivedTriMesh {
  /** 点表、面表各有几行（含一步当中暂时死着的行）。 */
  readonly pointRows: number;
  readonly faceRows: number;
  /** 点在哪（米），三个一组，照点的行号。死着的行 = 0（不许读）。 */
  readonly position: Float64Array;
  /** 面 f 的角（外圈在先）= 第 ringStart[f] 到 ringStart[f + 1] 格（照先后，从这张面的第一个角起）：ringCorner = 角的行，ringPoint = 那个角的点的行。死着的面 = 空。 */
  readonly ringStart: Int32Array;
  readonly ringCorner: Int32Array;
  readonly ringPoint: Int32Array;
  /** 面 f 的洞首是 holeAt[firstHole[f]..firstHole[f+1])，值是整份角数组的下标。没洞的缓存省略这两列。 */
  readonly firstHole?: Int32Array;
  readonly holeAt?: Int32Array;
  /** 面 f 的单位法向，朝向随外圈。三个一组。不到三个角、面积是零 = 0 0 0。 */
  readonly normal: Float64Array;
  /** 面 f 的三角形 = 从第 triStart[f] 个起的 triCount[f] 个（位子按「角数 + 两倍洞数 − 2」留，没切出来的位子不许读）。
   *  一个三角形 = tri 里连着的三格，每格是本面角序中的位置 j（相对这张面的第一个角）：它的角 = ringCorner[ringStart[f] + j]，它的点 = ringPoint[ringStart[f] + j]。
   *  绕向 = 这张面的绕向。面积是零、切不开的面 triCount = 0。 */
  readonly triStart: Int32Array;
  readonly triCount: Int32Array;
  readonly tri: Int32Array;
}

/** 依次交外圈和各洞在 ringCorner / ringPoint 中的左闭右开范围。空面不访问。 */
export function forEachFaceRing(mesh: DerivedTriMesh, face: number, visit: (start: number, end: number) => void): void {
  let start = mesh.ringStart[face];
  const end = mesh.ringStart[face + 1];
  if (start === end) return;
  if (mesh.firstHole && mesh.holeAt) {
    for (let i = mesh.firstHole[face]; i < mesh.firstHole[face + 1]; i++) {
      const next = mesh.holeAt[i];
      visit(start, next);
      start = next;
    }
  }
  visit(start, end);
}

/** 角的画布坐标逐圈闭合。只取合计面积的绝对值，任一无效角使整张面没有位置。 */
export function faceHasCanvasPlace(mesh: DerivedTriMesh, uv: ArrayLike<number>, face: number): boolean {
  let twice = 0;
  forEachFaceRing(mesh, face, (a, b) => { twice += ringTwiceArea(uv, mesh.ringCorner, a, b - a); });
  return Number.isFinite(twice) && Math.abs(twice) / 2 >= NO_AREA;
}


/** 一个三角形的缓存读 derived attributes 的哪一份表。 */
export type TriMeshReads = "final" | "traceable";

/** 账上写过的东西对一份留着的三角形算哪一种：clean = 没关系；patch = 能原地补；rebuild = 得从头算。 */
export type TriMeshDirt = "clean" | "patch" | "rebuild";

/** 一个部门交的插座：它那一种几何怎么变成 DerivedTriMesh。S = 部门算的时候顺手留下、只有它自己补的时候用的东西（服务不看）。
 *  三个函数抛了都不要紧：build 抛 = 读不懂（原因 = 那个错）；patch 抛 = 当作补不了，服务从头算。 */
export interface TriMeshKind<S> {
  /** 从递进来的表从头算一份。读不懂 = 原因那一句。只许读这份表。 */
  build(tables: AttributeTables): { readonly mesh: DerivedTriMesh; readonly state: S } | string;
  /** 账上这样东西写过的这些地方，对留着的那一份算哪一种。可以往重里报，不许往轻里报。 */
  touched(a: AssetTouched): TriMeshDirt;
  /** touched 说 patch 的那一笔账里，可能挪过的是哪几个点（点表的行号，升序、不重）。null = 说不出，补的时候全部看。 */
  movedPoints(a: AssetTouched): Int32Array | null;
  /** 照递进来的表现在的样子原地补 mesh（和 state）。补完必须和 build 从头算的一样。补不了 = false。
   *  points = 上一次算好（补好）以来可能挪过的点：只会多，不会漏，可能有超出点表的行号；null = 全部看。 */
  patch(tables: AttributeTables, mesh: DerivedTriMesh, state: S, points: Int32Array | null): boolean;
}

/** 一份文档里一种几何的三角形缓存 = 一样派生数据（基类的实例）。get(g) = 这样东西现在的（读不懂 = 原因那一句）；
 *  别的派生数据拿它当输入 = listen(它, …)，算的时候 read(它, g)；close() = 关。 */
export type DerivedTriMeshes = DerivedData<Guid, DerivedTriMesh | string>;

/** 拍成普通 JSON（名单拍照用）：只拍读的人读得到的（没切出来的位子不拍）。 */
function photo(v: DerivedTriMesh | string): Json {
  if (typeof v === "string") return { unreadable: v };
  const a = (x: ArrayLike<number>): number[] => Array.from(x), tri: number[] = [];
  for (let f = 0; f < v.faceRows; f++) for (let i = 3 * v.triStart[f], e = i + 3 * v.triCount[f]; i < e; i++) tri.push(v.tri[i]);
  return { pointRows: v.pointRows, faceRows: v.faceRows, position: a(v.position), ringStart: a(v.ringStart), ringCorner: a(v.ringCorner), ringPoint: a(v.ringPoint),
    ...(v.firstHole && v.holeAt ? { firstHole: a(v.firstHole), holeAt: a(v.holeAt) } : {}),
    normal: a(v.normal), triStart: a(v.triStart), triCount: a(v.triCount), tri };
}

const whyOf = (e: unknown): string => `internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`;

const NO_POINTS = new Int32Array(0);
/** 一种几何的三角形缓存 = 一样派生数据：一样东西一份。听谁 = derived attributes 的账；怎么派生 = 部门的插座吃 derived attributes 交的表。 */
class TriMeshes<S> extends DerivedData<Guid, DerivedTriMesh | string> {
  readonly #attributes: DerivedAttributes;
  readonly #kind: TriMeshKind<S>;
  /** 每份切好的样子 → 部门算它的时候顺手留下、补的时候用的东西。样子没人拿着了，这一条跟着没。 */
  readonly #state = new WeakMap<DerivedTriMesh, S>();
  /** 记成 patch、还没补的那几份：可能挪过的点（null = 说不出）。补的时候取走；重算了没取走的留着只是多看几个点，补的那一头不认多出来的。 */
  readonly #moved = new Map<Guid, Int32Array | null>();
  readonly #which: TriMeshReads;
  readonly #shareWith: DerivedTriMeshes | null;
  constructor(name: string, src: { readonly reader: Pick<AssetReader, "has">; readonly derived: DerivedDataList }, attributes: DerivedAttributes, kind: TriMeshKind<S>, which: TriMeshReads, shareWith: DerivedTriMeshes | null) {
    super(name, src.derived);
    const r = src.reader;
    this.#attributes = attributes;
    this.#kind = kind;
    this.#which = which;
    this.#shareWith = shareWith;
    // 交的可能就是 shareWith 留着的那一份：它动过，这里跟着重新问
    if (shareWith) this.listen(shareWith, (keys, mark) => {
      if (keys === "all") { mark.all("rebuild"); return; }
      for (const g of keys) if (mark.kept(g)) mark(g, r.has(g) ? "rebuild" : "gone");
    });
    this.listen({ subscribe: () => attributes.tablesTouched.subscribe({ rows: true }) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        if (!mark.kept(g)) { this.#moved.delete(g); continue; }
        if (!r.has(g)) { this.#moved.delete(g); mark(g, "gone"); continue; }
        let d: TriMeshDirt;
        try {
          d = kind.touched(a);
          if (d === "patch") this.#moved.set(g, unionRows(this.#moved.has(g) ? this.#moved.get(g)! : NO_POINTS, kind.movedPoints(a)));
        } catch { d = "rebuild"; }
        mark(g, d);
      }
    });
  }
  protected compute(g: Guid, read: DerivedDataRead): DerivedTriMesh | string {
    try {
      const a = read(this.#attributes, g);
      if (this.#shareWith && a[this.#which] === a.final) return read(this.#shareWith, g);
      const b = this.#kind.build(a[this.#which]);
      if (typeof b === "string") return b;
      this.#state.set(b.mesh, b.state);
      return b.mesh;
    } catch (e) { return whyOf(e); }
  }
  protected patch(g: Guid, mesh: DerivedTriMesh | string, read: DerivedDataRead): boolean {
    const points = this.#moved.get(g) ?? null;
    this.#moved.delete(g);
    if (typeof mesh === "string" || !this.#state.has(mesh)) return false;
    try { return this.#kind.patch(read(this.#attributes, g)[this.#which], mesh, this.#state.get(mesh)!, points); } catch { return false; }
  }
  protected photo(v: DerivedTriMesh | string): Json { return photo(v); }
}

/** 开这份文档里 kindName 这一种几何的三角形缓存（名单上叫 DerivedTriMesh:<kindName>；读回得到存着的那一份的叫 DerivedTriMesh:<kindName>:traceable；名字重了 = 抛）。随时能扔。
 *  src = 文档（「这样东西还在不在」、名单）；attributes = 这份文档的 derived attributes（表和账都从它来）。
 *  which = 读 derived attributes 的哪一份表；shareWith = 读最后那一份的那个缓存：这样东西的两份表是同一个对象时直接交它留着的，不另切。 */
export function openDerivedTriMeshes<S>(src: { readonly reader: Pick<AssetReader, "has">; readonly derived: DerivedDataList }, attributes: DerivedAttributes, kindName: string, kind: TriMeshKind<S>,
  which: TriMeshReads = "final", shareWith: DerivedTriMeshes | null = null): DerivedTriMeshes {
  return new TriMeshes(`DerivedTriMesh:${kindName}${which === "final" ? "" : `:${which}`}`, src, attributes, kind, which, shareWith);
}
