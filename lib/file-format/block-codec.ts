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
// 本文件只 import lib/undo-tables、lib/binary-layout 和本目录。

import type { Block } from "../undo-tables/index.ts";
import { writeSafetensors, type Tensor, type TensorData } from "../binary-layout/index.ts";
import { NAMES_FIRST, PADDING } from "./paths.ts";
import { omittedText } from "./omitted.ts";
import { BlockFormatError, SPECS, defaultOf, geometryNamesFirst, gridDtype, guidBytes, omittable, type ArraySpec } from "./table-arrays.ts";

export interface EncodeOptions { readonly what: string }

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
  const tensors = new Map<string, Tensor>();
  const meta: Record<string, string> = {};
  for (const t of p.tables.values()) {
    const keep = rows.get(t.name)!;
    const n = keep.length;
    if (n === 0) continue;   // 零行的表不写（第 26 条）
    const specs = SPECS.get(t.name);
    if (!specs) throw new BlockFormatError(`${what}: table ${t.name} is not in the contract`);
    for (const c of t.columns) {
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
  return writeSafetensors(tensors, meta, { first: NAMES_FIRST, padAfterFirst: PADDING });
}

function putFixed(tensors: Map<string, Tensor>, meta: Record<string, string>, name: string, spec: ArraySpec, data: TensorData, n: number, w: number): void {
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
