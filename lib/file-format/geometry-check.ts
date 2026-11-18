// lib/file-format/geometry-check.ts —— 一份几何的块（.safetensors）的结构自检：纯函数，直接在数组上做，不经表（第 2 集刀 3）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单第十九节第 1 条：几何这一刀是一整块字节，不装成能逐格改的表；第 5 条：自检照文件里的说明来，不按种类写死。
// 查的（每一条报一句英文，说是哪个数组）：
// · 每个数组名是 `<表>.<列…>`；种类只能是 F64 / I32 / U8 / BOOL；BOOL 只有 0 / 1；F64 没有不是数的。
// · 同一张表的各个数组行数一样（文字 / 一串数的 `.bytes`、`.data` 不算行，它们的长度 = 同名 `.end` 的最后一个）。
// · `<X>.has`：行数和 X 一样，形状是 [行] 或者和 X 一样；「没有」的格里 X 是 0。
// · `ref.<X>` = 表 T：X 是 I32，有值的格在 [0, T 的行数) 里。
// · `range.<X>` = 表 T：X 是 I32、一维，不往回走、不小于 0，最后一个 = T 的行数（X 没有行时 T 也没有行）。
// · `omitted.<X>`：X 不在文件里；说明写明类型、每行的形状、那个值（omitted.ts），值合这种类型；X 的行数 = 它那张表写着的数组的行数。
// · 数组的先后不查：名单用的 `<T>.guid` 排最前是写的人的事（encodeGeometryBlock），读的人照头里写的位置取，不靠先后。
// · 一起有、一起没有的曲线参数（写死的一张名单，第十九节第 2 条：这一刀只查 .has 一样）。
// · `<T>.guid`（[行, 16] 的 U8）是这份几何指着外面的 GUID（材质、贴图坐标的排法）：块和块之间的关系从这里取。
// · 第三段（edited by Claude Opus 5.5 2026-11-17；施工单第三十七节第 13 条）：上面每一条只对程序的名字查——这种几何（common 里 geometry.kind）
//   的保留名单上的、文件又没写明是人的（names.ts）。人的数组、说的是人的数组的说明、种类不认识的说明都不查、不算毛病（custom.ts 只列）。
//   种类不认识（不是 mesh / brep）= 没有保留的名字，什么都不查。
// 本文件只 import lib/binary-layout 和本目录的 omitted.ts、custom.ts、paths.ts。

import { parseHeader, tensorAt, type ArrayInfo, type SafeHeader, type TensorData } from "../binary-layout/index.ts";
import { parseOmitted, type Omitted } from "./omitted.ts";
import { geometryMine } from "./custom.ts";
import { PADDING } from "./paths.ts";

/** 曲线参数：一起有、一起没有（第十九节第 2 条，这一刀写死）。 */
export const CURVE_HAS_GROUP = Object.freeze(["curve.center.has", "curve.radius.has", "curve.normal.has", "curve.xaxis.has", "curve.segments.has"]);

export interface GeometryIssue { readonly array: string; readonly detail: string }

const tableOf = (name: string): string => { const d = name.indexOf("."); return d < 0 ? "" : name.slice(0, d); };
const isPartOfPair = (name: string, has: (n: string) => boolean): boolean =>
  (name.endsWith(".bytes") || name.endsWith(".data")) && has(name.slice(0, name.lastIndexOf(".")) + ".end");

/** 查一份几何的块。bytes = 整份 .safetensors；kind = common 里这份几何的 definition.kind。读不开（头坏了）也是一条。 */
export function checkGeometryBlock(bytes: Uint8Array, kind: string | null): GeometryIssue[] {
  let h: SafeHeader;
  try { h = parseHeader(bytes, bytes.length); } catch (e) { return [{ array: "", detail: e instanceof Error ? e.message : String(e) }]; }
  const mine = geometryMine(h, kind);
  const out: GeometryIssue[] = [];
  const push = (array: string, detail: string) => out.push({ array, detail });
  const data = new Map<string, TensorData>();
  // 几何的块不用 I64（下面先按种类筛过才取）；取到了就是这里的毛病，不是文件的
  const get = (n: string): Exclude<TensorData, BigInt64Array> => {
    let d = data.get(n);
    if (!d) { d = tensorAt(bytes, h, n).data; data.set(n, d); }
    if (d instanceof BigInt64Array) throw new Error(`${n}: I64 arrays are not read by the geometry check`);
    return d;
  };
  // 只看程序的数组（人的不查）
  const arrays = new Map([...h.arrays].filter(([n]) => n !== PADDING && mine(n)));   // padding 是垫字节的，不属于哪张表
  const omitted = new Map<string, Omitted>(), refs = new Map<string, string>(), ranges = new Map<string, string>();
  for (const [k, v] of Object.entries(h.meta)) {
    const d = k.indexOf(".");
    const mk = d < 0 ? "" : k.slice(0, d), arr = d < 0 ? "" : k.slice(d + 1);
    if (!["omitted", "ref", "range", "unit"].includes(mk) || !mine(arr)) continue;   // 种类不认识的、说人的数组的：不查
    if (mk === "omitted") {
      if (arrays.has(arr)) push(arr, `written and also omitted`);
      else { try { omitted.set(arr, parseOmitted(v, k)); } catch (e) { push(arr, e instanceof Error ? e.message : String(e)); } }
    }
    else if (mk === "ref") refs.set(arr, v);
    else if (mk === "range") ranges.set(arr, v);
    if (mk !== "omitted" && !arrays.has(arr) && !omitted.has(arr) && !(mk === "unit" && h.meta[`omitted.${arr}`] !== undefined)) push(arr, `${mk}. names an array that is not in the file`);
  }
  // 种类、每个数组属于哪张表
  for (const [name, a] of arrays) {
    if (!tableOf(name)) push(name, `array name has no table prefix`);
    if (!["F64", "I32", "U8", "BOOL"].includes(a.dtype)) { push(name, `dtype ${a.dtype} is not used by the contract`); continue; }
    try {
      const d = get(name);
      if (a.dtype === "F64") for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) { push(name, `element ${i} is not a finite number`); break; }
    } catch (e) { push(name, e instanceof Error ? e.message : String(e)); }
  }
  if (out.length) return out;
  // 每张表的行数
  const has = (n: string) => arrays.has(n);
  const rows = new Map<string, number>();
  const rowOf = new Map<string, string>();
  for (const [name, a] of arrays) {
    if (isPartOfPair(name, has)) continue;
    const t = tableOf(name), n = a.shape[0] ?? 0;
    const was = rows.get(t);
    if (was === undefined) { rows.set(t, n); rowOf.set(t, name); }
    else if (was !== n) push(name, `has ${n} rows, ${rowOf.get(t)} in the same table has ${was}`);
    if (a.shape.length === 0) push(name, `a scalar is not a column`);
  }
  for (const [name] of omitted) {
    const t = tableOf(name);
    if (!t) push(name, `array name has no table prefix`);
    else if (!rows.has(t)) push(name, `omitted, but no written array of table ${t} gives its row count`);
  }
  const rowsOf = (t: string): number => rows.get(t) ?? 0;
  // 一对：.bytes / .data 的长度 = .end 的最后一个
  for (const [name] of arrays) {
    if (!isPartOfPair(name, has)) continue;
    const endName = name.slice(0, name.lastIndexOf(".")) + ".end";
    const e = get(endName), len = arrays.get(name)!.shape.reduce((p, q) => p * q, 1);
    if (arrays.get(endName)!.dtype !== "I32") { push(endName, `an .end array must be I32`); continue; }
    let at = 0, ok = true;
    for (let i = 0; i < e.length; i++) { if (e[i] < at) { push(endName, `goes backwards at row ${i}`); ok = false; break; } at = e[i]; }
    if (ok && at !== len) push(endName, `ends at ${at}, ${name} has ${len}`);
  }
  // .has
  for (const [name, a] of arrays) {
    if (!name.endsWith(".has")) continue;
    const base = name.slice(0, -4);
    if (a.dtype !== "BOOL") push(name, `a .has array must be BOOL`);
    const b = arrays.get(base);
    if (!b) { if (!omitted.has(base)) push(name, `has no value array ${base}`); continue; }
    const perRow = a.shape.length === 1 && a.shape[0] === b.shape[0];
    const same = a.shape.length === b.shape.length && a.shape.every((x, i) => x === b.shape[i]);
    if (!perRow && !same) { push(name, `shape ${JSON.stringify(a.shape)} is neither [rows] nor the shape of ${base} ${JSON.stringify(b.shape)}`); continue; }
    const hv = get(name), bv = get(base), w = same ? 1 : bv.length / Math.max(1, hv.length);
    for (let i = 0; i < hv.length; i++) {
      if (hv[i] !== 0) continue;
      for (let k = 0; k < w; k++) { const x = bv[i * w + k]; if (x !== 0 || Object.is(x, -0)) { push(base, `row ${i} has no value but stores ${x}`); i = hv.length; break; } }
    }
  }
  // ref.
  for (const [name, target] of refs) {
    const a = arrays.get(name);
    if (!a) {
      // 省掉的引用：整列一个值，有行的话它也得在范围里
      const o = omitted.get(name);
      if (o && rowsOf(tableOf(name)) > 0 && (o.dtype !== "I32" || o.value < 0 || o.value >= rowsOf(target))) push(name, `omitted as ${o.dtype} ${o.value}, which is not a row of ${target} (${rowsOf(target)} rows)`);
      continue;
    }
    if (a.dtype !== "I32") { push(name, `a reference must be I32`); continue; }
    const n = rowsOf(target), v = get(name);
    const hn = arrays.get(`${name}.has`);
    const hv = hn ? get(`${name}.has`) : null;
    const w = hv ? v.length / Math.max(1, hv.length) : 1;
    for (let i = 0; i < v.length; i++) {
      if (hv && hv[Math.floor(i / w)] === 0 && w > 1 && hn!.shape.length === 1) continue;
      if (hv && hn!.shape.length > 1 && hv[i] === 0) continue;
      if (hv && w === 1 && hv[i] === 0) continue;
      if (v[i] < 0 || v[i] >= n) { push(name, `element ${i} points at row ${v[i]} of ${target}, which has ${n} rows`); break; }
    }
  }
  // range.
  for (const [name, target] of ranges) {
    const a = arrays.get(name);
    if (!a) {
      // 省掉的「到哪为止」：每一个都是同一个数，有行的话它就得是 target 的行数
      const o = omitted.get(name);
      if (o && rowsOf(tableOf(name)) > 0 && (o.dtype !== "I32" || o.rowShape.length !== 0 || o.value !== rowsOf(target))) push(name, `omitted as ${o.dtype} ${o.value}, a range must end at ${target}'s ${rowsOf(target)} rows`);
      continue;
    }
    if (a.dtype !== "I32" || a.shape.length !== 1) { push(name, `a range must be a one-dimensional I32 array`); continue; }
    const v = get(name), n = rowsOf(target);
    let at = 0, ok = true;
    for (let i = 0; i < v.length; i++) { if (v[i] < at) { push(name, `goes backwards at row ${i}`); ok = false; break; } at = v[i]; }
    if (ok && at !== n) push(name, `ends at ${at}, ${target} has ${n} rows`);
  }
  // 曲线参数一起有、一起没有
  const curveGroup = CURVE_HAS_GROUP.filter((n) => mine(n));
  const group = curveGroup.filter((n) => arrays.has(n));
  if (group.length && group.length !== curveGroup.length) push(group[0], `the curve parameter .has arrays come together: ${curveGroup.filter((n) => !arrays.has(n)).join(", ")} missing`);
  else for (const n of group.slice(1)) {
    const a = get(group[0]), b = get(n);
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { push(n, `differs from ${group[0]} at row ${i}`); break; }
  }
  return out;
}

/** 这份几何指着外面的 GUID（程序的 `<T>.guid`，[行, 16] 的 U8；人的数组不解释）。kind = common 里的 definition.kind。 */
export function guidArraysOf(h: SafeHeader, kind: string | null): ArrayInfo[] {
  const mine = geometryMine(h, kind);
  return [...h.arrays.values()].filter((a) => mine(a.name) && a.name.endsWith(".guid") && a.name.split(".").length === 2 && a.dtype === "U8" && a.shape.length === 2 && a.shape[1] === 16);
}
