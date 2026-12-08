// src/derived-data/derived-attributes/index.ts —— derived attributes：一个定义一份，「存着的 attribute → 别人看到的 attribute」。
// created 2026-12-07 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 1 刀；名字 user 12-07 定：「叫 derived attributes，简单一点」）。
//
// 这是什么：读几何的三样派生数据（三角形的缓存、吸附对象、交给显示的三角形和线）不再自己拿读的面去读元婴的表，改成读这里交的表。
//   修改器纪元里，存着的表和别人看到的表之间要插进一串步骤（mirror、细分……）；插的地方就是这里。
// 这一刀（第 1 刀）是空壳：没有步骤，原样递过去——交出去的表读到的就是元婴里存着的，两份表（traceable、final）是同一个对象，来历 = 行原样不动。
//   照清单一步一步算、合成来历是第 2 刀；两份表分开是第 6 刀。
// 这里不认识：修改器、任何一个 property 的名字、任何一种几何类型、谁读它。
//
// 往下游交两样：
//   · 表：get(定义) → DerivedAttributesOf。
//   · 账：tablesTouched —— 交出去的表哪里写过（和元婴的账同一个形状：哪张表、哪几列、加删过行没有）。下游拿它分「没关系 / 能补 / 得重来」，
//     所以「只挪点时只补碰到的面」这条路照旧。这一刀里它就是元婴的账原样往下传；有步骤的定义怎么报是第 2 刀的事（整份重算的 = 报成每张表整张换了）。
//     下游听这本账，不听「哪几份动过」（那样每写一次表就只能整份重来）。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { attributeTablesOf, type AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { DerivedData, type DerivedDataInput, type DerivedDataList } from "../base.ts";

/** 一个定义的那一份。 */
export interface DerivedAttributesOf {
  /** 回得到存着的那一份：从头数，每一步给的来历都是「行原样不动」或者「每一行照着一个」的最长那一段的结果。 */
  readonly traceable: AttributeTables;
  /** 最后那一份：清单走完的结果。和 traceable 是同一个对象 = 没有「有新造的行」的步骤。 */
  readonly final: AttributeTables;
  /** 这一份表的这种图元每一行的来历：存着的哪一行（回不到 = −1）。null = 行原样不动（行号就是存着的行号）。 */
  origin(which: "traceable" | "final", domain: string): Int32Array | null;
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList };

const NO_ORIGIN = (): null => null;

/** 一份表拍成普通 JSON（名单对账用）：每种表的行数、哪些行活着、每一列的说明和数。 */
function tablesPhoto(t: AttributeTables): Json {
  const out: Record<string, Json> = {};
  for (const d of [...t.domains()].sort()) {
    const rows = t.rows(d), alive: number[] = [];
    for (let r = 0; r < rows; r++) alive.push(t.alive(d, r) ? 1 : 0);
    const columns: Record<string, Json> = {};
    for (const c of t.columns(d)) {
      const v = t.column(d, c.name), n = rows * c.width, a: number[] = new Array(n);
      for (let i = 0; i < n; i++) a[i] = v[i];
      columns[c.name] = { width: c.width, unit: c.unit ?? null, values: a };
    }
    out[d] = { rows, alive, columns };
  }
  return out;
}

/** 一份文档上的 derived attributes = 一样派生数据（名单上叫 DerivedAttributes）。一个定义一份。
 *  听谁 = 文档模型的表；怎么派生 = 这一刀：原样递过去。 */
export class DerivedAttributes extends DerivedData<Guid, DerivedAttributesOf> {
  readonly #r: AssetReader;
  /** 账：交出去的表哪里写过（见文件头）。别的派生数据 listen(它, …)，拿到的是一样东西一个 AssetTouched。 */
  readonly tablesTouched: DerivedDataInput<ReadonlyMap<Guid, AssetTouched>>;
  constructor(src: Src) {
    if (!src || !src.reader || typeof src.subscribeChanges !== "function" || !src.derived) throw new Error("DerivedAttributes: src is the document (reader, subscribeChanges, derived)");
    super("DerivedAttributes", src.derived);
    const r = this.#r = src.reader;
    this.tablesTouched = Object.freeze({ subscribe: () => src.subscribeChanges({ tables: true }) });
    // 表写过 = 留着的那一份换新的（拼出来的表只在表没被写过的这一段里用）；东西没了 = 放掉。
    this.listen({ subscribe: () => src.subscribeChanges({ tables: true }) }, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const g of touched.keys()) mark(g, r.has(g) ? "rebuild" : "gone");
    });
  }
  protected compute(g: Guid): DerivedAttributesOf {
    const t = attributeTablesOf(this.#r, g);
    return Object.freeze({ traceable: t, final: t, origin: NO_ORIGIN });
  }
  protected photo(v: DerivedAttributesOf): Json {
    if (v.final === v.traceable) return { same: true, tables: tablesPhoto(v.final) };
    const origins = (which: "traceable" | "final", t: AttributeTables): Json => Object.fromEntries([...t.domains()].sort().map((d) => { const o = v.origin(which, d); return [d, o ? Array.from(o) : null]; }));
    return { same: false, traceable: tablesPhoto(v.traceable), final: tablesPhoto(v.final), origin: { traceable: origins("traceable", v.traceable), final: origins("final", v.final) } };
  }
}
