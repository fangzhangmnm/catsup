// test/source-mirror.ts（原 src/workpiece-view/mirror.ts，第三十一刀戊搬来：只有测试用它）—— 第六刀第四段：对账用的假引擎（照引擎会怎么拉，把上游给的东西照抄一份）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）。规矩照 ai-docs/20261121-knife6-display-rewrite-workorder.md 第五节。
// 只 import 接口文件。拉之前先记下号（拉到一半上游变了，下一次 changedSince 从这个号补）；放置零个 = 两张表都拿掉。
import type { PoolGeometry, PoolId, SceneSource } from "../src/minccino/contract/scene-source.ts";

export class SourceMirror {
  readonly geometry = new Map<PoolId, PoolGeometry | null>();
  readonly placements = new Map<PoolId, Float64Array>();
  #rev = 0;   // 0 = 从没拉过（或者刚丢了）

  /** 跟上上游。交回这一次重拿了哪些；all = 整个重拿了。 */
  sync(src: SceneSource): { geometry: PoolId[]; placements: PoolId[]; all: boolean } {
    const start = src.revision;
    const d = this.#rev ? src.changedSince(this.#rev) : null;
    const g: PoolId[] = [], p: PoolId[] = [];
    if (!d) {
      this.geometry.clear(); this.placements.clear();
      for (const pool of src.pools()) if (this.#take(src, pool, true)) { g.push(pool); p.push(pool); }
      this.#rev = start;
      return { geometry: g, placements: p, all: true };
    }
    const geo = new Set(d.geometry);
    for (const pool of new Set([...d.geometry, ...d.placements])) {
      const had = this.placements.has(pool);
      const alive = this.#take(src, pool, geo.has(pool) || !this.geometry.has(pool));
      if (alive || had) p.push(pool);
      if (alive && (geo.has(pool) || !had)) g.push(pool);
    }
    this.#rev = start;
    return { geometry: g, placements: p, all: false };
  }

  /** 引擎丢了显卡（或者别的原因全忘了）：下一次 sync 整个重拿。 */
  lose(): void { this.geometry.clear(); this.placements.clear(); this.#rev = 0; }

  /** 拿一份几何的放置（要的话连几何）；零个 = 两张表都拿掉，交回 false。 */
  #take(src: SceneSource, pool: PoolId, withGeometry: boolean): boolean {
    const pl = src.placements(pool);
    if (pl.count === 0) { this.geometry.delete(pool); this.placements.delete(pool); return false; }
    this.placements.set(pool, pl.matrices);
    if (withGeometry) this.geometry.set(pool, src.geometry(pool));
    return true;
  }
}
