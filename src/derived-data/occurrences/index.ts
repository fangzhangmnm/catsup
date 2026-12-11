// src/derived-data/occurrences/index.ts —— 实例化物体的表（InstancedObjects；第五十二刀，施工单 ai-docs/20261121-big-knife-workorder.md「第五十二、五十三刀」，
//   设计 ai-docs/20261126-objects-and-instance-list-design.md §1¾；统筹 11-26 定的七条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十二刀）。名字 InstancedObjects / alive / root 是暂定的。
// 一个根一张表：从根往下，每个 occurrence 一行（今天根下面全部实例化；定义不承诺「全部」）。
//   · 身份：instance id = 槽号 + 代数，只在内存里。不进文件、命令参数、撤销历史、选区——那些带路（从根下来的部件 GUID）。
//     拾取拿到 id，当场换成路。和从头走一遍比，按路比，不按 id 比。
//   · 列（按槽号，一行一格，意思同 ExpandedObject）：parent、part、asset、matrix（12 个 f64）、hidden、locked、selectLocked、layer、missing、looped。
//     selectLocked（锁定选择，property select_locked）= 上岸表第 79 件加的（edited 2026-11-29 by Claude Fable 5.2）。
//   · 绕回来的、找不到的：各占一行，下面没有（统筹 11-26 第 2 条：这条规矩从来的人手里收进这里）。藏着的那一枝照样有行（hidden 一路传下来）。
//   · 照账补：一样东西的部件变了 = 它的每个实例重新对下一层（多出来的生、少了的死）；部件的摆放 / 藏 / 锁 / 层变了、定义自己的这几样变了 =
//     受影响的行和它下面整枝重算这几列。活着的实例 id 不变。
//   · rebuild = 全部扔掉、用 walk 从头走：所有 id 都换。每一趟交生 / 死 / 列变了（cursor）。
//   · 槽号不出这张表（统筹 11-27）：交出去的号只有 instance id（过期一读就抛）。成批读 = instancesOf（摆着一样东西的那些行）+ matricesInto（矩阵照先后写进调用的人的数组）。
//     edited 2026-11-27 by Claude Opus 5.5（Catsup小弟，大刀第五十四刀第 2 条）；两个名字暂定（统筹报 user）。
//   · 名单上一行（名字带根）；snapshot / scratch 都是按路排的普通 JSON（深度优先、孩子照部件的先后），名单的自动对拍比它们。
// edited 2026-11-29 by Claude Fable 5.2（上岸表第 93 件）：接上派生数据的基类（../base.ts），从 src/document-model/expansion/instances.ts 搬到这里。
//   InstanceTables = 一样派生数据（名单上一行 Instances），键 = 根，每个根一份。每个根的表照旧自己开一本文档模型的账（补的时候取）；另有共用的一份只用来记「该补了」。
//   取账、记脏、补坏了从头走、登名单、两张照片归基类；老的辅助类 Derived 不再用。
//   细账（生 / 死 / 列变了，cursor()）留在表自己里面，基类不知道（user 11-29：「细节可以先丢给子类，以后有第二个用户了再做可以交行级别的东西的设计」）。
//   所以一个根的表是同一个对象用到底：从头走也在原来的对象上做（开着的细账下一次交 null、id 全换），不换新对象。
//   为了这一条，「从头算一份、不动留着的」（基类的 fromScratch，名单拍照用）这里另写：交一张照 walk 走出来的照片，不是一张表。
//   整份从头走只在这几个时候，和原来一样：这个根第一次问到；照账补的时候抛了；名单的 rebuild()（历史作废）。平时的写只照账补。
// 代价（指导意见）：补一次 = 碰到的那几样东西的实例数 × 它们重新对的部件数 + 真变了的那几枝的大小；从头 = 整棵树。
//   每行：12 个 f64 + 几个字节 + 三个字符串的指针 + 孩子的数组。
import type { AssetDoc, AssetReader, AssetTouched, DocumentChangeSubscription, Guid, JsonTouched } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { needPartSource, type PartSource } from "../part-graph/index.ts";
import { ITEMS, PARTS, partListIn, partsIn, readableItem, type PartItem } from "../../document-model/expansion/parts-read.ts";
import { TRANSFORM, composeChild, placementOf } from "../../document-model/expansion/placement.ts";
import { HIDDEN, I34, LAYER, LOCKED, SELECT_LOCKED, hiddenOf, layerOf, lockedOf, overridden, selectLockedOf } from "../../document-model/expansion/flags.ts";
import { walk } from "../../document-model/expansion/index.ts";
import { DerivedData } from "../base.ts";

/** 一个 occurrence 的身份：槽号 + 代数。只在内存里（不许进文件、命令参数、撤销历史、选区）。 */
export type OccurrenceId = number & { readonly __occurrenceId: never };
/** 一次取账交的。died 和 diedAsset 一一对上：diedAsset[i] = died[i] 那一行死的时候摆的是哪样东西（统筹 11-26：显示要知道哪份形状少了一个摆放）。
 *  同一趟里生了又死的两边都不出现。 */
export interface OccurrenceChanges { readonly born: readonly OccurrenceId[]; readonly died: readonly OccurrenceId[]; readonly diedAsset: readonly Guid[]; readonly changed: readonly OccurrenceId[] }
/** 一本账：take 交上一次 take 以来的（null = 全部重来：开账后的第一次、从头重算过）；close 之后不再记。 */
export interface OccurrenceCursor { take(): OccurrenceChanges | null; close(): void }
/** 成批读（显示、引擎的循环用）：按槽号的列，活的视图，只在下一次补账之前有效；不许留、不许改。 */
export interface OccurrenceColumns {
  /** 槽号 0 .. size-1；alive[i] = 0 的槽是空的，别的列在那一格没有意思。 */
  readonly size: number;
  readonly alive: Uint8Array;
  readonly parent: Int32Array;   // 父亲的槽号；根 = -1
  readonly part: readonly (Guid | null)[];
  readonly asset: readonly Guid[];
  readonly matrix: Float64Array; // 每槽 12 个
  readonly hidden: Uint8Array;
  readonly locked: Uint8Array;
  readonly selectLocked: Uint8Array;
  readonly layer: readonly (Guid | null)[];
  readonly missing: Uint8Array;
  readonly looped: Uint8Array;
  /** 这个槽现在那一行的 id（空槽 = 抛）。 */
  id(slot: number): OccurrenceId;
}

const SLOT = 1 << 26, GENS = 1 << 27;   // 槽号 < 2^26、代数 < 2^27：id < 2^53，是安全的整数
// 代数到头不绕回（统筹 11-26）：一个槽的代数要加到 GENS 了 = 这个槽退休，代数记成 GENS（任何 id 的代数都比它小，读不到），不再放回空槽、rebuild 也跳过它。
const slotOf = (id: number): number => id % SLOT;
const genOf = (id: number): number => Math.floor(id / SLOT);
const NONE: readonly never[] = Object.freeze([]);


interface Book { born: Set<number>; died: Map<number, Guid>; changed: Set<number>; all: boolean; open: boolean }

/** 一个根的 occurrence 的表，对外只有读法（统筹 11-26：照 PartReads 的先例；名单那五样只给名单）。
 *  不变量（统筹 11-26）：一个活着的 id，它的 parent、part、asset 一辈子不变；会变的只有 matrix / hidden / locked / selectLocked / layer / missing / looped。
 *  部件改指（asset 从 A 换成 B）= 那一行连同下面整枝死，新的一行生（新 id）。根那一行的 asset 不会换，在不在只是 missing 来回，id 不变。
 *  读死了的 id 抛（alive 除外）。根那样东西 = asset(root)。根那样东西不在了 = 根那一行标着找不到（下面没有行）；回来了照账补，根那一行的 id 不变。 */
export interface Occurrences {
  /** 根那一行。 */
  readonly root: OccurrenceId;
  /** 这个 id 现在还是活的一行。只有它读死了的 id 不抛。 */
  alive(id: OccurrenceId): boolean;
  /** 照路（从根下来的部件 GUID）找那一行；[] = 根。没有 = undefined。路里重了的部件 GUID 取第一个。 */
  occurrence(path: readonly Guid[]): OccurrenceId | undefined;
  /** 从根下来的部件 GUID；根 = 空的。 */
  path(id: OccurrenceId): Guid[];
  parent(id: OccurrenceId): OccurrenceId | null;
  /** 孩子，照部件的先后。绕回来的、找不到的、没有部件的 = 空。 */
  children(id: OccurrenceId): readonly OccurrenceId[];
  part(id: OccurrenceId): Guid | null;
  asset(id: OccurrenceId): Guid;
  /** 世界矩阵（12 个 f64，3×4 行优先，最后一列是平移）：一份拷贝。 */
  matrix(id: OccurrenceId): Float64Array;
  /** 摆着 asset 的那些活行（第五十四刀）。画不画不归它：藏着的、绕回来的、找不到的照样交。没有 = 空。
   *  先后稳定：一行活着的时候，它相对别的活行的先后不变（新生的行可能排在任何位置）。 */
  occurrencesOf(asset: Guid): readonly OccurrenceId[];
  /** 成批读世界矩阵（第五十四刀）：ids 里每一个 12 个数照先后写进 out（out 至少 12 × ids.length 长）。有一个不是活的 id、out 不够长 = 抛，out 一格不写。 */
  matricesInto(ids: ArrayLike<OccurrenceId>, out: Float64Array): void;
  hidden(id: OccurrenceId): boolean;
  locked(id: OccurrenceId): boolean;
  /** 一路传下来是不是锁了选择（物体这一头：自己或者上一级的 select_locked；层的那一头不在这一列）。 */
  selectLocked(id: OccurrenceId): boolean;
  layer(id: OccurrenceId): Guid | null;
  missing(id: OccurrenceId): boolean;
  looped(id: OccurrenceId): boolean;
  /** 成批读：按槽号的列（活的视图，下一次补账之前有效）。 */
  columns(): OccurrenceColumns;
  /** 开一本账。开账后的第一次 take 交 null。 */
  cursor(): OccurrenceCursor;
}

type Account = ReadonlyMap<Guid, AssetTouched>;
/** 表本身（不交出去）：读法 = Occurrences。一个根一个对象、用到底；什么时候补、什么时候从头走由 InstanceTables（基类）定，经 fresh 叫回去。 */
class OccurrenceTable implements Occurrences {
  readonly #r: AssetReader;
  readonly #rootAsset: Guid;
  readonly #name: string;
  /** 先把账上的补进来（InstanceTables 递进来：问基类要这个根现在的那一份）。 */
  readonly #freshen: () => void;
  /** 这个根自己的一本账（文档模型的 JSON 那一栏）：补的时候才取。账留在文档模型里并着（同一处反复写只记一笔），这张表很久没人问也有上限。 */
  readonly #cur: DocumentChangeSubscription;
  readonly #books = new Set<Book>();
  // ---- 列 ----
  #cap = 0; #size = 0;
  #gen = new Uint32Array(0); #alive = new Uint8Array(0); #parent = new Int32Array(0); #itemAt = new Int32Array(0);
  #mat = new Float64Array(0); #hid = new Uint8Array(0); #lck = new Uint8Array(0); #slk = new Uint8Array(0); #mis = new Uint8Array(0); #lop = new Uint8Array(0);
  #part: (Guid | null)[] = []; #asset: Guid[] = []; #lay: (Guid | null)[] = []; #kids: (number[] | null)[] = [];
  #free: number[] = [];
  #rootSlot = -1;
  /** asset → 摆着它的那几行的槽号（它自己的一样东西变了，这几行要重算）。 */
  readonly #byAsset = new Map<Guid, Set<number>>();
  readonly #R = new Float64Array(9); readonly #S = new Float64Array(3); readonly #T = new Float64Array(3); readonly #old = new Float64Array(12);

  constructor(src: PartSource, root: Guid, freshen: () => void) {
    this.#r = src.reader; this.#rootAsset = root; this.#name = `Instances:${root}`; this.#freshen = freshen;
    this.#cur = src.subscribeChanges({ json: true });
  }

  // ───── 给 InstanceTables（基类的 compute / patch / photo）
  /** 全部扔掉、从头走：所有 id 都换，每本开着的细账下一次 take 交 null。抛了 = 原样往外抛。 */
  rebuildNow(): void { this.#cur.take(); this.#allAgain(); this.#rebuild(); }   // 账上的不用补了：从头走读的就是现在的真相
  /** 把自己那本账上的补进来。 */
  patchNow(): void { const t = this.#cur.take(); if (t !== null) this.#apply(t); }
  /** 现在的样子的照片（不先补账：叫的人已经补过）。 */
  photoNow(): Json {
    const out: Json[] = [], path: Guid[] = [];
    const go = (s: number, d: number): void => {
      out.push(this.#row(path.join("/"), s));
      const ks = this.#kids[s];
      if (ks) for (const c of ks) { path[d] = this.#part[c]!; path.length = d + 1; go(c, d + 1); }
      path.length = d;
    };
    go(this.#rootSlot, 0);
    return out;
  }
  /** 照 walk 从头走一遍的照片（不动这张表）。 */
  scratchPhoto(): Json { return this.#scratch(); }

  #scratch(): Json {
    const out: Json[] = [];
    walk(this.#r, this.#rootAsset, (o) => {
      const m: number[] = []; for (let i = 0; i < 12; i++) m.push(o.matrix[i]);
      out.push([o.path().join("/"), o.asset, o.part, o.hidden ? 1 : 0, o.locked ? 1 : 0, o.selectLocked ? 1 : 0, o.layer, o.missing ? 1 : 0, o.looped ? 1 : 0, ...m]);
      return o.looped ? "skip" : "descend";
    });
    return out;
  }
  #row(path: string, s: number): Json {
    const m: number[] = []; for (let i = 0; i < 12; i++) m.push(this.#mat[12 * s + i]);
    return [path, this.#asset[s], this.#part[s], this.#hid[s], this.#lck[s], this.#slk[s], this.#lay[s], this.#mis[s], this.#lop[s], ...m];
  }

  // ───── 读
  /** 根那一行。 */
  get root(): OccurrenceId { this.#fresh("root"); return this.#idOf(this.#rootSlot); }
  /** 这个 id 现在还是活的一行。只有它读死了的 id 不抛。 */
  alive(id: OccurrenceId): boolean {
    this.#fresh("alive");
    if (typeof id !== "number" || !Number.isInteger(id) || id < 0) return false;
    const s = slotOf(id);
    return s < this.#size && this.#alive[s] === 1 && this.#gen[s] === genOf(id);
  }
  /** 照路（从根下来的部件 GUID）找那一行；[] = 根。没有 = undefined。路里重了的部件 GUID 取第一个。 */
  occurrence(path: readonly Guid[]): OccurrenceId | undefined {
    this.#fresh("instance");
    let s = this.#rootSlot;
    for (const g of path) {
      const ks = this.#kids[s];
      if (!ks) return undefined;
      let hit = -1;
      for (const c of ks) if (this.#part[c] === g) { hit = c; break; }
      if (hit < 0) return undefined;
      s = hit;
    }
    return this.#idOf(s);
  }
  /** 从根下来的部件 GUID；根 = 空的。 */
  path(id: OccurrenceId): Guid[] {
    let s = this.#live(id, "path");
    const out: Guid[] = [];
    while (this.#parent[s] >= 0) { out.push(this.#part[s]!); s = this.#parent[s]; }
    return out.reverse();
  }
  // 先算槽号再取数组（统筹 11-26：#live 里补账可能 #grow 换了新数组；JS 先取 this.#x 再算下标）
  parent(id: OccurrenceId): OccurrenceId | null { const s = this.#live(id, "parent"), p = this.#parent[s]; return p < 0 ? null : this.#idOf(p); }
  /** 孩子，照部件的先后。绕回来的、找不到的、没有部件的 = 空。 */
  children(id: OccurrenceId): readonly OccurrenceId[] {
    const s = this.#live(id, "children"), ks = this.#kids[s];
    return ks ? Object.freeze(ks.map((c) => this.#idOf(c))) : NONE;
  }
  part(id: OccurrenceId): Guid | null { const s = this.#live(id, "part"); return this.#part[s]; }
  asset(id: OccurrenceId): Guid { const s = this.#live(id, "asset"); return this.#asset[s]; }
  /** 世界矩阵（12 个 f64，3×4 行优先，最后一列是平移）：一份拷贝。 */
  matrix(id: OccurrenceId): Float64Array { const s = this.#live(id, "matrix"); return this.#mat.slice(12 * s, 12 * s + 12); }
  occurrencesOf(asset: Guid): readonly OccurrenceId[] {
    this.#fresh("instancesOf");
    const set = this.#byAsset.get(asset);
    if (!set) return NONE;
    const ss = Int32Array.from(set).sort();   // 里面照槽号排 = 一行活着时先后不变（槽号一辈子不变）
    const out = new Array<OccurrenceId>(ss.length);
    for (let k = 0; k < ss.length; k++) out[k] = this.#idOf(ss[k]);
    return Object.freeze(out);
  }
  matricesInto(ids: ArrayLike<OccurrenceId>, out: Float64Array): void {
    this.#fresh("matricesInto");
    const n = ids.length;
    if (!(out instanceof Float64Array) || out.length < 12 * n) throw new Error(`${this.#name}.matricesInto: out must be a Float64Array of at least ${12 * n} numbers`);
    const ss = new Int32Array(n);
    for (let k = 0; k < n; k++) ss[k] = this.#check(ids[k], "matricesInto");   // 先全部查完再写：有一个不对 = out 一格不动
    const m = this.#mat;
    for (let k = 0; k < n; k++) out.set(m.subarray(12 * ss[k], 12 * ss[k] + 12), 12 * k);
  }
  hidden(id: OccurrenceId): boolean { const s = this.#live(id, "hidden"); return this.#hid[s] === 1; }
  locked(id: OccurrenceId): boolean { const s = this.#live(id, "locked"); return this.#lck[s] === 1; }
  selectLocked(id: OccurrenceId): boolean { const s = this.#live(id, "selectLocked"); return this.#slk[s] === 1; }
  layer(id: OccurrenceId): Guid | null { const s = this.#live(id, "layer"); return this.#lay[s]; }
  missing(id: OccurrenceId): boolean { const s = this.#live(id, "missing"); return this.#mis[s] === 1; }
  looped(id: OccurrenceId): boolean { const s = this.#live(id, "looped"); return this.#lop[s] === 1; }
  /** 成批读：按槽号的列（活的视图，下一次补账之前有效）。 */
  columns(): OccurrenceColumns {
    this.#fresh("columns");
    const self = this;
    return Object.freeze({
      size: this.#size, alive: this.#alive, parent: this.#parent, part: this.#part, asset: this.#asset, matrix: this.#mat,
      hidden: this.#hid, locked: this.#lck, selectLocked: this.#slk, layer: this.#lay, missing: this.#mis, looped: this.#lop,
      id(slot: number): OccurrenceId {
        if (!Number.isInteger(slot) || slot < 0 || slot >= self.#size || self.#alive[slot] !== 1) throw new Error(`Occurrences.columns: slot ${slot} is empty`);
        return self.#idOf(slot);
      },
    });
  }
  /** 开一本账。开账后的第一次 take 交 null。 */
  cursor(): OccurrenceCursor {
    const b: Book = { born: new Set(), died: new Map(), changed: new Set(), all: true, open: true };
    this.#books.add(b);
    return {
      take: (): OccurrenceChanges | null => {
        if (!b.open) throw new Error(`${this.#name}: this cursor is closed`);
        this.#fresh("cursor.take");
        if (b.all) { b.all = false; b.born.clear(); b.died.clear(); b.changed.clear(); return null; }
        const ids = (s: Set<number>): readonly OccurrenceId[] => Object.freeze([...s] as OccurrenceId[]);
        const out = Object.freeze({ born: ids(b.born), died: Object.freeze([...b.died.keys()] as OccurrenceId[]), diedAsset: Object.freeze([...b.died.values()]), changed: ids(b.changed) });
        b.born.clear(); b.died.clear(); b.changed.clear();
        return out;
      },
      close: (): void => { b.open = false; this.#books.delete(b); },
    };
  }

  // ───── 里面
  #fresh(_who: string): void { this.#freshen(); }
  #idOf(s: number): OccurrenceId { return (this.#gen[s] * SLOT + s) as OccurrenceId; }
  /** 活的 id 的槽号；死了的、不是 id 的 = 抛。 */
  #live(id: OccurrenceId, who: string): number { this.#fresh(who); return this.#check(id, who); }
  /** 同 #live，不先补账（叫的人已经补过）。 */
  #check(id: OccurrenceId, who: string): number {
    const s = typeof id === "number" && Number.isInteger(id) && id >= 0 ? slotOf(id) : -1;
    if (s < 0 || s >= this.#size || this.#alive[s] !== 1 || this.#gen[s] !== genOf(id)) throw new Error(`${this.#name}.${who}: ${String(id)} is not a live instance`);
    return s;
  }
  #allAgain(): void { for (const b of this.#books) { b.all = true; b.born.clear(); b.died.clear(); b.changed.clear(); } }
  #grow(): void {
    const n = Math.max(16, this.#cap * 2);
    const g = <T extends Uint8Array | Uint32Array | Int32Array | Float64Array>(a: T, k = 1): T => { const b = new (a.constructor as new (n: number) => T)(n * k); b.set(a); return b; };
    this.#gen = g(this.#gen); this.#alive = g(this.#alive); this.#parent = g(this.#parent); this.#itemAt = g(this.#itemAt);
    this.#mat = g(this.#mat, 12); this.#hid = g(this.#hid); this.#lck = g(this.#lck); this.#slk = g(this.#slk); this.#mis = g(this.#mis); this.#lop = g(this.#lop);
    this.#cap = n;
  }
  #alloc(parent: number, itemAt: number, part: Guid | null, asset: Guid): number {
    let s = this.#free.pop();
    if (s === undefined) { if (this.#size >= this.#cap) this.#grow(); s = this.#size++; }
    if (s >= SLOT) throw new Error(`${this.#name}: more than ${SLOT} instances`);
    this.#alive[s] = 1; this.#parent[s] = parent; this.#itemAt[s] = itemAt; this.#part[s] = part; this.#asset[s] = asset; this.#kids[s] = null;
    this.#index(s, asset);
    const id = this.#gen[s] * SLOT + s;   // 统筹 11-26：记 id（代数 × SLOT + 槽），和 #kill / #changed 对得上
    for (const b of this.#books) b.born.add(id);
    return s;
  }
  #index(s: number, asset: Guid): void { let set = this.#byAsset.get(asset); if (!set) this.#byAsset.set(asset, (set = new Set())); set.add(s); }
  #unindex(s: number, asset: Guid): void { const set = this.#byAsset.get(asset); if (set) { set.delete(s); if (!set.size) this.#byAsset.delete(asset); } }
  /** 这一行和它下面整枝死掉（代数加一：旧 id 从此读不到）。 */
  #kill(s: number): void {
    const ks = this.#kids[s];
    if (ks) for (const c of ks) this.#kill(c);
    this.#unindex(s, this.#asset[s]);
    const id = this.#gen[s] * SLOT + s;
    const asset = this.#asset[s];
    for (const b of this.#books) { b.changed.delete(id); if (b.born.has(id)) b.born.delete(id); else b.died.set(id, asset); }
    this.#alive[s] = 0; this.#gen[s] += 1; this.#kids[s] = null; this.#part[s] = null;
    if (this.#gen[s] < GENS) this.#free.push(s);   // 到头了 = 退休，不再用
  }
  #changed(s: number): void { const id = this.#gen[s] * SLOT + s; for (const b of this.#books) if (!b.born.has(id)) b.changed.add(id); }

  /** 算 s 自己这一行的列（父亲的列已经是新的）。交回有没有一格变了。 */
  #own(s: number, item: PartItem | null): boolean {
    const p = this.#parent[s], asset = this.#asset[s];
    const a = this.#r.find(asset, []) as AssetDoc | undefined, ov = item?.override;
    const M = this.#mat, o = 12 * s, old = this.#old;
    for (let i = 0; i < 12; i++) old[i] = M[o + i];
    placementOf(ov, a?.[TRANSFORM], this.#R, this.#S, this.#T);
    if (p < 0) composeChild(I34, 0, M, o, this.#R, 0, this.#S, this.#T, 0);
    else composeChild(M, 12 * p, M, o, this.#R, 0, this.#S, this.#T, 0);
    const h = (p >= 0 && this.#hid[p] === 1) || hiddenOf(overridden(ov, a, HIDDEN)) ? 1 : 0, l = (p >= 0 && this.#lck[p] === 1) || lockedOf(overridden(ov, a, LOCKED)) ? 1 : 0;
    const sl = (p >= 0 && this.#slk[p] === 1) || selectLockedOf(overridden(ov, a, SELECT_LOCKED)) ? 1 : 0;
    const ly = layerOf(overridden(ov, a, LAYER)) ?? (p >= 0 ? this.#lay[p] : null);
    let lp = 0;
    for (let q = p; q >= 0; q = this.#parent[q]) if (this.#asset[q] === asset) { lp = 1; break; }
    const ms = a ? 0 : 1;
    let ch = h !== this.#hid[s] || l !== this.#lck[s] || sl !== this.#slk[s] || ly !== this.#lay[s] || ms !== this.#mis[s] || lp !== this.#lop[s];
    for (let i = 0; i < 12 && !ch; i++) if (!Object.is(old[i], M[o + i])) ch = true;
    this.#hid[s] = h; this.#lck[s] = l; this.#slk[s] = sl; this.#lay[s] = ly; this.#mis[s] = ms; this.#lop[s] = lp;
    return ch;
  }
  /** s 在父亲那张 parts 里的那一项（槽里记着第几项；对不上 = 照 GUID 找第一项）。根 = null。 */
  #itemOf(s: number): PartItem | null {
    const p = this.#parent[s];
    if (p < 0) return null;
    const L = partListIn(this.#r.find(this.#asset[p], []) as AssetDoc | undefined);
    if (!Array.isArray(L)) return null;
    const at = this.#itemAt[s], g = this.#part[s];
    const it = L[at] as unknown;
    if (readableItem(it) && it.guid === g) return it;
    for (let i = 0; i < L.length; i++) { const x = L[i] as unknown; if (readableItem(x) && x.guid === g) { this.#itemAt[s] = i; return x; } }
    return null;
  }
  /** s 这一行重新对下一层。only = 只重算这几项的孩子（别的认回来、不动）；"all" = 每个孩子都重算。 */
  #match(s: number, only: ReadonlySet<Guid> | "all"): void {
    const old = this.#kids[s];
    let ps: readonly PartItem[] | "unreadable" = "unreadable";
    if (!this.#mis[s] && !this.#lop[s]) ps = partsIn(this.#r.find(this.#asset[s], []) as AssetDoc | undefined);
    if (ps === "unreadable" || !ps.length) { if (old) for (const c of old) this.#kill(c); this.#kids[s] = null; return; }
    const q = new Map<Guid, number[]>();
    if (old) for (const c of old) { const g = this.#part[c]!; const a = q.get(g); if (a) a.push(c); else q.set(g, [c]); }
    const kids: number[] = [];
    for (let i = 0; i < ps.length; i++) {
      const it = ps[i];
      let c0 = q.get(it.guid)?.shift();
      if (c0 !== undefined && this.#asset[c0] !== it.asset.ref) { this.#kill(c0); c0 = undefined; }   // 改指了 = 旧行连同整枝死、新行生（不变量：活着的 id 的 asset 不变）
      if (c0 === undefined) { const c = this.#alloc(s, i, it.guid, it.asset.ref); kids.push(c); this.#own(c, it); this.#match(c, "all"); continue; }
      kids.push(c0); this.#itemAt[c0] = i;
      if (only !== "all" && !only.has(it.guid)) continue;
      this.#redo(c0, it);
    }
    for (const rest of q.values()) for (const c of rest) this.#kill(c);
    this.#kids[s] = kids.length ? kids : null;
  }
  /** c 这一行重算（摆的是谁不变，#match 认回来之前已经对过）：自己的列；变了就整枝往下重算。 */
  #redo(c: number, it: PartItem | null): void {
    if (this.#own(c, it)) { this.#changed(c); this.#match(c, "all"); }
  }

  /** 照账补。 */
  #apply(t: ReadonlyMap<Guid, AssetTouched>): void {
    for (const [g, a] of t) {
      const rows = this.#byAsset.get(g);
      if (!rows) continue;
      const w = touched(a.json);
      if (!w.own && w.items === null) continue;
      for (const s of [...rows]) {
        if (this.#alive[s] !== 1 || this.#asset[s] !== g) continue;   // 这一趟前面已经死了 / 换了摆的
        if (w.own) {
          // 定义自己的变了：这一行自己的列重算；变了 = 整枝重新对，没变 = 只重对写到的那几项
          const ch = this.#own(s, this.#itemOf(s));
          if (ch) { this.#changed(s); this.#match(s, "all"); } else if (w.items !== null) this.#match(s, w.items);   // 部件没被写 = 不再对一遍部件清单（统筹 11-26）
        } else this.#match(s, w.items!);
      }
    }
  }
  /** 全部扔掉、用 walk 从头走。每个槽的代数加一：旧的 id 一个都读不到了。 */
  #rebuild(): void {
    const old = this.#size;
    for (let s = 0; s < old; s++) { this.#alive[s] = 0; if (this.#gen[s] < GENS) this.#gen[s] += 1; }   // 加到 GENS = 退休（见 GENS 那一行）
    this.#byAsset.clear(); this.#free = []; this.#kids = []; this.#part = []; this.#asset = []; this.#lay = [];
    this.#size = 0;
    const stack: number[] = [];
    let next = 0;
    const take = (): number => {   // 下一个没退休的槽
      for (;;) {
        if (next >= this.#cap) this.#grow();
        if (next >= SLOT) throw new Error(`${this.#name}: more than ${SLOT} instances`);
        const s = next++;
        if (this.#gen[s] < GENS) return s;
      }
    };
    walk(this.#r, this.#rootAsset, (o) => {
      const p = o.depth > 0 ? stack[o.depth - 1] : -1;
      const at = p >= 0 ? (this.#kids[p]?.length ?? 0) : 0;
      const s = take();
      this.#alive[s] = 1; this.#parent[s] = p; this.#itemAt[s] = at; this.#part[s] = o.part; this.#asset[s] = o.asset; this.#kids[s] = null;
      this.#mat.set(o.matrix, 12 * s);
      this.#hid[s] = o.hidden ? 1 : 0; this.#lck[s] = o.locked ? 1 : 0; this.#slk[s] = o.selectLocked ? 1 : 0; this.#lay[s] = o.layer; this.#mis[s] = o.missing ? 1 : 0; this.#lop[s] = o.looped ? 1 : 0;
      this.#index(s, o.asset);
      if (p >= 0) { const ks = this.#kids[p]; if (ks) ks.push(s); else this.#kids[p] = [s]; } else this.#rootSlot = s;
      stack[o.depth] = s;
      return o.looped ? "skip" : "descend";
    });
    // 走完剩下的旧槽：空着（代数已经加过），下次生的时候用
    for (let s = next; s < old; s++) { if (this.#gen[s] < GENS) this.#free.push(s); this.#kids[s] = null; this.#part[s] = null; this.#asset[s] = ""; this.#lay[s] = null; }
    this.#size = Math.max(next, old);
  }
}

/** 一样东西的 json 账上写到了哪里（可以多报，不许漏）：
 *  own = 写到 parts 之外（定义自己的 transform / hidden / locked……，或者整样东西）→ 它的每个实例自己那一行要重算；
 *  items = 写到部件清单（parts 的 items）里的哪几项（照 guid；任何深度都算，部件的盖里面的 hidden 也算）；"all" = parts 本身、items 本身、整样东西、认不出是哪一项；null = 没写到部件清单。
 *  （部件图的 partChanges 不算盖里面深处的：它只管摆着谁；这里要藏 / 锁 / 层 / 摆放，所以自己扫一遍。） */
function touched(json: readonly JsonTouched[]): { own: boolean; items: Set<Guid> | "all" | null } {
  let own = false, items: Set<Guid> | "all" | null = null;
  const all = (): void => { items = "all"; };
  const one = (g: unknown): void => { if (items === "all") return; if (typeof g !== "string") return all(); if (items === null) items = new Set(); (items as Set<Guid>).add(g); };
  const step = (x: unknown): void => { if (x && typeof x === "object" && (x as { by?: unknown }).by === "guid") one((x as { is?: unknown }).is); else all(); };
  // 路的样子：["parts", "items", { by: "guid", is }, …]（2026-12-04 夜起清单住 parts 的 items 里）。parts 这个块里 items 之外的键不是部件的事，也不是定义自己那一行的事。
  for (const t of json) {
    const at = t.at, ch = t.children;
    // 这一条写到的每一处，看它从最上面数的头三步：P = at + 孩子那一步 + sub（at 已经有三步 = 孩子那一步在更深处，只看 at）
    const each = (P: readonly unknown[]): void => {
      if (P.length === 0) { own = true; all(); return; }
      if (P[0] !== PARTS) { own = true; return; }
      if (P.length === 1) { all(); return; }
      if (P[1] !== ITEMS) return;
      if (P.length === 2) { all(); return; }
      step(P[2]);
    };
    if (ch === null || at.length >= 3) { each(at); continue; }
    for (const id of ch.ids) each([...at, ch.by === null ? id : { by: ch.by, is: id }, ...ch.sub]);
  }
  return { own, items };
}

/** 「从头算一份」交的东西：不是一张表，是照 walk 走出来的照片（见文件头）。 */
interface ScratchShot { readonly scratchPhoto: Json }
const isShot = (v: OccurrenceTable | ScratchShot): v is ScratchShot => !(v instanceof OccurrenceTable);

/** occurrence 的表：一样派生数据，键 = 根，一个根一份（document.occurrences(root) 第一次问才算）。名单上一行 Instances，照片里一个根一格。
 *  根不在工件里了不放掉（根那一行标着找不到；统筹 11-26）；以后根多了怎么放归「派生数据的寿命」那一件。 */
export class OccurrenceTables extends DerivedData<Guid, OccurrenceTable | ScratchShot> {
  readonly #src: PartSource;
  /** 每个问过的根的那个对象（用到底；基类留不留着它那一份都是它）。 */
  readonly #t = new Map<Guid, OccurrenceTable>();
  constructor(src: PartSource) {
    needPartSource(src, "InstanceTables");
    super("Instances", src.derived);
    this.#src = src;
    // 共用的这一份订阅只用来告诉基类「留着的每一份该补了」，账的内容不留：每个根的表自己另有一本（见 InstanceTable 的 #cur）。
    //   不把这里取出来的账分给各个根记着：取出来之后就没有人替它并了，一个很久没人问的根会一笔一笔攒下去。
    this.listen<Account>({ subscribe: () => src.subscribeChanges({ json: true }) }, (_t, mark) => { mark.all("patch"); });
  }
  /** 这个根的表（读法）。同一个根交的永远是同一个对象。 */
  of(root: Guid): Occurrences {
    let t = this.#t.get(root);
    if (!t) {
      if (typeof root !== "string" || !root) throw new Error("Occurrences: root is a non-empty guid");
      this.#t.set(root, (t = new OccurrenceTable(this.#src, root, () => { this.get(root); })));
    }
    return t;
  }
  /** 从头走：在这个根原来的对象上做（开着的细账交 null、id 全换）。 */
  protected compute(root: Guid): OccurrenceTable { const t = this.of(root) as OccurrenceTable; t.rebuildNow(); return t; }
  protected patch(_root: Guid, v: OccurrenceTable | ScratchShot): boolean { if (isShot(v)) return false; v.patchNow(); return true; }
  protected photo(v: OccurrenceTable | ScratchShot): Json { return isShot(v) ? v.scratchPhoto : v.photoNow(); }
  /** 从头算一份、不动留着的：照 walk 走出来的照片（不是一张表：表要在原来的对象上重建，那会动留着的）。 */
  override fromScratch(root: Guid): ScratchShot { return { scratchPhoto: (this.of(root) as OccurrenceTable).scratchPhoto() }; }
}
