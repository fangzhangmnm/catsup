// src/systems/modifiers/carry.ts —— 照来历带列：修改器只交「吐出来有哪些行、每一行的来历、它自己算的列」，别的列在这里照来历带着走。只有这一份实现。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）。
// 这一刀只有「每一行照着一个」这一档：别的列照来历整行照抄（UV 照抄 = 两半共用同一块像素）。带权重的那一档是第 6 刀的事。
// 一列到有人读的时候才抄，抄过留着（这份表活着的这一段里）。
import type { StepResult } from "../../derived-data/derived-attributes/step.ts";
import type { AttributeNumbers, AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { ModifierResult } from "./modifier.ts";

type NumbersCtor = new (n: number) => { [i: number]: number; readonly length: number };
const ctorOf = (v: AttributeNumbers): NumbersCtor => (ArrayBuffer.isView(v) ? (v as unknown as { constructor: NumbersCtor }).constructor : Float64Array);

/** 吃进来的表 + 修改器交的 → 吐出来的整份表和每种图元的来历（derived attributes 的「一步」交的样子）。 */
export function carried(input: AttributeTables, result: ModifierResult): StepResult {
  const inDomains = input.domains();
  for (const d of Object.keys(result)) {
    if (!inDomains.includes(d)) throw new Error(`modifiers: a modifier gave rows for ${d}, which the input does not have`);
    const r = result[d];
    if (!(r.origin instanceof Int32Array) || r.origin.length < r.rows) throw new Error(`modifiers: ${d}: origin is an Int32Array with one entry per row`);
    if (r.motion !== undefined && (!(r.motion instanceof Float64Array) || r.motion.length < 12 * r.rows)) throw new Error(`modifiers: ${d}: motion is a Float64Array with 12 numbers per row`);
    for (const [name, c] of Object.entries(r.columns ?? {})) if (c.values.length < r.rows * c.width) throw new Error(`modifiers: ${d}.${name}: values are shorter than rows × width`);
  }
  const changed = (d: string): boolean => Object.hasOwn(result, d);
  const columnsOf = new Map<string, readonly { readonly name: string; readonly width: number; readonly unit?: string }[]>();
  const got = new Map<string, AttributeNumbers>();
  const tables: AttributeTables = {
    domains: () => inDomains,
    rows: (d) => (changed(d) ? result[d].rows : input.rows(d)),
    alive: (d, row) => {
      if (!changed(d)) return input.alive(d, row);
      const r = result[d], o = row >= 0 && row < r.rows ? r.origin[row] : -1;
      return o >= 0 && input.alive(d, o);
    },
    columns: (d) => {
      if (!changed(d)) return input.columns(d);
      let cols = columnsOf.get(d);
      if (!cols) {
        const own = result[d].columns ?? {}, base = input.columns(d);
        cols = [...base.map((c) => (Object.hasOwn(own, c.name) ? { name: c.name, width: own[c.name].width, ...(own[c.name].unit !== undefined ? { unit: own[c.name].unit } : c.unit !== undefined ? { unit: c.unit } : {}) } : c)),
          ...Object.keys(own).filter((n) => !base.some((c) => c.name === n)).map((n) => ({ name: n, width: own[n].width, ...(own[n].unit !== undefined ? { unit: own[n].unit } : {}) }))];
        columnsOf.set(d, cols);
      }
      return cols;
    },
    column: (d, name) => {
      if (!changed(d)) return input.column(d, name);
      const r = result[d], own = r.columns?.[name];
      if (own) return own.values;
      const key = `${d}\u0000${name}`;
      let v = got.get(key);
      if (!v) {
        const spec = input.columns(d).find((c) => c.name === name);
        if (!spec) throw new Error(`modifiers: ${d} has no column ${name}`);
        const src = input.column(d, name), w = spec.width, out = new (ctorOf(src))(r.rows * w);
        for (let i = 0; i < r.rows; i++) { const o = r.origin[i]; if (o >= 0) for (let k = 0; k < w; k++) out[i * w + k] = src[o * w + k]; }
        got.set(key, (v = out));
      }
      return v;
    },
  };
  return { tables, origin: (d) => (changed(d) ? result[d].origin : null), motion: (d) => (changed(d) ? result[d].motion ?? null : null) };
}
