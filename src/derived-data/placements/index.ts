// src/derived-data/placements/index.ts —— 摆放表：场景里摆了哪几份、各是哪份几何、画不画、能不能选（上岸表第 79 件）。
// created 2026-11-29 by Claude Fable 5.2。
// user 11-29：「吸附和拾取应该也有层的规则。首先看不见的肯定不拾取，其次看得见但是锁定选择的也不拾取，但是可以吸附」
//   「点不中但是可见的当然挡」「所以也许点不中的在算法上也是拾取，只不过最后把选择拒了」
//   「锁定选择我还没设计ux，但是可以先记账wishlist，然后口开好。层和物体都有规则，数据结构和存档都留好。只是ux先不接线」「字段可以，然后层也加一样名字，统一的字段」。
// 这是什么：一个根一份，地基里的派生数据（接 ../base.ts），不进文件、不进撤销，随时能扔。它回答「场景里摆了什么」，不认识吸附、拾取、相机、现在在哪一层、哪样东西是形状。
//   「一行画不画、能不能选」的规矩只写在这个文件里（rowMask / whyNot）；显示、吸附、拾取都从这里拿，自己不判。
// 规矩：
//   · 画（DRAWN）= 没藏（一路传下来）、从它往上到根每一行的层眼睛都开着、找得到。绕回来的那一行自己照画（下面没有行）。
//   · 能选（SELECTABLE）= 它和它上面每一级都没锁定选择（property select_locked，实例表的 selectLocked 那一列），并且从它往上到根每一行的层都没锁定选择
//     （层那样东西自己的 select_locked，同一个 property 名）。不能选的照样画、照样吸得到、照样挡后面的：拾取照常算，把这一位带出去，由选的那一步拒。
//   · 「不能改」（property locked）不归这里：那是工具改不改，实例表上现成的一列，读的人自己问表。
// 两种问法（同一条规矩的两种分组；键 = 几何的 GUID，或者 SCENE）：
//   · ofAsset(几何)：这份几何画的那几行，先后照实例表交的（稳定：一行活着时相对别的行不变）。显示用——只有动过的几何算动过。
//   · scene()：全场每一行（画不画都在），照从根往下走的先后（深度优先、孩子照部件的先后），每行一个掩码。下游（吸附的世界）用。
//   在哪（矩阵）、路径不抄：读的人拿行号问实例表（table）。
// 听谁：① 实例表的账（生 / 死 / 变了的行：它们摆的那份几何 + 全场；变了的行下面整枝的几何也算——上面换了层，下面自己那一行没变、画不画却可能变）；
//   ② 层的眼睛（壳更新的参数 eyes；壳 set 一个新的问法 = 全部重算）；③ 文档模型里被问过「锁没锁选择」的那几样层（写过 = 全部重算）。
// 没留着的几何也报给下游（基类的记号笔）：新冒出来的一份几何，画的引擎从来没问过，照样要知道。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { SELECT_LOCKED, selectLockedOf, type OccurrenceChanges, type OccurrenceId, type Occurrences } from "../../document-model/expansion/index.ts";
import { DerivedData, DerivedDataInputParameter, type DerivedDataList, type DerivedDataMark } from "../base.ts";

/** 掩码的两位。 */
export const DRAWN = 1, SELECTABLE = 2;
/** 全场那一份的键（几何的键 = 它的 GUID）。 */
export const SCENE = null;
export type PlacementsKey = Guid | typeof SCENE;
/** 这一层的眼睛开着吗（壳递进来）。 */
export type EyeOpen = (layer: Guid) => boolean;

/** 一份几何画的那几行。 */
export interface AssetPlacements { readonly rows: readonly OccurrenceId[] }
/** 全场：每一行（照走的先后）和它的掩码（DRAWN | SELECTABLE）。 */
export interface ScenePlacements { readonly count: number; readonly rows: readonly OccurrenceId[]; readonly mask: Uint8Array }

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList; occurrences(root: Guid): Occurrences };
type Table = Occurrences;
const ALL_OPEN: EyeOpen = () => true;
const NONE: AssetPlacements = Object.freeze({ rows: Object.freeze([]) as readonly OccurrenceId[] });

// ───── 规矩（只写这一处）
/** 从 id 往上到根：层的眼睛是不是都开着、层是不是都没锁选择。 */
function layersAbove(t: Table, id: OccurrenceId, eyeOpen: EyeOpen, layerLocked: (layer: Guid) => boolean): { eyes: boolean; free: boolean } {
  let eyes = true, free = true;
  for (let p: OccurrenceId | null = id; p !== null && (eyes || free); p = t.parent(p)) {
    const l = t.layer(p);
    if (l === null) continue;
    if (eyes && !eyeOpen(l)) eyes = false;
    if (free && layerLocked(l)) free = false;
  }
  return { eyes, free };
}
/** 一行的掩码：eyes / free = 它和它上面每一行的层的眼睛都开着 / 都没锁选择。 */
function rowMask(t: Table, id: OccurrenceId, eyes: boolean, free: boolean): number {
  return (!t.hidden(id) && eyes && !t.missing(id) ? DRAWN : 0) | (!t.selectLocked(id) && free ? SELECTABLE : 0);
}
/** 一行为什么不画：藏着（一路传下来）、或者往上有一行的层眼睛关着 = "hidden"；找不到 = "missing"；画 = null。 */
function whyNot(t: Table, id: OccurrenceId, eyes: boolean): "hidden" | "missing" | null {
  return t.hidden(id) || !eyes ? "hidden" : t.missing(id) ? "missing" : null;
}

/** 一个根的摆放表。 */
export class Placements extends DerivedData<PlacementsKey, AssetPlacements | ScenePlacements> {
  /** 哪个根。 */
  readonly root: Guid;
  /** 这个根的实例表：矩阵、路径、锁这些读的人拿行号问它。 */
  readonly table: Occurrences;
  /** 层的眼睛（壳更新的参数）：壳 set 一个新的问法；不 set = 都开着。 */
  readonly eyes = new DerivedDataInputParameter<EyeOpen>(ALL_OPEN);
  readonly #r: AssetReader;
  /** 问过「锁没锁选择」的层（它们被写了 = 重算）。只增不减：多报不要紧。 */
  readonly #layers = new Set<Guid>();
  readonly #layerLocked = (layer: Guid): boolean => { this.#layers.add(layer); return selectLockedOf(this.#r.find(layer, [SELECT_LOCKED])); };

  constructor(src: Src, root: Guid) {
    if (!src || typeof src.subscribeChanges !== "function" || typeof src.occurrences !== "function" || !src.reader) throw new Error("Placements: src is the document (reader, subscribeChanges, derived, instances)");
    if (typeof root !== "string" || !root) throw new Error("Placements: root is a non-empty guid");
    super(`Placements:${root}`, src.derived);
    this.root = root; this.#r = src.reader;
    const t = this.table = src.occurrences(root);
    /** 全部重算：留着的每一份，加上表里现在摆着的每一份几何（没留着的也要报给下游——眼睛开了，从来没画过的一份几何可能第一次要画）。 */
    const everything = (mark: DerivedDataMark<PlacementsKey>): void => {
      mark.all("rebuild");
      const stack: OccurrenceId[] = [t.root];
      while (stack.length) { const x = stack.pop()!; mark(t.asset(x), "rebuild"); for (const k of t.children(x)) stack.push(k); }
    };
    // ① 实例表的账。表的账「全部重来」交 null、这边的输入「没动」交 null：包一层换成 "all"。
    this.listen<OccurrenceChanges | "all">({ subscribe: () => {
      const cur = t.cursor();
      cur.take();   // 开账：从现在起记
      return { take: () => { const c = cur.take(); return c === null ? "all" : c.born.length || c.died.length || c.changed.length ? c : null; }, close: () => cur.close() };
    } }, (c, mark) => {
      if (c === "all") { everything(mark); return; }
      mark(SCENE, "rebuild");
      for (const id of c.born) mark(t.asset(id), "rebuild");
      for (const a of c.diedAsset) mark(a, "rebuild");
      // 变了的行：自己摆的那份几何 + 下面整枝的（上面换了层 / 藏了，下面的行自己那几列不一定变）。上一级也在这一趟里变了的，由上一级往下带，不重复走。
      const changed = new Set<OccurrenceId>(c.changed);
      for (const id of c.changed) {
        const up = t.parent(id);
        if (up !== null && changed.has(up)) continue;
        const stack: OccurrenceId[] = [id];
        while (stack.length) { const x = stack.pop()!; mark(t.asset(x), "rebuild"); for (const k of t.children(x)) stack.push(k); }
      }
    });
    // ② 层的眼睛：哪一份几何都可能多画、少画
    this.listen(this.eyes, (_c, mark) => everything(mark));
    // ③ 层自己的「锁定选择」、部件的先后：只动全场那一份（按几何问的只看画不画）
    //   同一本账顺带：按几何留着的那一份，那份几何不在文档里了 = 放掉（上岸表第 94 件，user 11-29：「摆放表里按几何留的那一份，几何被删了之后 要放」）。
    //   实例表的账只说「重算」（那几行死了，几何不一定没了）；几何本身在不在，问读的面。没留着的不报（下游不用为一份不在了、又没人问过的几何再来问）。
    this.listen({ subscribe: () => src.subscribeChanges({ json: true }) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      let layer = false, order = false;
      for (const [g, a] of touched) {
        if (this.#layers.has(g)) layer = true;
        if (mark.kept(g) && !this.#r.has(g)) mark(g, "gone");
        // 部件的先后（上岸表第 117 件时公共乱走照出来的，2026-11-30 Claude Fable 5.2）：全场那一份照「孩子照部件的先后」排，
        //   而调先后（document.part.reorder）不生、不死、不改任何一行，实例表的账不报。所以一样东西的部件清单被写过 = 全场那一份重算（多报不要紧）。
        if (!order) for (const t of a.json) if (t.at.length ? t.at[0] === "parts" : t.children === null || t.children.by !== null || t.children.ids.includes("parts")) { order = true; break; }
      }
      if (layer || order) mark(SCENE, "rebuild");
    });
  }

  /** 这份几何画的那几行。几何不在文档里 = 空的，不留（没有东西可留；它回来了，实例表的账会报）。 */
  ofAsset(asset: Guid): AssetPlacements { return this.#r.has(asset) ? this.get(asset) as AssetPlacements : NONE; }
  /** 全场每一行和掩码。 */
  scene(): ScenePlacements { return this.get(SCENE) as ScenePlacements; }
  /** 一行现在的掩码（现问，不留）。 */
  mask(id: OccurrenceId): number { const a = layersAbove(this.table, id, this.eyes.value, this.#layerLocked); return rowMask(this.table, id, a.eyes, a.free); }
  /** 一行为什么不画（现问，不留）；画 = null。 */
  whyNotDrawn(id: OccurrenceId): "hidden" | "missing" | null { return whyNot(this.table, id, layersAbove(this.table, id, this.eyes.value, this.#layerLocked).eyes); }

  protected compute(key: PlacementsKey): AssetPlacements | ScenePlacements {
    const t = this.table, eye = this.eyes.value, locked = this.#layerLocked;
    if (key !== SCENE) return { rows: t.occurrencesOf(key).filter((id) => whyNot(t, id, layersAbove(t, id, eye, locked).eyes) === null) };
    // 全场：从根往下，层的两样一路带下去（和 layersAbove 往上数的是同一个意思）
    const rows: OccurrenceId[] = [], mask: number[] = [];
    const stack: { id: OccurrenceId; eyes: boolean; free: boolean }[] = [{ id: t.root, eyes: true, free: true }];
    while (stack.length) {
      const { id, eyes: e0, free: f0 } = stack.pop()!;
      const l = t.layer(id), eyes = e0 && (l === null || eye(l)), free = f0 && (l === null || !locked(l));
      rows.push(id); mask.push(rowMask(t, id, eyes, free));
      const ks = t.children(id);
      for (let i = ks.length - 1; i >= 0; i--) stack.push({ id: ks[i], eyes, free });
    }
    return { count: rows.length, rows, mask: Uint8Array.from(mask) };
  }
  /** 照路拍（行号只在内存里，不进照片）。 */
  protected photo(v: AssetPlacements | ScenePlacements): Json {
    const t = this.table, p = (id: OccurrenceId): string => t.path(id).join("/");
    return "mask" in v ? v.rows.map((id, k) => [p(id), v.mask[k]]) : v.rows.map(p);
  }
  protected keyName(key: PlacementsKey): string { return key === SCENE ? "(scene)" : key; }
}

const OPEN = new WeakMap<object, Map<Guid, Placements>>();
/** 这份文档里这个根的摆放表：第一次问才开，同一个根只有一份（显示、吸附、拾取拿到的是同一个），跟文档同寿命——照实例表 document.occurrences(root) 的样子。
 *  名单上叫 Placements:<根>。src = 文档（读的面、订阅变动、名单、实例表）。 */
export function placementsOf(src: Src, root: Guid): Placements {
  if (!src || !src.derived) throw new Error("placementsOf: src is the document (reader, subscribeChanges, derived, instances)");
  let m = OPEN.get(src.derived);
  if (!m) OPEN.set(src.derived, (m = new Map()));
  let p = m.get(root);
  if (!p) m.set(root, (p = new Placements(src, root)));
  return p;
}
