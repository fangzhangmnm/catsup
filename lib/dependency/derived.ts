// lib/dependency/derived.ts —— 算出来的表坏了之后的一句话（大刀第十四刀第 2.5 节）。依赖图、走法那边的那张图都照它；走法那边运行时也可以用这一个文件。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十四刀第 2 段）。
// 表更新时出了错：记下这个错（fault，只记第一个）；这张表从真相重算；重算也出错 = 读它就抛那个错，直到下一次重算成功。
// 订阅的口里不往外抛（一次发布不因为算出来的东西出错而报错）。谁来看 fault，归以后接线的那一刀。
// 代价（指导意见）：没出错时只多一个 try；出错时多一次从头重算。
import type { AssetChanges, AssetReader } from "../asset-workpiece/index.ts";

/** 两张图听的源：工件就是一个。 */
export interface GraphSource {
  readonly reader: AssetReader;
  onChanges(fn: (c: AssetChanges) => void): () => void;
  unpublished(): AssetChanges | null;
}
export function needSource(src: GraphSource, who: string): void {
  if (!src || typeof src !== "object" || typeof src.onChanges !== "function" || typeof src.unpublished !== "function" || !src.reader || typeof src.reader.doc !== "function") throw new Error(`${who}: give it the AssetWorkpiece (reader, onChanges, unpublished)`);
}

export class Derived {
  readonly #who: string;
  #fault: { readonly error: unknown } | null = null;
  #dead: { readonly error: unknown } | null = null;
  constructor(who: string) { this.#who = who; }
  /** 第一次更新出的错（null = 没出过）。只读，不清。 */
  get fault(): { readonly error: unknown } | null { return this.#fault; }
  /** 读之前叫：重算也出了错 = 抛那个错。 */
  ok(): void {
    const d = this.#dead;
    if (d) throw new Error(`${this.#who}: recomputing it from the data failed, so it cannot be read until the next recompute succeeds: ${String((d.error as Error)?.message ?? d.error)}`);
  }
  /** 订阅的口里用：更新；更新抛了 = 记下、从头重算（重算的抛也记下，读就抛）。交回有没有从头重算过。不往外抛。 */
  update(apply: () => void, recompute: () => void): boolean {
    if (this.#dead) return this.#tryRecompute(recompute);
    try { apply(); return false; } catch (e) {
      this.#fault ??= Object.freeze({ error: e });
      return this.#tryRecompute(recompute);
    }
  }
  /** 明着叫的从头重算（load 之后）：抛了 = 记下、读就抛，原样往外抛。 */
  recompute(recompute: () => void): void {
    try { recompute(); this.#dead = null; } catch (e) { this.#dead = Object.freeze({ error: e }); throw e; }
  }
  #tryRecompute(recompute: () => void): true {
    try { recompute(); this.#dead = null; } catch (e) { this.#fault ??= Object.freeze({ error: e }); this.#dead = Object.freeze({ error: e }); }
    return true;
  }
}
