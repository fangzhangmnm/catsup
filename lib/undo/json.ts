// lib/undo/json.ts —— JSON 组件：按名字一份 JSON 值，原地改（大刀第一刀第 3 节「JSON」；第六刀「放、插、删和带身份的地址」；大刀第七刀第 2 节「原地改」）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）；第六刀长出放 / 插 / 删、find、touched；第七刀改成原地改、当场的订阅（edited 2026-11-22 by Claude Opus 5.5）；第八刀第 5 节订阅的人抛了不往外抛、记在 fault 上、第 2 节写之前交核心这一条指令的地址（edited 2026-11-23 by Claude Opus 5.5）。
// 这个组件是一本大字典（名字 → 一份 JSON 值）。它不知道名字是什么、值里的字段是什么意思。
//
// 读的规矩：
//   读出来的是活的：之后有人写了，手里的跟着变。
//   被拿掉的那一块（换下来的、删掉的）不许再用。
//   要留一份不变的，当场 copyJson。
//
// 存法：活的值是普通的字典和数组，不冻住；写直接改到位。交进来的值（放的值、插的项、load 的值）一律抄一份再放进去，抄的时候
//   查是不是 JSON——所以一份值是一棵树，里面没有两处是同一个对象；一个对象从造出来起就住在同一个容器的同一格里（拿掉、放回都是那一格）。
// 账：三本，和稠密数组一样——这一步里每两个记号之间各一本（段）、上一次发布以来一本。每本照先后记：
//   每一格（大字典里的一个名字；一个字典里已有的一个键；带身份的清单里身份是某个值的那一项）这本账里第一次被换之前的旧值，同一本里再换不再记；
//   字典里加一个键、删一个键（加的带上放在哪一位，「最后」就记最后；删的带上它删之前排第几），清单的每一次插、删（哪张清单、哪几项、当时排在哪），每一下都记。
//   找位置的扫只在一处：指令里删的时候，一条指令一个字典扫一遍（第 5½ 节）；倒着做一律不扫，位置照那一行抄。
//   账里不带一个字典全部的键（第 2c 段：十万个键的字典删一个键，只多一个位置）；
//   被写过的地方一路上的节点（比的时候只走它们：没在路上的那一块前后一定一样）。
//   回到记号 = 把那之后的几段倒着放回去（同一个对象放回原处；删掉的键放回它原来那一位，所以先后也回去了）。
//   落定 = 各段并成一条记录（只留真变了的名字的那几行）；没变的名字在这一步里的写倒回去（施工单 2½ 第 2 条：记录靠对象认容器）。
//   撤销、重做 = 照记录倒着放回去，顺手记下反过来的那一条交回。记录里只有变动：换下来、删掉的那几块，没有整份的旧值，也没有旧清单。
// 真没变：一个名字照账上的旧值摆回去的样子（只看账、不动活的值）和现在逐样一样（键的先后也算）。插进去又删掉的一项抵消；
//   删掉又插回一模一样的一项、字典删键又放回而先后没变，也是没变（逐样比，比施工单 2½ 第 1、3 条的放宽更严：不多报）。
// 放 / 插 / 删：一条指令 = 一种动作 + 一个容器 + 一串目标。每个目标都照这条指令开始之前的样子找；全部找齐、查完才动手——
//   所以有一个目标不合法 = 抛，什么都没做。带身份的清单：对着字段 by，每一项是字典、有 by、值是字符串或有限的数、互不相同。
//   身份 → 位置每张清单（每个 by）缓存一份：插、删之后整张作废；换掉一项作废别的字段的那几份；一项里的某个键被写作废那个字段的那一份。
// 代价：改 n 个目标 = n 次赋值加至多 n 行账（每本），和容器里一共多少项无关；插、删 = 清单挪一次位；字典删键 = 一条指令一个字典扫一遍找位置（删几个都只扫一遍）；倒着做不扫：
//   一次倒着放里每个加过删过键的字典取一次 Object.keys、每一行只动那一串，做完排一次（随那一个字典的键数，和放回几个键无关；第 5½ 节后半）。
//   落定、问变了什么 = 只走被写过的路上的节点；路上的清单有插删时随那张清单的长度。
// onWrite（第七刀第 2 节「当场的订阅」）：五种原始的写（大字典里换一个名字、字典里换一个键、清单里换一项、插几项、删几项）
//   每做完一下当场叫一次——正着写、回到记号、撤销、重做、load、落定时把没变的名字倒回去，没有例外。叫的那一刻树正好是这一下刚做完的样子，
//   只有一处例外：倒着放的时候，叫的那一刻有哪些键、值是什么是准的，字典里键的先后要到这一次倒着放做完才排回去，听的人不许靠它（第 5½ 节后半）。
//   原始值换成 === 的同一个值 = 这一下不做（不记账、不叫）。它里面写这个组件 = 抛（这一抛也算它抛的）。
//   它抛（第八刀第 5 节）：收的人出的错是收的人自己的账坏了，不是这一下写坏了——接住，这一下照样做完、整条照样做完、后面的照样叫它；
//   七条路（put、insert、delete、load、rewindTo、seal、swap）都不因为它抛，成不成只看树。第一个错记在 fault 上，clearFault() 清掉。
//   交给它的是真的对象；不为叫它造对象。
// 不变量（随机走靠它们）：
//   1. 一棵树：一个名字的值里没有两处是同一个对象；不同名字之间也没有（交进来的一律抄）。
//   2. 倒着放回到原样：任何一段账倒着放完，树上是那一段开始时的同一批对象、同样的内容和先后。
//   3. 每一下原始的写发生的那一刻，它的容器在树上。
//   4. 历史里的每一条记录，轮到它对调的时候，它指着的容器都在树上（后进先出 + 第 2 条 + 落定时没变的名字倒回去）。
//   5. 缓存着的身份对照和清单现在的样子一致（插删整张作废、换一项作废别的字段的、一项里写一个键作废那个字段的）。
//      「一项里写一个键」不认那个字典是不是清单里的一项：键名是某张对照用过的字段 = 全部对照作废（第七刀的补第二步第 1 处）。
//      会多丢（写了一个不是清单项的字典里正好叫 id 的键），多丢只是下一次按身份找时重建一遍；不会少丢。
// devChecks（第七刀第 4 节）：开着时 get / find 交出去的是只读的壳（Proxy；一个对象一个壳，往下读到的也是壳）：改它 = 当场抛；
//   读一块已经被拿出这个组件的值 = 当场抛，放回去之后又能读。拿出来的集合由五种原始的写维护（离开树的放进去、回到树上的拿出来），只在开着时维护。
//   关着 = 交真的对象。组件里面、交给 onWrite 的一律是真的对象。
// 本文件只 import core.ts、show.ts。

import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";
import { show } from "./show.ts";

export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
type Val = Json | undefined;
type MDict = Record<string, Json>;
type MList = Json[];

/** 目标的名字：字典里 = 键（字符串）；带身份的清单里 = 那一项的身份的值。 */
export type JsonId = string | number;
/** 地址里的一步：字典的键；或者清单里「by 这个字段等于 is」的那一项。没有「第几项」。 */
export type JsonStep = string | { readonly by: string; readonly is: JsonId };
export type JsonPath = readonly JsonStep[];

export interface JsonTouched {
  /** 从这个名字的值的根起的一条路。 */
  readonly at: JsonPath;
  /** null = 写的就是 at 这一处（at 是空的 = 整份值）。
   *  不是 null = at 是容器，写的是它的这些孩子（去过重）里 sub 这一处；by = 清单的身份字段，字典 = null。 */
  readonly children: { readonly by: string | null; readonly ids: readonly JsonId[]; readonly sub: JsonPath } | null;
  /** 大刀第十五刀 4½：并进这一条的写全是「数值的写」（一格换下来的和换上去的值都是纯数值：数、字符串、布尔、空，
   *  或者只装这些的数组；原来没有、现在没有这一格都不算）。只会从 true 变成 false。diff 不走、不比、不交这种条目（覆盖：谁要现在的值自己读）。 */
  readonly plain: boolean;
}
/** 一处真变了的地方（大刀第十四刀第 1.1 节）。at = 从这个名字的值的根起的路。
 *  before = 这一份清单的起点时这一处的值（那时没有 = undefined）；after = 现在的值（现在没有 = undefined）。 */
export type JsonDiffVisit = (at: JsonPath, before: Json | undefined, after: Json | undefined) => void;
export interface JsonChange {
  readonly key: string;
  readonly touched: readonly JsonTouched[];
  /** 把这个名字在这一段里每一处真变了的地方交给 visit（只走被写过的路；同一个容器就往里走，换了一个就在这里报一次；
   *  清单的项照身份写成 { by, is }；报的地方互不包含）。只在拿到这份清单的那一下能叫（之后写过 = 抛）；
   *  before 只在 visit 那一下里能读（devChecks 开着时之后再读 = 抛）。这个口只给工件用。
   *  大刀第十五刀 4½：touched 里 plain 的条目（数值的写 = 覆盖）不走、不比、不报；要现在的值自己读。 */
  diff(visit: JsonDiffVisit): void;
}
export interface JsonChanges { readonly changed: readonly JsonChange[] }
/** 写之前交给核心的 where（第八刀第 2 节）：这一条指令的地址。at 从大字典起（空 = ids 就是名字；不空 = 第一步是名字），是查过样子的那一份；
 *  by / sub 同指令；ids 同指令（insert 给空数组：那一步是「这张清单里的某一项」，身份用不上）。一条指令一个。 */
export interface JsonWriteSite { readonly at: JsonPath; readonly by: string | undefined; readonly ids: readonly JsonId[]; readonly sub: JsonPath }
/** 当场的订阅：name 这个名字的值里，容器 node（null = 那本大字典，这时 key 就是 name）的 key 这一格从 before 变成 after（undefined = 没有）。
 *  容器是字典 = key 是键；是带身份的清单 = key 是那一项的身份，before / after 是那一项。都是真的对象：听的人不许留着、不许改。
 *  倒着放（回到记号、撤销、重做、落定时倒回没变的名字）时：叫的那一刻有哪些键、值是什么是准的；键的先后要到这一次倒着放做完才排回去，不许靠它。 */
export type JsonWriteListener = (name: string, node: Json | null, key: JsonId, before: Json | undefined, after: Json | undefined) => void;

/** 两份一样不一样：同一个对象，或者逐样比都一样（键的先后也算）。 */
export function sameJson(a: Val, b: Val): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameJson(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] !== kb[i]) return false;
    if (!sameJson((a as Record<string, Json>)[ka[i]], (b as Record<string, Json>)[kb[i]])) return false;
  }
  return true;
}

const isPlain = (v: object) => { const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; };
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const def = (o: Record<string, unknown>, k: string, v: unknown) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
const isDict = (v: Val): v is MDict => v !== null && typeof v === "object" && !Array.isArray(v);
const isObj = (v: Val): v is MDict | MList => v !== null && typeof v === "object";
const isId = (v: unknown): v is JsonId => typeof v === "string" || (typeof v === "number" && Number.isFinite(v));
/** 抄进来报错用的「哪一处」：w 后面跟 label[i]（label = null 就只有 w）。只在真要抛的时候才拼成一句话（第七刀的补第二步第 3 处）。 */
interface Where { w: string; label: string | null; i: number }
const whereText = (b: Where) => (b.label === null ? b.w : `${b.w} ${b.label}[${b.i}]`);
const trailText = (base: Where, trail: readonly (string | number)[]) => whereText(base) + trail.map((t) => (typeof t === "number" ? `[${t}]` : `.${t}`)).join("");

// ---- 什么算 JSON：只这一处查 ----
/** copyJson 冻过的值（按对象认）：再交给 copyJson 原样交回。只给手势记的命令参数用，组件里面从来不放冻住的。 */
const FROZEN = new WeakSet<object>();
/** 查是不是 JSON，交回一份新的。freeze = 深冻住（copyJson 用）；不然 = 普通的、可以原地改的（组件里面放的）。
 *  调的人之后改他那一份都不影响这一份。不是 JSON = 抛，说清是哪一处。 */
/** 查环：这一路上面的几层。头 ANC_SHALLOW 层放在数组 anc 里（一个一个比，层数少时比查集合便宜、放进拿出不造东西），更深的放进 seen。 */
const ANC_SHALLOW = 32;
function take(v: unknown, base: Where, trail: (string | number)[], anc: object[], seen: Set<object>, freeze: boolean): Json {
  if (v === null || typeof v === "boolean" || typeof v === "string") return v as Json;
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new Error(`${trailText(base, trail)}: ${v} is not a finite number`); return v; }
  if (typeof v !== "object") throw new Error(`${trailText(base, trail)}: a ${typeof v} is not JSON`);
  if (freeze && FROZEN.has(v)) return v as Json;
  const deep = anc.length >= ANC_SHALLOW;
  if (anc.includes(v) || (deep && seen.has(v))) throw new Error(`${trailText(base, trail)}: a cycle is not JSON`);
  if (deep) seen.add(v); else anc.push(v);
  let out: MDict | MList;
  if (Array.isArray(v)) {
    const a: MList = [];
    for (let i = 0; i < v.length; i++) {
      if (!(i in v)) { trail.push(i); throw new Error(`${trailText(base, trail)}: a hole is not JSON`); }
      trail.push(i);
      const c = take(v[i], base, trail, anc, seen, freeze);
      trail.pop();
      a.push(c);
    }
    out = a;
  } else if (!isPlain(v)) throw new Error(`${trailText(base, trail)}: a ${Object.prototype.toString.call(v)} is not a plain object`);
  else {
    const o: MDict = {};
    for (const k of Object.keys(v)) {
      trail.push(k);
      const c = take((v as Record<string, unknown>)[k], base, trail, anc, seen, freeze);
      trail.pop();
      def(o, k, c);
    }
    out = o;
  }
  if (deep) seen.delete(v); else anc.pop();
  if (freeze) { Object.freeze(out); FROZEN.add(out); }
  return out as Json;
}
/** 抄进来：查是不是 JSON，交回一份普通的新的（冻过的也抄：组件里面不放冻住的）。 */
// 抄进来一份一份地叫：查环的集合、记路的数组、「哪一处」每次开头清空重用，不为每个值新建（第七刀的补第二步第 3 处）。
// 读交进来的值可能叫到调的人的读取器、它再叫抄进来：套着叫时里面那一次用自己新的一份，不碰外面那一次的。
const IN_WHERE: Where = { w: "", label: null, i: 0 }, IN_TRAIL: (string | number)[] = [], IN_ANC: object[] = [], IN_SEEN = new Set<object>();
let inBusy = false;
const copyIn = (v: unknown, where: string, label: string | null = null, i = 0): Json => {
  if (inBusy) return take(v, { w: where, label, i }, [], [], new Set(), false);
  inBusy = true;
  IN_WHERE.w = where; IN_WHERE.label = label; IN_WHERE.i = i; IN_TRAIL.length = 0; IN_ANC.length = 0;
  // 走完一份 take 自己把放进去的都拿掉了，不用清；只有抛了才清（集合清一次 = 引擎换一张新表）
  try { return take(v, IN_WHERE, IN_TRAIL, IN_ANC, IN_SEEN, false); } catch (e) { if (IN_SEEN.size) IN_SEEN.clear(); throw e; } finally { inBusy = false; }
};
/** 查是不是 JSON，交回深冻住的一份新的：原来那份不动、不冻（调的人之后改它不影响这一份）。不是 = 抛。
 *  手势记命令的参数用（大刀第三刀第 3 节「进门」）；要留一份不变的读出来的值也用它。它冻过的值原样交回，不再抄。 */
export function copyJson(v: unknown, where: string): Json { return take(v, { w: where, label: null, i: 0 }, [], [], new Set(), true); }

// ---- 地址 ----
/** 清单 → by → 身份到位置（不是带身份的清单 = null）。 */
let INDEX = new WeakMap<MList, Map<string, Map<JsonId, number> | null>>();
/** 给哪张清单按哪个字段建过对照，那个字段名就放进来（只进不出）。字典里一格被写、键名在这里 = 全部对照作废一次（见不变量 5）。 */
const INDEXED_BY = new Set<string>();
function idIndex(list: Val, by: string): Map<JsonId, number> | null {
  if (!Array.isArray(list)) return null;
  const arr = list as MList;
  let per = INDEX.get(arr);
  const hit = per?.get(by);
  if (hit !== undefined) return hit;
  let m: Map<JsonId, number> | null = new Map();
  for (let i = 0; i < arr.length; i++) {
    const it = arr[i];
    if (!isDict(it) || !hasOwn(it, by)) { m = null; break; }
    const id = it[by];
    if (!isId(id) || m.has(id)) { m = null; break; }
    m.set(id, i);
  }
  if (!per) { per = new Map(); INDEX.set(arr, per); }
  per.set(by, m);
  INDEXED_BY.add(by);
  return m;
}

/** 调的人交进来的路：查形状，交回这个库自己的一份（冻住）。 */
function ownPath(p: unknown, what: string): JsonPath {
  if (!Array.isArray(p)) throw new Error(`${what}: a path is an array of steps, got ${show(p)}`);
  const out: JsonStep[] = [];
  for (let i = 0; i < p.length; i++) {
    const s: unknown = p[i];
    if (typeof s === "string") out.push(s);
    else if (isDict(s as Val) && typeof (s as { by: unknown }).by === "string" && isId((s as { is: unknown }).is)) out.push(Object.freeze({ by: (s as { by: string }).by, is: (s as { is: JsonId }).is }));
    else throw new Error(`${what}: step ${i} of a path is a key or { by, is }, got ${show(s)}`);
  }
  return Object.freeze(out);
}
const showStep = (s: JsonStep) => (typeof s === "string" ? show(s) : `{${s.by}=${show(s.is)}}`);
const showPath = (p: JsonPath) => `[${p.map(showStep).join(" ")}]`;

/** 走一步。走不通 = undefined。 */
function stepIn(node: Val, s: JsonStep): Val {
  if (typeof s === "string") return isDict(node) && hasOwn(node, s) ? node[s] : undefined;
  const i = idIndex(node, s.by)?.get(s.is);
  return i === undefined ? undefined : (node as MList)[i];
}

/** 一个节点是从带身份的清单里走进来的那一项：它的 by 字段不许经键改掉（改了清单就不再是带身份的清单）。 */
interface Guard { readonly by: string; readonly id: JsonId }
class Bad extends Error {}
/** 一个目标最后落在哪一格：字典的键，或者带身份的清单里的一项。 */
type Spot = { readonly d: MDict; readonly k: string } | { readonly L: MList; readonly by: string; readonly id: JsonId; readonly p: number };
/** 从 node 起照 sub 走到最后一步的容器，查 op 合不合法，交回那一格。路上经过的节点（含 node，不含最后那个容器：写它会有账，账认得它）放进 path。走不通 / 不合法 = 抛 Bad。 */
function resolve(node: Json, guard: Guard | null, sub: JsonPath, op: "put" | "del", v: Val, path: object[]): Spot {
  let cur: Json = node;
  for (let i = 0; i < sub.length - 1; i++) {
    if (isObj(cur)) path.push(cur);
    const s = sub[i], next = stepIn(cur, s);
    if (next === undefined) throw new Bad(`${showPath(sub.slice(0, i + 1))} does not go through`);
    guard = typeof s === "string" ? null : { by: s.by, id: s.is };
    cur = next;
  }
  const s = sub[sub.length - 1];
  if (typeof s === "string") {
    if (!isDict(cur)) throw new Bad(`${showPath(sub)} ends in a ${show(cur)}, not a dictionary`);
    if (op === "del") {
      if (!hasOwn(cur, s)) throw new Bad(`${showPath(sub)}: key ${show(s)} is not there`);
      if (guard && guard.by === s) throw new Bad(`${showPath(sub)}: ${show(s)} is the identity field of a list item; take the item out instead`);
    } else if (guard && guard.by === s && v !== guard.id) throw new Bad(`${showPath(sub)}: ${show(s)} is the identity field of a list item; it stays ${show(guard.id)}`);
    return { d: cur, k: s };
  }
  const ix = idIndex(cur, s.by);
  if (!ix) throw new Bad(`${showPath(sub)}: a ${show(cur)} is not a list with identity ${show(s.by)}`);
  const at = ix.get(s.is);
  if (at === undefined) throw new Bad(`${showPath(sub)}: no item with ${s.by} = ${show(s.is)}`);
  if (op === "put" && (!isDict(v) || !hasOwn(v, s.by) || v[s.by] !== s.is)) throw new Bad(`${showPath(sub)}: the new item's ${show(s.by)} must be ${show(s.is)}`);
  return { L: cur as MList, by: s.by, id: s.is, p: at };
}

/** 清单里拿掉这几个位置（升序），一趟挪完；交回拿掉的那几项。 */
function removeAt(L: MList, pos: readonly number[]): MList {
  const out: MList = [];
  if (!pos.length) return out;
  let j = 0, w = pos[0];
  for (let i = pos[0]; i < L.length; i++) {
    if (j < pos.length && i === pos[j]) { out.push(L[i]); j++; } else L[w++] = L[i];
  }
  L.length = w;
  return out;
}
/** 清单里把这几项放到这几个位置（升序；是放完之后的位置），一趟挪完。 */
function insertAt(L: MList, pos: readonly number[], items: readonly Json[]): void {
  const k = pos.length;
  if (!k) return;
  const n = L.length;
  L.length = n + k;
  let src = n - 1, j = k - 1;
  for (let dst = n + k - 1; dst >= pos[0]; dst--) {
    if (j >= 0 && dst === pos[j]) L[dst] = items[j--] as Json; else L[dst] = L[src--];
  }
}

// ---- 写过哪几处（touched，第六刀）----
interface TEnt { readonly at: JsonPath; readonly by: string | null; readonly sub: JsonPath; readonly ids: Set<JsonId> | null; plain: boolean }
type TAcc = Map<string, Map<string, TEnt>>;
const encStep = (s: JsonStep) => (typeof s === "string" ? `s${s.length}:${s}` : `b${s.by.length}:${s.by}${typeof s.is === "string" ? `s${s.is.length}:${s.is}` : `n${s.is}`}`);
const encPath = (p: JsonPath) => { let o = `${p.length}`; for (const s of p) o += encStep(s); return o; };
function addT(acc: TAcc, key: string, at: JsonPath, ch: { readonly by: string | null; readonly ids: Iterable<JsonId>; readonly sub: JsonPath } | null, plain: boolean): void {
  let m = acc.get(key);
  if (!m) { m = new Map(); acc.set(key, m); }
  const k = ch ? `c${ch.by === null ? "-" : encStep(ch.by)}${encPath(at)}|${encPath(ch.sub)}` : `n${encPath(at)}`;
  const e = m.get(k);
  if (!e) { m.set(k, { at, by: ch ? ch.by : null, sub: ch ? ch.sub : EMPTY, ids: ch ? new Set(ch.ids) : null, plain }); return; }
  if (!plain) e.plain = false;
  if (ch && e.ids) for (const id of ch.ids) e.ids.add(id);
}
function addFrozen(acc: TAcc, key: string, list: readonly JsonTouched[]): void {
  for (const t of list) addT(acc, key, t.at, t.children, t.plain);
}
function addAcc(acc: TAcc, key: string, from: Map<string, TEnt> | undefined): void {
  if (from) for (const e of from.values()) addT(acc, key, e.at, e.ids ? { by: e.by, ids: e.ids, sub: e.sub } : null, e.plain);
}
const EMPTY: JsonPath = Object.freeze([]);
/** 纯数值（第十五刀 4½）：数、字符串、布尔、空，或者只装这些的数组（可以再套数组，里面没有字典）。没有（undefined）不算。 */
function isPlainVal(v: Val): boolean {
  if (v === null) return true;
  const t = typeof v;
  if (t === "number" || t === "string" || t === "boolean") return true;
  if (!Array.isArray(v)) return false;
  for (const x of v) if (!isPlainVal(x)) return false;
  return true;
}
const EMPTY_IDS: readonly JsonId[] = Object.freeze([]);
const NONE: readonly JsonTouched[] = Object.freeze([]);
function frozenT(m: Map<string, TEnt> | undefined): readonly JsonTouched[] {
  if (!m || !m.size) return NONE;
  const out: JsonTouched[] = [];
  for (const e of m.values()) out.push(Object.freeze({ at: e.at, children: e.ids ? Object.freeze({ by: e.by, ids: Object.freeze([...e.ids]), sub: e.sub }) : null, plain: e.plain }));
  return Object.freeze(out);
}

// ---- 账 ----
/** 一行账。t：0 = 大字典里的一个名字；1 = 一个字典里的一个键（op：换 / 加 / 删；同一格的换在一本账里只记第一次，加和删每一下都记。
 *  pos：加 = 放在哪一位（LAST = 加在最后），删 = 它删之前在 Object.keys 里排第几（照着「加在最后」倒回来的删 = LAST）；换不用）；
 *  2 = 带身份的清单里换掉的一项（pos = 当时的位置）；3 = 清单里插（ins）或者删的几项（pos = 升序；插 = 插完之后的位置，删 = 删之前的位置）。
 *  old = 写之前的值（undefined = 没有）。账里不带一个字典全部的键：删一个键只多一个位置。 */
type Entry =
  | { readonly t: 0; readonly name: string; readonly old: Val }
  | { readonly t: 1; readonly name: string; readonly node: MDict; readonly key: string; readonly old: Val; readonly op: KeyOp; readonly pos: number }
  | { readonly t: 2; readonly name: string; readonly node: MList; readonly by: string; readonly id: JsonId; readonly pos: number; readonly old: Json }
  | { readonly t: 3; readonly name: string; readonly node: MList; readonly by: string; readonly pos: readonly number[]; readonly items: readonly Json[]; readonly ins: boolean };
const BIG = Object.freeze({});
const slotOf = (by: string, id: JsonId) => `${by}\u0000${typeof id === "string" ? "s" : "n"}${id}`;
class Book {
  readonly log: Entry[] = [];
  readonly dirty = new Map<string, Set<object>>();
  private readonly _seen = new Map<object, string | Set<string>>();
  /** 这一格这本账里第一次被换？是就记上、交回 true。 */
  first(node: object, slot: string): boolean {
    const s = this._seen.get(node);
    if (s === undefined) { this._seen.set(node, slot); return true; }
    if (typeof s === "string") { if (s === slot) return false; this._seen.set(node, new Set([s, slot])); return true; }
    if (s.has(slot)) return false;
    s.add(slot);
    return true;
  }
  dirtyOf(name: string): Set<object> { let s = this.dirty.get(name); if (!s) { s = new Set(); this.dirty.set(name, s); } return s; }
}
/** 字典里一个键的三种写；LAST = 「最后那一位」（加在最后；把它倒回去的删）。 */
type KeyOp = 0 | 1 | 2;
const K_SET: KeyOp = 0, K_ADD: KeyOp = 1, K_DEL: KeyOp = 2;
const LAST = -1;
/** 引擎排键的规矩：数组下标样子的键（0 ≤ n < 2³²−1 的规范写法）先、照数排，别的照放进去的先后。 */
function isIndexKey(k: string): boolean { return /^(?:0|[1-9]\d{0,9})$/.test(k) && Number(k) < 4294967295; }
function engineOrder(keys: string[]): string[] {
  let any = false;
  for (const k of keys) if (isIndexKey(k)) { any = true; break; }
  if (!any) return keys;
  const ix = keys.filter(isIndexKey).sort((a, b) => Number(a) - Number(b));
  return ix.concat(keys.filter((k) => !isIndexKey(k)));
}
interface Rec { readonly log: readonly Entry[]; readonly dirty: ReadonlyMap<string, ReadonlySet<object>>; readonly touched: ReadonlyMap<string, readonly JsonTouched[]> }

/** 有没有人在听：有 = 这一个（不为每条指令造对象）。 */
interface Rep { readonly on: true }
const REP: Rep = Object.freeze({ on: true });

// ---- 额度（第五刀之二第 2 节的那组数）：记录拿着的旧值有多大 + 每行账一个固定的数 ----
const B_STR = 16, B_CHAR = 2, B_PRIM = 8, B_NODE = 32, B_ITEM = 8, B_ROW = 48;
function sizeOf(v: Val): number {
  if (v === undefined || v === null || typeof v === "number" || typeof v === "boolean") return B_PRIM;
  if (typeof v === "string") return B_STR + B_CHAR * v.length;
  if (Array.isArray(v)) { let n = B_NODE; for (const x of v) n += B_ITEM + sizeOf(x); return n; }
  let n = B_NODE;
  for (const k of Object.keys(v)) n += B_ITEM + B_STR + B_CHAR * k.length + sizeOf((v as MDict)[k]);
  return n;
}
function touchedBytes(ts: readonly JsonTouched[]): number {
  let n = 0;
  const path = (p: JsonPath) => { let m = 0; for (const s of p) m += B_ITEM + B_STR + B_CHAR * (typeof s === "string" ? s.length : s.by.length + (typeof s.is === "string" ? s.is.length : 4)); return m; };
  for (const t of ts) {
    n += B_NODE + path(t.at);
    if (t.children) { n += B_NODE + path(t.children.sub) + (t.children.by === null ? 0 : B_STR + B_CHAR * t.children.by.length); for (const id of t.children.ids) n += B_ITEM + (typeof id === "string" ? B_STR + B_CHAR * id.length : B_PRIM); }
  }
  return n;
}

/** 第十四刀：touched 拼成一棵树（只走被写过的路）。 */
interface TNode { kids: Map<string, { readonly step: JsonStep; readonly node: TNode }> | null }
function trieOf(ts: readonly JsonTouched[]): TNode {
  const root: TNode = { kids: null };
  const kid = (n: TNode, s: JsonStep): TNode => {
    const k = encStep(s);
    const e = (n.kids ??= new Map()).get(k);
    if (e) return e.node;
    const node: TNode = { kids: null };
    n.kids.set(k, { step: s, node });
    return node;
  };
  for (const t of ts) {
    let n = root;
    for (const s of t.at) n = kid(n, s);
    if (!t.children) continue;
    const { by, ids, sub } = t.children;
    for (const id of ids) { let m = kid(n, by === null ? String(id) : { by, is: id }); for (const s of sub) m = kid(m, s); }
  }
  return root;
}
/** 清单账开头那几项按 by 的身份 → 项（不是带身份的清单 = null；一次 diff 里一张清单一个 by 建一次）。 */
function oldIndex(items: readonly Json[], by: string, memo: Map<string, Map<JsonId, Json> | null>): Map<JsonId, Json> | null {
  if (memo.has(by)) return memo.get(by)!;
  let m: Map<JsonId, Json> | null = new Map();
  for (const it of items) {
    const id = isDict(it) && hasOwn(it, by) ? it[by] : undefined;
    if (!isId(id) || m.has(id)) { m = null; break; }
    m.set(id, it);
  }
  memo.set(by, m);
  return m;
}
/** devChecks 开着时交给 visit 的 before：一层一层的可收回的只读壳，visit 回来就全部收回（之后再读 = 抛）。 */
function revocable(v: object, rs: (() => void)[], name: string): object {
  const seen = new Map<object, object>();
  const wrap = (x: unknown): unknown => {
    if (x === null || typeof x !== "object") return x;
    let p = seen.get(x as object);
    if (p) return p;
    const no = (): never => { throw new Error(`json ${name} diff: before is read-only`); };
    const r = Proxy.revocable(x as object, {
      get: (t, k) => wrap(Reflect.get(t, k)),
      getOwnPropertyDescriptor: (t, k) => { const d = Reflect.getOwnPropertyDescriptor(t, k); if (d && "value" in d && d.configurable) d.value = wrap(d.value); return d; },
      set: no, deleteProperty: no, defineProperty: no, setPrototypeOf: no, preventExtensions: no,
    });
    rs.push(r.revoke); seen.set(x as object, r.proxy); p = r.proxy;
    return p;
  };
  return wrap(v) as object;
}

/** 照几本账（照先后）摆出「账开头的时候」的样子来比：只看账，不动活的值。 */
class OldView {
  private readonly big = new Map<string, Val>();
  /** 字典 → 这几本账里它的那几行（照先后）；moved = 里面有加或者删（键的先后可能变了，比的时候倒推）。 */
  private readonly dicts = new Map<MDict, { es: Extract<Entry, { t: 1 }>[]; moved: boolean }>();
  private readonly lists = new Map<MList, Entry[]>();
  private readonly dirty = new Map<string, Set<object>>();
  readonly names = new Set<string>();
  private _D: ReadonlySet<object> = new Set();
  constructor(books: readonly Book[]) {
    for (const b of books) {
      for (const e of b.log) {
        this.names.add(e.name);
        if (e.t === 0) { if (!this.big.has(e.name)) this.big.set(e.name, e.old); }
        else if (e.t === 1) { let m = this.dicts.get(e.node); if (!m) { m = { es: [], moved: false }; this.dicts.set(e.node, m); } m.es.push(e); if (e.op !== K_SET) m.moved = true; }
        else { let l = this.lists.get(e.node); if (!l) { l = []; this.lists.set(e.node, l); } l.push(e); }
      }
      for (const [n, s] of b.dirty) {
        let t = this.dirty.get(n);
        if (!t) { if (books.length === 1) { this.dirty.set(n, s); continue; } t = new Set(); this.dirty.set(n, t); }
        for (const x of s) t.add(x);
      }
    }
  }
  /** 这个名字前后一样不一样。 */
  same(name: string, cur: Val): boolean {
    this._D = this.dirty.get(name) ?? new Set();
    return this._same(this.big.has(name) ? this.big.get(name) : cur, cur);
  }
  /** 之后的几个问法对着这个名字（第十四刀）；交回账开头时这个名字的值（还没摆回去的那一块本身）。 */
  enter(name: string, cur: Val): Val {
    this._D = this.dirty.get(name) ?? new Set();
    return this.big.has(name) ? this.big.get(name) : cur;
  }
  /** a 照账开头读、b 照现在读，一样不一样（先 enter）。 */
  sameAs(a: Val, b: Val): boolean { return this._same(a, b); }
  /** 字典 d 账开头时 k 那一格的值（没有 = undefined；不摆回去）。 */
  oldKey(d: MDict, k: string): Val { const o = this._oldDict(d); return o.has(k) ? o.get(k) : undefined; }
  /** 清单账开头的那几项（没账 = 它自己）。 */
  oldItems(L: MList): readonly Json[] { return this._items(L); }
  /** 一块账开头的值摆回账开头时的样子：里面没被写过 = 它自己（不抄）；写过 = 一份摆回去的新的。 */
  materialize(v: Val): Val {
    if (!isObj(v) || !(this._D.has(v) || this.dicts.has(v as MDict) || this.lists.has(v as MList))) return v;
    if (Array.isArray(v)) return this._items(v as MList).map((x) => this.materialize(x) as Json);
    const o = this._oldDict(v as MDict), out: MDict = {};
    for (const k of o.keys) out[k] = this.materialize(o.get(k)) as Json;
    return out;
  }
  /** 字典账开头时的键（照先后）和值。 */
  private _oldDict(d: MDict): { readonly keys: readonly string[]; has(k: string): boolean; get(k: string): Val } {
    const m = this.dicts.get(d);
    if (!m) return { keys: Object.keys(d), has: (k) => hasOwn(d, k), get: (k) => d[k] };
    if (!m.moved) {
      const o = new Map<string, Val>();
      for (const e of m.es) if (!o.has(e.key)) o.set(e.key, e.old);
      return { keys: Object.keys(d), has: (k) => hasOwn(d, k), get: (k) => (o.has(k) ? o.get(k) : d[k]) };
    }
    const keys = Object.keys(d), o = new Map<string, Val>();
    for (const k of keys) o.set(k, d[k]);
    for (let i = m.es.length - 1; i >= 0; i--) {
      const e = m.es[i];
      if (e.op === K_DEL) { if (e.pos === LAST || e.pos >= keys.length) keys.push(e.key); else keys.splice(e.pos, 0, e.key); o.set(e.key, e.old); }
      else if (e.op === K_ADD) {
        const at = e.pos === LAST ? keys.length - 1 : e.pos, j = keys[at] === e.key ? at : keys.indexOf(e.key);
        if (j >= 0) keys.splice(j, 1);
        o.delete(e.key);
      } else o.set(e.key, e.old);
    }
    return { keys: engineOrder(keys), has: (k) => o.has(k), get: (k) => o.get(k) };
  }
  /** a 照账开头的样子读，b 照现在的样子读。 */
  private _same(a: Val, b: Val): boolean {
    // 同一个对象、不在路上、也没有账（有账的容器 = 写过的，第七刀的补第二步第 5 处）= 没变
    if (a === b && (!isObj(a) || !(this._D.has(a) || this.dicts.has(a as MDict) || this.lists.has(a as MList)))) return true;
    if (!isObj(a) || !isObj(b)) return a === b;
    if (Array.isArray(a)) {
      if (!Array.isArray(b)) return false;
      const items = this._items(a as MList);
      if (items.length !== b.length) return false;
      for (let i = 0; i < items.length; i++) if (!this._same(items[i], b[i])) return false;
      return true;
    }
    if (Array.isArray(b)) return false;
    // 字典：照账倒推键的先后和旧值（只有换 = 先后没变；有加有删 = 倒推一份临时的；那一下刚做完时它在 pos，数字样子的键由引擎排，对不上就找）
    const o = this._oldDict(a as MDict), ka = o.keys, kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) return false;
      if (!this._same(o.get(ka[i]), (b as MDict)[ka[i]])) return false;
    }
    return true;
  }
  /** 清单账开头的那几项：照账倒推一份（临时的）。 */
  private _items(L: MList): readonly Json[] {
    const es = this.lists.get(L);
    if (!es) return L;
    const c = L.slice();
    for (let i = es.length - 1; i >= 0; i--) {
      const e = es[i];
      if (e.t === 2) c[e.pos] = e.old;
      else if (e.t === 3) { if (e.ins) removeAt(c, e.pos); else insertAt(c, e.pos, e.items); }
    }
    return c;
  }
}

export class JsonStore implements WorkpieceComponent<Rec> {
  readonly name: string;
  private readonly _wp: Workpiece;
  private readonly _cur = new Map<string, Json>();
  /** 这一步的几段：第 i 段 = 第 i 个记号到第 i + 1 个之间（第 0 段从这一步开头起）。 */
  private _segs: Book[] = [new Book()];
  /** 上一次发布到现在。 */
  private _pub = new Book();
  /** 写过哪几处：这一步开头到现在；上一次发布到现在。 */
  private _tStep: TAcc = new Map();
  private _tPub: TAcc = new Map();
  private readonly _onWrite: JsonWriteListener | null;
  /** devChecks 开着才有：壳、壳上面是谁、拿出这个组件的那几块。 */
  private readonly _dev: { shells: WeakMap<object, object>; upper: WeakMap<object, object | null>; out: WeakSet<object>; handler: ProxyHandler<object> } | null;
  private _inWrite = false;
  /** onWrite 抛的第一个（没抛过 = null）。 */
  private _fault: { readonly error: unknown } | null = null;
  /** 一次倒着放里，键的先后先不排：字典 → 它的键应该是什么先后（第一次碰到时取一次 Object.keys，之后只动这一串）。不在倒着放 = null。 */
  private _order: Map<MDict, string[]> | null = null;
  /** 写了几下（第十四刀：diff 只在拿到清单的那一下能叫，之后写过 = 抛）。 */
  private _gen = 0;

  /** onWrite：见 JsonWriteListener 和文件头。devChecks：见文件头。 */
  constructor(wp: Workpiece, name: string, opts: { onWrite?: JsonWriteListener; devChecks?: boolean } = {}) {
    this.name = name; this._wp = wp;
    if (opts.onWrite !== undefined && typeof opts.onWrite !== "function") throw new Error(`json ${name}: onWrite is a function`);
    this._onWrite = opts.onWrite ?? null;
    this._dev = opts.devChecks === true ? this._makeDev() : null;
    wp.attach(this);
  }
  private _makeDev(): NonNullable<JsonStore["_dev"]> {
    const shells = new WeakMap<object, object>(), upper = new WeakMap<object, object | null>(), out = new WeakSet<object>(), name = this.name;
    const alive = (t: object, what: string) => {
      for (let x: object | null | undefined = t; x; x = upper.get(x)) if (out.has(x)) throw new Error(`json ${name}: ${what} a value that has been taken out of this store (devChecks; copyJson it while it is still there to keep one)`);
    };
    const ro = (t: object, what: string): never => { alive(t, what); throw new Error(`json ${name}: a value read out of this store is read-only (devChecks): ${what}`); };
    const dev = { shells, upper, out, handler: null as unknown as ProxyHandler<object> };
    const wrap = (v: unknown, up: object): unknown => (v !== null && typeof v === "object" ? this._shell(v as object, up) : v);
    dev.handler = {
      get: (t, k) => { alive(t, "reading"); return wrap(Reflect.get(t, k), t); },
      has: (t, k) => { alive(t, "reading"); return Reflect.has(t, k); },
      ownKeys: (t) => { alive(t, "reading"); return Reflect.ownKeys(t); },
      getOwnPropertyDescriptor: (t, k) => {
        alive(t, "reading");
        const d = Reflect.getOwnPropertyDescriptor(t, k);
        if (d && "value" in d && d.value !== null && typeof d.value === "object" && d.configurable) d.value = wrap(d.value, t);
        return d;
      },
      set: (t, k) => ro(t, `setting ${String(k)}`),
      deleteProperty: (t, k) => ro(t, `deleting ${String(k)}`),
      defineProperty: (t, k) => ro(t, `defining ${String(k)}`),
      setPrototypeOf: (t) => ro(t, "setting the prototype"),
      preventExtensions: (t) => ro(t, "preventing extensions"),
    };
    return dev;
  }
  /** 一个真的对象的壳（一个对象一个），顺手记下它上面是谁（null = 一个名字的整份）。 */
  private _shell(v: object, up: object | null): object {
    const d = this._dev!;
    let sh = d.shells.get(v);
    if (!sh) { sh = new Proxy(v, d.handler); d.shells.set(v, sh); if (!d.upper.has(v)) d.upper.set(v, up); }
    return sh;
  }
  /** 出口：开着 devChecks 包一层壳，原始值直接交。 */
  private _out(v: Val, up: object | null): Json | undefined { return this._dev && isObj(v) ? (this._shell(v, up) as Json) : v; }
  /** 五种原始的写里：left 离开树、came 回到树上（只在 devChecks 开着时记）。 */
  private _moved(left: Val, came: Val): void {
    this._gen++;
    const d = this._dev;
    if (!d) return;
    if (isObj(left)) d.out.add(left);
    if (isObj(came)) d.out.delete(came);
  }

  get(key: string): Json | undefined { return this._out(this._cur.get(key), null); }
  has(key: string): boolean { return this._cur.has(key); }
  keys(): IterableIterator<string> { return this._cur.keys(); }
  /** onWrite 抛过的第一个错（没抛过 = null）。它抛了 = 收的人自己的账坏了；这个组件的树和历史照样是对的。 */
  get fault(): { readonly error: unknown } | null { return this._fault; }
  /** 清掉 fault（收的人把自己的账重新理好之后叫）。 */
  clearFault(): void { this._fault = null; }

  /** 照地址找。走不通（键不在、不是字典、不是带身份的清单、没有那一项）= undefined，不抛。空的路 = 抛。 */
  find(path: JsonPath): Json | undefined {
    const P = ownPath(path, `json ${this.name} find`);
    if (!P.length) throw new Error(`json ${this.name} find: the path is empty (the first step is a name)`);
    if (typeof P[0] !== "string") throw new Error(`json ${this.name} find: the first step is a name, got ${showStep(P[0])}`);
    let node: Val = this._cur.get(P[0]), up: object | null = null;
    if (this._dev && isObj(node)) this._shell(node, null);
    for (let i = 1; i < P.length && node !== undefined; i++) {
      const next = stepIn(node, P[i]);
      if (this._dev && isObj(next)) this._shell(next, node as object);   // 走一步包一步（记下上面是谁）
      up = node as object; node = next;
    }
    return this._out(node, P.length > 1 ? up : null);
  }

  /** 打开文件时放进去（抄一份）：不是一步，不进历史。有一步开着、或者这个名字已经有了 = 抛。 */
  load(key: string, value: Json): void {
    if (this._inWrite) throw new Error(`json ${this.name} load: writing inside onWrite is not allowed`);
    if (this._wp.open) throw new Error(`json ${this.name}: load ${key} while a step is open`);
    if (this._cur.has(key)) throw new Error(`json ${this.name}: load ${key}: already there`);
    const v = copyIn(value, `json ${this.name}.${key}`);
    const rep = this._rep();
    this._big(key, v, [], rep);
  }

  /** 放：at 指着容器；没给 by = 字典（ids 是键），给了 by = 对着 by 的带身份的清单（ids 是身份的值）。
   *  每个目标是容器的一个孩子，动作落在孩子里 sub 指的那一处（sub 空 = 孩子自己）。同一个 id 几次 = 后面的盖前面的。
   *  字典、sub 空：键在 = 原位换，不在 = 加在最后。别的情况那一处的上面都得在。 */
  put(pass: WritePass, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts: { readonly by?: string; readonly sub?: JsonPath } = {}): void {
    const what = `json ${this.name} put`;
    this._enter(what);
    const { A, S, by } = this._shape(what, at, opts);
    if (!Array.isArray(ids) || !Array.isArray(values) || ids.length !== values.length) throw new Error(`${what}: ids and values are arrays of the same length`);
    this._before(pass, what, A, by, ids, S);
    const vs = values.map((v, i) => copyIn(v, what, "values", i));
    const c = this._container(what, A, by);
    if (!ids.length) return;
    const fail = (id: unknown, e: unknown): never => { throw new Error(`${what} ${showPath(A)} target ${show(id)}: ${e instanceof Bad ? e.message : String(e)}`); };
    const spots: (Spot | null)[] = new Array(ids.length), path: object[] = [];
    let roots: { name: string; path: object[] }[] | null = null;
    if (c === null) {
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string") fail(id, "a name is a string");
        if (!S.length) { spots[i] = null; continue; }
        const cur = this._cur.get(id as string);
        if (cur === undefined) fail(id, "the name is not there");
        const p: object[] = [];
        try { spots[i] = resolve(cur!, null, S, "put", vs[i], p); } catch (e) { fail(id, e); }
        (roots ??= []).push({ name: id as string, path: p });
      }
    } else if (by === undefined) {
      const d = c.node as MDict;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string") fail(id, "a key is a string");
        const k = id as string;
        if (!S.length) {
          if (c.guard && c.guard.by === k && vs[i] !== c.guard.id) fail(k, `${show(k)} is the identity field of a list item; it stays ${show(c.guard.id)}`);
          spots[i] = { d, k }; continue;
        }
        if (!hasOwn(d, k)) fail(k, "the key is not there");
        try { spots[i] = resolve(d[k], null, S, "put", vs[i], path); } catch (e) { fail(k, e); }
      }
    } else {
      const list = c.node as MList, ix = c.index!;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const p = isId(id) ? ix.get(id) : undefined;
        if (p === undefined) fail(id, `no item with ${by} = ${show(id)}`);
        if (!S.length) {
          const v = vs[i];
          if (!isDict(v) || !hasOwn(v, by) || v[by] !== id) fail(id, `the new item's ${show(by)} must be ${show(id)}`);
          spots[i] = { L: list, by, id: id as JsonId, p: p! }; continue;
        }
        try { spots[i] = resolve(list[p!], { by, id: id as JsonId }, S, "put", vs[i], path); } catch (e) { fail(id, e); }
      }
    }
    // 查完了，动手
    const books = [this._seg(), this._pub], rep = this._rep();
    let plain = true;
    for (let i = 0; i < ids.length; i++) {
      const s = spots[i], name = c === null ? (ids[i] as string) : (A[0] as string);
      if (plain) plain = isPlainVal(vs[i]) && isPlainVal(s === null ? this._cur.get(name) : "d" in s ? (hasOwn(s.d, s.k) ? s.d[s.k] : undefined) : s.L[s.p]);
      if (s === null) this._big(name, vs[i], books, rep);
      else if ("d" in s) this._key(name, s.d, s.k, vs[i], books, rep);
      else this._item(name, s.L, s.by, s.id, s.p, vs[i], books, rep);
    }
    this._marks(c, A, path, roots, books);
    if (c === null) { for (const id of new Set(ids as string[])) { addT(this._tStep, id, S, null, plain); addT(this._tPub, id, S, null, plain); } }
    else { const at1 = A.slice(1), ch = { by: by ?? null, ids, sub: S }; addT(this._tStep, A[0] as string, at1, ch, plain); addT(this._tPub, A[0] as string, at1, ch, plain); }
  }

  /** 插：容器得是对着 by 的带身份的清单（at = [] 不行）。新的身份之间、和已有的都不许重（重了 = 抛）。
   *  before 给了 = 得是已有的一项，新的几项照先后连着插在它前面；没给 = 加在最后。 */
  insert(pass: WritePass, at: JsonPath, items: readonly Json[], opts: { readonly by: string; readonly before?: JsonId }): void {
    const what = `json ${this.name} insert`;
    this._enter(what);
    if (!isDict(opts as unknown as Val) || typeof opts.by !== "string") throw new Error(`${what}: opts is { by, before? }`);
    const { A, by } = this._shape(what, at, { by: opts.by });
    if (!A.length) throw new Error(`${what}: the big dictionary is not a list`);
    this._before(pass, what, A, by, EMPTY_IDS, EMPTY);
    if (!Array.isArray(items)) throw new Error(`${what}: items is an array`);
    const vs = items.map((v, i) => copyIn(v, what, "items", i));
    const c = this._container(what, A, by)!;
    const ix = c.index!, list = c.node as MList;
    let pos = list.length;
    if (opts.before !== undefined) {
      const p = isId(opts.before) ? ix.get(opts.before) : undefined;
      if (p === undefined) throw new Error(`${what} ${showPath(A)}: before ${show(opts.before)} is not an item there`);
      pos = p;
    }
    if (!vs.length) return;
    const fresh: JsonId[] = [], seen = new Set<JsonId>();
    for (const v of vs) {
      const id = isDict(v) && hasOwn(v, by!) ? v[by!] : undefined;
      if (!isId(id)) throw new Error(`${what} ${showPath(A)}: an item is a dictionary with ${show(by)} a string or a finite number, got ${show(v)}`);
      if (seen.has(id) || ix.has(id)) throw new Error(`${what} ${showPath(A)}: ${by} = ${show(id)} is already taken`);
      seen.add(id); fresh.push(id);
    }
    const books = [this._seg(), this._pub], rep = this._rep();
    this._ins(A[0] as string, list, by!, vs.map((_, j) => pos + j), vs, books, rep);
    this._marks(c, A, [], null, books);
    const at1 = A.slice(1), ch = { by: by!, ids: fresh, sub: EMPTY };
    addT(this._tStep, A[0] as string, at1, ch, false); addT(this._tPub, A[0] as string, at1, ch, false);
  }

  /** 删：sub 空 = 拿掉这些孩子；不空 = 拿掉每个孩子里 sub 指的那一处。每个都得在。同一个 id 两次 = 抛。 */
  delete(pass: WritePass, at: JsonPath, ids: readonly JsonId[], opts: { readonly by?: string; readonly sub?: JsonPath } = {}): void {
    const what = `json ${this.name} delete`;
    this._enter(what);
    const { A, S, by } = this._shape(what, at, opts);
    if (!Array.isArray(ids)) throw new Error(`${what}: ids is an array`);
    this._before(pass, what, A, by, ids, S);
    const c = this._container(what, A, by);
    if (!ids.length) return;
    const fail = (id: unknown, e: unknown): never => { throw new Error(`${what} ${showPath(A)} target ${show(id)}: ${e instanceof Bad ? e.message : String(e)}`); };
    const seen = new Set<unknown>();
    for (const id of ids) { if (seen.has(id)) fail(id, "it is named twice"); seen.add(id); }
    const spots: (Spot | null)[] = new Array(ids.length), path: object[] = [];
    let roots: { name: string; path: object[] }[] | null = null, drop: number[] | null = null;
    if (c === null) {
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string") fail(id, "a name is a string");
        const cur = this._cur.get(id as string);
        if (cur === undefined) fail(id, "the name is not there");
        if (!S.length) { spots[i] = null; continue; }
        const p: object[] = [];
        try { spots[i] = resolve(cur!, null, S, "del", undefined, p); } catch (e) { fail(id, e); }
        (roots ??= []).push({ name: id as string, path: p });
      }
    } else if (by === undefined) {
      const d = c.node as MDict;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (typeof id !== "string" || !hasOwn(d, id)) fail(id, "the key is not there");
        if (!S.length) {
          if (c.guard && c.guard.by === id) fail(id, `${show(id)} is the identity field of a list item; take the item out instead`);
          spots[i] = { d, k: id as string }; continue;
        }
        try { spots[i] = resolve(d[id as string], null, S, "del", undefined, path); } catch (e) { fail(id, e); }
      }
    } else {
      const list = c.node as MList, ix = c.index!;
      const pos: number[] = [];
      for (const id of ids) { const p = isId(id) ? ix.get(id) : undefined; if (p === undefined) fail(id, `no item with ${by} = ${show(id)}`); pos.push(p!); }
      if (!S.length) drop = pos.slice().sort((x, y) => x - y);
      else for (let i = 0; i < ids.length; i++) { try { spots[i] = resolve(list[pos[i]], { by, id: ids[i] }, S, "del", undefined, path); } catch (e) { fail(ids[i], e); } }
    }
    const books = [this._seg(), this._pub], rep = this._rep();
    if (drop) this._del(A[0] as string, c!.node as MList, by!, drop, books, rep);
    else if (c !== null && by === undefined && !S.length) {
      // 同一个字典里删好几个键：Object.keys 只取一次，位置找齐，从位置大的删到位置小的（每一下记的位置就是它被删那一刻的位置）
      const d = c.node as MDict, want = new Set(ids as string[]), at: [number, string][] = [], keys = Object.keys(d);
      for (let i = 0; i < keys.length; i++) if (want.has(keys[i])) at.push([i, keys[i]]);
      for (let i = at.length - 1; i >= 0; i--) this._key(A[0] as string, d, at[i][1], undefined, books, rep, at[i][0]);
    } else for (let i = 0; i < ids.length; i++) {
      const s = spots[i], name = c === null ? (ids[i] as string) : (A[0] as string);
      if (s === null) this._big(name, undefined, books, rep);
      else if ("d" in s) this._key(name, s.d, s.k, undefined, books, rep, Object.keys(s.d).indexOf(s.k));   // 带 sub：各自在各自的字典里扫一遍
      else this._del(name, s.L, s.by, [s.p], books, rep);
    }
    this._marks(c, A, path, roots, books);
    if (c === null) { for (const id of ids as string[]) { addT(this._tStep, id, S, null, false); addT(this._tPub, id, S, null, false); } }
    else { const at1 = A.slice(1), ch = { by: by ?? null, ids, sub: S }; addT(this._tStep, A[0] as string, at1, ch, false); addT(this._tPub, A[0] as string, at1, ch, false); }
  }

  // ---- 写的里面 ----
  private _enter(what: string): void {
    if (this._inWrite) throw new Error(`${what}: writing inside onWrite is not allowed`);
  }
  /** 查过地址的样子之后、动手之前：交核心通行证和 where（这一条指令的地址，一条指令一个对象）。 */
  private _before(pass: WritePass, what: string, A: JsonPath, by: string | undefined, ids: readonly JsonId[], S: JsonPath): void {
    this._wp.beforeWrite(this, pass, Object.freeze({ at: A, by, ids, sub: S }), what);
  }
  private _seg(): Book { return this._segs[this._segs.length - 1]; }
  private _rep(): Rep | null { return this._onWrite ? REP : null; }
  /** 一下原始的写刚做完：当场叫 onWrite；它抛 = 接住，第一个记在 fault 上，接着做。 */
  private _say(rep: Rep | null, name: string, node: Json | null, key: JsonId, before: Val, after: Val): void {
    if (!rep) return;
    this._inWrite = true;
    try { this._onWrite!(name, node, key, before as Json | undefined, after as Json | undefined); } catch (e) { this._fault ??= Object.freeze({ error: e }); } finally { this._inWrite = false; }
  }

  private _shape(what: string, at: unknown, opts: { readonly by?: unknown; readonly sub?: unknown }): { A: JsonPath; S: JsonPath; by: string | undefined } {
    if (!isDict(opts as Val)) throw new Error(`${what}: opts is { by?, sub? }`);
    if (opts.by !== undefined && typeof opts.by !== "string") throw new Error(`${what}: by is a string, got ${show(opts.by)}`);
    const A = ownPath(at, what);
    if (A.length && typeof A[0] !== "string") throw new Error(`${what}: the first step of at is a name, got ${showStep(A[0])}`);
    return { A, S: opts.sub === undefined ? EMPTY : ownPath(opts.sub, what), by: opts.by as string | undefined };
  }
  /** 找容器。at = [] = 那本大字典（null）；不然交回一路上的节点（从根到容器）、容器、它守着的身份、清单的身份 → 位置。 */
  private _container(what: string, A: JsonPath, by: string | undefined): { path: object[]; node: Json; guard: Guard | null; index: Map<JsonId, number> | null } | null {
    if (!A.length) { if (by !== undefined) throw new Error(`${what}: the big dictionary is a dictionary (no by)`); return null; }
    let node: Val = this._cur.get(A[0] as string), guard: Guard | null = null;
    if (node === undefined) throw new Error(`${what}: the name ${show(A[0])} is not there`);
    const path: object[] = [];
    for (let i = 1; i < A.length; i++) {
      if (isObj(node)) path.push(node);
      const s = A[i], next: Val = stepIn(node, s);
      if (next === undefined) throw new Error(`${what}: ${showPath(A.slice(0, i + 1))} does not go through`);
      node = next; guard = typeof s === "string" ? null : { by: s.by, id: s.is };
    }
    if (isObj(node)) path.push(node);
    if (by === undefined) {
      if (!isDict(node)) throw new Error(`${what}: ${showPath(A)} is a ${show(node)}, not a dictionary`);
      return { path, node: node!, guard, index: null };
    }
    const index = idIndex(node, by);
    if (!index) throw new Error(`${what}: ${showPath(A)} is not a list with identity ${show(by)}`);
    return { path, node: node!, guard, index };
  }
  /** 被写过的地方的路上的节点记进账（只用来比的时候少走）。 */
  private _marks(c: { path: object[] } | null, A: JsonPath, path: readonly object[], roots: readonly { name: string; path: object[] }[] | null, books: readonly Book[]): void {
    for (const b of books) {
      if (c) { const D = b.dirtyOf(A[0] as string); for (const x of c.path) D.add(x); for (const x of path) D.add(x); }
      if (roots) for (const r of roots) { const D = b.dirtyOf(r.name); for (const x of r.path) D.add(x); }
    }
  }

  // ---- 改到位的五种（每一下都记账、报给 onWrite；正着、倒着走同一段）----
  /** 大字典里换一个名字（undefined = 拿掉）。交回换下来的。 */
  private _big(name: string, v: Val, books: readonly Book[], rep: Rep | null): Val {
    const old = this._cur.get(name);
    if (v === old) return old;   // 原始值换成同一个值 = 不做
    let e: Entry | null = null;
    for (const b of books) if (b.first(BIG, name)) b.log.push(e ??= { t: 0, name, old });
    if (v === undefined) this._cur.delete(name); else this._cur.set(name, v);
    this._moved(old, v);
    this._say(rep, name, null, name, old, v);
    return old;
  }
  /** 字典里换一个键（undefined = 拿掉；不在 = 加）。at：加 = 放在哪一位（LAST = 最后）；删 = 它现在排第几（叫的人给，这里不扫；
   *  照着「加在最后」倒回来的删给 LAST）。交回换下来的。 */
  private _key(name: string, d: MDict, k: string, v: Val, books: readonly Book[], rep: Rep | null, at = LAST): Val {
    const had = hasOwn(d, k), old = had ? d[k] : undefined;
    if (v === old) return old;   // 原始值换成同一个值（或者删一个不在的键）= 不做
    if (had && v === undefined) {
      // 删：每一下都记，带上叫的人给的位置
      if (books.length) { const e: Entry = { t: 1, name, node: d, key: k, old, op: K_DEL, pos: at }; for (const b of books) b.log.push(e); }
      const o = this._order?.get(d);
      if (o) { const i = at !== LAST && o[at] === k ? at : o.lastIndexOf(k); o.splice(i, 1); }   // 倒着放：清单里照位置拿掉（对不上 = 数字样子的键由引擎排，找）
      delete d[k];
    } else if (!had) {
      // 加：每一下都记，带上放在哪一位（这一格这本账后面的换就不用记了）
      let e: Entry | null = null;
      for (const b of books) { b.first(d, k); b.log.push(e ??= { t: 1, name, node: d, key: k, old: undefined, op: K_ADD, pos: at }); }
      if (this._order) {
        // 倒着放：先加在最后。这个字典第一次碰到「放回第几位」才取一次它的键开始记先后（在那之前只有拿掉和加在最后，先后不会乱）；
        // 记着的照位置插（「最后」的数字样子的键照引擎的规矩插在前头那一段），整次倒着放做完再排
        let o = this._order.get(d);
        if (!o && at !== LAST) { o = Object.keys(d); this._order.set(d, o); }
        if (o) {
          if (at !== LAST) o.splice(Math.min(at, o.length), 0, k);
          else if (!isIndexKey(k)) o.push(k);
          else { let i = 0; while (i < o.length && isIndexKey(o[i]) && Number(o[i]) < Number(k)) i++; o.splice(i, 0, k); }
        }
        def(d, k, v);
      } else if (at === LAST) def(d, k, v);
      else {
        const keys = Object.keys(d);
        if (at >= keys.length) def(d, k, v);
        else {
          // 从第 at 位起的键连值拿下来，放这个键，再照原来的先后放回去
          const tail = keys.slice(at), vals = tail.map((x) => d[x]);
          for (const x of tail) delete d[x];
          def(d, k, v);
          tail.forEach((x, i) => def(d, x, vals[i]));
        }
      }
    } else {
      // 换：同一格一本账里只记第一次
      let e: Entry | null = null;
      for (const b of books) if (b.first(d, k)) b.log.push(e ??= { t: 1, name, node: d, key: k, old, op: K_SET, pos: LAST });
      d[k] = v as Json;
    }
    this._moved(old, v);
    if (INDEXED_BY.has(k)) INDEX = new WeakMap();   // 有清单按 k 建过对照：d 可能是其中一项，全部作废（多丢不少丢，不变量 5）
    this._say(rep, name, d, k, old, v);
    return old;
  }
  /** 带身份的清单里换掉 pos 那一项（身份不变）。交回换下来的。 */
  private _item(name: string, L: MList, by: string, id: JsonId, pos: number, v: Json, books: readonly Book[], rep: Rep | null): Json {
    const old = L[pos];
    if (v === old) return old;
    let e: Entry | null = null;
    for (const b of books) if (b.first(L, slotOf(by, id))) b.log.push(e ??= { t: 2, name, node: L, by, id, pos, old });
    L[pos] = v;
    this._moved(old, v);
    const per = INDEX.get(L);
    if (per) for (const b2 of per.keys()) if (b2 !== by) per.delete(b2);
    this._say(rep, name, L, id, old, v);
    return old;
  }
  /** 清单里把这几项放到 pos（升序，放完之后的位置）。 */
  private _ins(name: string, L: MList, by: string, pos: readonly number[], items: readonly Json[], books: readonly Book[], rep: Rep | null): void {
    insertAt(L, pos, items);
    for (const it of items) this._moved(undefined, it);
    INDEX.delete(L);
    const e: Entry = { t: 3, name, node: L, by, pos, items, ins: true };
    for (const b of books) b.log.push(e);
    if (rep) for (const it of items) this._say(rep, name, L, (it as MDict)[by] as JsonId, undefined, it);
  }
  /** 清单里拿掉 pos（升序）那几项。交回拿掉的。 */
  private _del(name: string, L: MList, by: string, pos: readonly number[], books: readonly Book[], rep: Rep | null): MList {
    const items = removeAt(L, pos);
    for (const it of items) this._moved(it, undefined);
    INDEX.delete(L);
    const e: Entry = { t: 3, name, node: L, by, pos, items, ins: false };
    for (const b of books) b.log.push(e);
    if (rep) for (const it of items) this._say(rep, name, L, (it as MDict)[by] as JsonId, it, undefined);
    return items;
  }
  /** 一次倒着放（回到记号、落定时倒回没变的名字、撤销、重做）：中间键的先后先不排，做完（抛了也做）每个记了清单的字典排一次——
   *  和现在的 Object.keys 从头比，从第一处不一样的位置起连值拿下来、照清单放回去；没有不一样 = 不动。 */
  private _play(fn: () => void): void {
    this._order = new Map();
    try { fn(); } finally {
      const order = this._order;
      this._order = null;
      for (const [d, o] of order) {
        const keys = Object.keys(d);
        let i = 0;
        while (i < o.length && keys[i] === o[i]) i++;
        if (i === o.length && i === keys.length) continue;
        const vals = new Map<string, Json>();
        for (let j = i; j < keys.length; j++) { vals.set(keys[j], d[keys[j]]); delete d[keys[j]]; }
        for (let j = i; j < o.length; j++) def(d, o[j], vals.get(o[j]));
      }
    }
  }
  /** 把一行账倒回去（记进 books，报给 rep）；交回反过来的那一行（对调时造反过来的记录用）。 */
  /** 把一行倒回去。want = 要不要交回反过来的那一行（只有对调要；回到记号、落定倒回没变的名字不要，不造）。 */
  private _undo(e: Entry, books: readonly Book[], rep: Rep | null, want: boolean): Entry | null {
    switch (e.t) {
      case 0: { const was = this._big(e.name, e.old, books, rep); return want ? { t: 0, name: e.name, old: was } : null; }
      case 1: {
        const { name, node, key } = e;
        // 倒着做不扫：那一刻树正好是那一下刚做完的样子（不变量 2），删倒回去放回它记的那一位，加倒回去删的就是它放进去的那一位
        if (e.op === K_DEL) { this._key(name, node, key, e.old, books, rep, e.pos); return want ? { t: 1, name, node, key, old: undefined, op: K_ADD, pos: e.pos } : null; }
        if (e.op === K_ADD) { const was = this._key(name, node, key, undefined, books, rep, e.pos); return want ? { t: 1, name, node, key, old: was, op: K_DEL, pos: e.pos } : null; }
        const was = this._key(name, node, key, e.old, books, rep);
        return want ? { t: 1, name, node, key, old: was, op: K_SET, pos: LAST } : null;
      }
      case 2: { const was = this._item(e.name, e.node, e.by, e.id, e.pos, e.old, books, rep); return want ? { t: 2, name: e.name, node: e.node, by: e.by, id: e.id, pos: e.pos, old: was } : null; }
      default:
        if (e.ins) { const items = this._del(e.name, e.node, e.by, e.pos, books, rep); return want ? { t: 3, name: e.name, node: e.node, by: e.by, pos: e.pos, items, ins: false } : null; }
        this._ins(e.name, e.node, e.by, e.pos, e.items, books, rep);
        return want ? { t: 3, name: e.name, node: e.node, by: e.by, pos: e.pos, items: e.items, ins: true } : null;
    }
  }
  /** 几本账里真变了的名字（排好）和没变的名字。 */
  private _named(books: readonly Book[], view = new OldView(books)): { changed: string[]; same: string[] } {
    const changed: string[] = [], same: string[] = [];
    for (const name of view.names) (view.same(name, this._cur.get(name)) ? same : changed).push(name);
    return { changed: changed.sort(), same };
  }
  /** 把几段（照先后）里这些名字的写倒着放回去；倒着放的写记进发布的那本。 */
  private _rewindNames(segs: readonly Book[], names: ReadonlySet<string> | null, rep: Rep | null): void {
    const books = [this._pub], hit = new Set<string>();
    for (let s = segs.length - 1; s >= 0; s--) {
      const log = segs[s].log;
      for (let i = log.length - 1; i >= 0; i--) if (!names || names.has(log[i].name)) { hit.add(log[i].name); this._undo(log[i], books, rep, false); }
    }
    for (const seg of segs) for (const [n, s] of seg.dirty) if (!names || names.has(n)) { const D = this._pub.dirtyOf(n); for (const x of s) D.add(x); }
    // 倒回去的写也是「上一次发布以来写过的地方」：这一步里记的那几处并进去（每个名字至少有它自己整份那一条之上的）
    for (const n of hit) addAcc(this._tPub, n, this._tStep.get(n));
  }

  markRefusal(): string | null { return null; }
  mark(): void { this._segs.push(new Book()); }
  rewindTo(k: number): void {
    if (!Number.isInteger(k) || k < 0 || k >= this._segs.length) throw new Error(`json ${this.name}: no mark ${k}`);
    const rep = this._rep();
    // 一段一段倒着放
    this._play(() => { while (this._segs.length > k) this._rewindNames([this._segs.pop()!], null, rep); });
    this._segs.push(new Book());   // 回到第 k 个记号之后，第 k 段是空的
  }
  seal(): { readonly rec: Rec } | null {
    const segs = this._segs, { changed, same } = this._named(segs);
    let out: { readonly rec: Rec } | null = null;
    if (changed.length) {
      const keep = new Set(changed), log: Entry[] = [], dirty = new Map<string, Set<object>>(), touched = new Map<string, readonly JsonTouched[]>();
      for (const b of segs) {
        for (const e of b.log) if (keep.has(e.name)) log.push(e);
        for (const [n, s] of b.dirty) if (keep.has(n)) { let t = dirty.get(n); if (!t) { t = new Set(); dirty.set(n, t); } for (const x of s) t.add(x); }
      }
      for (const n of changed) touched.set(n, frozenT(this._tStep.get(n)));
      out = { rec: { log, dirty, touched } };
    }
    // 真没变的名字：这一步里的写倒回去（施工单 2½ 第 2 条），树上留着这一步开头的那些对象
    let rep: Rep | null = null;
    if (same.length) { rep = this._rep(); this._play(() => this._rewindNames(segs, new Set(same), rep)); }
    this._segs = [new Book()]; this._tStep = new Map();
    return out;
  }
  swap(rec: Rec): Rec {
    const books = [this._pub], rep = this._rep(), log: Entry[] = [];
    this._play(() => { for (let i = rec.log.length - 1; i >= 0; i--) log.push(this._undo(rec.log[i], books, rep, true)!); });
    for (const [n, s] of rec.dirty) { const D = this._pub.dirtyOf(n); for (const x of s) D.add(x); }
    for (const [n, ts] of rec.touched) addFrozen(this._tPub, n, ts);
    return { log, dirty: rec.dirty, touched: rec.touched };
  }
  bytes(rec: Rec): number {
    let n = 64;
    for (const e of rec.log) {
      n += B_ROW;
      if (e.t === 0) n += B_STR + B_CHAR * e.name.length + sizeOf(e.old);
      else if (e.t === 1) n += B_ITEM + B_STR + B_CHAR * e.key.length + sizeOf(e.old);
      else if (e.t === 2) n += B_ITEM + sizeOf(e.old);
      else { n += B_ITEM * e.pos.length; if (!e.ins) for (const it of e.items) n += sizeOf(it); }
    }
    for (const s of rec.dirty.values()) n += B_NODE + B_ITEM * s.size;
    for (const ts of rec.touched.values()) n += touchedBytes(ts);
    return n;
  }
  dispose(_rec: Rec): void { /* 记录里只有普通的值，没有要还的东西 */ }
  changes(since: "step" | "publish" | "unpublished"): JsonChanges | null {
    const books = since === "step" ? this._segs : [this._pub], view = new OldView(books);
    const { changed: names } = this._named(books, view);
    const acc = since === "step" ? this._tStep : this._tPub;
    if (since === "publish") { this._pub = new Book(); this._tPub = new Map(); this._gen++; }
    const gen = this._gen;
    const changed = names.map((key) => {
      const touched = frozenT(acc.get(key));
      return Object.freeze({ key, touched, diff: (visit: JsonDiffVisit) => this._diff(view, key, touched, gen, visit) });
    });
    if (!changed.length) return null;
    return Object.freeze({ changed: Object.freeze(changed) });
  }
  /** 第十四刀第 1.1 节：起点和现在并排走，只走被写过的路（照 touched 拼的那棵树）。 */
  private _diff(old: OldView, name: string, touched: readonly JsonTouched[], gen: number, visit: JsonDiffVisit): void {
    const what = `json ${this.name} diff`;
    if (typeof visit !== "function") throw new Error(`${what}: visit is a function`);
    if (gen !== this._gen) throw new Error(`${what}: the changes are only good at the moment they are handed out (the store has been written or published since)`);
    // 第十五刀 4½：数值的写是覆盖，不进差（plain 的条目不走、不比、不交）
    let structural: JsonTouched[] | null = null;
    for (const t of touched) if (!t.plain) (structural ??= []).push(t);
    if (!structural) return;
    const root = trieOf(structural), cur = this._cur.get(name), dev = this._dev !== null;
    const tell = (path: readonly JsonStep[], a: Val, b: Val): void => {
      if (old.sameAs(a, b)) return;
      const before = old.materialize(a), at = Object.freeze(path.slice());
      if (!dev || !isObj(before)) { visit(at, before as Json | undefined, b as Json | undefined); return; }
      const rs: (() => void)[] = [];
      try { visit(at, revocable(before as object, rs, this.name) as Json, b as Json | undefined); } finally { for (const r of rs) r(); }
    };
    const walk = (path: JsonStep[], a: Val, b: Val, node: TNode): void => {
      if (a !== b) { tell(path, a, b); return; }
      if (!isObj(a) || !node.kids) return;
      if (Array.isArray(a)) {
        const olds = old.oldItems(a as MList), byOld = new Map<string, Map<JsonId, Json> | null>();
        for (const k of node.kids.values()) if (typeof k.step === "string" || !idIndex(a, k.step.by) || !oldIndex(olds, k.step.by, byOld)) { tell(path, a, b); return; }
        for (const k of node.kids.values()) {
          const s = k.step as { by: string; is: JsonId }, p = idIndex(a, s.by)!.get(s.is);
          path.push(s); walk(path, oldIndex(olds, s.by, byOld)!.get(s.is), p === undefined ? undefined : (a as MList)[p], k.node); path.pop();
        }
        return;
      }
      for (const k of node.kids.values()) if (typeof k.step !== "string") { tell(path, a, b); return; }
      for (const k of node.kids.values()) {
        const s = k.step as string;
        path.push(s); walk(path, old.oldKey(a as MDict, s), hasOwn(a as MDict, s) ? (a as MDict)[s] : undefined, k.node); path.pop();
      }
    };
    walk([], old.enter(name, cur), cur, root);
  }
}
