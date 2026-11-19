// lib/definition-graph/pool.ts —— 层池：一个部件一格，格在部件活着的时候不挪（提案 9.2；第三十二节第 1、6 条）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// · 格里存部件自己写的：平移（格点 × 格距，米）、旋转（照 tools/convert-legacy/expand.ts 同一个式子算成 3×3）、缩放三样分开存；
//   本地矩阵不存，摆物体时现拼（和 expand.ts 逐位一样）。层、藏、锁存「哪一行」：同一个部件在同一张表里两行 = 行号小的那一行算数（第三十三节补 1），
//   以后按变动清单改时，只有算数的那一行没了才要重新找（9.4「收单子」第 3 遍）。
// · 一个定义的格用双向链连着（头在定义表里），先后没有意思（QE-3）。空格用 next 那一栏串成空格链。
// · 每块两张反查：part 的行 → 格、entity 的行 → 格（部件的身份行）。占位行 → 定义号、→ common 的行（层）是两张按需填的缓存。
// · 只读表，不读几何的字节。
import type { Block, Table } from "../undo-tables/index.ts";
import { DefTable } from "./defs.ts";

/** 一块存部件的块在层池里的样子。 */
export interface PoolBlock {
  readonly id: string;
  readonly block: Block;
  readonly ent: Table;
  readonly part: Table | null;
  readonly position: Table | null;
  readonly rotation: Table | null;
  readonly scale: Table | null;
  readonly inLayer: Table | null;
  readonly hidden: Table | null;
  readonly locked: Table | null;
  /** 位置的格距（米 / 格）：照文件里那一栏的格子；没写格子 = NaN（和 expand.ts 一样）。 */
  step: number;
  /** entity 的行 → 格（部件的身份行；没有 = -1）。 */
  entSlot: Int32Array;
  /** part 的行 → 格（算数的那一行；没有 = -1）。 */
  partSlot: Int32Array;
  /** entity 的行 → 定义号（-2 = 还没问过）。 */
  entDef: Int32Array;
  /** entity 的行 → common 的行（层用；-1 = 不在 common；-2 = 还没问过）。 */
  entCommon: Int32Array;
}

/** 六张摆放的表在格里记行的那一栏的次序。 */
export const POS = 0, ROT = 1, SCL = 2, LAY = 3, HID = 4, LCK = 5;
const ROWS = 6;

export class LayerPool {
  readonly blocks: PoolBlock[] = [];
  /** 活着的格有几个。 */
  live = 0;
  private _cap = 0;
  private _hi = 0;
  private _free = -1;
  // 每格
  ent = new Int32Array(0);      // 部件的 entity 行（空格 = -1）
  block = new Int32Array(0);    // 层池的块号
  partRow = new Int32Array(0);  // part 表里算数的那一行
  owner = new Int32Array(0);    // in 的定义号
  of = new Int32Array(0);       // of 的定义号
  prev = new Int32Array(0);     // 主人格链的前后；空格链用 next
  next = new Int32Array(0);
  rows = new Int32Array(0);     // 每格 6 个：位置 / 旋转 / 缩放 / 层 / 藏 / 锁 算数的那一行（-1 = 没写）
  t = new Float64Array(0);      // 每格 3 个，米
  r = new Float64Array(0);      // 每格 9 个，3×3 行优先
  s = new Float64Array(0);      // 每格 3 个
  private _defs: DefTable;
  private _common: Table;

  constructor(defs: DefTable, commonEntity: Table) { this._defs = defs; this._common = commonEntity; }

  /** 格号的上界（含空格）：按格开的数组（展开里格的物体链头）照它长。 */
  get slotEnd(): number { return this._hi; }

  /** 一块存部件的块进层池：整栏扫，建格、挂链、写反查。交回块号。 */
  addBlock(id: string, b: Block): number {
    const T = (n: string): Table | null => b.tables.get(n) ?? null;
    const ent = T("entity");
    if (!ent) throw new Error(`block ${id} has no entity table`);
    const n = ent.end;
    const pos = T("position");
    const pb: PoolBlock = {
      id, block: b, ent, part: T("part"), position: pos, rotation: T("rotation"), scale: T("scale"), inLayer: T("in_layer"), hidden: T("hidden"), locked: T("locked"),
      step: pos?.grid("xyz")?.step ?? NaN,
      entSlot: new Int32Array(n).fill(-1), partSlot: new Int32Array(T("part")?.end ?? 0).fill(-1),
      entDef: new Int32Array(n).fill(-2), entCommon: new Int32Array(n).fill(-2),
    };
    const bi = this.blocks.length;
    this.blocks.push(pb);
    const P = pb.part;
    if (P) {
      const pe = P.col("entity"), pin = P.col("in"), pof = P.col("of"), absent = ent.col("absent");
      for (let row = 0; row < P.end; row++) {
        if (!P.alive(row)) continue;
        const e = pe[row];
        // 同一个部件两行 part：行号小的算数；挂在占位行上的 part 不算部件
        if (e < 0 || e >= n || pb.entSlot[e] >= 0 || absent[e] !== 0) continue;
        const sl = this._alloc();
        this.ent[sl] = e; this.block[sl] = bi; this.partRow[sl] = row;
        this.owner[sl] = this.defOf(bi, pin[row]); this.of[sl] = this.defOf(bi, pof[row]);
        pb.entSlot[e] = sl; pb.partSlot[row] = sl;
        this._link(sl);
      }
    }
    this._scan(pb, POS, pb.position); this._scan(pb, ROT, pb.rotation); this._scan(pb, SCL, pb.scale);
    this._scan(pb, LAY, pb.inLayer); this._scan(pb, HID, pb.hidden); this._scan(pb, LCK, pb.locked);
    return bi;
  }

  /** 块里第 x 行 entity（被 in / of 指着的）→ 定义号（按需问定义表，记下来）。 */
  defOf(bi: number, x: number): number {
    const pb = this.blocks[bi];
    if (x < 0 || x >= pb.entDef.length) return this._defs.ensure(`(row ${x} of ${pb.id} entity)`);
    let d = pb.entDef[x];
    if (d === -2) { d = this._defs.ensure(pb.ent.guid(x)); pb.entDef[x] = d; }
    return d;
  }

  /** 这一格自己写的层：common 的 entity 行；没写、写的 GUID 不在 common = -1。 */
  ownLayer(sl: number): number {
    const lr = this.rows[sl * ROWS + LAY];
    if (lr < 0) return -1;
    const pb = this.blocks[this.block[sl]], x = pb.inLayer!.col("layer")[lr];
    if (x < 0 || x >= pb.entCommon.length) return -1;
    let c = pb.entCommon[x];
    if (c === -2) {
      try { c = this._common.rowOf(pb.ent.guid(x)); } catch { c = -1; }
      pb.entCommon[x] = c;
    }
    return c;
  }
  hidden(sl: number): boolean { return this.rows[sl * ROWS + HID] >= 0; }
  locked(sl: number): boolean { return this.rows[sl * ROWS + LCK] >= 0; }
  row(sl: number, which: number): number { return this.rows[sl * ROWS + which]; }
  /** 这一格的部件 GUID。 */
  guidOf(sl: number): string { return this.blocks[this.block[sl]].ent.guid(this.ent[sl]); }
  /** 这一格写的层的 GUID（照写的，不管那边是不是一层）；没写 = null。 */
  layerGuid(sl: number): string | null {
    const lr = this.rows[sl * ROWS + LAY];
    if (lr < 0) return null;
    const pb = this.blocks[this.block[sl]];
    return pb.ent.guid(pb.inLayer!.col("layer")[lr]);
  }

  /** 一张摆放的表整栏扫：每个部件取行号最小的那一行，把那一样写进格里。 */
  private _scan(pb: PoolBlock, which: number, t: Table | null): void {
    if (!t) return;
    const e = t.col("entity"), slots = pb.entSlot, n = slots.length;
    for (let row = 0; row < t.end; row++) {
      if (!t.alive(row)) continue;
      const x = e[row];
      if (x < 0 || x >= n) continue;
      const sl = slots[x];
      if (sl < 0 || this.rows[sl * ROWS + which] >= 0) continue;
      this.rows[sl * ROWS + which] = row;
      this.read(sl, which);
    }
  }

  /** 把算数的那一行（which）的值读进格里（没写 = 回到没写的样子）。旋转在这里算成 3×3，式子和 expand.ts 一字不差。 */
  read(sl: number, which: number): void {
    const pb = this.blocks[this.block[sl]], row = this.rows[sl * ROWS + which];
    if (which === POS) {
      const o = sl * 3;
      if (row < 0) { this.t[o] = 0; this.t[o + 1] = 0; this.t[o + 2] = 0; return; }
      const v = pb.position!.col("xyz"), step = pb.step;
      this.t[o] = v[3 * row] * step; this.t[o + 1] = v[3 * row + 1] * step; this.t[o + 2] = v[3 * row + 2] * step;
    } else if (which === SCL) {
      const o = sl * 3;
      if (row < 0) { this.s[o] = 1; this.s[o + 1] = 1; this.s[o + 2] = 1; return; }
      const v = pb.scale!.col("xyz");
      this.s[o] = v[3 * row]; this.s[o + 1] = v[3 * row + 1]; this.s[o + 2] = v[3 * row + 2];
    } else if (which === ROT) {
      const o = sl * 9, m = this.r;
      if (row < 0) { m.fill(0, o, o + 9); m[o] = 1; m[o + 4] = 1; m[o + 8] = 1; return; }
      const R = pb.rotation!, ax = R.col("axis");
      const a0 = ax[3 * row], a1 = ax[3 * row + 1], a2 = ax[3 * row + 2], n = Math.hypot(a0, a1, a2);
      const u0 = a0 / n, u1 = a1 / n, u2 = a2 / n;
      const th = (R.col("angle")[row] * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), q = 1 - c;
      m[o] = c + u0 * u0 * q; m[o + 1] = u0 * u1 * q - u2 * s; m[o + 2] = u0 * u2 * q + u1 * s;
      m[o + 3] = u1 * u0 * q + u2 * s; m[o + 4] = c + u1 * u1 * q; m[o + 5] = u1 * u2 * q - u0 * s;
      m[o + 6] = u2 * u0 * q - u1 * s; m[o + 7] = u2 * u1 * q + u0 * s; m[o + 8] = c + u2 * u2 * q;
    }
    // 层、藏、锁只记行（读的时候现问）
  }

  private _alloc(): number {
    let sl = this._free;
    if (sl >= 0) this._free = this.next[sl];
    else { if (this._hi === this._cap) this._grow(); sl = this._hi++; }
    this.live++;
    this.rows.fill(-1, sl * ROWS, sl * ROWS + ROWS);
    this.t.fill(0, sl * 3, sl * 3 + 3); this.s.fill(1, sl * 3, sl * 3 + 3);
    this.r.fill(0, sl * 9, sl * 9 + 9); this.r[sl * 9] = 1; this.r[sl * 9 + 4] = 1; this.r[sl * 9 + 8] = 1;
    return sl;
  }
  /** 挂进主人的格链（放在最前；先后没有意思）。 */
  private _link(sl: number): void {
    const d = this.owner[sl], D = this._defs, h = D.slotHead[d];
    this.prev[sl] = -1; this.next[sl] = h;
    if (h >= 0) this.prev[h] = sl;
    D.slotHead[d] = sl; D.slotCount[d]++;
  }
  private _grow(): void {
    const cap = Math.max(64, this._cap * 2);
    const g32 = (a: Int32Array, w = 1): Int32Array => { const b = new Int32Array(cap * w); b.set(a); return b; };
    const g64 = (a: Float64Array, w: number): Float64Array => { const b = new Float64Array(cap * w); b.set(a); return b; };
    this.ent = g32(this.ent); this.block = g32(this.block); this.partRow = g32(this.partRow); this.owner = g32(this.owner); this.of = g32(this.of);
    this.prev = g32(this.prev); this.next = g32(this.next); this.rows = g32(this.rows, ROWS);
    this.t = g64(this.t, 3); this.r = g64(this.r, 9); this.s = g64(this.s, 3);
    this._cap = cap;
  }
  /** 层池占的字节（数组的容量加起来；反查、缓存按块算）。 */
  bytes(): number {
    let n = this.ent.byteLength + this.block.byteLength + this.partRow.byteLength + this.owner.byteLength + this.of.byteLength + this.prev.byteLength + this.next.byteLength
      + this.rows.byteLength + this.t.byteLength + this.r.byteLength + this.s.byteLength;
    for (const b of this.blocks) n += b.entSlot.byteLength + b.partSlot.byteLength + b.entDef.byteLength + b.entCommon.byteLength;
    return n;
  }
}
