// test/source-mirror.ts（原 src/workpiece-view/mirror.ts，第三十一刀戊搬来：只有测试用它）—— 第六刀第四段：对账用的假引擎（照引擎会怎么拉，把上游给的东西照抄一份）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）。规矩照 ai-docs/20261121-knife6-display-rewrite-workorder.md 第五节。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十三刀）：号换成开一本账——第一次 sync 开账（take 交 null = 全部重拿），之后每次照账补；lose = 合上账、下一次重开。
// 只 import 接口文件。放置零个 = 两张表都拿掉。
import type { PoolGeometry, PoolId, SceneCursor, SceneSource } from "../src/minccino/contract/scene-source.ts";

export class SourceMirror {
  readonly geometry = new Map<PoolId, PoolGeometry | null>();
  readonly placements = new Map<PoolId, Float64Array>();
  #cur: SceneCursor | null = null;   // null = 从没拉过（或者刚丢了）

  /** 跟上上游。交回这一次重拿了哪些；all = 整个重拿了。 */
  sync(src: SceneSource): { geometry: PoolId[]; placements: PoolId[]; all: boolean } {
    if (!this.#cur) this.#cur = src.cursor();
    const d = this.#cur.take();
    const g: PoolId[] = [], p: PoolId[] = [];
    if (!d) {
      this.geometry.clear(); this.placements.clear();
      for (const pool of src.pools()) if (this.#take(src, pool, true)) { g.push(pool); p.push(pool); }
      return { geometry: g, placements: p, all: true };
    }
    const geo = new Set(d.geometry);
    for (const pool of new Set([...d.geometry, ...d.placements])) {
      const had = this.placements.has(pool);
      const alive = this.#take(src, pool, geo.has(pool) || !this.geometry.has(pool));
      if (alive || had) p.push(pool);
      if (alive && (geo.has(pool) || !had)) g.push(pool);
    }
    return { geometry: g, placements: p, all: false };
  }

  /** 引擎丢了显卡（或者别的原因全忘了）：合上账，下一次 sync 重开、整个重拿。 */
  lose(): void { this.geometry.clear(); this.placements.clear(); this.#cur?.close(); this.#cur = null; }

  /** 拿一份几何的放置（要的话连几何）；零个 = 两张表都拿掉，交回 false。 */
  #take(src: SceneSource, pool: PoolId, withGeometry: boolean): boolean {
    const pl = src.placements(pool);
    if (pl.count === 0) { this.geometry.delete(pool); this.placements.delete(pool); return false; }
    this.placements.set(pool, pl.matrices);
    if (withGeometry) this.geometry.set(pool, src.geometry(pool));
    return true;
  }
}
