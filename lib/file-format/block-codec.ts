// lib/file-format/block-codec.ts —— 内存里的一块（common、一块部件）→ 一份 .safetensors 的字节；一份几何的块的排法（第 2 集刀 3）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约第三稿第三节 + 第一稿第三节的写法；施工单第十二节第 7 条（省列）、第十六节「写」、第十九节第 5 条（ref. / range. 写进说明）。
// 读（decodeTablesBlock）在 table-arrays.ts：只读的路也要整块解开，不许经 lib/undo-tables（施工单第二十八节）。两边共用同一张 SPECS。
//
// 写（encodeTablesBlock）：只读表，不改表（第 62 条）。
// · 去掉空位、排紧，本块里的引用跟着换（第 25 条）。写进去的先后照内容排（施工单第二十节第 1 条；第 3 集刀 1b，edited by Claude Opus 5.5 2026-11-18）：
//   同样的内容不管怎么改出来的，写出来的字节一样；内存里的行不动、不排（sortWritten 说怎么排）。
// · 没人指着的占位行不写（第 56 条）。零行的表一个数组都不写（第 26 条）。
// · 说明：`unit.<数组>`（声明了单位的）、`ref.<数组>` = 指着的表（引用列）、`omitted.<数组>` = 省掉的数组的类型、每行的形状、那个值（omitted.ts）。
// · 数组的先后：公共块 = 头的那几个（table-arrays.ts COMMON_FIRST，第 3 集刀 1b）排最前面；存部件的块 = 名单用的那几个（NAMES_FIRST：part 的 entity / in / of、in_layer 的 entity / layer、entity.guid、entity.absent，按每个数的字节数从大到小）排最前面，
//   后面一个 padding（U8 全零，把后面的垫到 8 的倍数；用不着就不写），别的照官方库的排法接在后面——每个数组都从它每个数的字节数的整数倍开始
//   （施工单第二十六节第 2 条、第二十七节第 11、12 条）。取名单只解开头。
// · 省列（我定的写法，报统筹）：只省「定长的数 / 真假」数组（含 `.has`），而且整列每个数都等于登记的缺省（fill，没有就是 0；
//   `.has` 的缺省是 0）。引用列不省（它的 ref. 说明要指着一个真有的数组）；文字、一串整数、GUID 不省。
// · 整数格的列（位置；声明里带 grid）照这一列自己的格子写：bits 32 = I32、64 = I64，unit.<数组> = 这一格多少米。
//   不是整数、超出 32 位（I32）/ 超出 ±2^53（I64）= 存不了，点名哪一块哪张表哪一列哪一行（第 38 条）。
//   −0 在整数格里就是 0（整数没有负零）：存成 0，读回来是 0。
// · 人的东西（第三段，edited by Claude Opus 5.5 2026-11-17；custom.ts 说怎么认）：人的列、人的表一行都没有也写（第三十七节第 6 条），
//   照来源里原来的种类、形状原样写字节（不省、不解释）；跟着行号走的引用、人的表的 entity 跟着排紧换行号；有 .has 的、有行没有值的写 .has
//   （第三十八节）；carry 里还活着的照原样写。人的数组排在程序的数组后面，照来源里原来的先后（第 14 条）。
//   名字归谁存下去读回来要不变（ownershipConflicts，第三十九节第 5 处）：程序这一次要写的名字撞上人带着的、落在文件写明是人的名字下面，
//   或者人带着程序认识的名字又没有写明是人的说明罩着 = 存不了，点名。落定那一步就拒（ProjectFile 交给 Doc 的 commitCheck），这里是最后一道。
// 本文件只 import lib/undo-tables、lib/binary-layout 和本目录。

import type { Block, Table } from "../undo-tables/index.ts";
import { dtypeSize, writeSafetensors, type RawTensor, type Tensor, type TensorData } from "../binary-layout/index.ts";
import { NAMES_FIRST, PADDING } from "./paths.ts";
import { omittedText } from "./omitted.ts";
import { ALL_SPECS, BlockFormatError, COMMON_FIRST, META_KINDS, SPECS, defaultOf, gridDtype, guidBytes, omittable, splitMeta, type ArraySpec } from "./table-arrays.ts";
import { NO_CUSTOM, type BlockCustom, type CustomColumnMeta } from "./custom.ts";
import { CUSTOM_META, isDeclaredCustom } from "./names.ts";

export interface EncodeOptions {
  readonly what: string;
  /** 这一块里人的东西的另一半（carry 和人的表名）；没有 = 新建的块，一样也没有。 */
  readonly custom?: BlockCustom;
  /** 只为量规模：给了就把这一块按归谁排花的毫秒加进 sortMs（第 3 集刀 1b，edited by Claude Opus 5.5 2026-11-18）。 */
  readonly timing?: { sortMs: number };
}

/** 内存里的一块 → .safetensors 的字节。只读，不改表。 */
export function encodeTablesBlock(p: Block, opts: EncodeOptions): Uint8Array {
  const what = opts.what;
  const et = p.tables.get("entity");
  if (!et) throw new BlockFormatError(`${what}: block ${p.id} has no entity table`);
  const clash = ownershipConflicts(p, opts.custom ?? NO_CUSTOM);
  if (clash.length) throw new BlockFormatError(`${what}: ${clash[0].detail}${clash.length > 1 ? ` (and ${clash.length - 1} more)` : ""}; nothing was written`);
  // 每张表的行号 → 文件里第几行（-1 = 不写）
  const remap = new Map<string, Int32Array>();
  const rows = new Map<string, number[]>();
  for (const t of p.tables.values()) {
    const keep: number[] = [];
    const written = writtenRow(t);
    for (let r = 0; r < t.end; r++) if (written(r)) keep.push(r);
    rows.set(t.name, keep);
  }
  const custom = opts.custom ?? NO_CUSTOM;
  const t0 = opts.timing ? performance.now() : 0;
  sortWritten(p, rows, custom, what);
  if (opts.timing) opts.timing.sortMs += performance.now() - t0;
  for (const t of p.tables.values()) {
    const m = new Int32Array(Math.max(1, t.end)).fill(-1);
    rows.get(t.name)!.forEach((r, i) => { m[r] = i; });
    remap.set(t.name, m);
  }
  const persons = new Set(custom.personTables);
  const tensors = new Map<string, Tensor | RawTensor>();
  const meta: Record<string, string> = {};
  const tail: { name: string; order: number }[] = [];
  const putCustom = (name: string, t: RawTensor, order: number) => { tensors.set(name, t); tail.push({ name, order }); };
  for (const t of p.tables.values()) {
    if (t.name === custom.carryTable) continue;
    const keep = rows.get(t.name)!;
    const n = keep.length;
    const specs = SPECS.get(t.name);
    if (!specs && !persons.has(t.name)) throw new BlockFormatError(`${what}: table ${t.name} is not in the contract`);
    for (const c of t.columns) {
      const cm = c.meta?.custom as CustomColumnMeta | undefined;
      if (cm) { writeCustomColumn(t, c.name, c.width ?? 1, c.optional === true, c.ref, cm, keep, remap, meta, putCustom, what); continue; }
      if (!specs) throw new BlockFormatError(`${what}: the person's table ${t.name} has a column ${c.name} that is not the person's`);
      if (n === 0) continue;   // 程序自己的表零行不写（第 26 条）
      const base = `${t.name}.${c.name}`;
      const at = (k: number) => `${what} table ${t.name} column ${c.name} row ${keep[k]}`;
      // 可选的 GUID / 文本 / 整数串（刀 5 乙，edited by Claude Opus 5.5 2026-11-17：第四稿 definition.file 是第一个可选的文本列）：没有的格写空、另写 .has
      const hasOf = c.optional && (c.type === "guid" || c.type === "text" || c.type === "ints") ? t.has(c.name) : null;
      const absentAt = (k: number): boolean => hasOf !== null && hasOf[keep[k]] === 0;
      if (hasOf) {
        const h = new Uint8Array(n);
        for (let k = 0; k < n; k++) h[k] = hasOf[keep[k]];
        putFixed(tensors, meta, `${base}.has`, specs.get(`${base}.has`)!, h, n, 1);
      }
      if (c.type === "guid") {
        const d = new Uint8Array(n * 16);   // 声明出来的 GUID 列（imports.remote_guid 等）照列取，不是这一行自己的身份
        for (let k = 0; k < n; k++) if (!absentAt(k)) d.set(guidBytes(t.guidAt(c.name, keep[k])), k * 16);
        tensors.set(base, { dtype: "U8", shape: [n, 16], data: d });
        continue;
      }
      if (c.type === "text") {
        const enc = new TextEncoder(), parts: Uint8Array[] = [], ends = new Int32Array(n);
        let len = 0;
        for (let k = 0; k < n; k++) { const b = absentAt(k) ? new Uint8Array(0) : enc.encode(t.text(c.name, keep[k])); parts.push(b); len += b.length; ends[k] = len; }
        const bytes = new Uint8Array(len);
        let o = 0;
        for (const b of parts) { bytes.set(b, o); o += b.length; }
        tensors.set(`${base}.bytes`, { dtype: "U8", shape: [len], data: bytes });
        tensors.set(`${base}.end`, { dtype: "I32", shape: [n], data: ends });
      } else if (c.type === "ints") {
        const ends = new Int32Array(n), flat: number[] = [];
        for (let k = 0; k < n; k++) {
          if (!absentAt(k)) for (const x of t.ints(c.name, keep[k])) { if (!Number.isInteger(x) || x < -2147483648 || x > 2147483647) throw new BlockFormatError(`${at(k)}: ${x} is not a 32-bit integer`); flat.push(x); }
          ends[k] = flat.length;
        }
        tensors.set(`${base}.data`, { dtype: "I32", shape: [flat.length], data: Int32Array.from(flat) });
        tensors.set(`${base}.end`, { dtype: "I32", shape: [n], data: ends });
        if (c.unit) meta[`unit.${base}.data`] = c.unit;
      } else {
        const w = c.width ?? 1, src = t.col(c.name), has = c.optional ? t.has(c.name) : null;
        const grid = c.grid ? t.grid(c.name)! : null;   // 这一列自己的格子（装进来的 = 文件里的）
        const spec0 = specs.get(base)!;
        const spec: ArraySpec = grid ? { ...spec0, dtype: gridDtype(grid.bits) } : spec0;
        const target = c.ref !== undefined ? remap.get(c.ref)! : null;
        const vals = new Float64Array(n * w);
        for (let k = 0; k < n; k++) {
          const r = keep[k];
          if (has && has[r] === 0) continue;   // 没有的格写 0
          for (let j = 0; j < w; j++) {
            let x = src[r * w + j];
            if (target) {
              const y = x >= 0 && x < target.length ? target[x] : -1;
              if (y < 0) throw new BlockFormatError(`${at(k)}: points at row ${x} of ${c.ref}, which is not written (dead row)`);
              x = y;
            } else if (grid) {
              const ok = Number.isInteger(x) && (grid.bits === 32 ? x >= -2147483648 && x <= 2147483647 : Math.abs(x) <= 2 ** 53);
              if (!ok) throw new BlockFormatError(`${at(k)}: ${x} is not ${grid.bits === 32 ? "a 32-bit integer" : "an integer within ±2^53"}; this column is written as integer cells of ${grid.unit}`);
              if (Object.is(x, -0)) x = 0;
            }
            vals[k * w + j] = x;
          }
        }
        const out: TensorData = spec.dtype === "F64" ? vals : spec.dtype === "I64" ? BigInt64Array.from(vals, (x) => BigInt(x)) : spec.dtype === "I32" ? Int32Array.from(vals) : Uint8Array.from(vals);
        putFixed(tensors, meta, base, spec, out, n, w);
        if (has) {
          const h = new Uint8Array(n);
          for (let k = 0; k < n; k++) h[k] = has[keep[k]];
          putFixed(tensors, meta, `${base}.has`, specs.get(`${base}.has`)!, h, n, 1);
        }
        if (c.ref !== undefined) meta[`ref.${base}`] = c.ref;
        if (grid) meta[`unit.${base}`] = grid.unit;
        else if (c.unit) meta[`unit.${base}`] = c.unit;
      }
    }
  }
  // 原样带着的：carry 里还活着的那几行
  const ct = p.tables.get(custom.carryTable);
  if (ct) for (const r of rows.get(ct.name)!) {
    const x = custom.carry[r];
    if (!x) throw new BlockFormatError(`${what}: row ${r} of ${ct.name} has nothing carried`);
    if (x.kind === "array") {
      if (tensors.has(x.name)) throw new BlockFormatError(`${what}: the person's array ${x.name} (carried as written) has the same name as an array the program writes now; nothing was written`);
      putCustom(x.name, { dtype: x.dtype, shape: x.shape, raw: x.raw }, x.order);
    } else {
      if (meta[x.key] !== undefined) throw new BlockFormatError(`${what}: the carried metadata ${x.key} has the same key as metadata the program writes now; nothing was written`);
      meta[x.key] = x.value;
    }
  }
  tail.sort((a, b) => a.order - b.order || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return writeSafetensors(tensors, meta, { first: p.kind === "common" ? COMMON_FIRST : NAMES_FIRST, padAfterFirst: PADDING, tail: tail.map((x) => x.name) });
}

/**
 * 写进文件的行照内容排（施工单第二十节第 1 条；第 3 集刀 1b，edited by Claude Opus 5.5 2026-11-18）。要的是：同样的内容不管怎么改出来的，写出来的字节一样。
 * · entity：存部件的块先按「这个部件在哪个定义里」（part.in 指着的那一行的 GUID）分到一起，不是部件的行（占位行）组是空的、排在最前；
 *   同一组里按自己的 GUID。common 只按 GUID。
 * · 别的程序的表（属性表、明细表）：先按归谁（entity 排好以后的行号），同一个主人里面照契约里列的先后逐列比——引用列比它指着的那一行排好以后的行号，
 *   可以没有的列没有值的排在有值的前面，数照大小（-0 在 0 前面，NaN 在最后），文字、GUID 照字面，一串整数逐个比。
 *   属性表一个实体最多一行（第二行 = duplicate-property），只看 entity 就定了；明细同一个主人里面：槽按代号（槽表 entity 后面第一列），参考线这些照它们的值。
 *   比到最后都一样的两行，程序的列一模一样，谁先谁后写出来的字节一样；只有程序的表上带着人的列、而两行人的列不一样时才分不出先后（人的列不参加比）。
 * · 人的表、带着的 carry 照原来的先后：不认识的东西不替人排。
 * 排的是 rows（每张表要写的行），内存里的表一行都不动。
 */
function sortWritten(p: Block, rows: Map<string, number[]>, custom: BlockCustom, what: string): void {
  const et = p.tables.get("entity")!;
  const ek = rows.get("entity")!;
  const id: string[] = [], group: string[] = [];
  for (const r of ek) { id[r] = et.guid(r); group[r] = ""; }
  const pt = p.kind === "parts" ? p.tables.get("part") : undefined;
  if (pt) { const pe = pt.col("entity"), pin = pt.col("in"); for (const r of rows.get("part")!) if (group[pe[r]] !== undefined) group[pe[r]] = et.guid(pin[r]); }
  ek.sort((a, b) => cmpText(group[a], group[b]) || cmpText(id[a], id[b]));
  const eNew = new Int32Array(Math.max(1, et.end)).fill(-1);
  ek.forEach((r, i) => { eNew[r] = i; });
  const persons = new Set(custom.personTables);
  for (const t of p.tables.values()) {
    if (t.name === "entity" || t.name === custom.carryTable || persons.has(t.name) || !SPECS.has(t.name)) continue;
    const keep = rows.get(t.name)!;
    if (keep.length > 1) keep.sort(rowOrder(t, eNew, what));
  }
}
const cmpText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** 数的全序：照大小；-0 在 0 前面；NaN 在最后（两个 NaN 算一样）。 */
function cmpNum(x: number, y: number): number {
  if (x < y) return -1;
  if (x > y) return 1;
  if (x === y) return Object.is(x, y) ? 0 : Object.is(x, -0) ? -1 : 1;
  return Number.isNaN(x) ? (Number.isNaN(y) ? 0 : 1) : -1;
}
/** 一张程序的表的两行照契约里列的先后逐列比（sortWritten）。引用只有指着 entity 的（现在的契约就是这样）；指着别的表 = 程序的毛病，明说。 */
function rowOrder(t: Table, eNew: Int32Array, what: string): (a: number, b: number) => number {
  const cmps: ((a: number, b: number) => number)[] = [];
  for (const c of t.columns) {
    if (c.meta?.custom) continue;
    const name = c.name;
    let f: (a: number, b: number) => number;
    if (c.type === "guid") f = (a, b) => cmpText(t.guidAt(name, a), t.guidAt(name, b));
    else if (c.type === "text") f = (a, b) => cmpText(t.text(name, a), t.text(name, b));
    else if (c.type === "ints") f = (a, b) => {
      const x = t.ints(name, a), y = t.ints(name, b);
      for (let j = 0; j < Math.min(x.length, y.length); j++) { const d = cmpNum(x[j], y[j]); if (d) return d; }
      return x.length - y.length;
    };
    else {
      if (c.ref !== undefined && c.ref !== "entity") throw new BlockFormatError(`${what}: ${t.name}.${name} points into ${c.ref}; only references into entity can be sorted (a program bug)`);
      const v = t.col(name), w = c.width ?? 1, ref = c.ref !== undefined;
      f = (a, b) => {
        for (let j = 0; j < w; j++) {
          const x = v[a * w + j], y = v[b * w + j];
          const d = ref ? cmpNum(eNew[x] ?? -1, eNew[y] ?? -1) : cmpNum(x, y);
          if (d) return d;
        }
        return 0;
      };
    }
    if (c.optional) { const has = t.has(name); cmps.push((a, b) => (has[a] - has[b]) || (has[a] ? f(a, b) : 0)); }
    else cmps.push(f);
  }
  return (a, b) => { for (const f of cmps) { const d = f(a, b); if (d) return d; } return 0; };
}

/** 这张表的第 r 行写不写进文件：活着的写；没人指着的占位行不写（第 56 条）。编码和下面的名字检查共用这一条。 */
function writtenRow(t: Table): (r: number) => boolean {
  const absent = t.name === "entity" ? t.col("absent") : null;
  return (r) => t.alive(r) && !(absent && absent[r] === 1 && t.refCount(r) === 0);
}

/** 名字归谁存下去读回来会变的一处（第三十九节第 5 处）。table / row：程序的表和让它要写这个名字的第一行；人那边的 = carry 表和那一样的行。 */
export interface OwnershipConflict { readonly name: string; readonly table: string; readonly row: number; readonly detail: string }

/**
 * 存下去再读回来，每个名字还归原来那一边吗（第三十九节第 5 处；名字的规矩在 names.ts）。三种不行：
 * ① 程序这一次要写的名字（有要写的行的程序的表，它的每一个数组，写成数组或者写成 omitted. 都算），人带着同名的数组或说这个数组的说明（ref. / unit. / range. / omitted.）；
 * ② 程序要写的名字落在文件写明是人的名字（custom.<名字>）下面：读回来会归人；
 * ③ 人带着程序认识的数组名、或说它的那几种说明，又没有写明是人的说明罩着（比如那条说明被删了）：读回来会归程序。
 * 只看名字和哪些表有要写的行，不看值。装的时候不会有（读的时候就是照这个分的），只有之后的改动造得出来。
 */
export function ownershipConflicts(p: Block, custom: BlockCustom): OwnershipConflict[] {
  const carry = p.tables.get(custom.carryTable);
  if (!carry) return [];
  const arrays = new Map<string, number>(), about = new Map<string, { key: string; row: number }>(), declared: string[] = [];
  for (let r = 0; r < carry.end; r++) {
    const x = custom.carry[r];
    if (!x || !carry.alive(r)) continue;
    if (x.kind === "array") { arrays.set(x.name, r); continue; }
    if (x.key.startsWith(`${CUSTOM_META}.`) && x.key.length > CUSTOM_META.length + 1) { declared.push(x.key.slice(CUSTOM_META.length + 1)); continue; }
    const m = splitMeta(x.key);
    if (m && META_KINDS.includes(m.kind) && !about.has(m.arr)) about.set(m.arr, { key: x.key, row: r });
  }
  if (!arrays.size && !about.size && !declared.length) return [];
  const out: OwnershipConflict[] = [];
  const fix = "rename the person's one first, or drop it (custom() lists it)";
  for (const t of p.tables.values()) {
    const specs = SPECS.get(t.name);
    if (!specs) continue;
    const written = writtenRow(t);
    let row = -1;
    for (let r = 0; r < t.end; r++) if (written(r)) { row = r; break; }
    if (row < 0) continue;   // 零行的程序的表不写（第 26 条）
    for (const name of specs.keys()) {
      const a = about.get(name);
      const why = arrays.has(name) ? `the person's array ${name} (carried as written) has this very name`
        : a ? `the person's metadata ${a.key} (carried as written) is about an array of this name`
        : isDeclaredCustom(declared, name) ? `the file declares ${declared.find((d) => name === d || name.startsWith(`${d}.`))} the person's (custom.), so read back it would be the person's`
        : null;
      if (why) out.push({ name, table: t.name, row, detail: `the program now writes ${name} (table ${t.name} has row ${row}), but ${why}; ${fix}` });
    }
  }
  const unguarded = "the program knows this name and no custom. declaration covers it any more, so read back it would be the program's";
  for (const [name, r] of arrays) if (ALL_SPECS.has(name) && !isDeclaredCustom(declared, name)) out.push({ name, table: custom.carryTable, row: r, detail: `the person's array ${name}: ${unguarded}; drop it too, or keep the declaration` });
  for (const [arr, a] of about) if (ALL_SPECS.has(arr) && !isDeclaredCustom(declared, arr)) out.push({ name: a.key, table: custom.carryTable, row: a.row, detail: `the person's metadata ${a.key} is about ${arr}: ${unguarded}; drop it too, or keep the declaration` });
  return out;
}

/** 人带着的东西里有没有可能和程序的名字撞的（写明是人的名字罩着程序认识的名字、带着程序认识的数组名或说它的说明）。装的时候算一次：人的东西只会变少。 */
export function customMayClash(custom: BlockCustom): boolean {
  const reserved = [...ALL_SPECS.keys()];
  for (const x of custom.carry) {
    if (x.kind === "array") { if (ALL_SPECS.has(x.name)) return true; continue; }
    if (x.key.startsWith(`${CUSTOM_META}.`)) { const d = x.key.slice(CUSTOM_META.length + 1); if (d && reserved.some((n) => n === d || n.startsWith(`${d}.`))) return true; continue; }
    const m = splitMeta(x.key);
    if (m && META_KINDS.includes(m.kind) && ALL_SPECS.has(m.arr)) return true;
  }
  return false;
}

/** 一列人的：照来源里的写法原样写回（只写要写的行；引用和 entity 换成排紧以后的行号）。 */
function writeCustomColumn(t: Table, col: string, width: number, optional: boolean, ref: string | undefined, cm: CustomColumnMeta, keep: readonly number[], remap: ReadonlyMap<string, Int32Array>,
  meta: Record<string, string>, put: (name: string, t: RawTensor, order: number) => void, what: string): void {
  const n = keep.length, file = cm.file;
  const at = (k: number) => `${what} table ${t.name} column ${col} row ${keep[k]}`;
  const ord = (suffix: string) => cm.orders[suffix] ?? (cm.orders[""] ?? 0) + 0.25;   // 新长出来的 .has 紧跟在本身后面
  const hasOut = (): Uint8Array | null => {
    if (!optional) return null;
    const has = t.has(col), h = new Uint8Array(n);
    let missing = false;
    for (let k = 0; k < n; k++) { h[k] = has[keep[k]]; if (!h[k]) missing = true; }
    return cm.hadHas || missing ? h : null;
  };
  if (cm.form === "var") {
    const size = dtypeSize(cm.dtype);
    const item = cm.rowShape.reduce((p, q) => p * q, 1) * (size ?? 0);
    if (!item) throw new BlockFormatError(`${what}: ${file} has items of no bytes`);
    const cells: Uint8Array[] = [], ends = new Int32Array(n);
    let len = 0;
    for (let k = 0; k < n; k++) {
      const b = t.bytesAt(col, keep[k]);
      if (b.length % item) throw new BlockFormatError(`${at(k)}: ${b.length} bytes is not a whole number of ${item}-byte items of ${file}`);
      cells.push(b); len += b.length; ends[k] = len / item;
    }
    const data = new Uint8Array(len);
    let o = 0;
    for (const b of cells) { data.set(b, o); o += b.length; }
    const part = cm.varPart ?? "data";
    put(`${file}.end`, { dtype: "I32", shape: [n], raw: new Uint8Array(ends.buffer) }, ord("end"));
    put(`${file}.${part}`, { dtype: cm.dtype, shape: [len / item, ...cm.rowShape], raw: data }, ord(part));
    return;
  }
  if (cm.form === "fixed") {
    const src = t.col(col), out = new Uint8Array(n * width);   // u8 列：每行 width 个字节
    for (let k = 0; k < n; k++) for (let j = 0, at = keep[k] * width; j < width; j++) out[k * width + j] = src[at + j];
    put(file, { dtype: cm.dtype, shape: [n, ...cm.rowShape], raw: out }, ord(""));
    const h = hasOut();
    if (h) put(`${file}.has`, { dtype: "BOOL", shape: [n], raw: h }, ord("has"));
    return;
  }
  // ref / hook：行号换成排紧以后的
  const target = remap.get(cm.form === "hook" ? "entity" : ref!)!, src = t.col(col), has = optional ? t.has(col) : null;
  const out = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    if (has && has[keep[k]] === 0) continue;   // 没有值的格写 0
    const x = src[keep[k]], y = x >= 0 && x < target.length ? target[x] : -1;
    if (y < 0) throw new BlockFormatError(`${at(k)}: points at row ${x} of ${cm.form === "hook" ? "entity" : ref}, which is not written (dead row)`);
    out[k] = y;
  }
  put(file, { dtype: "I32", shape: [n], raw: new Uint8Array(out.buffer) }, ord(""));
  if (cm.form === "ref") {
    const h = hasOut();
    if (h) put(`${file}.has`, { dtype: "BOOL", shape: [n], raw: h }, ord("has"));
    meta[`ref.${file}`] = ref!;
  } else if (cm.refMeta) meta[`ref.${file}`] = "entity";
}

function putFixed(tensors: Map<string, Tensor | RawTensor>, meta: Record<string, string>, name: string, spec: ArraySpec, data: TensorData, n: number, w: number): void {
  if (omittable(spec)) {
    const d = defaultOf(spec);
    let all = true;
    if (data instanceof BigInt64Array) { const b = BigInt(d); for (let i = 0; i < data.length; i++) if (data[i] !== b) { all = false; break; } }
    else for (let i = 0; i < data.length; i++) if (!Object.is(data[i], d)) { all = false; break; }
    if (all) { meta[`omitted.${name}`] = omittedText({ dtype: spec.dtype, rowShape: w === 1 ? [] : [w], value: d }); return; }
  }
  tensors.set(name, { dtype: spec.dtype, shape: w === 1 ? [n] : [n, w], data });
}

// ───────────── 几何的块 ─────────────

/**
 * 写一份几何的块（整块字节；数组由调的人直接算出来，第十九节第 1 条）。这里只管排法：照官方库的排法（施工单第二十节第 1 条）。
 * 以前 `<表>.guid` 排最前（名单只解开头）；施工单第十八节起几何的块不指着外面，没有要排前的了（edited by Claude Opus 5.5 2026-11-18）。
 * 省不省列、写什么说明由调的人定，结构由 checkGeometryBlock 查。
 */
export function encodeGeometryBlock(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>): Uint8Array {
  return writeSafetensors(tensors, meta);
}
