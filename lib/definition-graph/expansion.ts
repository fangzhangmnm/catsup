// lib/definition-graph/expansion.ts —— 一个根展开出来的单子（提案 9.1、9.3、9.7）。created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// · 每个物体一行，成片的数组；行号在物体活着的时候不变，没了的行进空位链（nextSibling 那一栏串着）。句柄 = 行号 + 这一行用过几次 × 2^28。
// · 一层一层往下摆（广度优先）：一个物体要么把它的定义的每一格都摆出孩子，要么一个都不摆、标 OVER_BUDGET（剩下的行放不下它的全部孩子时）。
//   前一层先摆完，超了上限时截掉的是最深的那一层（QE-8；增量之后见下面「补」）。
// · 绕圈（这一段定的读法，和提案 9.3 第 3 条不同，报统筹）：一个物体摆的定义在它上面那条路上（含上一级）已经出现过 = CYCLE，算一个、不往下展。
//   只看这一条路，和摆的先后、从哪个根开始、格链的次序都无关，整份展开和增量答得一样；对拍的笨办法同一个规矩。
// · 世界矩阵 W(o) = W(上一级) · [R diag(s) | t]：拼法和乘法都和 tools/convert-legacy/expand.ts 同一个式子（连「+ 0」也一样），逐位一样。
// · 层、藏、锁一路传下来（9.7）：层 = 自己写了用自己的、没写跟上一级；看得见 = 上一级看得见 ∧ 自己没藏 ∧（没有层 ∨ 那一层开着）；锁 = 上一级锁着 ∨ 自己锁着。
//   「那一层开着」只问 LayerSwitch。
// 9.12 第 3 段（edited by Claude Opus 5.5 2026-11-18）：增量。
// · 图收单子时给每个开着的展开做标记（按格：GONE / NEW / OF / LOCAL / FLAGS；按定义：能不能往下展翻过来了）。展开在 sync()、expandChildren、collapse、
//   compact 开头先把标记收进来（一轮），所以单子上的物体总是对着层池上一次收进来时的样子，不会有「层池已经新了、孩子却按新的摆过」的物体。
// · 一轮的次序：① 没了的格：它的物体连同下面整枝放掉；② 已有的物体：本地变了的格重算世界矩阵、层藏锁变了的格重算旗子和层（各自往下整枝）；
//   ③ 换了摆的定义的格：物体放掉下面整枝、换定义和实例链、再往下摆；④ 能不能往下展翻过来的定义：它的物体变占位（放掉下面）或者不再是占位（往下摆）；
//   ⑤ 新格：主人那个定义的每个实例添一个孩子再往下摆（这一轮里刚生的、刚摆过的跳过：它们是照现在的层池摆的）。
//   超上限：添这个孩子时没有行了 = 这个实例下面整枝放掉、标 OVER_BUDGET（每个物体仍是「孩子全有或全无」）。
//   放不下的时候截的不一定是最深那一层（和整份展开不同）；放得下的时候这一轮末尾补齐，和整份展开一样（下一条）。
// · 补（施工单第三十八节第 1 件，edited by Claude Opus 5.5 2026-11-18）：OVER_BUDGET = 「到了上限所以没展开」，有地方了就该展开。每一轮末尾（_step 里，
//   这一轮有没有标记都一样）有空的行、有标着的 = 补：从最近标上的开始，它的全部孩子放得下就摆一层、孩子排进队，放不下就停、不往后找；
//   队里的再照 _placeFrom 一层一层往下摆（照旧可能再标）。标着的串成一条双向链（最近标上的在头），不跟着步数涨。
//   守的性质：从头展开放得下 ⇒ sync() 之后完整、按路径和从头展开一样（每一轮末尾单子是全展开的一个子集，所以链头总放得下）。
//   做一步、撤一步：撞上上限时收起来的是最近标上的，撤了之后先补回它们，再往后的放不下就停，回到同一批。COLLAPSED 是调的人收的，不在链上、不补。
// · 交回变了的行：每行第一次被碰时记下那时的样子（活没活着、矩阵、旗子、层、摆的定义），sync() 结束时按行比（提案 9.1 SyncResult）。
// · compact()：活着的行挪到前面、先后不变；所有句柄换（这一行用过几次统一抬到一个比以前都大的数）；下一次 sync() 报 renumbered。
import { COLLAPSED, CYCLE, LOCKED, OVER_BUDGET, PLACEHOLDER, VISIBLE, type DefIndex, type DefinitionInfo, type Handle, type HomePath, type PartInfo, type SyncResult } from "./types.ts";
import { KIND_BREP, KIND_MESH, KIND_NAMES, KIND_NONE, OK, type DefTable } from "./defs.ts";
import { FLAGS, GONE, LOCAL, NEW, OF, type LayerPool } from "./pool.ts";
import type { LayerSwitch } from "./layer-switch.ts";
import { blockId } from "../file-format/index.ts";

/** 行号的位数：行号 < 2^28。 */
export const ROW_SPAN = 268435456;
/** 一行最多用几次（第 2^25 次放掉时退休，不回绕；QE-5）。 */
export const MAX_USES = 33554432;
const NO_CHILDREN = CYCLE | PLACEHOLDER;

/** 展开要从图那里拿的（FileGraph 给；刀 4 起 World 给）。 */
export interface ExpansionHost {
  readonly path: HomePath;
  readonly defs: DefTable;
  readonly pool: LayerPool;
  readonly layers: LayerSwitch;
  /** 一行用几次退休（测试把它调小；正常 = MAX_USES）。 */
  readonly maxUses: number;
  /** 问了几次索引、数组长了几次（只增）。 */
  readonly lookups: number;
  readonly grown: number;
  /** 一步开着时拉的变动清单里一共有过几张表（只增）。 */
  readonly pulledTables: number;
  release(x: Expansion): void;
  /** 读单子之前补上不发布的（装载、一步开着时写了没发布的）；交回拉了没有。 */
  _catchUp(): boolean;
}

const EMPTY = new Int32Array(0);

export class Expansion {
  private _h: ExpansionHost | null;
  private _max: number;
  private _cap = 0;
  private _n = 0;
  private _live = 0;
  private _free = -1;
  private _def = new Int32Array(0);
  private _parent = new Int32Array(0);
  private _slot = new Int32Array(0);
  private _m = new Float64Array(0);
  private _flags = new Uint8Array(0);
  private _layer = new Int32Array(0);
  private _first = new Int32Array(0);
  private _nextSib = new Int32Array(0);
  private _prevSib = new Int32Array(0);
  private _uses = new Int32Array(0);
  private _sPrev = new Int32Array(0);
  private _sNext = new Int32Array(0);
  private _iPrev = new Int32Array(0);
  private _iNext = new Int32Array(0);
  /** 格的物体链头（按格号）；实例链头、标着 OVER_BUDGET 的物体数（按定义号）。 */
  private _slotHead = new Int32Array(0);
  private _instHead = new Int32Array(0);
  private _overByDef = new Int32Array(0);
  private _overBudget = 0;
  /** 标着 OVER_BUDGET 的物体串成的双向链（按行；最近标上的在头）：每一轮末尾从头补。 */
  private _obPrev = new Int32Array(0);
  private _obNext = new Int32Array(0);
  private _obHead = -1;
  private _placeholders = 0;
  private _queue = new Int32Array(64);
  private _stack = new Int32Array(64);
  private _scratch = new Int32Array(16);
  private _root = -1;
  // 标记（按格、按定义去重）
  private _mk = new Uint8Array(0);
  private _mkList = new Int32Array(16);
  private _mkN = 0;
  private _dmk = new Uint8Array(0);
  private _dmkList = new Int32Array(16);
  private _dmkN = 0;
  private _round = 0;
  // 变了的行：稀疏集（_tIdx 按行，其余按碰过的先后）；A 的位：1 = 开始时活着、2 = 这一段里拿来用过、4 = 这一段里放掉过
  private _tOn = false;
  private _tIdx = new Int32Array(0);
  private _tN = 0;
  private _tRows = new Int32Array(16);
  private _tA = new Uint8Array(16);
  private _tF = new Uint8Array(16);
  private _tL = new Int32Array(16);
  private _tD = new Int32Array(16);
  private _tR = new Int32Array(16);
  private _tM = new Float64Array(16 * 12);
  private _out = [new Int32Array(16), new Int32Array(16), new Int32Array(16), new Int32Array(16)];
  private _renumbered = false;
  private _usesFloor = 0;
  // 上一次 sync() 之后
  private _cSA = 0;
  private _cSR = 0;
  private _cSC = 0;
  private _pulled = false;
  private _lookups0 = 0;
  private _pulled0 = 0;
  private _grown = 0;
  private _grown0 = 0;

  constructor(host: ExpansionHost, rootDef: number, maxObjects: number) {
    this._h = host;
    this._max = maxObjects;
    this._ensureRows(Math.min(maxObjects, Math.max(16, host.defs.count + host.pool.live + 1)));
    const r = this._alloc();
    this._def[r] = rootDef; this._parent[r] = -1; this._slot[r] = -1; this._first[r] = -1; this._nextSib[r] = -1; this._prevSib[r] = -1;
    this._sPrev[r] = -1; this._sNext[r] = -1;
    const m = this._m, o = r * 12;
    m.fill(0, o, o + 12); m[o] = 1; m[o + 5] = 1; m[o + 10] = 1;
    this._layer[r] = -1;
    this._flags[r] = VISIBLE | (host.defs.state[rootDef] !== OK ? PLACEHOLDER : 0);
    if (this._flags[r] & PLACEHOLDER) this._placeholders++;
    this._linkInst(r);
    this._root = r;
    this._placeFrom(r);
    this._tOn = true;
    this._lookups0 = host.lookups; this._pulled0 = host.pulledTables;
    this._grown0 = host.grown + this._grown;
  }

  // ───────────── 对外 ─────────────

  get disposed(): boolean { return this._h === null; }
  dispose(): void {
    const h = this._h;
    if (!h) return;
    this._h = null;
    const z32 = new Int32Array(0);
    this._def = z32; this._parent = z32; this._slot = z32; this._m = new Float64Array(0); this._flags = new Uint8Array(0); this._layer = z32;
    this._first = z32; this._nextSib = z32; this._prevSib = z32; this._uses = z32; this._sPrev = z32; this._sNext = z32; this._iPrev = z32; this._iNext = z32;
    this._obPrev = z32; this._obNext = z32; this._obHead = -1;
    this._slotHead = z32; this._instHead = z32; this._overByDef = z32; this._queue = z32; this._stack = z32; this._scratch = z32;
    this._mk = new Uint8Array(0); this._mkList = z32; this._dmk = new Uint8Array(0); this._dmkList = z32; this._mkN = 0; this._dmkN = 0;
    this._tIdx = z32; this._tRows = z32; this._tA = new Uint8Array(0); this._tF = new Uint8Array(0); this._tL = z32; this._tD = z32; this._tR = z32; this._tM = new Float64Array(0); this._tN = 0;
    this._out = [z32, z32, z32, z32];
    this._cap = 0; this._n = 0; this._live = 0;
    h.release(this);
  }

  /**
   * 把攒着的变动收进来（9.4），交回从上一次 sync() 到现在变了的行。读单子之前调。
   * 花的时间跟着受影响的物体（和这一次拉开着那一步时碰过的格）。
   */
  sync(): SyncResult {
    const h = this._host();
    this._step();
    const out = this._out, n = this._tN;
    let na = 0, nr = 0, nm = 0, ns = 0;
    if (!this._renumbered && n > 0) {
      for (let i = 0; i < 4; i++) if (out[i].length < n) { let c = out[i].length * 2; while (c < n) c *= 2; out[i] = new Int32Array(c); this._grown++; }
      const [A, R, M, S] = out, m = this._m;
      for (let k = 0; k < n; k++) {
        const r = this._tRows[k], a = this._tA[k], was = (a & 1) !== 0, now = r < this._n && this._def[r] >= 0;
        if (was && a & 4) R[nr++] = r;
        if (now && a & 2) A[na++] = r;
        if (!was || !now || a & 2) continue;
        const o = r * 12, q = k * 12, tm = this._tM;
        for (let j = 0; j < 12; j++) if (!Object.is(m[o + j], tm[q + j])) { M[nm++] = r; break; }
        if (this._flags[r] !== this._tF[k] || this._layer[r] !== this._tL[k] || this._def[r] !== this._tD[k]) S[ns++] = r;
      }
    }
    this._tN = 0;
    const res: SyncResult = {
      added: na ? out[0].subarray(0, na) : EMPTY, removed: nr ? out[1].subarray(0, nr) : EMPTY,
      moved: nm ? out[2].subarray(0, nm) : EMPTY, restyled: ns ? out[3].subarray(0, ns) : EMPTY,
      renumbered: this._renumbered,
      stats: {
        slotsAdded: this._cSA, slotsRemoved: this._cSR, slotsChanged: this._cSC,
        objectsAdded: na, objectsRemoved: nr, objectsMoved: nm, objectsRestyled: ns,
        pulledOpen: this._pulled, pulledTables: h.pulledTables - this._pulled0, lookups: h.lookups - this._lookups0, grown: h.grown + this._grown - this._grown0,
      },
    };
    this._renumbered = false; this._pulled = false; this._cSA = 0; this._cSR = 0; this._cSC = 0;
    this._lookups0 = h.lookups; this._pulled0 = h.pulledTables; this._grown0 = h.grown + this._grown;
    return res;
  }

  /**
   * 压紧：只有这里会挪行。活着的行挪到前面、先后不变；交回「旧行 → 新行」（-1 = 原来是空行）。之后行号、句柄全换：
   * 每一行用过几次统一抬到比以前给出去的句柄都大的数（到了 maxUses 就抛，什么都不动）；下一次 sync() 报 renumbered。
   */
  compact(): Int32Array {
    const h = this._host();
    this._step();
    const n = this._n, map = new Int32Array(n).fill(-1), D = this._def, U = this._uses;
    let k = 0, floor = this._usesFloor;
    for (let r = 0; r < n; r++) {
      const live = D[r] >= 0, f = live ? U[r] + 1 : U[r];
      if (f > floor) floor = f;
      if (live) map[r] = k++;
    }
    if (floor >= h.maxUses) throw new RangeError(`compact would hand out handles past ${h.maxUses} uses of a row; nothing was moved`);
    const re = (v: number): number => (v >= 0 ? map[v] : -1), M = this._m;
    for (let r = 0; r < n; r++) {
      const t = map[r];
      if (t < 0) continue;
      // t ≤ r：前面活着的行已经挪走了，原地挪不会盖掉还没读的
      D[t] = D[r]; this._slot[t] = this._slot[r]; this._flags[t] = this._flags[r]; this._layer[t] = this._layer[r];
      this._parent[t] = re(this._parent[r]); this._first[t] = re(this._first[r]); this._nextSib[t] = re(this._nextSib[r]); this._prevSib[t] = re(this._prevSib[r]);
      this._sPrev[t] = re(this._sPrev[r]); this._sNext[t] = re(this._sNext[r]); this._iPrev[t] = re(this._iPrev[r]); this._iNext[t] = re(this._iNext[r]);
      this._obPrev[t] = re(this._obPrev[r]); this._obNext[t] = re(this._obNext[r]);
      if (t !== r) M.copyWithin(t * 12, r * 12, r * 12 + 12);
    }
    D.fill(-1, k, n);
    for (let s = 0; s < this._slotHead.length; s++) this._slotHead[s] = re(this._slotHead[s]);
    for (let d = 0; d < this._instHead.length; d++) this._instHead[d] = re(this._instHead[d]);
    this._obHead = re(this._obHead);
    this._root = map[this._root];
    U.fill(floor);
    this._usesFloor = floor;
    this._n = k; this._free = -1;
    this._tN = 0;
    this._renumbered = true;
    return map;
  }

  /** @internal 图收单子时调：这一格变了（按位）。 */
  _markSlot(sl: number, bits: number): void {
    if (!this._h) return;
    if (sl >= this._mk.length) { const b = new Uint8Array(Math.max(sl + 1, this._mk.length * 2, this._h.pool.slotEnd, 16)); b.set(this._mk); this._mk = b; this._grown++; }
    if (this._mk[sl] === 0) {
      if (this._mkN === this._mkList.length) { const b = new Int32Array(this._mkN * 2); b.set(this._mkList); this._mkList = b; this._grown++; }
      this._mkList[this._mkN++] = sl;
    }
    this._mk[sl] |= bits;
  }
  /** @internal 图收单子时调：这个定义能不能往下展翻过来了。 */
  _markDef(d: number): void {
    if (!this._h) return;
    if (d >= this._dmk.length) { const b = new Uint8Array(Math.max(d + 1, this._dmk.length * 2, 16)); b.set(this._dmk); this._dmk = b; this._grown++; }
    if (this._dmk[d]) return;
    this._dmk[d] = 1;
    if (this._dmkN === this._dmkList.length) { const b = new Int32Array(this._dmkN * 2); b.set(this._dmkList); this._dmkList = b; this._grown++; }
    this._dmkList[this._dmkN++] = d;
  }
  get root(): number { this._host(); return this._root; }
  /** 用到的行号的上界（含空着的行）；数组可能比它长。 */
  get rows(): number { this._host(); return this._n; }
  get live(): number { this._host(); return this._live; }
  get def(): Int32Array { this._host(); return this._def; }
  get parent(): Int32Array { this._host(); return this._parent; }
  get slot(): Int32Array { this._host(); return this._slot; }
  get matrix(): Float64Array { this._host(); return this._m; }
  get flags(): Uint8Array { this._host(); return this._flags; }
  get layer(): Int32Array { this._host(); return this._layer; }
  get firstChild(): Int32Array { this._host(); return this._first; }
  get nextSibling(): Int32Array { this._host(); return this._nextSib; }
  get prevSibling(): Int32Array { this._host(); return this._prevSib; }
  /** 没有 PLACEHOLDER、没有 OVER_BUDGET。 */
  get complete(): boolean { this._host(); return this._placeholders === 0 && this._overBudget === 0; }
  get budget(): { readonly max: number; readonly overBudget: number; missing(): number } {
    this._host();
    const self = this;
    return { max: this._max, overBudget: this._overBudget, missing: () => self._missing() };
  }

  handleOf(row: number): Handle {
    this._host();
    if (!this._alive(row)) throw new RangeError(`row ${row} holds no object`);
    return (row + this._uses[row] * ROW_SPAN) as Handle;
  }
  rowOf(h: Handle): number {
    this._host();
    const n = h as number;
    if (!Number.isSafeInteger(n) || n < 0) return -1;
    const row = n % ROW_SPAN, u = (n - row) / ROW_SPAN;
    return this._alive(row) && this._uses[row] === u ? row : -1;
  }
  definition(d: DefIndex): DefinitionInfo {
    const h = this._host(), D = h.defs, i = d as number;
    if (!(i >= 0 && i < D.count)) throw new RangeError(`no definition ${i}`);
    const k = D.kind[i], ok = D.state[i] === OK, guid = D.guid[i];
    return {
      where: { file: h.path, guid },
      kind: k === KIND_NONE ? null : KIND_NAMES[k],
      geometry: ok && (k === KIND_MESH || k === KIND_BREP) ? { file: h.path, block: blockId("geometry", guid) } : null,
      placeholder: D.why[i],
    };
  }
  partAt(row: number): PartInfo | null {
    const h = this._host();
    if (!this._alive(row)) throw new RangeError(`row ${row} holds no object`);
    const s = this._slot[row];
    if (s < 0) return null;
    const P = h.pool, lg = P.layerGuid(s);
    return { where: { file: h.path, guid: P.guidOf(s) }, layer: lg === null ? null : { file: h.path, guid: lg }, hidden: P.hidden(s), locked: P.locked(s) };
  }
  path(row: number): string[] {
    const h = this._host();
    if (!this._alive(row)) throw new RangeError(`row ${row} holds no object`);
    const out: string[] = [];
    for (let o = row; this._slot[o] >= 0; o = this._parent[o]) out.push(h.pool.guidOf(this._slot[o]));
    return out.reverse();
  }
  firstOf(d: DefIndex): number { this._host(); const i = d as number; return i >= 0 && i < this._instHead.length ? this._instHead[i] : -1; }
  nextOf(row: number): number { this._host(); return this._iNext[row]; }
  firstOfSlot(slot: number): number { this._host(); return slot >= 0 && slot < this._slotHead.length ? this._slotHead[slot] : -1; }
  nextOfSlot(row: number): number { this._host(); return this._sNext[row]; }

  /**
   * 补齐这个物体缺的孩子（清掉 COLLAPSED / OVER_BUDGET，照上限往下摆，放不下的照样标）。已经有孩子、绕圈、占位的 = 不动。
   * 先收标记、不补别的：空着的行先给这一个（调的人点名要的）；剩下的下一轮末尾再补。
   */
  expandChildren(row: number): void {
    this._host();
    this._step(false);
    if (!this._alive(row)) throw new RangeError(`row ${row} holds no object`);
    if (this._flags[row] & NO_CHILDREN || this._first[row] >= 0) return;
    this._touch(row);
    this._setOver(row, false);
    this._flags[row] &= ~COLLAPSED;
    this._placeFrom(row);
  }
  /** 收起来：放掉下面整枝，标 COLLAPSED（不再算 OVER_BUDGET）。 */
  collapse(row: number): void {
    this._host();
    this._step();
    if (!this._alive(row)) throw new RangeError(`row ${row} holds no object`);
    this._touch(row);
    this._freeBelow(row);
    this._setOver(row, false);
    this._flags[row] |= COLLAPSED;
  }

  /** 单子占的字节（数组的容量加起来）。 */
  bytes(): number {
    this._host();
    return this._def.byteLength + this._parent.byteLength + this._slot.byteLength + this._m.byteLength + this._flags.byteLength + this._layer.byteLength
      + this._first.byteLength + this._nextSib.byteLength + this._prevSib.byteLength + this._uses.byteLength
      + this._sPrev.byteLength + this._sNext.byteLength + this._iPrev.byteLength + this._iNext.byteLength + this._obPrev.byteLength + this._obNext.byteLength
      + this._slotHead.byteLength + this._instHead.byteLength + this._overByDef.byteLength + this._queue.byteLength + this._stack.byteLength + this._scratch.byteLength
      + this._mk.byteLength + this._mkList.byteLength + this._dmk.byteLength + this._dmkList.byteLength
      + this._tIdx.byteLength + this._tRows.byteLength + this._tA.byteLength + this._tF.byteLength + this._tL.byteLength + this._tD.byteLength + this._tR.byteLength + this._tM.byteLength
      + this._out[0].byteLength + this._out[1].byteLength + this._out[2].byteLength + this._out[3].byteLength;
  }

  // ───────────── 一轮：把标记收进来 ─────────────

  /** 补上图那边不发布的，再把攒着的标记收进来；refill = 末尾补上限空出来的行（第三十八节第 1 件）。 */
  private _step(refill = true): void {
    const h = this._h!;
    if (h._catchUp()) this._pulled = true;
    if (this._mkN || this._dmkN) this._apply();
    if (refill) this._refill();
  }
  /**
   * 有空的行、有标着 OVER_BUDGET 的 = 补：从链头（最近标上的）开始，它的全部孩子放得下就摆一层、孩子排进队，放不下就停、不往后找；
   * 队里的再照 _placeFrom 一层一层往下摆（照旧可能再标）。花的时间跟着补出来的物体；没东西可补 = 看一眼链头。
   */
  private _refill(): void {
    if (this._overBudget === 0 || this._live >= this._max) return;
    const h = this._h!, D = h.defs, P = h.pool;
    let q = this._queue, tail = 0;
    for (let o = this._obHead; o >= 0; o = this._obHead) {
      // 链头一定是活着的、标着 OVER_BUDGET 的物体；不是 = 内部的链坏了。抛，不修、不跳过（施工单第三十九节第 3 条：卡死变成看得见的错；edited by Claude Opus 5.5 2026-11-18）
      if (!this._alive(o) || !(this._flags[o] & OVER_BUDGET)) throw new Error(`internal: the over-budget chain is broken (head row ${o} is not a live object marked OVER_BUDGET)`);
      const d = this._def[o];
      if (this._live + D.slotCount[d] > this._max) break;
      this._setOver(o, false);
      for (let s = D.slotHead[d]; s >= 0; s = P.next[s]) {
        const c = this._child(o, s);
        if (!(this._flags[c] & NO_CHILDREN) && D.slotCount[this._def[c]] > 0) {
          if (tail === q.length) { const b = new Int32Array(q.length * 2); b.set(q); q = this._queue = b; this._grown++; }
          q[tail++] = c;
        }
      }
    }
    if (tail) this._spread(0, tail);
  }
  private _apply(): void {
    const h = this._h!, P = h.pool, mk = this._mk, list = this._mkList, n = this._mkN;
    this._round++;
    for (let i = 0; i < n; i++) { const b = mk[list[i]]; if (b & NEW) this._cSA++; if (b & GONE) this._cSR++; if (!(b & (NEW | GONE))) this._cSC++; }
    // ① 没了的格
    for (let i = 0; i < n; i++) { const s = list[i]; if (mk[s] & GONE) this._dropSlot(s); }
    // ② 已有的物体：矩阵、旗子和层（新格的物体这一轮才生，跳过）
    for (let i = 0; i < n; i++) { const s = list[i], b = mk[s]; if (!(b & NEW) && b & (LOCAL | FLAGS)) this._refreshSlot(s, (b & LOCAL) !== 0, (b & FLAGS) !== 0); }
    // ③ 换了摆的定义
    for (let i = 0; i < n; i++) { const s = list[i], b = mk[s]; if (!(b & (GONE | NEW)) && b & OF) this._redefSlot(s); }
    // ④ 能不能往下展翻过来的定义
    for (let i = 0; i < this._dmkN; i++) { const d = this._dmkList[i]; this._dmk[d] = 0; this._refreshDef(d); }
    this._dmkN = 0;
    // ⑤ 新格
    for (let i = 0; i < n; i++) { const s = list[i]; if (mk[s] & NEW && P.ent[s] >= 0) this._addSlot(s); }
    for (let i = 0; i < n; i++) mk[list[i]] = 0;
    this._mkN = 0;
  }

  private _dropSlot(s: number): void {
    if (s >= this._slotHead.length) return;
    for (let o = this._slotHead[s]; o >= 0; o = this._slotHead[s]) {
      // 从上一级的孩子链摘掉，再放掉整枝
      const p = this._parent[o], ps = this._prevSib[o], ns = this._nextSib[o];
      if (ps >= 0) this._nextSib[ps] = ns; else if (p >= 0) this._first[p] = ns;
      if (ns >= 0) this._prevSib[ns] = ps;
      this._freeBelow(o);
      this._release(o);
    }
  }
  /** 格 s 的物体和它们下面整枝：重算世界矩阵（local）、旗子和层（flags）。 */
  private _refreshSlot(s: number, local: boolean, flags: boolean): void {
    if (s >= this._slotHead.length) return;
    for (let o = this._slotHead[s]; o >= 0; o = this._sNext[o]) {
      let st = this._stack, top = 0;
      st[top++] = o;
      while (top > 0) {
        const x = st[--top];
        this._touch(x);
        if (local) this._matrix(x);
        if (flags) this._style(x);
        for (let c = this._first[x]; c >= 0; c = this._nextSib[c]) { if (top === st.length) { const b = new Int32Array(st.length * 2); b.set(st); st = this._stack = b; this._grown++; } st[top++] = c; }
      }
    }
  }
  /** 格 s 换了摆的定义：它的物体放掉下面整枝、换定义和实例链、重定占位 / 绕圈，再往下摆。 */
  private _redefSlot(s: number): void {
    if (s >= this._slotHead.length) return;
    const h = this._h!, D = h.defs, d = h.pool.of[s];
    for (let o = this._slotHead[s]; o >= 0; o = this._sNext[o]) {
      if (this._def[o] === d) continue;
      this._touch(o);
      this._freeBelow(o);
      this._setOver(o, false);
      this._unlinkInst(o);
      if (this._flags[o] & PLACEHOLDER) this._placeholders--;
      let fl = this._flags[o] & ~(PLACEHOLDER | CYCLE);
      this._def[o] = d;
      this._linkInst(o);
      if (D.state[d] !== OK) { fl |= PLACEHOLDER; this._placeholders++; }
      else for (let x = this._parent[o]; x >= 0; x = this._parent[x]) if (this._def[x] === d) { fl |= CYCLE; break; }
      this._flags[o] = fl;
      if (!(fl & (NO_CHILDREN | COLLAPSED))) this._placeFrom(o);
    }
  }
  /** 定义 d 能不能往下展翻过来了：它的每个物体照现在的样子变占位、或者不再是占位。定义的格全没了：标着 OVER_BUDGET 的实例摘掉这个旗子（没有缺的孩子了）。 */
  private _refreshDef(d: number): void {
    if (d >= this._instHead.length) return;
    const D = this._h!.defs, ok = D.state[d] === OK;
    let sc = this._scratch, k = 0;
    for (let o = this._instHead[d]; o >= 0; o = this._iNext[o]) { if (k === sc.length) { const b = new Int32Array(k * 2); b.set(sc); sc = this._scratch = b; this._grown++; } sc[k++] = o; }
    for (let i = 0; i < k; i++) {
      const o = sc[i];
      if (!this._alive(o) || this._def[o] !== d) continue;   // 前面放掉的（绕回来的实例在别的实例下面）
      const ph = (this._flags[o] & PLACEHOLDER) !== 0;
      if (!ok && !ph) {
        this._touch(o);
        this._freeBelow(o);
        this._setOver(o, false);
        this._flags[o] = (this._flags[o] & ~CYCLE) | PLACEHOLDER;
        this._placeholders++;
      } else if (ok && ph) {
        this._touch(o);
        let fl = this._flags[o] & ~PLACEHOLDER;
        this._placeholders--;
        for (let x = this._parent[o]; x >= 0; x = this._parent[x]) if (this._def[x] === d) { fl |= CYCLE; break; }
        this._flags[o] = fl;
        if (!(fl & (CYCLE | COLLAPSED))) this._placeFrom(o);
      } else if (ok && this._flags[o] & OVER_BUDGET && D.slotCount[d] === 0) {
        // 定义的格全没了：不再缺孩子（层池在最后一格没了时标这个定义）
        this._touch(o);
        this._setOver(o, false);
      }
    }
  }
  /** 新格 s：主人那个定义的每个实例添一个孩子（这一轮刚生、刚摆过的跳过），再往下摆。 */
  private _addSlot(s: number): void {
    const h = this._h!, P = h.pool, D = h.defs, owner = P.owner[s];
    if (owner >= this._instHead.length) return;
    for (let i = this._instHead[owner]; i >= 0; i = this._iNext[i]) {
      if (this._flags[i] & (NO_CHILDREN | COLLAPSED | OVER_BUDGET) || this._doneThisRound(i)) continue;
      if (this._live + 1 > this._max) {
        // 没有行了：这个实例整个收起来标 OVER_BUDGET（孩子全有或全无）
        this._touch(i);
        this._freeBelow(i);
        this._setOver(i, true);
        continue;
      }
      const c = this._child(i, s);
      if (!(this._flags[c] & NO_CHILDREN) && D.slotCount[this._def[c]] > 0) this._placeFrom(c);
    }
  }

  // ───────────── 变了的行 ─────────────

  /** 一行第一次被碰：记下那时的样子。交回它在记录里的位置（没在记 = -1）。 */
  private _touch(r: number): number {
    if (!this._tOn) return -1;
    const i = this._tIdx[r];
    if (i < this._tN && this._tRows[i] === r) return i;
    const k = this._tN++;
    if (k === this._tRows.length) this._growTrack();
    this._tRows[k] = r; this._tIdx[r] = k; this._tR[k] = -1;
    const alive = r < this._n && this._def[r] >= 0;
    this._tA[k] = alive ? 1 : 0;
    if (alive) {
      this._tF[k] = this._flags[r]; this._tL[k] = this._layer[r]; this._tD[k] = this._def[r];
      this._tM.set(this._m.subarray(r * 12, r * 12 + 12), k * 12);
    }
    return k;
  }
  /** 这一轮里刚生的、刚往下摆过的。 */
  private _doneThisRound(o: number): boolean {
    const k = this._tIdx[o];
    return k < this._tN && this._tRows[k] === o && this._tR[k] === this._round;
  }
  private _growTrack(): void {
    const c = this._tRows.length * 2;
    const g32 = (a: Int32Array): Int32Array => { const b = new Int32Array(c); b.set(a); return b; };
    const g8 = (a: Uint8Array): Uint8Array => { const b = new Uint8Array(c); b.set(a); return b; };
    this._tRows = g32(this._tRows); this._tL = g32(this._tL); this._tD = g32(this._tD); this._tR = g32(this._tR);
    this._tA = g8(this._tA); this._tF = g8(this._tF);
    const m = new Float64Array(c * 12); m.set(this._tM); this._tM = m;
    this._grown++;
  }

  // ───────────── 摆 ─────────────

  /** 从 start 往下一层一层摆（start 自己已经在单子里、还没有孩子）。 */
  private _placeFrom(start: number): void {
    const k = this._touch(start);
    if (k >= 0) this._tR[k] = this._round;   // 照现在的层池摆的：这一轮的新格不用再给它添
    this._queue[0] = start;
    this._spread(0, 1);
  }
  /** 队里 [head, tail) 的物体（都在单子里、还没有孩子）一层一层往下摆：放不下全部孩子的标 OVER_BUDGET。 */
  private _spread(head: number, tail: number): void {
    const h = this._h!, D = h.defs, P = h.pool;
    let q = this._queue;
    while (head < tail) {
      const o = q[head++];
      const d = this._def[o], n = D.slotCount[d];
      if (n === 0 || this._flags[o] & NO_CHILDREN) continue;
      if (this._live + n > this._max) { this._setOver(o, true); continue; }
      for (let s = D.slotHead[d]; s >= 0; s = P.next[s]) {
        const c = this._child(o, s);
        if (!(this._flags[c] & NO_CHILDREN) && D.slotCount[this._def[c]] > 0) {
          if (tail === q.length) { const b = new Int32Array(q.length * 2); b.set(q); q = this._queue = b; this._grown++; }
          q[tail++] = c;
        }
      }
    }
  }

  /** 物体 o 下面照格 s 摆一个孩子：拿一行、挂进三条链、算矩阵和旗子。 */
  private _child(o: number, s: number): number {
    const h = this._h!, P = h.pool, D = h.defs;
    const d = P.of[s];
    const c = this._alloc();
    this._def[c] = d; this._parent[c] = o; this._slot[c] = s; this._first[c] = -1;
    // 孩子链（放最前；先后没有意思）
    const f = this._first[o];
    this._prevSib[c] = -1; this._nextSib[c] = f;
    if (f >= 0) this._prevSib[f] = c;
    this._first[o] = c;
    // 格的物体链
    if (s >= this._slotHead.length) this._growSlots(P.slotEnd);
    const sh = this._slotHead[s];
    this._sPrev[c] = -1; this._sNext[c] = sh;
    if (sh >= 0) this._sPrev[sh] = c;
    this._slotHead[s] = c;
    this._linkInst(c);
    this._matrix(c);
    this._flags[c] = 0;
    this._style(c);
    let fl = this._flags[c];
    if (D.state[d] !== OK) { fl |= PLACEHOLDER; this._placeholders++; }
    else for (let x = o; x >= 0; x = this._parent[x]) if (this._def[x] === d) { fl |= CYCLE; break; }
    this._flags[c] = fl;
    return c;
  }

  /** 世界矩阵：和 expand.ts 的 mul(world, [R diag(s) | t]) 同一个式子（上一级的矩阵 × 格的本地矩阵）。 */
  private _matrix(c: number): void {
    const P = this._h!.pool, o = this._parent[c], s = this._slot[c];
    const M = this._m, a = o * 12, b = c * 12, R = P.r, T = P.t, S = P.s, r9 = s * 9, t3 = s * 3;
    const s0 = S[t3], s1 = S[t3 + 1], s2 = S[t3 + 2];
    const l0 = R[r9] * s0, l1 = R[r9 + 1] * s1, l2 = R[r9 + 2] * s2, l3 = T[t3];
    const l4 = R[r9 + 3] * s0, l5 = R[r9 + 4] * s1, l6 = R[r9 + 5] * s2, l7 = T[t3 + 1];
    const l8 = R[r9 + 6] * s0, l9 = R[r9 + 7] * s1, l10 = R[r9 + 8] * s2, l11 = T[t3 + 2];
    for (let i = 0; i < 12; i += 4) {
      const x0 = M[a + i], x1 = M[a + i + 1], x2 = M[a + i + 2], x3 = M[a + i + 3];
      M[b + i] = x0 * l0 + x1 * l4 + x2 * l8 + 0;
      M[b + i + 1] = x0 * l1 + x1 * l5 + x2 * l9 + 0;
      M[b + i + 2] = x0 * l2 + x1 * l6 + x2 * l10 + 0;
      M[b + i + 3] = x0 * l3 + x1 * l7 + x2 * l11 + x3;
    }
  }
  /** 层、藏、锁一路传下来（9.7）：只改 VISIBLE / LOCKED 和层，别的位留着。 */
  private _style(c: number): void {
    const h = this._h!, P = h.pool, o = this._parent[c], s = this._slot[c];
    const own = P.ownLayer(s), L = own >= 0 ? own : this._layer[o];
    this._layer[c] = L;
    const pf = this._flags[o];
    let fl = this._flags[c] & ~(VISIBLE | LOCKED);
    if (pf & VISIBLE && !P.hidden(s) && (L < 0 || h.layers.on(L))) fl |= VISIBLE;
    if (pf & LOCKED || P.locked(s)) fl |= LOCKED;
    this._flags[c] = fl;
  }

  private _linkInst(c: number): void {
    const d = this._def[c];
    if (d >= this._instHead.length) this._growDefs(this._h!.defs.count);
    const ih = this._instHead[d];
    this._iPrev[c] = -1; this._iNext[c] = ih;
    if (ih >= 0) this._iPrev[ih] = c;
    this._instHead[d] = c;
  }

  private _unlinkInst(o: number): void {
    const d = this._def[o], ip = this._iPrev[o], inx = this._iNext[o];
    if (ip >= 0) this._iNext[ip] = inx; else this._instHead[d] = inx;
    if (inx >= 0) this._iPrev[inx] = ip;
  }

  private _setOver(o: number, on: boolean): void {
    const was = (this._flags[o] & OVER_BUDGET) !== 0;
    if (was === on) return;
    this._touch(o);
    const d = this._def[o];
    if (on) {
      this._flags[o] |= OVER_BUDGET; this._overBudget++; this._overByDef[d]++;
      const h = this._obHead;
      this._obPrev[o] = -1; this._obNext[o] = h;
      if (h >= 0) this._obPrev[h] = o;
      this._obHead = o;
    } else { this._flags[o] &= ~OVER_BUDGET; this._overBudget--; this._overByDef[d]--; this._obUnlink(o); }
  }
  /** 从标着 OVER_BUDGET 的链上摘掉。 */
  private _obUnlink(o: number): void {
    const p = this._obPrev[o], n = this._obNext[o];
    if (p >= 0) this._obNext[p] = n; else this._obHead = n;
    if (n >= 0) this._obPrev[n] = p;
  }

  /** 放掉 row 下面整枝（row 自己留着）。 */
  private _freeBelow(row: number): void {
    let st = this._queue, top = 0;
    for (let c = this._first[row]; c >= 0; c = this._nextSib[c]) { if (top === st.length) { const b = new Int32Array(st.length * 2); b.set(st); st = this._queue = b; this._grown++; } st[top++] = c; }
    this._first[row] = -1;
    while (top > 0) {
      const o = st[--top];
      for (let c = this._first[o]; c >= 0; c = this._nextSib[c]) { if (top === st.length) { const b = new Int32Array(st.length * 2); b.set(st); st = this._queue = b; this._grown++; } st[top++] = c; }
      this._release(o);
    }
  }
  /** 放掉一行（它的孩子由调的人先处理）：从格的物体链、实例链摘掉，次数 +1，进空位链（用满 = 退休）。上一级的孩子链由调的人管。 */
  private _release(o: number): void {
    const k = this._touch(o);
    if (k >= 0) this._tA[k] |= 4;
    const s = this._slot[o];
    if (s >= 0) {
      const p = this._sPrev[o], n = this._sNext[o];
      if (p >= 0) this._sNext[p] = n; else this._slotHead[s] = n;
      if (n >= 0) this._sPrev[n] = p;
    }
    const d = this._def[o];
    this._unlinkInst(o);
    const f = this._flags[o];
    if (f & PLACEHOLDER) this._placeholders--;
    if (f & OVER_BUDGET) { this._overBudget--; this._overByDef[d]--; this._obUnlink(o); }
    this._def[o] = -1; this._flags[o] = 0; this._first[o] = -1;
    this._live--;
    const u = ++this._uses[o];
    if (u >= this._h!.maxUses) return;   // 退休：不再进空位链（QE-5）
    this._nextSib[o] = this._free; this._free = o;
  }

  private _alloc(): number {
    let r = this._free;
    if (r >= 0) this._free = this._nextSib[r];
    else {
      if (this._n === ROW_SPAN) throw new RangeError("an expansion holds at most 2^28 rows");
      if (this._n === this._cap) this._ensureRows(this._n + 1);
      r = this._n++;
    }
    this._live++;
    const k = this._touch(r);
    if (k >= 0) { this._tA[k] |= 2; this._tR[k] = this._round; }
    return r;
  }
  private _alive(row: number): boolean { return Number.isInteger(row) && row >= 0 && row < this._n && this._def[row] >= 0; }
  private _host(): ExpansionHost {
    if (!this._h) throw new Error("this expansion is disposed");
    return this._h;
  }

  private _ensureRows(need: number): void {
    if (need <= this._cap) return;
    let cap = Math.max(16, this._cap * 2);
    while (cap < need) cap *= 2;
    cap = Math.min(cap, ROW_SPAN);
    const g32 = (a: Int32Array, fill?: number): Int32Array => { const b = new Int32Array(cap); b.set(a); if (fill !== undefined) b.fill(fill, a.length); return b; };
    this._def = g32(this._def, -1); this._parent = g32(this._parent); this._slot = g32(this._slot); this._layer = g32(this._layer);
    this._first = g32(this._first); this._nextSib = g32(this._nextSib); this._prevSib = g32(this._prevSib); this._uses = g32(this._uses, this._usesFloor);
    this._tIdx = g32(this._tIdx);
    this._sPrev = g32(this._sPrev); this._sNext = g32(this._sNext); this._iPrev = g32(this._iPrev); this._iNext = g32(this._iNext);
    this._obPrev = g32(this._obPrev); this._obNext = g32(this._obNext);
    const m = new Float64Array(cap * 12); m.set(this._m); this._m = m;
    const f = new Uint8Array(cap); f.set(this._flags); this._flags = f;
    this._cap = cap;
    this._grown++;
  }
  private _growSlots(n: number): void {
    const b = new Int32Array(Math.max(n, this._slotHead.length * 2, 16)).fill(-1);
    b.set(this._slotHead); this._slotHead = b;
    this._grown++;
  }
  private _growDefs(n: number): void {
    this._grown++;
    const len = Math.max(n, this._instHead.length * 2, 16);
    const b = new Int32Array(len).fill(-1); b.set(this._instHead); this._instHead = b;
    const c = new Int32Array(len); c.set(this._overByDef); this._overByDef = c;
  }

  /**
   * 按定义数一遍，估计少展开了多少个物体：Σ 标着 OVER_BUDGET 的物体 ×（它的定义往下一共几个 − 1）。
   * 「往下一共几个」每个定义算一次（深度优先、显式栈），绕回来的那条边算 1 个；饱和加法，封顶 2^53 − 1。花的时间跟着定义和格数，不跟着物体。
   */
  private _missing(): number {
    const h = this._h!, D = h.defs, P = h.pool, n = D.count, CAP = Number.MAX_SAFE_INTEGER;
    if (this._overBudget === 0) return 0;
    const size = new Float64Array(n), state = new Uint8Array(n);   // 0 没算 / 1 在路上 / 2 算完
    const stack: number[] = [], cursor: number[] = [];
    const sizeOf = (root: number): number => {
      if (state[root] === 2) return size[root];
      stack.push(root); cursor.push(D.slotHead[root]); state[root] = 1; size[root] = 1;
      while (stack.length) {
        const d = stack[stack.length - 1], s = cursor[cursor.length - 1];
        if (s < 0 || D.state[d] !== OK) { state[d] = 2; stack.pop(); cursor.pop(); if (stack.length) { const up = stack[stack.length - 1]; size[up] = Math.min(CAP, size[up] + size[d]); } continue; }
        cursor[cursor.length - 1] = P.next[s];
        const e = P.of[s];
        if (state[e] === 2) size[d] = Math.min(CAP, size[d] + size[e]);
        else if (state[e] === 1 || D.state[e] !== OK) size[d] = Math.min(CAP, size[d] + 1);
        else { state[e] = 1; size[e] = 1; stack.push(e); cursor.push(D.slotHead[e]); }
      }
      return size[root];
    };
    let total = 0;
    for (let d = 0; d < n && d < this._overByDef.length; d++) {
      const k = this._overByDef[d];
      if (k > 0) total = Math.min(CAP, total + k * (sizeOf(d) - 1));
    }
    return total;
  }
}
