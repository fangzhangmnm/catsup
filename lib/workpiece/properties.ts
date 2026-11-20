// lib/workpiece/properties.ts —— properties（定义第五稿第三节）：每一行一份有先后的 property，值是不用声明的 JSON。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
// 一行存成一份冻住的 [名字, 值] 表（先后就在表里，撤销时跟着回来）；改一个 property = 换一份新表。不知道戳，不认识别的容器。
import type { Doc } from "../undo-tables/index.ts";
import { Keyed, deepFreeze, sameJson, jsonSize, type AssetData } from "./keyed.ts";
import type { Guid, Json, ReportSink } from "./types.ts";
import { jsonRefs, jsonRepoint } from "./report.ts";
import type { Step as DocStep } from "../undo-tables/index.ts";

export type PropList = readonly (readonly [string, Json])[];

/** 第三刀之二第五节：比两张表先看是不是同一个，不是才一项一项比；每一项也先看是不是同一个。 */
function sameList(a: PropList | undefined, b: PropList | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i]; if (x !== y && (x[0] !== y[0] || !sameJson(x[1], y[1]))) return false; }
  return true;
}
export class Properties extends Keyed<PropList> implements AssetData {
  constructor(doc: Doc) { super("properties", doc, sameList, jsonSize); }
  /** 第二刀 2.1：哪个 asset 的哪几个 property（值变了、或者在表里的位置变了）；JSON 里的引用多了、少了各报一次（4.1）。 */
  report(out: ReportSink, _tables: unknown = null): void {
    for (const f of this.diffs()) {
      const a = f.before ?? [], b = f.after ?? [], names: string[] = [];
      const ia = new Map(a.map(([k], i) => [k, i])), ib = new Map(b.map(([k], i) => [k, i]));
      for (const [k, v] of b) { const i = ia.get(k); if (i === undefined || i !== ib.get(k) || !sameJson(a[i][1], v)) names.push(k); }
      for (const [k] of a) if (!ib.has(k)) names.push(k);
      out.properties(f.key, names);
      // 第三刀之二第五节：数引用多了少了只看变了的那几个 property
      const d = new Map<Guid, number>();
      for (const k of names) {
        const i = ia.get(k), j = ib.get(k);
        if (i !== undefined) jsonRefs(a[i][1], (to) => d.set(to, (d.get(to) ?? 0) - 1));
        if (j !== undefined) jsonRefs(b[j][1], (to) => d.set(to, (d.get(to) ?? 0) + 1));
      }
      for (const [to, n] of d) if (n) out.ref(f.key, to, "mention", n);
    }
  }
  /** 这个 GUID 在我这里指着谁（4.1）。 */
  override refs(guid: Guid, out: (to: Guid, kind: string) => void): void { for (const [, v] of this.get(guid) ?? []) jsonRefs(v, (to) => out(to, "mention")); }
  /** 照表改掉这个 GUID 在我这里指着的（4.1）；找不到的、不在表里的原样。 */
  override repoint(step: DocStep, guid: Guid, map: ReadonlyMap<Guid, Guid>): void {
    const l = this.get(guid);
    if (!l) return;
    let ch = false;
    // 没改的项照原样放回（同一个对象），改了的那项新做一份冻住
    const out = l.map((e) => { const y = jsonRepoint(e[1], map); if (y === e[1]) return e; ch = true; return Object.freeze([e[0], deepFreeze(y)] as const); });
    if (ch) this.write(step, guid, Object.freeze(out));
  }
  /** 抄一份（4.2）：值本来就是冻住的整份，共用。 */
  override copy(step: DocStep, from: Guid, to: Guid): void { this.write(step, to, this.get(from) ?? Properties.list([])); }
  static list(entries: Iterable<readonly [string, Json]>): PropList {
    return deepFreeze([...entries].map(([k, v]) => [k, structuredClone(v)] as const));
  }
  /** 改一个（value = undefined 拿掉）之后的新表：已有的留在原位，新的排最后。
   *  第三刀之二第五节：value 是进门时已经抄过、冻过的那一份（setProperty 里抄）；别的项就是原来那几项本身，不重抄不重冻，只浅抄表这一层。 */
  static with(list: PropList, name: string, value: Json | undefined): PropList {
    const i = list.findIndex(([k]) => k === name);
    const out = list.slice();
    if (value === undefined) { if (i >= 0) out.splice(i, 1); }
    else if (i >= 0) out[i] = Object.freeze([name, deepFreeze(value)] as const);
    else out.push(Object.freeze([name, deepFreeze(value)] as const));
    return Object.freeze(out);
  }
}
