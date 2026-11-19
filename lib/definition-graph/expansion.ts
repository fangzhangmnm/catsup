// lib/definition-graph/expansion.ts —— 一个根展开出来的单子（提案 9.1、9.3、9.7）。created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// · 每个物体一行，成片的数组；行号在物体活着的时候不变，没了的行进空位链（nextSibling 那一栏串着）。句柄 = 行号 + 这一行用过几次 × 2^28。
// · 一层一层往下摆（广度优先）：一个物体要么把它的定义的每一格都摆出孩子，要么一个都不摆、标 OVER_BUDGET（剩下的行放不下它的全部孩子时）。
//   前一层先摆完，超了上限时截掉的是最深的那一层（QE-8）。
// · 绕圈（这一段定的读法，和提案 9.3 第 3 条不同，报统筹）：一个物体摆的定义在它上面那条路上（含上一级）已经出现过 = CYCLE，算一个、不往下展。
//   只看这一条路，和摆的先后、从哪个根开始、格链的次序都无关，整份展开和增量答得一样；对拍的笨办法同一个规矩。
// · 世界矩阵 W(o) = W(上一级) · [R diag(s) | t]：拼法和乘法都和 tools/convert-legacy/expand.ts 同一个式子（连「+ 0」也一样），逐位一样。
// · 层、藏、锁一路传下来（9.7）：层 = 自己写了用自己的、没写跟上一级；看得见 = 上一级看得见 ∧ 自己没藏 ∧（没有层 ∨ 那一层开着）；锁 = 上一级锁着 ∨ 自己锁着。
//   「那一层开着」只问 LayerSwitch。
// 这一段（第 2 段）没有 sync() / compact()：增量是第 3 段。
import { COLLAPSED, CYCLE, LOCKED, OVER_BUDGET, PLACEHOLDER, VISIBLE, type DefIndex, type DefinitionInfo, type Handle, type HomePath, type PartInfo } from "./types.ts";
import { KIND_BREP, KIND_MESH, KIND_NAMES, KIND_NONE, OK, type DefTable } from "./defs.ts";
import type { LayerPool } from "./pool.ts";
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
  release(x: Expansion): void;
}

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
  private _placeholders = 0;
  private _queue = new Int32Array(64);
  private _root = -1;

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
    this._slotHead = z32; this._instHead = z32; this._overByDef = z32; this._queue = z32;
    this._cap = 0; this._n = 0; this._live = 0;
    h.release(this);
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

  /** 补齐这个物体缺的孩子（清掉 COLLAPSED / OVER_BUDGET，照上限往下摆，放不下的照样标）。已经有孩子、绕圈、占位的 = 不动。 */
  expandChildren(row: number): void {
    this._host();
    if (!this._alive(row)) throw new RangeError(`row ${row} holds no object`);
    if (this._flags[row] & NO_CHILDREN || this._first[row] >= 0) return;
    this._setOver(row, false);
    this._flags[row] &= ~COLLAPSED;
    this._placeFrom(row);
  }
  /** 收起来：放掉下面整枝，标 COLLAPSED（不再算 OVER_BUDGET）。 */
  collapse(row: number): void {
    this._host();
    if (!this._alive(row)) throw new RangeError(`row ${row} holds no object`);
    this._freeBelow(row);
    this._setOver(row, false);
    this._flags[row] |= COLLAPSED;
  }

  /** 单子占的字节（数组的容量加起来）。 */
  bytes(): number {
    this._host();
    return this._def.byteLength + this._parent.byteLength + this._slot.byteLength + this._m.byteLength + this._flags.byteLength + this._layer.byteLength
      + this._first.byteLength + this._nextSib.byteLength + this._prevSib.byteLength + this._uses.byteLength
      + this._sPrev.byteLength + this._sNext.byteLength + this._iPrev.byteLength + this._iNext.byteLength
      + this._slotHead.byteLength + this._instHead.byteLength + this._overByDef.byteLength + this._queue.byteLength;
  }

  // ───────────── 摆 ─────────────

  /** 从 start 往下一层一层摆（start 自己已经在单子里、还没有孩子）。 */
  private _placeFrom(start: number): void {
    const h = this._h!, D = h.defs, P = h.pool;
    let q = this._queue, head = 0, tail = 0;
    q[tail++] = start;
    while (head < tail) {
      const o = q[head++];
      const d = this._def[o], n = D.slotCount[d];
      if (n === 0 || this._flags[o] & NO_CHILDREN) continue;
      if (this._live + n > this._max) { this._setOver(o, true); continue; }
      for (let s = D.slotHead[d]; s >= 0; s = P.next[s]) {
        const c = this._child(o, s);
        if (!(this._flags[c] & NO_CHILDREN) && D.slotCount[this._def[c]] > 0) {
          if (tail === q.length) { const b = new Int32Array(q.length * 2); b.set(q); q = this._queue = b; }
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
    // 世界矩阵：和 expand.ts 的 mul(world, [R diag(s) | t]) 同一个式子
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
    // 层、藏、锁
    const own = P.ownLayer(s), L = own >= 0 ? own : this._layer[o];
    this._layer[c] = L;
    const pf = this._flags[o];
    let fl = 0;
    if (pf & VISIBLE && !P.hidden(s) && (L < 0 || h.layers.on(L))) fl |= VISIBLE;
    if (pf & LOCKED || P.locked(s)) fl |= LOCKED;
    if (D.state[d] !== OK) { fl |= PLACEHOLDER; this._placeholders++; }
    else for (let x = o; x >= 0; x = this._parent[x]) if (this._def[x] === d) { fl |= CYCLE; break; }
    this._flags[c] = fl;
    return c;
  }

  private _linkInst(c: number): void {
    const d = this._def[c];
    if (d >= this._instHead.length) this._growDefs(this._h!.defs.count);
    const ih = this._instHead[d];
    this._iPrev[c] = -1; this._iNext[c] = ih;
    if (ih >= 0) this._iPrev[ih] = c;
    this._instHead[d] = c;
  }

  private _setOver(o: number, on: boolean): void {
    const was = (this._flags[o] & OVER_BUDGET) !== 0;
    if (was === on) return;
    const d = this._def[o];
    if (on) { this._flags[o] |= OVER_BUDGET; this._overBudget++; this._overByDef[d]++; }
    else { this._flags[o] &= ~OVER_BUDGET; this._overBudget--; this._overByDef[d]--; }
  }

  /** 放掉 row 下面整枝（row 自己留着）。 */
  private _freeBelow(row: number): void {
    let st = this._queue, top = 0;
    for (let c = this._first[row]; c >= 0; c = this._nextSib[c]) { if (top === st.length) { const b = new Int32Array(st.length * 2); b.set(st); st = this._queue = b; } st[top++] = c; }
    this._first[row] = -1;
    while (top > 0) {
      const o = st[--top];
      for (let c = this._first[o]; c >= 0; c = this._nextSib[c]) { if (top === st.length) { const b = new Int32Array(st.length * 2); b.set(st); st = this._queue = b; } st[top++] = c; }
      this._release(o);
    }
  }
  /** 放掉一行（它的孩子由调的人先处理）：从格的物体链、实例链摘掉，次数 +1，进空位链（用满 = 退休）。上一级的孩子链由调的人管。 */
  private _release(o: number): void {
    const s = this._slot[o];
    if (s >= 0) {
      const p = this._sPrev[o], n = this._sNext[o];
      if (p >= 0) this._sNext[p] = n; else this._slotHead[s] = n;
      if (n >= 0) this._sPrev[n] = p;
    }
    const d = this._def[o], ip = this._iPrev[o], inx = this._iNext[o];
    if (ip >= 0) this._iNext[ip] = inx; else this._instHead[d] = inx;
    if (inx >= 0) this._iPrev[inx] = ip;
    const f = this._flags[o];
    if (f & PLACEHOLDER) this._placeholders--;
    if (f & OVER_BUDGET) { this._overBudget--; this._overByDef[d]--; }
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
    this._first = g32(this._first); this._nextSib = g32(this._nextSib); this._prevSib = g32(this._prevSib); this._uses = g32(this._uses);
    this._sPrev = g32(this._sPrev); this._sNext = g32(this._sNext); this._iPrev = g32(this._iPrev); this._iNext = g32(this._iNext);
    const m = new Float64Array(cap * 12); m.set(this._m); this._m = m;
    const f = new Uint8Array(cap); f.set(this._flags); this._flags = f;
    this._cap = cap;
  }
  private _growSlots(n: number): void {
    const b = new Int32Array(Math.max(n, this._slotHead.length * 2, 16)).fill(-1);
    b.set(this._slotHead); this._slotHead = b;
  }
  private _growDefs(n: number): void {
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
