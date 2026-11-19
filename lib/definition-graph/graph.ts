// lib/definition-graph/graph.ts —— 一份文件的定义图：定义表 + 层池 + 层的开关，几个场景的展开共用（提案 9.2；QE-1）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// 这一刀只有一份文件（刀 4 起换成 World：几份文件、AlienState、HomePath 的造法）。读表、不读几何的字节；装进来的块看 doc 里有哪些。
// 第 2 段只做整份：建的时候扫一遍，之后表改了不跟（第 3 段 sync() 才跟）。
import type { Doc } from "../undo-tables/index.ts";
import { COMMON_BLOCK } from "../file-format/index.ts";
import { DefTable } from "./defs.ts";
import { LayerPool } from "./pool.ts";
import { FileLayers, type LayerSwitch } from "./layer-switch.ts";
import { Expansion, MAX_USES, ROW_SPAN, type ExpansionHost } from "./expansion.ts";
import type { ExpandOptions, HomePath } from "./types.ts";

export interface FileGraphOptions {
  /** 层开没开从哪问；不给 = 读这份文件 common 里 layer 表的那一栏。 */
  readonly layers?: LayerSwitch;
  /** 测试用：一行用几次退休（正常 = 2^25）。 */
  readonly maxUses?: number;
}

export class FileGraph implements ExpansionHost {
  readonly path: HomePath;
  readonly defs: DefTable;
  readonly pool: LayerPool;
  readonly layers: LayerSwitch;
  readonly maxUses: number;
  private _open = new Set<Expansion>();

  constructor(doc: Doc, path: HomePath, opts: FileGraphOptions = {}) {
    const common = doc.block(COMMON_BLOCK);
    if (!common) throw new Error("the common block is not loaded");
    const ent = common.tables.get("entity");
    if (!ent) throw new Error("common has no entity table");
    this.path = path;
    this.maxUses = opts.maxUses ?? MAX_USES;
    if (!(Number.isInteger(this.maxUses) && this.maxUses >= 1 && this.maxUses <= MAX_USES)) throw new RangeError(`maxUses must be an integer in [1, ${MAX_USES}]`);
    this.layers = opts.layers ?? new FileLayers(common);
    this.defs = new DefTable(common);
    this.pool = new LayerPool(this.defs, ent);
    // 装着的存部件的块：先定好块号，定义表按它答「住的那一块装没装」，再按同一个先后建格
    const parts: [string, NonNullable<ReturnType<Doc["block"]>>][] = [];
    for (const [id, b] of doc.blocks) if (b.kind === "parts") parts.push([id, b]);
    const index = new Map(parts.map(([id], i) => [id, i]));
    this.defs.build((id) => index.get(id) ?? -1);
    for (const [id, b] of parts) this.pool.addBlock(id, b);
  }

  /** 从一个定义（通常是场景）往下展开。GUID 不是这份文件的定义 = 根是一个占位的物体（complete = false）。 */
  expand(root: string, opts: ExpandOptions): Expansion {
    const m = opts.maxObjects;
    if (!(Number.isInteger(m) && m >= 1 && m <= ROW_SPAN)) throw new RangeError(`maxObjects must be an integer in [1, ${ROW_SPAN}]`);
    const x = new Expansion(this, this.defs.ensure(root), m);
    this._open.add(x);
    return x;
  }

  /** 开着的展开有几个（dispose 掉的不算）。 */
  get openExpansions(): number { return this._open.size; }
  /** @internal Expansion.dispose 调。 */
  release(x: Expansion): void { this._open.delete(x); }
}
