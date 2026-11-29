// src/derived-data/base.ts —— 派生数据的抽象基类 DerivedData（上岸表第 76 件）。
// created 2026-11-29 by Claude Fable 5.2。设计和 user 的原话 = ai-docs/20261129-derived-data-base-class-proposal.md。
// user 11-29：「derived data是一个abc吗？我觉得应该是」「派生数据我觉得本质就是需要订阅变动通知，然后有一个派生机制。然后输入有三类：元婴，别的派生数据，
//   上层壳更新的参数（比如相机，lod之类的），需要单一职责和无知。」「还是derived data自己pipe，因为这样更符合数据模型，一个derived data自己订阅」
//
// 两个前提（user 2026-11-29 定；added by Claude Fable 5.2。原话和讨论 = ai-docs/talks/20261129-non-truth-columns-in-yuanying-and-derived-data-lifetime.md）：
//   ① 不带真相里没有的信息：留着的每一份，任何时候都能只凭输入从头算出一模一样的。算不出来的东西不是派生数据，是真相，放进文档模型。
//      （机制：名单上的两张照片，「留着的」和「从头算的」，开发时比对。）
//   ② 扔了只会慢，不会错：任何一份、任何时候被扔掉，下一次问到重算，读的人看不出差别。谁的正确要靠「它一直在」，谁就用错了。
//   这两条是前提，不是分类：不满足的不许继承这个基类。
// 生命周期 = 在多大范围里存在（同一场讨论）：
//   · 一个函数里做完就丢的 = 局部变量，用不着这个基类（判据：活过一次函数调用、而且中间输入可能被别人改，才需要派生数据）；
//   · 只在一段时间里要的（一个手势、编辑某一层）= 谁要谁建一个，用完叫 close；
//   · 跟着文档开着的 = 打开时建，关文档时 close；
//   · 上一种里面的每一份（每样东西一份的那种）= 第一次问到时生，现在只有那样东西没了（gone）才放；「没人要了就放」还没有。
//
// 一样派生数据（子类）只说两件事：
//   ① 听谁：构造时对每个输入叫一次 listen(输入, 怎么翻)——「它交来的变动，对我留着的哪几份算 没关系 / 能补 / 得重来 / 没了」。
//   ② 怎么派生：compute（从头算一份）、可选的 patch（原地补）、photo（拍成普通 JSON，名单对账用）。
// 别的归这里：订阅、取账、记每一份脏到什么程度、问到时补还是重算、补坏了退回重算、没了的放掉、登名单那一行、两张照片、关的时候把订阅都关掉、
//   自己也能被别的派生数据当输入（下游来取账时只标脏，不为了回答去算）。
//
// 接法只有一种（user 11-29 定）：订阅变动——输入替每个订阅的人攒一份「哪里动过」，订阅的人被问到时才来取（take），取完清掉。
//   写的时候不跑订阅的人的代码；没有定时的轮询；没有总调度。内容走了又回来（写过去又写回来）照样算动过，不单独优化（user：「forward需要这个代价的话，backward也承受一下」）。
// 三类输入是同一个形状 DerivedDataInput（能在它上面订阅的东西）：
//   · 文档模型（元婴）：它的 subscribeChanges(要哪几栏) 交回的 DocumentChangeSubscription 就是这里的订阅，包一行就是输入（这个文件不认识它）；
//   · 别的派生数据：DerivedData 自己就是输入，交「哪几份动过」；
//   · 上层的壳更新的参数（相机、细节层次）：DerivedDataInputParameter，壳 set，派生数据读 value、订阅它。
// 无知：这个文件不认识文档模型、不认识任何一种几何、不认识谁在读。只 import 撤销库的 Json 类型。
import type { Json } from "../document-model/undo/index.ts";

/** 一份订阅（一本账）：从订阅（或上一次 take）到现在，这个输入哪里动过。没动 = null。可以多报，不许漏。close 之后不再记。 */
export interface DerivedDataSubscription<Change> { take(): Change | null; close(): void }
/** 一个输入 = 能在它上面订阅的东西。 */
export interface DerivedDataInput<Change> { subscribe(): DerivedDataSubscription<Change> }

/** 第三类输入：上层的壳更新的参数。壳 set；和原来相等（same，缺省 Object.is）不算动。读的人不知道是谁放的。 */
export class DerivedDataInputParameter<T> implements DerivedDataInput<true> {
  #value: T;
  readonly #same: (a: T, b: T) => boolean;
  readonly #subs = new Set<{ changed: boolean }>();
  constructor(initial: T, same: (a: T, b: T) => boolean = Object.is) {
    if (typeof same !== "function") throw new Error("DerivedDataInputParameter: same is a function (a, b) => boolean");
    this.#value = initial; this.#same = same;
  }
  get value(): T { return this.#value; }
  set(value: T): void {
    if (this.#same(this.#value, value)) return;
    this.#value = value;
    for (const s of this.#subs) s.changed = true;
  }
  subscribe(): DerivedDataSubscription<true> {
    const s = { changed: false };
    this.#subs.add(s);
    return { take: () => { if (!s.changed) return null; s.changed = false; return true; }, close: () => { this.#subs.delete(s); } };
  }
}

/** 留着的一份脏到什么程度：clean = 没关系；patch = 能原地补；rebuild = 得从头算；gone = 这一份没了，放掉。 */
export type DerivedDataDirt = "clean" | "patch" | "rebuild" | "gone";
/** 一样派生数据交给下游的变动：哪几份动过；"all" = 全部。 */
export type DerivedDataKeysChanged<K> = ReadonlySet<K> | "all";
/** listen 的「怎么翻」拿到的记号笔。只许往重里记：已经更脏的不会被记轻。 */
export interface DerivedDataMark<K> {
  /** 这一份脏到 dirt。没留着这一份 = 自己这边什么都不做（没人拿它算过东西），只告诉下游这一份动过。 */
  (key: K, dirt: DerivedDataDirt): void;
  /** 留着的每一份都脏到 dirt。 */
  all(dirt: DerivedDataDirt): void;
  /** 这一份现在留着吗（没留着的不用费事去判）。 */
  kept(key: K): boolean;
}
/** 算的时候读别的派生数据用它：平时 = 上游留着的那一份；拍「从头算的」照片时 = 上游也从头算的。 */
export type DerivedDataRead = <K2, V2>(from: DerivedData<K2, V2>, key: K2) => V2;

/** 什么时候扔（照名单的词；名单只登记，不替人扔）。 */
export type DerivedDataDiscard = "never" | "leaveEditTime" | "anytime";
/** 名单上的一行（形状照 document 的名单收的那一个写；这一层不 import 名单的库）。全仓派生数据这一边只在这里写一次。 */
export interface DerivedDataListedRow {
  rebuild(): void;
  readonly fault: { readonly error: unknown } | null;
  readonly loadBearing: boolean;
  readonly discard: DerivedDataDiscard;
  snapshot(): Json;
  scratch(): Json;
}
/** 名单：登记一行，交回拿掉这一行的函数。名字重了 = 抛（名单自己抛）。 */
export interface DerivedDataList { add(name: string, row: DerivedDataListedRow): () => void }

const RANK: Readonly<Record<Exclude<DerivedDataDirt, "gone">, number>> = { clean: 0, patch: 1, rebuild: 2 };
const DIRTS: readonly string[] = ["clean", "patch", "rebuild", "gone"];

/** 派生数据的基类。K = 一份的键（每样东西一份的 = 那样东西的身份；整份只有一份的 = 一个固定的键）；V = 算出来的东西。
 *  问到才补，不问不花。交出去的 V 下一次输入变了之后可能被原地改掉（patch）：拿到就用，不留着。
 *  compute 抛了 = 原样抛给问的人（「读不懂」要当成一种值的，子类自己放进 V）。patch 抛了 / 交 false = 当作补不了，从头算；「怎么翻」抛了 = 留着的全部重算。
 *  后两种抛的第一个错记在名单那一行的 fault 上。 */
export abstract class DerivedData<K, V> implements DerivedDataInput<DerivedDataKeysChanged<K>> {
  readonly #name: string;
  readonly #kept = new Map<K, { value: V; dirt: Exclude<DerivedDataDirt, "gone"> }>();
  readonly #inputs: { readonly sub: DerivedDataSubscription<unknown>; readonly how: (change: unknown, mark: DerivedDataMark<K>) => void }[] = [];
  /** 下游各自的账：null = 全部。 */
  readonly #down = new Set<{ keys: Set<K> | null }>();
  readonly #unlist: () => void;
  readonly #mark: DerivedDataMark<K>;
  #fault: { readonly error: unknown } | null = null;
  #open = true;

  /** name = 名单上的名字。 */
  protected constructor(name: string, list: DerivedDataList, opts: { readonly loadBearing: boolean; readonly discard: DerivedDataDiscard }) {
    if (typeof name !== "string" || !name) throw new Error("DerivedData: name is a non-empty string (its name on the derived list)");
    if (!list || typeof list.add !== "function") throw new Error(`DerivedData ${name}: list has add(name, row)`);
    if (!opts || typeof opts.loadBearing !== "boolean" || typeof opts.discard !== "string") throw new Error(`DerivedData ${name}: opts is { loadBearing: boolean, discard }`);
    this.#name = name;
    const one = (key: K, dirt: DerivedDataDirt): void => {
      if (!DIRTS.includes(dirt)) throw new Error(`DerivedData ${name}: dirt is one of ${DIRTS.join(" / ")}`);
      if (dirt === "clean") return;
      const k = this.#kept.get(key);
      if (k) { if (dirt === "gone") this.#kept.delete(key); else if (RANK[dirt] > RANK[k.dirt]) k.dirt = dirt; }
      // 没留着的这一份也告诉下游「动过」（上岸表第 79 件，edited 2026-11-29 by Claude Fable 5.2）：下游里有照着「有哪几份」跟的（画的引擎跟摆放表），
      //   新冒出来的一份它从来没问过、这里也就没留着，不报它就永远不知道。多报不要紧（下游没留着那一份的，记号笔照样什么都不做）；
      //   不想为没留着的报的子类，在「怎么翻」里先问 mark.kept（三角形的缓存、吸附对象就是这样）。
      for (const d of this.#down) d.keys?.add(key);
    };
    this.#mark = Object.assign(one, {
      all: (dirt: DerivedDataDirt): void => { for (const key of [...this.#kept.keys()]) one(key, dirt); },
      kept: (key: K): boolean => this.#kept.has(key),
    });
    const self = this;
    this.#unlist = list.add(name, {
      rebuild: () => this.#dropAll(),
      get fault() { return self.#fault; },
      loadBearing: opts.loadBearing, discard: opts.discard,
      snapshot: () => this.#shot((key) => this.#get(key)),
      scratch: () => this.#shot((key) => this.fromScratch(key)),
    });
  }

  // ───── 子类说的两件事
  /** ① 听谁。构造时每个输入叫一次。how 把这个输入交来的变动翻成「哪几份脏到什么程度」：可以往重里报，不许往轻里报。 */
  protected listen<C>(input: DerivedDataInput<C>, how: (change: C, mark: DerivedDataMark<K>) => void): void {
    if (!input || typeof input.subscribe !== "function") throw new Error(`DerivedData ${this.#name}: listen(input, how): input has subscribe()`);
    if (typeof how !== "function") throw new Error(`DerivedData ${this.#name}: listen(input, how): how is a function (change, mark)`);
    this.#need("listen");
    this.#inputs.push({ sub: input.subscribe() as DerivedDataSubscription<unknown>, how: how as (change: unknown, mark: DerivedDataMark<K>) => void });
  }
  /** ② 怎么派生：从头算一份。只许读自己听着的输入；读别的派生数据经 read。 */
  protected abstract compute(key: K, read: DerivedDataRead): V;
  /** 可选：照现在的输入原地补 value，补完必须和从头算的一样。false 或者抛 = 补不了，基类从头算。 */
  protected patch?(key: K, value: V, read: DerivedDataRead): boolean;
  /** 拍成普通 JSON（名单对账用）：同样的内容拍出来逐字一样。 */
  protected abstract photo(value: V): Json;
  /** 名单的照片里这一份的名字（照片照它排）。缺省 String(key)。 */
  protected keyName(key: K): string { return String(key); }

  // ───── 基类替每一样做的
  /** 这一份现在的。 */
  get(key: K): V { this.#need("get"); return this.#get(key); }
  /** 不看留着的、从输入从头算一份，不留（上游是派生数据的也叫它从头算）。别人拍「从头算的」照片用。 */
  fromScratch(key: K): V { return this.compute(key, FROM_SCRATCH); }
  /** 别的派生数据拿我当输入：交「哪几份动过」。下游来取账时，我先把自己的账取了、标好脏，不算。 */
  subscribe(): DerivedDataSubscription<DerivedDataKeysChanged<K>> {
    const d: { keys: Set<K> | null } = { keys: new Set<K>() };
    this.#down.add(d);
    return {
      take: () => {
        if (this.#open) this.#drain();
        const keys = d.keys;
        if (keys !== null && keys.size === 0) return null;
        d.keys = new Set<K>();
        return keys ?? "all";
      },
      close: () => { this.#down.delete(d); },
    };
  }
  /** 关掉订阅、从名单上拿掉、留着的放掉。之后 get = 抛。叫第二次 = 什么都不做。 */
  close(): void {
    if (!this.#open) return;
    this.#open = false;
    for (const i of this.#inputs) i.sub.close();
    this.#unlist();
    this.#dropAll();
  }

  // ───── 里面
  #need(what: string): void { if (!this.#open) throw new Error(`${this.#name} is closed (${what})`); }
  #failed(e: unknown): void { this.#fault ??= Object.freeze({ error: e }); }
  /** 留着的全部放掉；下游 = 全部动过。 */
  #dropAll(): void { this.#kept.clear(); for (const d of this.#down) d.keys = null; }
  /** 把每个输入的账取了，翻成留着的每一份身上的脏。 */
  #drain(): void {
    for (const i of this.#inputs) {
      const change = i.sub.take();
      if (change === null) continue;
      try { i.how(change, this.#mark); } catch (e) { this.#failed(e); this.#mark.all("rebuild"); }
    }
  }
  #get(key: K): V {
    this.#drain();
    let k = this.#kept.get(key);
    if (k && k.dirt === "patch") {
      let ok = false;
      if (this.patch) { try { ok = this.patch(key, k.value, KEPT) === true; } catch (e) { this.#failed(e); ok = false; } }
      k.dirt = ok ? "clean" : "rebuild";
    }
    if (!k || k.dirt !== "clean") { k = { value: this.compute(key, KEPT), dirt: "clean" }; this.#kept.set(key, k); }
    return k.value;
  }
  #shot(pick: (key: K) => V): Json {
    this.#drain();
    const out: Record<string, Json> = {};
    const names = [...this.#kept.keys()].map((key) => [this.keyName(key), key] as const).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    for (const [name, key] of names) out[name] = this.photo(pick(key));
    return out;
  }
}
const KEPT: DerivedDataRead = (from, key) => from.get(key);
const FROM_SCRATCH: DerivedDataRead = (from, key) => from.fromScratch(key);
