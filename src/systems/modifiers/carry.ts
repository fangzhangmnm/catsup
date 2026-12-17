// src/systems/modifiers/carry.ts —— 照来历带列：修改器只交「吐出来有哪些行、每一行的来历、它自己算的列」，别的列在这里照来历带着走。只有这一份实现。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）。
// 一行的来历三种（ModifierDomainResult 的 origin、blend）：
//   · 照着一行（origin ≥ 0）：没点名的列整行照抄（UV 照抄 = mirror 的两半共用同一块像素）。活不活跟着那一行。
//   · 夹在几行之间（origin −1，有 blend；第 6 刀，2026-12-08）：照这一列自己声明的继承规则的 interpolation——linear = 按权重混（细分：UV 的区域照样一分四）；
//     nearest = 取占得最多的那一行的（一样多 = 先写的）。
//   · 凭空（origin −1，没有 blend）：填这一列自己声明的 default_value（null = NaN；和容器加行没给值时填的一样）。
//   读声明 = 绘制工单第 3 刀（2026-12-09，Claude Fable 5.2）：和自由建模的中层读的是同一份声明、同一对词（以前这里照一列存成什么数判）。
//   修改器新造的列（吃进来的表里没有的名字）自己交声明，已经有的不许交（列的默认值工单第 4 刀，2026-12-17，Claude Opus 5.5；checkColumns）：所以后面的修改器带它时读得到，不留 0、不猜。
//   没有继承规则的列（真相列）照默认继承规则表的那一栏：存小数的 = linear，别的 = nearest——这里看不到列的种类，只看得到存成什么数。
// 行原样不动、只换几列的那一种（ModifierDomainColumns，平滑工单第 2 刀，2026-12-15）：没点名的列原样交出吃进来的那一份，一格都不抄；来历 = null。
// 一列到有人读的时候才算，算过留着（这份表活着的这一段里）。
import type { StepResult } from "../../derived-data/derived-attributes/step.ts";
import type { AttributeNumbers, AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { defaultValueProblem, inheritanceProblem } from "../../document-model/undo/index.ts";
import type { ModifierColumn, ModifierDomainColumns, ModifierDomainRows, ModifierResult } from "./modifier.ts";

type NumbersCtor = new (n: number) => { [i: number]: number; readonly length: number };
const ctorOf = (v: AttributeNumbers): NumbersCtor => (ArrayBuffer.isView(v) ? (v as unknown as { constructor: NumbersCtor }).constructor : Float64Array);

const storesFloats = (v: AttributeNumbers): boolean => !ArrayBuffer.isView(v) || v instanceof Float64Array || v instanceof Float32Array;

/** 修改器自己算的几列对不对：够长；一列只有一份声明（新造的必须交、样子对；已经有的不许交，宽和吃进来的一样）。不对 = 抛，说是哪个修改器、哪一列。 */
function checkColumns(by: string, d: string, have: ReturnType<AttributeTables["columns"]>, rows: number, columns: { readonly [name: string]: ModifierColumn }): void {
  for (const [name, c] of Object.entries(columns)) {
    const bad = (why: string): never => { throw new Error(`modifiers: ${by}: ${d}.${name}: ${why}`); };
    if (c.values.length < rows * c.tuple_size) bad("values are shorter than rows × width");
    const old = have.find((x) => x.name === name);
    if (old) {
      if (c.declaration !== undefined) bad("the input already has this column; its declaration stays the input's, a modifier does not give one");
      if (c.tuple_size !== old.tuple_size) bad(`it is ${old.tuple_size} wide in the input, not ${c.tuple_size}`);
      continue;
    }
    if (c.declaration === undefined) bad("a column the input does not have needs a declaration (inheritance, default_value)");
    const { inheritance, default_value } = c.declaration!;
    const type = storesFloats(c.values) ? "generic_float" as const : "generic_int" as const;   // 这里只看得到存成什么数：两个检查要的也只是「是不是小数」
    const why = inheritanceProblem(inheritance, type) ?? defaultValueProblem(default_value, { name, type, tuple_size: c.tuple_size });
    if (why) bad(why);
  }
}

/** 吃进来的表 + 修改器交的 → 吐出来的整份表和每种图元的来历（derived attributes 的「一步」交的样子）。by = 修改器的名字（只用在抛的那句话里）。 */
export function carried(input: AttributeTables, result: ModifierResult, by: string): StepResult {
  const inDomains = input.domains();
  for (const d of Object.keys(result)) {
    if (!inDomains.includes(d)) throw new Error(`modifiers: a modifier gave rows for ${d}, which the input does not have`);
    const r = result[d];
    if (r.sameRows === true) {
      checkColumns(by, d, input.columns(d), input.rows(d), r.columns);
      continue;
    }
    if (!(r.origin instanceof Int32Array) || r.origin.length < r.rows) throw new Error(`modifiers: ${d}: origin is an Int32Array with one entry per row`);
    if (r.blend !== undefined && (r.blend.start.length < r.rows + 1 || r.blend.row.length < r.blend.start[r.rows] || r.blend.weight.length < r.blend.start[r.rows])) throw new Error(`modifiers: ${d}: blend is { start (rows + 1), row, weight }`);
    if (r.motion !== undefined && (!(r.motion instanceof Float64Array) || r.motion.length < 12 * r.rows)) throw new Error(`modifiers: ${d}: motion is a Float64Array with 12 numbers per row`);
    checkColumns(by, d, input.columns(d), r.rows, r.columns ?? {});
  }
  const changed = (d: string): boolean => Object.hasOwn(result, d) && result[d].sameRows !== true;   // 行变了的
  const own = (d: string): ModifierDomainColumns | null => { const r = Object.hasOwn(result, d) ? result[d] : undefined; return r?.sameRows === true ? r : null; };
  const rowsOf = (d: string): ModifierDomainRows => result[d] as ModifierDomainRows;
  const columnsOf = new Map<string, ReturnType<AttributeTables["columns"]>>();
  const got = new Map<string, AttributeNumbers>();
  const tables: AttributeTables = {
    domains: () => inDomains,
    rows: (d) => (changed(d) ? rowsOf(d).rows : input.rows(d)),
    alive: (d, row) => {
      if (!changed(d)) return input.alive(d, row);
      const r = rowsOf(d), o = row >= 0 && row < r.rows ? r.origin[row] : -1;
      return o >= 0 ? input.alive(d, o) : row >= 0 && row < r.rows;
    },
    columns: (d) => {
      if (!changed(d) && !own(d)) return input.columns(d);
      let cols = columnsOf.get(d);
      if (!cols) {
        const mine = (Object.hasOwn(result, d) ? result[d].columns : undefined) ?? {}, base = input.columns(d);
        cols = [...base.map((c) => (Object.hasOwn(mine, c.name) ? { ...c, ...(mine[c.name].unit !== undefined ? { unit: mine[c.name].unit } : {}) } : c)),
          ...Object.keys(mine).filter((n) => !base.some((c) => c.name === n)).map((n) => ({ name: n, tuple_size: mine[n].tuple_size, ...(mine[n].unit !== undefined ? { unit: mine[n].unit } : {}), ...mine[n].declaration! }))];
        columnsOf.set(d, cols);
      }
      return cols;
    },
    column: (d, name) => {
      const same = own(d);
      if (same) return Object.hasOwn(same.columns, name) ? same.columns[name].values : input.column(d, name);
      if (!changed(d)) return input.column(d, name);
      const r = rowsOf(d), own1 = r.columns?.[name];
      if (own1) return own1.values;
      const key = `${d}\u0000${name}`;
      let v = got.get(key);
      if (!v) {
        const spec = input.columns(d).find((c) => c.name === name);
        if (!spec) throw new Error(`modifiers: ${d} has no column ${name}`);
        const src = input.column(d, name), w = spec.tuple_size, out = new (ctorOf(src))(r.rows * w);
        const rule = spec.inheritance, b = r.blend;
        const mixes = rule ? rule.interpolation === "linear" : storesFloats(src);
        const empty = spec.default_value?.map((x) => (x === null ? NaN : x));   // 存着的列、修改器新造的列都有；没有 = 用到时抛
        for (let i = 0; i < r.rows; i++) {
          const o = r.origin[i];
          if (o >= 0) { for (let k = 0; k < w; k++) out[i * w + k] = src[o * w + k]; continue; }
          const from = b ? b.start[i] : 0, to = b ? b.start[i + 1] : 0;
          if (from === to) { if (!empty) throw new Error(`modifiers: ${d}.${name} has no default_value`); for (let k = 0; k < w; k++) out[i * w + k] = empty[k]; continue; }
          if (mixes) { for (let j = from; j < to; j++) { const s = b!.row[j] * w, wt = b!.weight[j]; if (wt === 0) continue; for (let k = 0; k < w; k++) out[i * w + k] += wt * src[s + k]; } continue; }   // 占 0 的不算（它是 NaN 也不带进来）
          let most = from;
          for (let j = from + 1; j < to; j++) if (b!.weight[j] > b!.weight[most]) most = j;
          for (let k = 0, s = b!.row[most] * w; k < w; k++) out[i * w + k] = src[s + k];
        }
        got.set(key, (v = out));
      }
      return v;
    },
  };
  return { tables, origin: (d) => (changed(d) ? rowsOf(d).origin : null), motion: (d) => (changed(d) ? rowsOf(d).motion ?? null : null) };
}
