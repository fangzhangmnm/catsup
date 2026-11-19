// lib/definition-graph/pool.ts —— 层池：一个部件一格，格在部件活着的时候不挪（提案 9.2；第三十二节第 1、6 条）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// · 格里存部件自己写的：平移（格点 × 格距，米）、旋转（照 tools/convert-legacy/expand.ts 同一个式子算成 3×3）、缩放三样分开存；
//   本地矩阵不存，摆物体时现拼（和 expand.ts 逐位一样）。层、藏、锁存「哪一行」：同一个部件在同一张表里两行 = 行号小的那一行算数（第三十三节补 1），
//   以后按变动清单改时，只有算数的那一行没了才要重新找（9.4「收单子」第 3 遍）。
// · 一个定义的格用双向链连着（头在定义表里），先后没有意思（QE-3）。空格用 next 那一栏串成空格链。
// · 每块两张反查：part 的行 → 格、entity 的行 → 格（部件的身份行）。占位行 → 定义号、→ common 的行（层）是两张按需填的缓存。
// · 只读表，不读几何的字节。
// 9.12 第 3 段（edited by Claude Opus 5.5 2026-11-18）：收单子（absorbBlock）、整块进出（addBlock 带块号 / releaseBlock）、common 的身份变了之后复查层的缓存。
// · 收的时候把格里的数改好（读现在的值），给挂着的展开做标记：GONE 格没了 / NEW 新格 / OF 换了摆的定义 / LOCAL 位置旋转缩放变了 / FLAGS 层藏锁变了；
//   换主人 = GONE | NEW。
// · 收法是「对一遍现在的样子」：清单里提到的行（加的、改的、删的）和指着谁换了的（referrers），逐个对着表现在的样子改格；
//   所以几份清单一份一份收、或者一步开着时拉了几次，结果都一样。部件在不在、主人、摆的定义按部件的 entity 行对（问一次 referrerIn 拿行号最小的 part 行）；
//   位置这些按 9.4 的三遍：referrers 里这张表 entity 栏的 → 要重新找；加的、改的 → 读、比算数的那一行；要重新找又没找到的 → 问一次 referrerIn。
// · 一步开着时拉的清单（Doc.openChanges）只是「这一段到现在」的样子：中间写过又写回的行下一次拉的单子里没有。所以拉过的行记下来（open），
//   下一次收（拉也好、发布也好）连它们一起再对一遍；这一段结束（落定、取消、退回）收完就清。
import type { Block, Changes, ReferrerChanges, Table, TableChanges } from "../undo-tables/index.ts";
import { DefTable } from "./defs.ts";

/** 一块存部件的块在层池里的样子。 */
export interface PoolBlock {
  readonly id: string;
  readonly block: Block;
  /** 还在层池里（块出去了 = false；块号留着，同一个身份的块回来时再用）。 */
  live: boolean;
  readonly ent: Table;
  readonly part: Table | null;
  /** 六张摆放的表，按 POS…LCK 的次序；没有 = null。 */
  readonly props: readonly (Table | null)[];
  readonly inLayer: Table | null;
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
  /** 问过 common 的行（entCommon 填过）的 entity 行：common 的身份变了时只复查这几个（层不多）。 */
  layerRefs: number[];
  inRefs: Uint8Array;
  /** 一步开着时拉过的行（按表：POS…LCK、ENT、PART），下一次收时再对一遍。 */
  readonly open: RowSet[];
}

/** 六张摆放的表在格里记行的那一栏的次序。 */
export const POS = 0, ROT = 1, SCL = 2, LAY = 3, HID = 4, LCK = 5;
const ROWS = 6, ENT = 6, PART = 7;
const PROP_NAMES = ["position", "rotation", "scale", "in_layer", "hidden", "locked"] as const;
/** 收单子时给展开做的标记（按位）。 */
export const GONE = 1, NEW = 2, OF = 4, LOCAL = 8, FLAGS = 16;
/** 存部件的块里展开要看的表。 */
export const PART_TABLES: ReadonlySet<string> = new Set(["entity", "part", ...PROP_NAMES]);

/** 去重的一串行号（标记数组跟着行号长）。 */
export class RowSet {
  rows = new Int32Array(16);
  n = 0;
  private _in = new Uint8Array(16);
  add(r: number): void {
    if (r < 0) return;
    if (r >= this._in.length) { let c = this._in.length * 2; while (c <= r) c *= 2; const b = new Uint8Array(c); b.set(this._in); this._in = b; }
    if (this._in[r]) return;
    this._in[r] = 1;
    if (this.n === this.rows.length) { const b = new Int32Array(this.n * 2); b.set(this.rows); this.rows = b; }
    this.rows[this.n++] = r;
  }
  clear(): void { for (let i = 0; i < this.n; i++) this._in[this.rows[i]] = 0; this.n = 0; }
}

export type Mark = (slot: number, bits: number) => void;

export class LayerPool {
  readonly blocks: PoolBlock[] = [];
  /** 活着的格有几个。 */
  live = 0;
  /** 问了几次索引（referrerIn、referrersIn、rowOf；只增）：SyncStats.lookups 拿它的差。 */
  lookups = 0;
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
  /** 数组按倍数长了几次（只增；SyncStats.grown 拿它的差）。 */
  grown = 0;
  private _defs: DefTable;
  private _common: Table;
  // 收单子用的（复用）
  private _aff = new RowSet();
  private _refind = new RowSet();
  private _found = new Int32Array(0);
  private _stamp = 0;

  /** 一个定义的最后一格没了（slotCount 到 0）时叫：展开里标着 OVER_BUDGET 的它的实例不再缺孩子（9.12 第 3 段随机测试抓到；edited by Claude Opus 5.5 2026-11-18）。 */
  private _emptied: (def: number) => void;
  constructor(defs: DefTable, commonEntity: Table, emptied: (def: number) => void = () => {}) { this._defs = defs; this._common = commonEntity; this._emptied = emptied; }

  /** 格号的上界（含空格）：按格开的数组（展开里格的物体链头）照它长。 */
  get slotEnd(): number { return this._hi; }

  /**
   * 一块存部件的块进层池：整栏扫，建格、挂链、写反查。交回块号。at = 这个身份的块以前用过的块号（块回来了；那一号要先 releaseBlock）。
   * mark 给了 = 每个新格标 NEW。
   */
  addBlock(id: string, b: Block, at?: number, mark?: Mark): number {
    const T = (n: string): Table | null => b.tables.get(n) ?? null;
    const ent = T("entity");
    if (!ent) throw new Error(`block ${id} has no entity table`);
    const n = ent.end;
    const props = PROP_NAMES.map(T);
    const P = T("part");
    const pb: PoolBlock = {
      id, block: b, live: true, ent, part: P, props, inLayer: props[LAY],
      step: props[POS]?.grid("xyz")?.step ?? NaN,
      entSlot: new Int32Array(n).fill(-1), partSlot: new Int32Array(P?.end ?? 0).fill(-1),
      entDef: new Int32Array(n).fill(-2), entCommon: new Int32Array(n).fill(-2), layerRefs: [], inRefs: new Uint8Array(n),
      open: Array.from({ length: 8 }, () => new RowSet()),
    };
    let bi: number;
    if (at === undefined) { bi = this.blocks.length; this.blocks.push(pb); }
    else {
      if (this.blocks[at]?.live) throw new Error(`pool block ${at} is still in use`);
      bi = at; this.blocks[at] = pb;
    }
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
        if (mark) mark(sl, NEW);
      }
    }
    for (let w = 0; w < ROWS; w++) this._scan(pb, w);
    return bi;
  }

  /** 一块出去了（或要整块重扫）：它的格全还掉，每格标 GONE。 */
  releaseBlock(bi: number, mark: Mark): void {
    const pb = this.blocks[bi];
    if (!pb.live) return;
    const es = pb.entSlot;
    for (let x = 0; x < es.length; x++) { const sl = es[x]; if (sl >= 0) { this._freeSlot(sl); mark(sl, GONE); } }
    pb.live = false;
    for (const o of pb.open) o.clear();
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
      c = this._commonRow(pb, x);
      pb.entCommon[x] = c;
      if (!pb.inRefs[x]) { pb.inRefs[x] = 1; pb.layerRefs.push(x); }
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

  // ───────────── 收单子（9.4）─────────────

  /**
   * 一份清单里属于这一块的那几张表收进格里（块进出、列换了的整块重扫由调的人先做）。open = 这份是一步开着时拉的（见文件头）：
   * 拉过的行记下来；不是 = 连记下来的一起对一遍，然后清掉（这一段结束了）。
   */
  absorbBlock(bi: number, ch: Changes, open: boolean, mark: Mark): void {
    const pb = this.blocks[bi], E = pb.ent, P = pb.part, aff = this._aff;
    this._fit(pb);
    const tcOf = (t: Table | null): TableChanges | undefined => (t ? ch.tables.get(t) : undefined);
    const refs = ch.referrers.get(E);
    // entity：部件在不在（absent）、身份换了 → 定义号、层的缓存作废
    const onEnt = (x: number): void => {
      if (x < 0 || x >= pb.entDef.length) return;
      aff.add(x);
      if (pb.entDef[x] !== -2) {
        pb.entDef[x] = -2;
        if (P) {
          this.lookups += 2;
          const pe = P.col("entity");
          for (const r of E.referrersIn(x, "part", "in")) aff.add(pe[r]);
          for (const r of E.referrersIn(x, "part", "of")) aff.add(pe[r]);
        }
      }
      if (pb.entCommon[x] !== -2) { pb.entCommon[x] = -2; this._markLayerRefs(pb, x, mark); }
    };
    this._each(tcOf(E), pb.open[ENT], open, true, onEnt);
    // part：按部件的 entity 行对
    if (P) {
      const pe = P.col("entity");
      const onPart = (r: number): void => {
        const sl = r < pb.partSlot.length ? pb.partSlot[r] : -1;
        if (sl >= 0) aff.add(this.ent[sl]);
        if (P.alive(r)) aff.add(pe[r]);
      };
      this._each(tcOf(P), pb.open[PART], open, true, onPart);
      if (refs) eachRef(refs, "part", "entity", (x) => aff.add(x));
      for (let i = 0; i < aff.n; i++) this._reconcile(bi, aff.rows[i], mark);
    }
    aff.clear();
    // 六张摆放的表：三遍（上面可能新开了格，戳数组跟着格数长）
    if (this._found.length < this._cap) { const b = new Int32Array(this._cap); b.set(this._found); this._found = b; }
    for (let w = 0; w < ROWS; w++) {
      const T = pb.props[w];
      if (!T) continue;
      const tc = tcOf(T), rem = pb.open[w];
      if (!tc && rem.n === 0 && !refs) continue;
      const bit = w <= SCL ? LOCAL : FLAGS, st = ++this._stamp, found = this._found, refind = this._refind;
      // 1. 指着谁换了的 → 要重新找
      if (refs) eachRef(refs, T.name, "entity", (x) => { if (x >= 0 && x < pb.entSlot.length) { const sl = pb.entSlot[x]; if (sl >= 0) refind.add(sl); } });
      // 2. 加的、改的：读现在的 entity → 格；行号不比算数的那一行大 = 它算数
      const e = T.col("entity");
      this._each(tc, rem, open, false, (r) => {
        if (!T.alive(r)) return;
        const x = e[r];
        if (x < 0 || x >= pb.entSlot.length) return;
        const sl = pb.entSlot[x];
        if (sl < 0) return;
        const k = sl * ROWS + w, cur = this.rows[k];
        if (cur >= 0 && r > cur) return;
        this.rows[k] = r;
        this.read(sl, w);
        found[sl] = st;
        mark(sl, bit);
      });
      // 3. 要重新找、上一遍没找到的：问一次
      for (let i = 0; i < refind.n; i++) {
        const sl = refind.rows[i];
        if (found[sl] === st || this.ent[sl] < 0) continue;
        this.lookups++;
        this.rows[sl * ROWS + w] = E.referrerIn(this.ent[sl], T.name, "entity");
        this.read(sl, w);
        mark(sl, bit);
      }
      refind.clear();
    }
  }

  /** common 的身份变了：问过 common 的那几个 entity 行重新问；变了的，写了它当层的格标 FLAGS。 */
  recheckLayers(mark: Mark): void {
    for (const pb of this.blocks) {
      if (!pb.live) continue;
      for (const x of pb.layerRefs) {
        const old = pb.entCommon[x];
        if (old === -2) continue;
        const c = this._commonRow(pb, x);
        if (c !== old) { pb.entCommon[x] = c; this._markLayerRefs(pb, x, mark); }
      }
    }
  }

  /** 一层（common 的 entity 行 L，GUID g）开关了：写了它当层的格标 FLAGS。 */
  layerToggled(g: string, mark: Mark): void {
    for (const pb of this.blocks) {
      if (!pb.live || !pb.inLayer) continue;
      let x: number;
      this.lookups++;
      try { x = pb.ent.rowOf(g); } catch { x = -2; }
      if (x === -1) continue;
      if (x >= 0) { this._markLayerRefs(pb, x, mark); continue; }
      // 这一块里两行写着同一个 GUID（一步当中暂时的）：照 in_layer 整栏找
      const L = pb.inLayer, lc = L.col("layer");
      for (let r = 0; r < L.end; r++) if (L.alive(r) && lc[r] >= 0 && lc[r] < pb.ent.end && pb.ent.guid(lc[r]) === g) this._markLayerRow(pb, r, mark);
    }
  }

  /** 这一块里 in_layer 指着 entity 第 x 行的行：它算数的那一格标 FLAGS。 */
  private _markLayerRefs(pb: PoolBlock, x: number, mark: Mark): void {
    if (!pb.inLayer) return;
    this.lookups++;
    for (const r of pb.ent.referrersIn(x, "in_layer", "layer")) this._markLayerRow(pb, r, mark);
  }
  private _markLayerRow(pb: PoolBlock, r: number, mark: Mark): void {
    const x = pb.inLayer!.col("entity")[r];
    if (x < 0 || x >= pb.entSlot.length) return;
    const sl = pb.entSlot[x];
    if (sl >= 0 && this.rows[sl * ROWS + LAY] === r) mark(sl, FLAGS);
  }
  private _commonRow(pb: PoolBlock, x: number): number {
    this.lookups++;
    try { return this._common.rowOf(pb.ent.guid(x)); } catch { return -1; }
  }

  /** 部件的 entity 行 x 对一遍：在不在、算数的 part 行、主人、摆的定义。 */
  private _reconcile(bi: number, x: number, mark: Mark): void {
    const pb = this.blocks[bi], E = pb.ent, P = pb.part!;
    if (x < 0 || x >= pb.entSlot.length) return;
    let sl = pb.entSlot[x];
    let cr = -1;
    if (E.alive(x) && E.col("absent")[x] === 0) { this.lookups++; cr = E.referrerIn(x, "part", "entity"); }
    if (cr < 0) { if (sl >= 0) { this._freeSlot(sl); mark(sl, GONE); } return; }
    const owner = this.defOf(bi, P.col("in")[cr]), of = this.defOf(bi, P.col("of")[cr]);
    if (sl < 0) {
      sl = this._alloc();
      this.ent[sl] = x; this.block[sl] = bi; this.partRow[sl] = cr; this.owner[sl] = owner; this.of[sl] = of;
      pb.entSlot[x] = sl; pb.partSlot[cr] = sl;
      this._link(sl);
      for (let w = 0; w < ROWS; w++) {
        const T = pb.props[w];
        if (!T) continue;
        this.lookups++;
        this.rows[sl * ROWS + w] = E.referrerIn(x, T.name, "entity");
        this.read(sl, w);
      }
      mark(sl, NEW);
      return;
    }
    const pr = this.partRow[sl];
    if (pr !== cr) {
      if (pr < pb.partSlot.length && pb.partSlot[pr] === sl) pb.partSlot[pr] = -1;
      pb.partSlot[cr] = sl; this.partRow[sl] = cr;
    }
    if (owner !== this.owner[sl]) {
      this._unlink(sl);
      this.owner[sl] = owner; this.of[sl] = of;
      this._link(sl);
      mark(sl, GONE | NEW);
    } else if (of !== this.of[sl]) { this.of[sl] = of; mark(sl, OF); }
  }

  /** 清单里一张表的加的、改的（withRemoved：连删的）、上一次拉过的，逐行交给 f；open = 记下来，不是 = 记下来的用完清掉。 */
  private _each(tc: TableChanges | undefined, rem: RowSet, open: boolean, withRemoved: boolean, f: (r: number) => void): void {
    if (rem.n) for (let i = 0; i < rem.n; i++) f(rem.rows[i]);
    if (tc) {
      for (const r of tc.added) f(r);
      for (const r of tc.rows) f(r);
      if (withRemoved) for (const r of tc.removed) f(r);
      if (open) { for (const r of tc.added) rem.add(r); for (const r of tc.rows) rem.add(r); if (withRemoved) for (const r of tc.removed) rem.add(r); }
    }
    if (!open) rem.clear();
  }

  /** 每块的反查跟着表长（加了行之后）。 */
  private _fit(pb: PoolBlock): void {
    const n = pb.ent.end;
    if (n > pb.entSlot.length) {
      const c = Math.max(n, pb.entSlot.length * 2);
      const g = (a: Int32Array, fill: number): Int32Array => { const b = new Int32Array(c).fill(fill); b.set(a); return b; };
      pb.entSlot = g(pb.entSlot, -1); pb.entDef = g(pb.entDef, -2); pb.entCommon = g(pb.entCommon, -2);
      const u = new Uint8Array(c); u.set(pb.inRefs); pb.inRefs = u;
      this.grown++;
    }
    const m = pb.part ? pb.part.end : 0;
    if (m > pb.partSlot.length) { const b = new Int32Array(Math.max(m, pb.partSlot.length * 2)).fill(-1); b.set(pb.partSlot); pb.partSlot = b; this.grown++; }
  }

  /** 一张摆放的表整栏扫：每个部件取行号最小的那一行，把那一样写进格里。 */
  private _scan(pb: PoolBlock, which: number): void {
    const t = pb.props[which];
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
      const v = pb.props[POS]!.col("xyz"), step = pb.step;
      this.t[o] = v[3 * row] * step; this.t[o + 1] = v[3 * row + 1] * step; this.t[o + 2] = v[3 * row + 2] * step;
    } else if (which === SCL) {
      const o = sl * 3;
      if (row < 0) { this.s[o] = 1; this.s[o + 1] = 1; this.s[o + 2] = 1; return; }
      const v = pb.props[SCL]!.col("xyz");
      this.s[o] = v[3 * row]; this.s[o + 1] = v[3 * row + 1]; this.s[o + 2] = v[3 * row + 2];
    } else if (which === ROT) {
      const o = sl * 9, m = this.r;
      if (row < 0) { m.fill(0, o, o + 9); m[o] = 1; m[o + 4] = 1; m[o + 8] = 1; return; }
      const R = pb.props[ROT]!, ax = R.col("axis");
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
  /** 还一格：摘出主人的格链、清反查、进空格链。 */
  private _freeSlot(sl: number): void {
    const pb = this.blocks[this.block[sl]], x = this.ent[sl], pr = this.partRow[sl];
    if (x < pb.entSlot.length && pb.entSlot[x] === sl) pb.entSlot[x] = -1;
    if (pr < pb.partSlot.length && pb.partSlot[pr] === sl) pb.partSlot[pr] = -1;
    this._unlink(sl);
    this.ent[sl] = -1;
    this.next[sl] = this._free; this._free = sl;
    this.live--;
  }
  /** 挂进主人的格链（放在最前；先后没有意思）。 */
  private _link(sl: number): void {
    const d = this.owner[sl], D = this._defs, h = D.slotHead[d];
    this.prev[sl] = -1; this.next[sl] = h;
    if (h >= 0) this.prev[h] = sl;
    D.slotHead[d] = sl; D.slotCount[d]++;
  }
  private _unlink(sl: number): void {
    const d = this.owner[sl], D = this._defs, p = this.prev[sl], n = this.next[sl];
    if (p >= 0) this.next[p] = n; else D.slotHead[d] = n;
    if (n >= 0) this.prev[n] = p;
    if (--D.slotCount[d] === 0) this._emptied(d);
  }
  private _grow(): void {
    const cap = Math.max(64, this._cap * 2);
    const g32 = (a: Int32Array, w = 1): Int32Array => { const b = new Int32Array(cap * w); b.set(a); return b; };
    const g64 = (a: Float64Array, w: number): Float64Array => { const b = new Float64Array(cap * w); b.set(a); return b; };
    this.ent = g32(this.ent); this.block = g32(this.block); this.partRow = g32(this.partRow); this.owner = g32(this.owner); this.of = g32(this.of);
    this.prev = g32(this.prev); this.next = g32(this.next); this.rows = g32(this.rows, ROWS);
    this.t = g64(this.t, 3); this.r = g64(this.r, 9); this.s = g64(this.s, 3);
    this._cap = cap;
    this.grown++;
  }
  /** 层池占的字节（数组的容量加起来；反查、缓存按块算）。 */
  bytes(): number {
    let n = this.ent.byteLength + this.block.byteLength + this.partRow.byteLength + this.owner.byteLength + this.of.byteLength + this.prev.byteLength + this.next.byteLength
      + this.rows.byteLength + this.t.byteLength + this.r.byteLength + this.s.byteLength + this._found.byteLength;
    for (const b of this.blocks) n += b.entSlot.byteLength + b.partSlot.byteLength + b.entDef.byteLength + b.entCommon.byteLength + b.inRefs.byteLength;
    return n;
  }
}

/** referrers 里来源是 table.column 的那几条，交出被指着的行。 */
function eachRef(rc: ReferrerChanges, table: string, column: string, f: (row: number) => void): void {
  let id = -1;
  for (let i = 0; i < rc.sources.length; i++) if (rc.sources[i].table === table && rc.sources[i].column === column) { id = i; break; }
  if (id < 0) return;
  for (let i = 0; i < rc.rows.length; i++) if (rc.source[i] === id) f(rc.rows[i]);
}
