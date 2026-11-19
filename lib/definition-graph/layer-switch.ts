// lib/definition-graph/layer-switch.ts —— 「这一层开没开」只从这里读（提案 9.7；第三十二节补的一句）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// 以后层的眼睛挪到桌面状态（锁着时也能开关、不写文件），只换这一个实现；展开别的地方不读层的那一栏（守卫：lib/definition-graph 里只有这个文件写那一栏的名字）。
import type { Block, Table } from "../undo-tables/index.ts";

export interface LayerSwitch {
  /** 这一层（common 里那一层的 entity 行）开着吗。不是一层的行 = 开着（它关不了）。 */
  on(layer: number): boolean;
  /** 开关变了，告诉展开是哪一层（展开去走写了这一层的那几枝）。交回取消订阅。 */
  watch(changed: (layer: number) => void): () => void;
}

/** 这一刀的实现：读 common 里 layer 表的那一栏。同一个实体两行 = 行号小的那一行算数（第三十三节补 1）。 */
export class FileLayers implements LayerSwitch {
  private _t: Table | null;
  /** common 的 entity 行 → layer 表的行（行号最小的那一行；没有 = -1）。 */
  private _rowOf: Int32Array = new Int32Array(0);
  private _watchers: ((layer: number) => void)[] = [];
  /** 上一次 apply 时每个 common 的 entity 行开没开（1 = 开）。 */
  private _snap: Uint8Array = new Uint8Array(0);
  constructor(common: Block) {
    this._t = common.tables.get("layer") ?? null;
    this.rebuild();
    this._snap = this._onAll();
  }
  /**
   * common 的 layer 表或 entity 表变了之后（图收单子时调；9.12 第 3 段）：整张重扫，和上一次比，开关变了的层逐个告诉 watch 的人。
   * 花的时间跟着 common 的行数（这种步少见）。created by Claude Opus 5.5 2026-11-18
   */
  apply(): void {
    this.rebuild();
    const cur = this._onAll(), prev = this._snap, n = Math.max(cur.length, prev.length);
    this._snap = cur;
    for (let L = 0; L < n; L++) {
      const a = L < prev.length ? prev[L] : 1, b = L < cur.length ? cur[L] : 1;
      if (a !== b) for (const w of this._watchers.slice()) w(L);
    }
  }
  private _onAll(): Uint8Array {
    const n = this._rowOf.length, out = new Uint8Array(n);
    for (let L = 0; L < n; L++) out[L] = this.on(L) ? 1 : 0;
    return out;
  }
  /** 整张表重扫一遍（层很少）。 */
  rebuild(): void {
    const t = this._t;
    const ent = t ? t.block.tables.get("entity") : undefined;
    const n = ent ? ent.end : 0;
    const m = new Int32Array(n).fill(-1);
    if (t) {
      const e = t.col("entity");
      for (let r = 0; r < t.end; r++) if (t.alive(r)) { const x = e[r]; if (x >= 0 && x < n && m[x] < 0) m[x] = r; }
    }
    this._rowOf = m;
  }
  on(layer: number): boolean {
    if (layer < 0 || layer >= this._rowOf.length) return true;
    const r = this._rowOf[layer];
    return r < 0 || this._t!.col("visible")[r] !== 0;
  }
  watch(changed: (layer: number) => void): () => void {
    this._watchers.push(changed);
    return () => { this._watchers = this._watchers.filter((w) => w !== changed); };
  }
}
