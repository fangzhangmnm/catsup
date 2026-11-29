// src/derived-data/subscribers.ts —— 派生数据的名单 DerivedDataSubscribers：一份文档里开着的每一样派生数据都登记在这。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 93 件）。它替掉 src/document-model/derived/index.ts 的 DerivedList（2026-11-24 Claude Opus 5.5 写的）。
// user 11-29：「然后DerivedList只能接DerivedData」「行号反查不上 DerivedList，由 document 另外拿着。，这样derivedlist也应该简化，顺便改名，比如DerivedDataSubscribers」；
//   「名字没问题」「discard和loadbearing删掉」。
// 登记的就是 DerivedData 对象本身（不再交手拼的几样）；不是 DerivedData 的不收。平时只登记、只被问：派生数据是问到才自己补的，名单不驱动刷新。
//   只有一个口叫它们做事：rebuildAll，坏了（整条历史作废）时把每一样留着的全部扔掉，下一次问到从头算。
//   拍照：snapshot = 留着的每一份现在的样子；scratch = 从输入从头算的。两张逐字可比；比的人在名单外面（document 的开发检查）。名单自己不比。
import type { Json } from "../document-model/undo/index.ts";
import { DerivedData } from "./base.ts";

type Any = DerivedData<any, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any
/** photos() 的一行：哪一样拍的时候抛了 = error 记下、两张照片给 undefined。 */
export interface DerivedDataPhoto { readonly name: string; readonly snapshot: Json | undefined; readonly scratch: Json | undefined; readonly error: unknown | null }

export class DerivedDataSubscribers {
  readonly #rows = new Map<string, Any>();
  /** 登记一样派生数据（它建的时候自己叫）。不是 DerivedData = 抛；名字重了 = 抛。交回拿掉这一行的函数：只拿掉自己登记的那一行，叫第二次 = 什么都不做。 */
  add(derived: Any): () => void {
    if (!(derived instanceof DerivedData)) throw new Error("DerivedDataSubscribers.add: only a DerivedData can be listed");
    const name = derived.name;
    if (this.#rows.has(name)) throw new Error(`DerivedDataSubscribers.add: ${name} is already listed`);
    this.#rows.set(name, derived);
    return () => { if (this.#rows.get(name) === derived) this.#rows.delete(name); };
  }
  /** 有哪几样、坏没坏过（照名字排）。 */
  list(): readonly { readonly name: string; readonly fault: { readonly error: unknown } | null }[] {
    return Object.freeze(this.#names().map((name) => Object.freeze({ name, fault: this.#rows.get(name)!.fault })));
  }
  /** 照名字的先后，每一样拍两张。哪一样抛了，error 记下（抛的是 null / undefined 也换成一个说明的错）、两张照片给 undefined，接着拍下一样。 */
  photos(): readonly DerivedDataPhoto[] {
    const out: DerivedDataPhoto[] = [];
    for (const name of this.#names()) {
      const t = this.#rows.get(name)!;
      let snapshot: Json | undefined, scratch: Json | undefined, error: unknown | null = null;
      try { snapshot = t.snapshot(); scratch = t.scratch(); }
      catch (e) { snapshot = scratch = undefined; error = e ?? new Error(`${name}: taking its photos threw ${String(e)}`); }
      out.push(Object.freeze({ name, snapshot, scratch, error }));
    }
    return Object.freeze(out);
  }
  /** 坏了、全部重来：照名字的先后叫每一样 rebuild()（留着的全部扔掉）；哪一样抛了，记下它的错、接着做下一样。交回每一样的结果（error = null 是成了）。 */
  rebuildAll(): readonly { readonly name: string; readonly error: unknown | null }[] {
    const out: { readonly name: string; readonly error: unknown | null }[] = [];
    for (const name of this.#names()) {
      let error: unknown | null = null;
      try { this.#rows.get(name)!.rebuild(); }
      catch (e) { error = e ?? new Error(`${name}: rebuild() threw ${String(e)}`); }
      out.push(Object.freeze({ name, error }));
    }
    return Object.freeze(out);
  }
  #names(): string[] { return [...this.#rows.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); }
}
