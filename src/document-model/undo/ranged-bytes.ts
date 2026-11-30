// src/document-model/undo/ranged-bytes.ts —— 能按范围改的字节（大刀第五刀之二第 3 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀之二）。本文件只 import blobs.ts、core.ts。
// 像一个文件：里面可能是任何东西，能读一段、写几段、改长度。它不知道里面是什么。
// 存法（统筹定的）：按定长的块存（BLOCK = 4096 字节）；改哪块抄哪块，别的块共用。最后一块长度以外的字节永远是 0
//   （所以截短再拉长，拉出来的是 0）。拉长出来的块先都指着同一块全 0 的（ZERO），写到它才抄。
// 账怎么记：两个记号之间是一段；每一段里每一块第一次被换掉时记一行「这一块换之前是哪一份」，这一段开头的长度也记着。
//   这一段里抄出来的块记在 mine 里，再写就原地改；立记号、回到记号、toBytes、发布之后 mine 清空（那些块有人要拿着了）。
//   回到第 k 个记号 = 从最后一段倒着把记的块放回去、长度放回去。落定 = 把各段并成一条记录（每块取最早的那一份，
//   和现在逐字节一样的不留）——所以记录和活都只随碰过的块数涨，不随整个文件的长度涨。
// 「上一次发布到现在」另记一张：每块第一次被换之前是哪一份、长度第一次变之前是多少。
// 它里面只有一块，叫 "bytes"：写之前交给 Blobs 的是它，变了的报 areas = ["bytes"]（第八刀第 2 节；edited 2026-11-23 by Claude Opus 5.5）。

import type { BlobHost, BlobInside, WorkpieceBlob } from "./blobs.ts";
import type { WritePass } from "./core.ts";

const BLOCK = 4096;
const ZERO = new Uint8Array(BLOCK);   // 永远不改它（它从来不在 mine 里）
const nb = (len: number) => Math.ceil(len / BLOCK);

/** 它里面那一块的名字。 */
export const RANGED_BYTES_AREA = "bytes";
const AREAS: readonly string[] = Object.freeze([RANGED_BYTES_AREA]);
export interface RangedBytesChanges {
  readonly areas: readonly string[];
  readonly lengthBefore: number; readonly lengthAfter: number;
  /** 两边都有的那一段里，哪些范围的字节不一样了：照偏移排、不重叠、挨着的并起来。可以多报，不漏。 */
  readonly ranges: readonly { readonly offset: number; readonly length: number }[];
}

type Blk = Uint8Array | undefined;   // undefined = 那时这一块不在（在长度以外）
interface Seg { readonly len: number; readonly blocks: Map<number, Blk> }
/** 一份记录：对调时把这些块放回去、长度放回 len。 */
interface Rec { readonly len: number; readonly blocks: Map<number, Blk> }

const isLen = (n: unknown, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;

export class RangedBytes implements WorkpieceBlob, BlobInside<Rec> {
  readonly format: string;
  readonly inside: BlobInside<Rec> = this;
  private readonly _max: number;
  private _blocks: Blk[] = [];
  private _len = 0;
  private _host: BlobHost | null = null;
  private _released = false;
  private _open = false;
  private _segs: Seg[] = [];
  private _mine = new Set<Uint8Array>();
  private _pubBlocks = new Map<number, Blk>();
  private _pubLen: number | null = null;

  /** 抄进来：之后改交进来的那份不影响它。maxLength 默认 2147483647。format 不查（放进 Blobs 时查）。 */
  constructor(bytes: Uint8Array, format: string, opts: { readonly maxLength?: number } = {}) {
    const max = opts.maxLength ?? 2147483647;
    if (!isLen(max, 2147483647)) throw new Error(`ranged bytes: maxLength must be an integer from 0 to 2147483647 (got ${max})`);
    if (!(bytes instanceof Uint8Array)) throw new Error("ranged bytes: bytes must be a Uint8Array");
    if (bytes.length > max) throw new Error(`ranged bytes: ${bytes.length} bytes is over maxLength ${max}`);
    this.format = format; this._max = max; this._len = bytes.length;
    for (let i = 0; i < nb(bytes.length); i++) { const b = new Uint8Array(BLOCK); b.set(bytes.subarray(i * BLOCK, (i + 1) * BLOCK)); this._blocks.push(b); }
  }
  /** 现在多长。 */
  get length(): number { return this._len; }

  /** 读一段，交回抄出来的一份。越界 = 抛。release 之后 = 抛。 */
  read(offset: number, length: number): Uint8Array {
    this._alive("read");
    if (!isLen(offset, this._len) || !isLen(length, this._len) || offset + length > this._len) throw new Error(`ranged bytes: read ${offset} + ${length} is outside 0..${this._len}`);
    const out = new Uint8Array(length);
    for (let at = offset; at < offset + length;) {
      const i = Math.floor(at / BLOCK), o = at - i * BLOCK, n = Math.min(BLOCK - o, offset + length - at);
      out.set(this._blocks[i]!.subarray(o, o + n), at - offset); at += n;
    }
    return out;
  }
  /** 写一串段：第 i 段从 offsets[i] 起写 pieces[i]。每段都得整个在现在的长度以内；重叠 = 后面的盖前面的；先查后做。写进去的是抄的。 */
  write(pass: WritePass, offsets: ArrayLike<number>, pieces: readonly Uint8Array[]): void {
    const host = this._writable("write");
    if (!offsets || typeof offsets.length !== "number" || !Array.isArray(pieces) || offsets.length !== pieces.length) throw new Error("ranged bytes: write: offsets and pieces must be the same length");
    for (let k = 0; k < pieces.length; k++) {
      const p = pieces[k], o = offsets[k];
      if (!(p instanceof Uint8Array)) throw new Error(`ranged bytes: write: pieces[${k}] is not a Uint8Array`);
      if (!isLen(o, this._len) || o + p.length > this._len) throw new Error(`ranged bytes: write: piece ${k} at ${o} + ${p.length} is outside 0..${this._len} (setLength first to grow)`);
    }
    host.beforeWrite(pass, RANGED_BYTES_AREA, "ranged bytes write");
    this._begin();
    for (let k = 0; k < pieces.length; k++) {
      const p = pieces[k];
      for (let at = offsets[k], q = 0; q < p.length;) {
        const i = Math.floor(at / BLOCK), o = at - i * BLOCK, n = Math.min(BLOCK - o, p.length - q);
        this._own(i).set(p.subarray(q, q + n), o); at += n; q += n;
      }
    }
  }
  /** 改长度：变长 = 后面补 0；变短 = 截掉。0 到 maxLength 之间的整数。 */
  setLength(pass: WritePass, length: number): void {
    const host = this._writable("setLength");
    if (!isLen(length, this._max)) throw new Error(`ranged bytes: setLength: ${String(length)} is not an integer from 0 to ${this._max}`);
    host.beforeWrite(pass, RANGED_BYTES_AREA, "ranged bytes setLength");
    this._begin();
    if (length === this._len) return;
    const was = nb(this._len), will = nb(length);
    if (length < this._len) {
      for (let i = will; i < was; i++) this._setBlock(i, undefined);
      this._blocks.length = will;
      const tail = length - (will - 1) * BLOCK;
      if (will > 0 && tail < BLOCK && this._blocks[will - 1] !== ZERO) this._own(will - 1).fill(0, tail);
    } else for (let i = was; i < will; i++) this._setBlock(i, ZERO);
    this._setLen(length);
  }
  /** 调的那一下把样子定下来（拿住当时的块，不抄整个文件），交回新的一份。 */
  toBytes(): Promise<Uint8Array> {
    try { this._alive("toBytes"); } catch (e) { return Promise.reject(e); }
    const blocks = this._blocks.slice(), len = this._len;
    this._mine.clear();   // 那些块现在有人拿着了：再写要抄
    return Promise.resolve().then(() => {
      const out = new Uint8Array(len);
      for (let i = 0; i < blocks.length; i++) out.set(blocks[i]!.subarray(0, Math.min(BLOCK, len - i * BLOCK)), i * BLOCK);
      return out;
    });
  }
  /** 抄一份（大刀第二十三刀第 4 节）：块的单子抄一份，块本身两边共用（谁再写谁抄那一块）；同一个 maxLength。
   *  新的那一份没有历史、没放进任何 Blobs。release 之后 = 抛。 */
  clone(): RangedBytes {
    this._alive("clone");
    const c = new RangedBytes(new Uint8Array(0), this.format, { maxLength: this._max });
    c._blocks = this._blocks.slice(); c._len = this._len;
    this._mine.clear();   // 那些块现在两边都拿着：再写要抄（和 toBytes 一样）
    return c;
  }
  /** 块的个数 × 4096。抄出来的几份共用块时各算各的（会多算）。 */
  memoryBytes(): number { return this._released ? 0 : this._blocks.length * BLOCK; }
  release(): void { this._released = true; this._blocks = []; this._segs = []; this._mine.clear(); this._pubBlocks.clear(); }

  // ---- BlobInside ----
  bind(host: BlobHost): void { if (this._host) throw new Error("ranged bytes: bound twice"); this._host = host; }
  markRefusal(): string | null { return null; }
  mark(): void { this._begin(); this._segs.push({ len: this._len, blocks: new Map() }); this._mine.clear(); }
  rewindTo(k: number): void {
    if (!this._open) return;
    for (let j = this._segs.length - 1; j >= k; j--) {
      const s = this._segs[j];
      for (const [i, b] of s.blocks) this._setBlock(i, b, false);
      this._setLen(s.len);
    }
    this._blocks.length = nb(this._len);
    this._segs.length = k + 1;
    this._segs[k] = { len: this._len, blocks: new Map() };
    this._mine.clear();
  }
  seal(): { rec: Rec } | null {
    if (!this._open) return null;
    const base = this._stepBase(), len0 = this._segs[0].len;
    this._open = false; this._segs = []; this._mine.clear();
    for (const [i, b] of base) if (sameBlock(b, this._blocks[i])) base.delete(i);
    if (!base.size && len0 === this._len) return null;
    return { rec: { len: len0, blocks: base } };
  }
  swap(rec: Rec): Rec {
    const back: Rec = { len: this._len, blocks: new Map() };
    for (const i of rec.blocks.keys()) back.blocks.set(i, this._blocks[i]);
    for (const [i, b] of rec.blocks) this._setBlock(i, b, false);
    this._setLen(rec.len);
    this._blocks.length = nb(this._len);
    this._mine.clear();
    return back;
  }
  bytes(rec: Rec): number { let n = 64; for (const b of rec.blocks.values()) n += 16 + (b && b !== ZERO ? BLOCK : 0); return n; }
  dispose(_rec: Rec): void { /* 块由垃圾回收收 */ }
  changes(since: "step" | "publish" | "mark"): RangedBytesChanges | null {
    let base: Map<number, Blk>, len0: number;
    if (since === "step") { if (!this._open) return null; base = this._stepBase(); len0 = this._segs[0].len; }
    else if (since === "mark") { if (!this._open) return null; const s = this._segs[this._segs.length - 1]; base = s.blocks; len0 = s.len; }   // 最后一段的账（上岸表第 112 件）
    else {
      base = this._pubBlocks; len0 = this._pubLen ?? this._len;
      if (since === "publish") { this._pubBlocks = new Map(); this._pubLen = null; this._mine.clear(); }
    }   // 发布之后再写要抄：发布那本要拿得住发布时的那一份
    const common = Math.min(len0, this._len), ranges: { offset: number; length: number }[] = [];
    for (const i of [...base.keys()].sort((a, b) => a - b)) {
      const a = base.get(i), b = this._blocks[i], start = i * BLOCK, end = Math.min(start + BLOCK, common);
      if (start >= end || a === b) continue;
      let lo = -1, hi = -1;
      for (let x = 0; x < end - start; x++) if ((a ? a[x] : 0) !== (b ? b[x] : 0)) { if (lo < 0) lo = x; hi = x; }
      if (lo < 0) continue;
      const last = ranges[ranges.length - 1], off = start + lo, n = hi - lo + 1;
      if (last && last.offset + last.length === off) last.length += n; else ranges.push({ offset: off, length: n });
    }
    if (len0 === this._len && !ranges.length) return null;
    return Object.freeze({ areas: AREAS, lengthBefore: len0, lengthAfter: this._len, ranges: Object.freeze(ranges.map((r) => Object.freeze(r))) });
  }

  // ---- 里面 ----
  private _alive(what: string): void { if (this._released) throw new Error(`ranged bytes: ${what} after release`); }
  private _writable(what: string): BlobHost {
    this._alive(what);
    if (!this._host) throw new Error(`ranged bytes: ${what}: not in any blobs`);
    return this._host;
  }
  private _begin(): void { if (!this._open) { this._open = true; this._segs = [{ len: this._len, blocks: new Map() }]; this._mine.clear(); } }
  /** 这一步开头每块是哪一份（各段最早记的那一份）。 */
  private _stepBase(): Map<number, Blk> {
    const out = new Map<number, Blk>();
    for (const s of this._segs) for (const [i, b] of s.blocks) if (!out.has(i)) out.set(i, b);
    return out;
  }
  /** 换掉第 i 块：这一段第一次换它就记下原来那份（log = false：回到记号、对调时不记）；发布那本也记。 */
  private _setBlock(i: number, b: Blk, log = true): void {
    if (log && this._open) { const s = this._segs[this._segs.length - 1]; if (!s.blocks.has(i)) s.blocks.set(i, this._blocks[i]); }
    if (!this._pubBlocks.has(i)) this._pubBlocks.set(i, this._blocks[i]);
    this._blocks[i] = b;
  }
  private _setLen(n: number): void { if (this._pubLen === null && n !== this._len) this._pubLen = this._len; this._len = n; }
  /** 第 i 块能原地改的那一份：这一段抄过就是它，没抄过现在抄。 */
  private _own(i: number): Uint8Array {
    const b = this._blocks[i]!;
    if (this._mine.has(b)) return b;
    const c = b.slice();
    this._setBlock(i, c); this._mine.add(c);
    return c;
  }
}

function sameBlock(a: Blk, b: Blk): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  for (let x = 0; x < BLOCK; x++) if (a[x] !== b[x]) return false;
  return true;
}
