// lib/definition-graph/graph.ts —— 一份文件的定义图：定义表 + 层池 + 层的开关，几个场景的展开共用（提案 9.2；QE-1）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// 这一刀只有一份文件（刀 4 起换成 World：几份文件、AlienState、HomePath 的造法）。读表、不读几何的字节；装进来的块看 doc 里有哪些。
// 9.12 第 3 段（edited by Claude Opus 5.5 2026-11-18）：跟着改。
// · 订阅 doc 的变动清单，发布一份收一份（9.4「收单子」）：层池、定义表、层的开关当场改好，给开着的每个展开做标记（按格、按定义去重，攒的有上限）；
//   展开到 sync() 时才动自己的单子。
// · 不发布的两样在每个展开 sync()（以及 expandChildren / collapse / compact / 新开一个展开）之前补：装载了新的块（doc.loadCount 变了 = 去 blocks 里找）；
//   一步开着、写了没发布（doc.writeCount 变了 = 拉一份 openChanges，只拉展开要看的那几张表；雕几何这种只写别的块的步，拉出来是空的）。
// · 整块进出：存部件的块进来 = 整块扫进层池（同一个身份用回原来的块号），出去 = 它的格全还掉；common 换了一块 = 抛（这份图要重开）。
// · 收单子的规矩见 pool.ts 文件头；common 的那几张表变了 = 定义表整栏重扫一遍（少见）。
// · 收单子不随块数平方涨（施工单第三十八节第 2 件，edited by Claude Opus 5.5 2026-11-18）：「这一份碰过这一块没有」= 每块一个戳（这一次收的代号）、
//   「一步开着时拉过的块」两样 = 每块一格旗子；以前是在数组里 includes 找。
import type { Block, Changes, Doc, Table } from "../undo-tables/index.ts";
import { COMMON_BLOCK } from "../file-format/index.ts";
import { DefTable } from "./defs.ts";
import { LayerPool, PART_TABLES, type Mark } from "./pool.ts";
import { FileLayers, type LayerSwitch } from "./layer-switch.ts";
import { Expansion, MAX_USES, ROW_SPAN, type ExpansionHost } from "./expansion.ts";
import type { ExpandOptions, HomePath } from "./types.ts";

export interface FileGraphOptions {
  /** 层开没开从哪问；不给 = 读这份文件 common 里 layer 表的那一栏。 */
  readonly layers?: LayerSwitch;
  /** 测试用：一行用几次退休（正常 = 2^25）。 */
  readonly maxUses?: number;
}

/** common 里定义表要看的表（rules.ts homeAt 那几张 + 来历）。 */
const DEF_TABLES: ReadonlySet<string> = new Set(["definition", "part_block", "lives_in", "imports"]);

/** 这张表在变动清单里加过列、删过列（= 这一块要整块重扫）。 */
function colsChanged(ch: Changes, t: Table | null): boolean {
  const tc = t ? ch.tables.get(t) : undefined;
  return !!tc && (tc.columnsAdded.length > 0 || tc.columnsRemoved.length > 0);
}

export class FileGraph implements ExpansionHost {
  readonly doc: Doc;
  readonly path: HomePath;
  readonly defs: DefTable;
  readonly pool: LayerPool;
  readonly layers: LayerSwitch;
  readonly maxUses: number;
  private _open: Expansion[] = [];
  private _common: Block;
  /** 存部件的块的身份 → 层池的块号（块出去了也留着，回来用回同一号）。 */
  private _index = new Map<string, number>();
  private _writes: number;
  private _loads: number;
  /** 这一段里一步开着时拉进来的块（按块号；下一次收时看还在不在）、拉的时候 common 动过。 */
  private _openBlocks: number[] = [];
  private _openCommon = false;
  private _touched: number[] = [];
  /** 一步开着时拉过行的块（下一次收时连它们记下的行一起对）。 */
  private _openTouched: number[] = [];
  /** 每块：这一次收碰过没有（= _gen）。 */
  private _stamp = new Int32Array(0);
  private _gen = 0;
  /** 每块：在 _openBlocks 里（1）、在 _openTouched 里（2）。 */
  private _inOpen = new Uint8Array(0);
  private _grown = 0;
  private _pulledTables = 0;
  private _unsub: () => void;
  private _unwatch: () => void;
  private _disposed = false;
  private readonly _mark: Mark = (sl, bits) => { for (const x of this._open) x._markSlot(sl, bits); };
  private readonly _only = (t: Table): boolean => {
    const b = t.block;
    if (b === this._common) return DEF_TABLES.has(t.name) || t.name === "entity" || t.name === "layer";
    return b.kind === "parts" && PART_TABLES.has(t.name);
  };

  constructor(doc: Doc, path: HomePath, opts: FileGraphOptions = {}) {
    const common = doc.block(COMMON_BLOCK);
    if (!common) throw new Error("the common block is not loaded");
    const ent = common.tables.get("entity");
    if (!ent) throw new Error("common has no entity table");
    this.doc = doc;
    this._common = common;
    this.path = path;
    this.maxUses = opts.maxUses ?? MAX_USES;
    if (!(Number.isInteger(this.maxUses) && this.maxUses >= 1 && this.maxUses <= MAX_USES)) throw new RangeError(`maxUses must be an integer in [1, ${MAX_USES}]`);
    this.layers = opts.layers ?? new FileLayers(common);
    this.defs = new DefTable(common);
    this.pool = new LayerPool(this.defs, ent, (d) => { for (const x of this._open) x._markDef(d); });
    // 装着的存部件的块：先定好块号，定义表按它答「住的那一块装没装」，再按同一个先后建格
    const parts: [string, Block][] = [];
    for (const [id, b] of doc.blocks) if (b.kind === "parts") parts.push([id, b]);
    parts.forEach(([id], i) => this._index.set(id, i));
    this.defs.build((id) => this._blockIndex(id));
    for (const [id, b] of parts) this.pool.addBlock(id, b);
    this._stamp = new Int32Array(Math.max(8, parts.length)); this._inOpen = new Uint8Array(this._stamp.length);
    this._writes = doc.writeCount;
    this._loads = doc.loadCount;
    this._unsub = doc.onChanges((c) => this._absorb(c, false));
    this._unwatch = this.layers.watch((L) => this._layerChanged(L));
  }

  /** 从一个定义（通常是场景）往下展开。GUID 不是这份文件的定义 = 根是一个占位的物体（complete = false）。 */
  expand(root: string, opts: ExpandOptions): Expansion {
    this._live();
    const m = opts.maxObjects;
    if (!(Number.isInteger(m) && m >= 1 && m <= ROW_SPAN)) throw new RangeError(`maxObjects must be an integer in [1, ${ROW_SPAN}]`);
    this._catchUp();
    const x = new Expansion(this, this.defs.ensure(root), m);
    this._open.push(x);
    return x;
  }

  /** 开着的展开有几个（dispose 掉的不算）。 */
  get openExpansions(): number { return this._open.length; }
  get lookups(): number { return this.pool.lookups; }
  /** 一步开着时拉的变动清单里一共有过几张表（含指着别人的那一份；第三十八节第 3 件）：雕几何这种只写别的块的步 = 0。只增不减，展开按差算。 */
  get pulledTables(): number { return this._pulledTables; }
  get grown(): number { return this.pool.grown + this.defs.grown + this._grown; }
  get disposed(): boolean { return this._disposed; }
  /** 关掉整张图：开着的展开一起关，不再收变动清单。 */
  dispose(): void {
    if (this._disposed) return;
    for (const x of this._open.slice()) x.dispose();
    this._unsub(); this._unwatch();
    this._disposed = true;
  }
  /** @internal Expansion.dispose 调。 */
  release(x: Expansion): void { const i = this._open.indexOf(x); if (i >= 0) this._open.splice(i, 1); }

  /**
   * @internal 展开读单子之前：补上不发布的两样（新装进来的块；一步开着时写了没发布的）。交回这一次拉了没有。
   */
  _catchUp(): boolean {
    this._live();
    const d = this.doc;
    if (d.loadCount !== this._loads) { this._loads = d.loadCount; this._scanLoads(); }
    if (!d.openStep) return false;
    const w = d.writeCount;
    if (w === this._writes) return false;
    const ch = d.openChanges(this._only)!;
    this._pulledTables += ch.tables.size + ch.referrers.size;
    this._absorb(ch, true);
    this._writes = w;
    return true;
  }

  // ───────────── 收单子 ─────────────

  private _absorb(ch: Changes, open: boolean): void {
    const P = this.pool;
    let defs = false, ents = false, lays = false;
    // 整块进出
    for (const b of ch.blocksRemoved) {
      if (b.id === COMMON_BLOCK) throw new Error("the common block was replaced; this graph cannot follow it, open a new one");
      if (b.kind !== "parts") continue;
      const bi = this._index.get(b.id);
      if (bi !== undefined && P.blocks[bi].live && P.blocks[bi].block === b) { P.releaseBlock(bi, this._mark); defs = true; }
    }
    for (const b of ch.blocksAdded) {
      if (b.id === COMMON_BLOCK) throw new Error("the common block was replaced; this graph cannot follow it, open a new one");
      if (b.kind !== "parts") continue;
      this._place(b);
      defs = true;
      if (open) {
        const bi = this._index.get(b.id)!;
        this._sized();
        if (!(this._inOpen[bi] & 1)) { this._inOpen[bi] |= 1; this._openBlocks.push(bi); }
      }
    }
    // 一步开着时拉进来过、现在不在了的块
    if (this._openBlocks.length) {
      for (const bi of this._openBlocks) {
        const pb = P.blocks[bi];
        if (pb.live && this.doc.block(pb.id) !== pb.block) { P.releaseBlock(bi, this._mark); defs = true; }
      }
      if (!open) { for (const bi of this._openBlocks) this._inOpen[bi] &= ~1; this._openBlocks.length = 0; }
    }
    // common（一步开着时拉的时候动过 = 之后每次收都整个重来一遍，直到这一段结束）
    let commonTouched = false;
    for (const t of ch.tables.keys()) {
      if (t.block !== this._common) continue;
      if (DEF_TABLES.has(t.name)) { defs = true; commonTouched = true; }
      else if (t.name === "entity") { ents = true; commonTouched = true; }
      else if (t.name === "layer") { lays = true; commonTouched = true; }
    }
    if (this._openCommon) defs = ents = lays = true;
    this._openCommon = open && (this._openCommon || commonTouched);
    if (defs || ents) for (const d of this.defs.refresh()) for (const x of this._open) x._markDef(d);
    if (ents) P.recheckLayers(this._mark);
    if ((lays || ents) && this.layers instanceof FileLayers) this.layers.apply();
    // 存部件的块：这一份里有它的表的，和一步开着时拉过行的（这一次收 = 一个新戳；戳是这一次的 = 已经记下了）
    this._sized();
    const touched = this._touched, stamp = this._stamp, inOpen = this._inOpen, g = ++this._gen;
    for (const t of ch.tables.keys()) {
      const b = t.block;
      if (b === this._common || b.kind !== "parts" || !PART_TABLES.has(t.name)) continue;
      const bi = this._index.get(b.id);
      if (bi === undefined || !P.blocks[bi].live || P.blocks[bi].block !== b || stamp[bi] === g) continue;
      stamp[bi] = g; touched.push(bi);
    }
    for (const bi of this._openTouched) if (P.blocks[bi].live && stamp[bi] !== g) { stamp[bi] = g; touched.push(bi); }
    if (open) { for (const bi of touched) if (!(inOpen[bi] & 2)) { inOpen[bi] |= 2; this._openTouched.push(bi); } }
    else { for (const bi of this._openTouched) inOpen[bi] &= ~2; this._openTouched.length = 0; }
    for (const bi of touched) {
      const pb = P.blocks[bi];
      // 列换了（格子、加列删列）= 整块重扫
      let cols = colsChanged(ch, pb.ent) || colsChanged(ch, pb.part);
      for (let i = 0; !cols && i < pb.props.length; i++) cols = colsChanged(ch, pb.props[i]);
      if (cols) { P.releaseBlock(bi, this._mark); P.addBlock(pb.id, pb.block, bi, this._mark); }
      else P.absorbBlock(bi, ch, open, this._mark);
    }
    touched.length = 0;
    if (!open) this._writes = this.doc.writeCount;
  }
  /** 每块的戳和旗子跟上层池的块数（翻倍长）。 */
  private _sized(): void {
    const n = this.pool.blocks.length;
    if (n <= this._stamp.length) return;
    const cap = Math.max(8, this._stamp.length * 2, n);
    const s = new Int32Array(cap); s.set(this._stamp); this._stamp = s;
    const f = new Uint8Array(cap); f.set(this._inOpen); this._inOpen = f;
    this._grown++;
  }

  /** 一块存部件的块进来了（或要重扫）：同一个身份用回原来的块号。 */
  private _place(b: Block): void {
    const P = this.pool;
    let bi = this._index.get(b.id);
    if (bi !== undefined && P.blocks[bi].live) P.releaseBlock(bi, this._mark);
    bi = P.addBlock(b.id, b, bi, this._mark);
    this._index.set(b.id, bi);
  }
  /** 装载不发布：看 doc 里有哪些存部件的块不在层池里。 */
  private _scanLoads(): void {
    const P = this.pool;
    let any = false;
    for (const [id, b] of this.doc.blocks) {
      if (b.kind !== "parts") continue;
      const bi = this._index.get(id);
      if (bi !== undefined && P.blocks[bi].live && P.blocks[bi].block === b) continue;
      this._place(b);
      any = true;
    }
    if (any) for (const d of this.defs.refresh()) for (const x of this._open) x._markDef(d);
  }
  private _layerChanged(L: number): void {
    const E = this._common.tables.get("entity")!;
    if (L < 0 || L >= E.end || !E.alive(L)) return;
    this.pool.layerToggled(E.guid(L), this._mark);
  }
  private _blockIndex(id: string): number {
    const bi = this._index.get(id);
    return bi !== undefined && this.pool.blocks[bi]?.live !== false ? bi : -1;
  }
  private _live(): void { if (this._disposed) throw new Error("this graph is disposed"); }
}
