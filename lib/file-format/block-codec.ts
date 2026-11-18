// lib/file-format/block-codec.ts —— 内存里的一块（common、一棵树）→ 一份 .safetensors 的字节；一份几何的块的排法（第 2 集刀 3）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约第三稿第三节 + 第一稿第三节的写法；施工单第十二节第 7 条（省列）、第十六节「写」、第十九节第 5 条（ref. / range. 写进说明）。
// 读（decodeTablesBlock）在 table-arrays.ts：只读的路也要整块解开，不许经 lib/undo-tables（施工单第二十八节）。两边共用同一张 SPECS。
//
// 写（encodeTablesBlock）：只读表，不改表（第 62 条）。
// · 去掉空位、行号按原来的先后排紧，本块里的引用跟着换（第 25 条）。
// · 没人指着的占位行不写（第 56 条）。零行的表一个数组都不写（第 26 条）。
// · 说明：`unit.<数组>`（声明了单位的）、`ref.<数组>` = 指着的表（引用列）、`omitted.<数组>` = 省掉的数组的类型、每行的形状、那个值（omitted.ts）。
// · 数组的先后：名单用的那几个（NAMES_FIRST：place_tree.tree、entity.guid、entity.absent，按每个数的字节数从大到小）排最前面，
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
//   人的名字和程序这一次写的撞了（文件写明是人的、程序又有了这个名字的行）= 存不了，点名两边。
// 本文件只 import lib/undo-tables、lib/binary-layout 和本目录。

import type { Block, Table } from "../undo-tables/index.ts";
import { dtypeSize, writeSafetensors, type RawTensor, type Tensor, type TensorData } from "../binary-layout/index.ts";
import { NAMES_FIRST, PADDING } from "./paths.ts";
import { omittedText } from "./omitted.ts";
import { BlockFormatError, SPECS, defaultOf, geometryNamesFirst, gridDtype, guidBytes, omittable, type ArraySpec } from "./table-arrays.ts";
import { NO_CUSTOM, type BlockCustom, type CustomColumnMeta } from "./custom.ts";

export interface EncodeOptions {
  readonly what: string;
  /** 这一块里人的东西的另一半（carry 和人的表名）；没有 = 新建的块，一样也没有。 */
  readonly custom?: BlockCustom;
}

/** 内存里的一块 → .safetensors 的字节。只读，不改表。 */
export function encodeTablesBlock(p: Block, opts: EncodeOptions): Uint8Array {
  const what = opts.what;
  const et = p.tables.get("entity");
  if (!et) throw new BlockFormatError(`${what}: block ${p.id} has no entity table`);
  // 每张表的行号 → 文件里第几行（-1 = 不写）
  const remap = new Map<string, Int32Array>();
  const rows = new Map<string, number[]>();
  for (const t of p.tables.values()) {
    const keep: number[] = [];
    const absent = t.name === "entity" ? t.col("absent") : null;
    for (let r = 0; r < t.end; r++) {
      if (!t.alive(r)) continue;
      if (absent && absent[r] === 1 && t.refCount(r) === 0) continue;   // 没人指着的占位行不写（第 56 条）
      keep.push(r);
    }
    const m = new Int32Array(Math.max(1, t.end)).fill(-1);
    keep.forEach((r, i) => { m[r] = i; });
    remap.set(t.name, m);
    rows.set(t.name, keep);
  }
  const custom = opts.custom ?? NO_CUSTOM;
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
      if (c.type === "guid") {
        const d = new Uint8Array(n * 16);
        for (let k = 0; k < n; k++) d.set(guidBytes(t.guid(keep[k])), k * 16);
        tensors.set(base, { dtype: "U8", shape: [n, 16], data: d });
        continue;
      }
      if (c.type === "text") {
        const enc = new TextEncoder(), parts: Uint8Array[] = [], ends = new Int32Array(n);
        let len = 0;
        for (let k = 0; k < n; k++) { const b = enc.encode(t.text(c.name, keep[k])); parts.push(b); len += b.length; ends[k] = len; }
        const bytes = new Uint8Array(len);
        let o = 0;
        for (const b of parts) { bytes.set(b, o); o += b.length; }
        tensors.set(`${base}.bytes`, { dtype: "U8", shape: [len], data: bytes });
        tensors.set(`${base}.end`, { dtype: "I32", shape: [n], data: ends });
      } else if (c.type === "ints") {
        const ends = new Int32Array(n), flat: number[] = [];
        for (let k = 0; k < n; k++) {
          for (const x of t.ints(c.name, keep[k])) { if (!Number.isInteger(x) || x < -2147483648 || x > 2147483647) throw new BlockFormatError(`${at(k)}: ${x} is not a 32-bit integer`); flat.push(x); }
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
  return writeSafetensors(tensors, meta, { first: NAMES_FIRST, padAfterFirst: PADDING, tail: tail.map((x) => x.name) });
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
 * 写一份几何的块（整块字节；数组由调的人直接算出来，第十九节第 1 条）。这里只管排法：每个 `<表>.guid` 排最前面、万一要垫就接一个 padding，
 * 别的照官方库的排法接在后面（施工单第二十节第 1 条、第二十六节第 2 条）。省不省列、写什么说明由调的人定，结构由 checkGeometryBlock 查。
 */
export function encodeGeometryBlock(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>): Uint8Array {
  return writeSafetensors(tensors, meta, { first: geometryNamesFirst(tensors.keys()), padAfterFirst: PADDING });
}
