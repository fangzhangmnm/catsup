// src/derived-data/tri-mesh/index.ts —— 三角形的缓存 derivedTriMesh：一项中间的服务（上岸表第 10 件；名字 user 11-27 定的，总账 1.885）。
// created 2026-11-28 by Claude Fable 5.2（user 11-28：「三角形的缓存：显示、吸附、拾取共用一份，只挪点时只补碰到的面」；同日「搬，是一个独立的模块，你看一下大局图应该放哪里，还记得我们说的中间层和官僚吗」）。
//
// 这是什么：一样东西的几何「切好的样子」——点在哪（米）、每张面的一圈角、每张面的法向、每张面的三角形。从真相算出来，不进文件、不进撤销记录。
//   显示、能吸的样子都从这一份出；拾取读的是能吸的样子，跟着共用。所以：画出来的 = 吸得到的 = 点得中的。
//
// 放在哪、为什么（照 user 11-23 的分法）：它不是哪个建模部门自己的东西，是好几家读的人共用的服务，所以单独一个目录，在大局图「读的一侧」那一排。
//   · 服务（这里）管：交出去的样子长什么样（DerivedTriMesh）；每样东西留一份；听元婴的账；什么时候整份重算、什么时候叫部门补；登名单、拍照对账；东西不在了放掉。
//   · 部门交一份插座（TriMeshKind，三件事）：怎么从头切；账上写过的这些算「没关系 / 能补 / 得重来」哪一种；能补时怎么原地补。
//     多边形网格的那一份 = ./from-mesh.ts（上岸表第 63 件搬出编辑引擎；这个文件不 import 它）。硬表面接回来时交它自己的一份，样子是同一种、内容各算各的（总账 1.885「两个都用这个」）。
//   · 这里不认识任何一种几何：不知道表里有哪几列、不知道底座、不知道怎么切面。也不知道编辑态、手势、撤销、戳。
//   · 没有总调度、没有登记处：哪个部门要用，就拿自己的插座开一份（名单上一种几何一行，叫 DerivedTriMesh:<种类>）。
//     「什么时候扔」登在名单上（随时能扔）；以后管装卸和性能的那一套从名单上看得到它，不用到这里面来找。
//
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 63 件）：从 src/derived-tri-mesh 搬到 src/derived-data/tri-mesh（user 同日定的目录规矩：src/derived-data/<一样派生数据>/，缓存本身和它的做法住一起），内容没动。
//
// 读的人只有一个问法 get(g)（外加别人拍「从头算的」照片用的 fresh(g)）。问到才补，不问不花。
// 交出去的东西（DerivedTriMesh）下一次写表之后就可能被原地改掉：拿到就用，不留着。
import type { AssetCursor, AssetReader, AssetTouched, Guid } from "../../../lib/asset-workpiece/index.ts";
import type { Json } from "../../../lib/undo/index.ts";

/** 一样网格切好的样子。数组照表的行号排（点、面），一张面的东西在它自己那一段里。只读。 */
export interface DerivedTriMesh {
  /** 点表、面表各有几行（含一步当中暂时死着的行）。 */
  readonly pointRows: number;
  readonly faceRows: number;
  /** 点在哪（米），三个一组，照点的行号。死着的行 = 0（不许读）。 */
  readonly position: Float64Array;
  /** 面 f 的一圈 = 第 ringStart[f] 到 ringStart[f + 1] 格（照先后，从这张面的第一个角起）：ringCorner = 角的行，ringPoint = 那个角的点的行。死着的面 = 空。 */
  readonly ringStart: Int32Array;
  readonly ringCorner: Int32Array;
  readonly ringPoint: Int32Array;
  /** 面 f 的法向（一圈点的 Newell 法向，归一），三个一组。不到三个角、面积是零 = 0 0 0。 */
  readonly normal: Float64Array;
  /** 面 f 的三角形 = 从第 triStart[f] 个起的 triCount[f] 个（位子按「角数 − 2」留，没切出来的位子不许读）。
   *  一个三角形 = tri 里连着的三格，每格是环上的位置 j（相对这张面的第一个角）：它的角 = ringCorner[ringStart[f] + j]，它的点 = ringPoint[ringStart[f] + j]。
   *  绕向 = 这张面的绕向。面积是零、切不开的面 triCount = 0。 */
  readonly triStart: Int32Array;
  readonly triCount: Int32Array;
  readonly tri: Int32Array;
}

/** 账上写过的东西对一份留着的三角形算哪一种：clean = 没关系；patch = 能原地补；rebuild = 得从头算。 */
export type TriMeshDirt = "clean" | "patch" | "rebuild";

/** 一个部门交的插座：它那一种几何怎么变成 DerivedTriMesh。S = 部门算的时候顺手留下、只有它自己补的时候用的东西（服务不看）。
 *  三个函数抛了都不要紧：build 抛 = 读不懂（原因 = 那个错）；patch 抛 = 当作补不了，服务从头算。 */
export interface TriMeshKind<S> {
  /** 从真相从头算一份。读不懂 = 原因那一句。只许读这样东西算改过的地方。 */
  build(r: AssetReader, g: Guid): { readonly mesh: DerivedTriMesh; readonly state: S } | string;
  /** 账上这样东西写过的这些地方，对留着的那一份算哪一种。可以往重里报，不许往轻里报。 */
  touched(a: AssetTouched): TriMeshDirt;
  /** 照现在的真相原地补 mesh（和 state）。补完必须和 build 从头算的一样。补不了 = false。 */
  patch(r: AssetReader, g: Guid, mesh: DerivedTriMesh, state: S): boolean;
}

/** 一份文档里一种几何的三角形缓存。get = 这样东西现在的（读不懂 = 原因那一句）；fresh = 不看留着的、从真相从头算一份（别人拍「从头算的」照片时用）。 */
export interface DerivedTriMeshes {
  get(g: Guid): DerivedTriMesh | string;
  fresh(g: Guid): DerivedTriMesh | string;
  close(): void;
}

/** 拍成普通 JSON（名单拍照用）：只拍读的人读得到的（没切出来的位子不拍）。 */
function photo(v: DerivedTriMesh | string): Json {
  if (typeof v === "string") return { unreadable: v };
  const a = (x: ArrayLike<number>): number[] => Array.from(x), tri: number[] = [];
  for (let f = 0; f < v.faceRows; f++) for (let i = 3 * v.triStart[f], e = i + 3 * v.triCount[f]; i < e; i++) tri.push(v.tri[i]);
  return { pointRows: v.pointRows, faceRows: v.faceRows, position: a(v.position), ringStart: a(v.ringStart), ringCorner: a(v.ringCorner), ringPoint: a(v.ringPoint),
    normal: a(v.normal), triStart: a(v.triStart), triCount: a(v.triCount), tri };
}

const whyOf = (e: unknown): string => `internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`;
const RANK: Readonly<Record<TriMeshDirt, number>> = { clean: 0, patch: 1, rebuild: 2 };

/** 名单上的一行（形状照 document 的名单收的那一个写）。 */
interface Row { rebuild(): void; readonly fault: null; readonly loadBearing: boolean; readonly discard: "anytime"; snapshot(): Json; scratch(): Json }
/** 开这份文档里 kindName 这一种几何的三角形缓存：一种只开一次（名单上叫 DerivedTriMesh:<kindName>，名字重了 = 抛）。不承重：规矩和写之前都不问它。随时能扔。
 *  src = 注册单的 derived 钩子拿到的那个（读的面、开账、名单）。 */
export function openDerivedTriMeshes<S>(src: {
  readonly reader: AssetReader;
  cursor(want: { readonly tables?: boolean }): AssetCursor;
  readonly derived: { add(name: string, row: Row): () => void };
}, kindName: string, kind: TriMeshKind<S>): DerivedTriMeshes {
  type Built = { readonly mesh: DerivedTriMesh; readonly state: S } | string;
  /** 留着的一份，和账上记着、还没补的。 */
  interface Kept { built: Built; dirt: TriMeshDirt }
  const r = src.reader, kept = new Map<Guid, Kept>(), book = src.cursor({ tables: true });
  const build = (g: Guid): Built => { try { return kind.build(r, g); } catch (e) { return whyOf(e); } };
  const meshOf = (b: Built): DerivedTriMesh | string => (typeof b === "string" ? b : b.mesh);
  /** 把账翻成每样留着的东西身上的 dirt；不在了的放掉。 */
  const drain = (): void => {
    const touched = book.take();
    if (!touched) return;
    for (const [g, a] of touched) {
      const k = kept.get(g);
      if (!k) continue;
      if (!r.has(g)) { kept.delete(g); continue; }
      let d: TriMeshDirt;
      try { d = kind.touched(a); } catch { d = "rebuild"; }
      if (RANK[d] > RANK[k.dirt]) k.dirt = d;
    }
  };
  const get = (g: Guid): DerivedTriMesh | string => {
    drain();
    let k = kept.get(g);
    if (k && k.dirt === "patch") {
      let ok = false;
      const b = k.built;
      if (typeof b !== "string") { try { ok = kind.patch(r, g, b.mesh, b.state); } catch { ok = false; } }
      k.dirt = ok ? "clean" : "rebuild";
    }
    if (!k || k.dirt !== "clean") { k = { built: build(g), dirt: "clean" }; kept.set(g, k); }
    return meshOf(k.built);
  };
  const fresh = (g: Guid): DerivedTriMesh | string => meshOf(build(g));
  const shot = (pick: (g: Guid) => DerivedTriMesh | string): Json => {
    drain();
    const out: Record<string, Json> = {};
    for (const g of [...kept.keys()].sort()) out[g] = photo(pick(g));
    return out;
  };
  const name = `DerivedTriMesh:${kindName}`;
  const remove = src.derived.add(name, {
    rebuild: () => kept.clear(), fault: null, loadBearing: false, discard: "anytime",
    snapshot: () => shot(get),
    scratch: () => shot(fresh),
  });
  let open = true;
  const need = (what: string): void => { if (!open) throw new Error(`${name} is closed (${what})`); };
  return {
    get: (g) => { need("get"); return get(g); },
    fresh,
    close: () => { if (!open) return; open = false; book.close(); remove(); kept.clear(); },
  };
}
