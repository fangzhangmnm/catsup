// test/source-mirror.ts（原 src/workpiece-view/mirror.ts，第三十一刀戊搬来：只有测试用它）—— 第六刀第四段：对账用的假引擎（照引擎会怎么拉，把上游给的东西照抄一份）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）。规矩照 ai-docs/20261121-knife6-display-rewrite-workorder.md 第五节。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十三刀）：号换成开一本账——第一次 sync 开账（take 交 null = 全部重拿），之后每次照账补；lose = 合上账、下一次重开。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十五刀）：收到时顺手拍摘要（和真引擎同一个小函数），held() 交出来；名单那一行在 document-walk-kit.ts 登记。
// 只 import 接口文件。放置零个 = 两张表都拿掉。
import { geometryDigest, placementsDigest, type Held, type HeldJson, type PoolGeometry, type PoolId, type SceneCursor, type SceneSource } from "../src/minccino/contract/scene-source.ts";

export class SourceMirror {
  readonly geometry = new Map<PoolId, PoolGeometry | null>();
  readonly placements = new Map<PoolId, Float64Array>();
  /** 收到时拍的摘要（几何、位置表），和上面两张表一起增减。 */
  readonly #heldGeo = new Map<PoolId, HeldJson>();
  readonly #heldPlace = new Map<PoolId, HeldJson>();
  #cur: SceneCursor | null = null;   // null = 从没拉过（或者刚丢了）

  /** 跟上上游。交回这一次重拿了哪些；all = 整个重拿了。 */
  sync(src: SceneSource): { geometry: PoolId[]; placements: PoolId[]; all: boolean } {
    if (!this.#cur) this.#cur = src.cursor();
    const d = this.#cur.take();
    const g: PoolId[] = [], p: PoolId[] = [];
    if (!d) {
      this.#clear();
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
  lose(): void { this.#clear(); this.#cur?.close(); this.#cur = null; }

  /** 手里每份形状的摘要（收到时拍的），按哪一份排好。 */
  held(): Held { return [...this.placements.keys()].sort().map((p) => [p, this.#heldGeo.get(p) ?? null, this.#heldPlace.get(p)!] as const); }

  #clear(): void { this.geometry.clear(); this.placements.clear(); this.#heldGeo.clear(); this.#heldPlace.clear(); }

  /** 拿一份几何的放置（要的话连几何）；零个 = 两张表都拿掉，交回 false。 */
  #take(src: SceneSource, pool: PoolId, withGeometry: boolean): boolean {
    const pl = src.placements(pool);
    if (pl.count === 0) { this.geometry.delete(pool); this.placements.delete(pool); this.#heldGeo.delete(pool); this.#heldPlace.delete(pool); return false; }
    this.placements.set(pool, pl.matrices); this.#heldPlace.set(pool, placementsDigest(pl));
    if (withGeometry) { const g = src.geometry(pool); this.geometry.set(pool, g); this.#heldGeo.set(pool, geometryDigest(g)); }
    return true;
  }
}
