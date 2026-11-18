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
// · 数组的先后不查：读的人照头里写的位置取，不靠先后。
// · 一起有、一起没有的曲线参数（写死的一张名单，第十九节第 2 条：这一刀只查 .has 一样）。
// · 几何的块里不指着外面（施工单第十八节，edited by Claude Opus 5.5 2026-11-18）：面上只写槽的代号，槽在 common 的明细里。
//   面上的代号在不在那个定义的槽里，由调的人拿 usedSlotCodes 的结果和 common 对（rules.ts checkSlotCodes），这里只读出来。
// · 第三段（edited by Claude Opus 5.5 2026-11-17；施工单第三十七节第 13 条）：上面每一条只对程序的名字查——这种几何（common 里 geometry.kind）
//   的保留名单上的、文件又没写明是人的（names.ts）。人的数组、说的是人的数组的说明、种类不认识的说明都不查、不算毛病（custom.ts 只列）。
//   种类不认识（不是 mesh / brep）= 没有保留的名字，什么都不查。
// · 包（edited by Claude Opus 5.5 2026-11-18；施工单第十九节第 ④ 条）：硬表面的 face.group、edge.group（没有值 = 不属于任何包）——
//   同一个点不许同时被两个包、或者包里和包外的面和边用到。点属于哪个包不单存，这里从边的两头、面的每一圈的角算。
//   文字 / 一串数的一列带 .has（[行]）：「没有」的行是空的（group.name 是第一处）。
// 本文件只 import lib/binary-layout 和本目录的 omitted.ts、custom.ts、paths.ts、schema.ts。

import { parseHeader, tensorAt, type ArrayInfo, type SafeHeader, type TensorData } from "../binary-layout/index.ts";
import { fillOmitted, parseOmitted, type Omitted } from "./omitted.ts";
import { geometryMine } from "./custom.ts";
import { PADDING } from "./paths.ts";
import { SLOT_TABLES } from "./schema.ts";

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
    if (!b) {
      const endName = `${base}.end`, end = arrays.get(endName);
      if (end && (has(`${base}.bytes`) || has(`${base}.data`))) {
        // 文字 / 一串数的一列：.has 一行一个，「没有」的那一行是空的
        if (a.shape.length !== 1 || a.shape[0] !== end.shape[0]) { push(name, `shape ${JSON.stringify(a.shape)} is not [rows] of ${endName} ${JSON.stringify(end.shape)}`); continue; }
        const hv = get(name), ev = get(endName);
        for (let i = 0; i < hv.length; i++) if (hv[i] === 0 && ev[i] !== (i ? ev[i - 1] : 0)) { push(base, `row ${i} has no value but is not empty`); break; }
        continue;
      }
      if (!omitted.has(base)) push(name, `has no value array ${base}`);
      continue;
    }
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
  if (!out.length) bagCheck(arrays, omitted, mine, rowsOf, get, push);
  return out;
}

/**
 * 包（硬表面）：每个点被哪个包的面、边用到（-1 = 包外）。一个点碰到两种 = 毛病，报一条：几个点、第一个是哪个。
 * 前面的结构都过了才查（行数对、引用在范围里）；越界的序号这里跳过（那是 ref. 的事）。
 */
function bagCheck(arrays: ReadonlyMap<string, ArrayInfo>, omitted: ReadonlyMap<string, Omitted>, mine: (n: string) => boolean, rowsOf: (t: string) => number,
  get: (n: string) => ArrayLike<number>, push: (array: string, detail: string) => void): void {
  const users = (["face", "edge"] as const).filter((t) => mine(`${t}.group`) && (arrays.has(`${t}.group`) || omitted.has(`${t}.group`)));
  if (!users.length) return;
  // 一列每行的值：写着的取数组，省掉的取那一个值；都没有 = null
  const perRow = (n: string, len: number): ArrayLike<number> | null => {
    if (arrays.has(n)) return get(n);
    const o = omitted.get(n);
    return o ? new Array<number>(len).fill(o.value) : null;
  };
  const bagsOf = (t: "face" | "edge"): Int32Array => {
    const len = rowsOf(t), out = new Int32Array(len).fill(-1);
    if (!users.includes(t)) return out;
    const a = arrays.get(`${t}.group`);
    if (a && a.shape.length !== 1) { push(`${t}.group`, `one bag per row: shape ${JSON.stringify(a.shape)} should be [rows]`); return out; }
    const v = perRow(`${t}.group`, len)!, hv = mine(`${t}.group.has`) ? perRow(`${t}.group.has`, len) : null;
    for (let i = 0; i < len; i++) if (!hv || hv[i]) out[i] = v[i];
    return out;
  };
  const nP = rowsOf("point"), bagOf = new Int32Array(nP).fill(-2), clashed = new Uint8Array(nP);
  let count = 0, first = "", firstArr = "";
  const say = (b: number): string => (b < 0 ? "a face or edge outside any bag" : `bag ${b}`);
  const use = (p: number, bag: number, who: "face" | "edge"): void => {
    if (!(p >= 0 && p < nP)) return;
    const was = bagOf[p];
    if (was === -2) { bagOf[p] = bag; return; }
    if (was === bag || clashed[p]) return;
    clashed[p] = 1;
    if (!count++) { first = `point ${p} is used by ${say(was)} and by ${say(bag)}`; firstArr = `${who}.group`; }
  };
  const eb = bagsOf("edge"), ep = arrays.has("edge.point") ? get("edge.point") : null;
  if (ep) for (let e = 0; e < eb.length; e++) { use(ep[2 * e], eb[e], "edge"); use(ep[2 * e + 1], eb[e], "edge"); }
  const fb = bagsOf("face");
  const fl = arrays.has("face.loop_end") ? get("face.loop_end") : null, lc = arrays.has("loop.corner_end") ? get("loop.corner_end") : null, cp = arrays.has("corner.point") ? get("corner.point") : null;
  if (fl && lc && cp) {
    let l = 0, c = 0;
    for (let f = 0; f < fb.length && f < fl.length; f++) {
      for (; l < fl[f] && l < lc.length; l++) { for (; c < lc[l] && c < cp.length; c++) use(cp[c], fb[f], "face"); }
    }
  }
  if (count) push(firstArr || `${users[0]}.group`, `${count} point(s) are used by two bags, or inside and outside a bag; the first: ${first}`);
}

/**
 * 面上写着的槽的代号（施工单第十八节；edited by Claude Opus 5.5 2026-11-18）：schema.ts SLOT_TABLES 里这种几何保留的每一列（faces）→
 * 有值的格里出现过的代号。省掉的列照说明铺满（每行都是那个值）；`.has` 没写 = 每格都有值。只在 checkGeometryBlock 没报毛病之后调。
 */
export function usedSlotCodes(bytes: Uint8Array, kind: string | null): Map<string, Set<number>> {
  const h = parseHeader(bytes, bytes.length), mine = geometryMine(h, kind), out = new Map<string, Set<number>>();
  const omittedOf = (n: string) => { const v = h.meta[`omitted.${n}`]; return v === undefined ? null : parseOmitted(v, `omitted.${n}`); };
  const faceRows = (): number => {
    for (const a of h.arrays.values()) if (a.name.startsWith("face.") && mine(a.name) && !a.name.endsWith(".bytes") && !a.name.endsWith(".data") && a.shape.length) return a.shape[0];
    return 0;
  };
  const values = (n: string): ArrayLike<number> | null => {
    if (h.arrays.has(n)) return tensorAt(bytes, h, n).data as Exclude<TensorData, BigInt64Array>;
    const o = omittedOf(n);
    return o ? fillOmitted(o, faceRows()).data as Exclude<TensorData, BigInt64Array> : null;
  };
  for (const { faces: array } of SLOT_TABLES) {
    if (!mine(array)) continue;
    const v = values(array);
    if (!v) continue;
    const has = mine(`${array}.has`) ? values(`${array}.has`) : null, codes = new Set<number>();
    const per = has && has.length ? Math.max(1, Math.round(v.length / has.length)) : 1;   // .has 可以是 [行]（一行几格共用一个）或者和值一样
    for (let i = 0; i < v.length; i++) if (!has || has[Math.floor(i / per)]) codes.add(v[i]);
    out.set(array, codes);
  }
  return out;
}
