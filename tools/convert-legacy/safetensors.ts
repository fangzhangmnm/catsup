// tools/convert-legacy/safetensors.ts —— 只给转换工具用的 .safetensors 读写（契约稿第三节：8 个字节的头长 + 一段 JSON + 裸的小端数）。
// 写出来的字节只由内容决定：数组照官方库的排法——数的种类 F64 > I32 > U8 > BOOL（官方按种类的枚举倒排），同种类按名字（这样每个数组都对齐在自己的宽度上）；
// 说明（__metadata__）为空就不写（官方库也不写），有就放在头的最前面、键按名字排（官方库键的先后不固定，这里固定下来）；头补空格到 8 的倍数。读的时候核：区间首尾相接、不重叠、正好用完；布尔只能是 0 / 1。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）

export type Dtype = "F64" | "I32" | "U8" | "BOOL";
export type TensorData = Float64Array | Int32Array | Uint8Array;
export interface Tensor { readonly dtype: Dtype; readonly shape: readonly number[]; readonly data: TensorData }
export interface SafeFile { readonly tensors: ReadonlyMap<string, Tensor>; readonly meta: Readonly<Record<string, string>> }

const SIZE: Record<Dtype, number> = { F64: 8, I32: 4, U8: 1, BOOL: 1 };
const RANK: Record<Dtype, number> = { F64: 3, I32: 2, U8: 1, BOOL: 0 };   // 官方 Dtype 枚举里的先后（BOOL < U8 < I32 < F64）
const count = (shape: readonly number[]): number => shape.reduce((a, b) => a * b, 1);
const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function writeSafetensors(tensors: ReadonlyMap<string, Tensor>, meta: Readonly<Record<string, string>>): Uint8Array {
  const names = [...tensors.keys()].sort((a, b) => RANK[tensors.get(b)!.dtype] - RANK[tensors.get(a)!.dtype] || byName(a, b));
  const header: Record<string, unknown> = {};
  const keys = Object.keys(meta).sort(byName);
  if (keys.length) { const m: Record<string, string> = {}; for (const k of keys) m[k] = meta[k]; header.__metadata__ = m; }
  let off = 0;
  for (const n of names) {
    const t = tensors.get(n)!;
    if (n === "__metadata__") throw new Error("safetensors: reserved name");
    const want = count(t.shape);
    if (t.data.length !== want) throw new Error(`safetensors: ${n} has ${t.data.length} values, shape ${JSON.stringify(t.shape)} wants ${want}`);
    if (t.dtype === "BOOL") for (const v of t.data) if (v !== 0 && v !== 1) throw new Error(`safetensors: ${n} BOOL value ${v}`);
    const len = want * SIZE[t.dtype];
    header[n] = { dtype: t.dtype, shape: [...t.shape], data_offsets: [off, off + len] };
    off += len;
  }
  let json = new TextEncoder().encode(JSON.stringify(header));
  const pad = (8 - (json.length % 8)) % 8;
  if (pad) { const j = new Uint8Array(json.length + pad); j.set(json); j.fill(0x20, json.length); json = j; }
  const out = new Uint8Array(8 + json.length + off);
  new DataView(out.buffer).setBigUint64(0, BigInt(json.length), true);
  out.set(json, 8);
  let at = 8 + json.length;
  for (const n of names) {
    const t = tensors.get(n)!;
    out.set(new Uint8Array(t.data.buffer, t.data.byteOffset, t.data.byteLength), at);   // 这台机器是小端（x86 / ARM），typed array 的字节就是小端
    at += t.data.byteLength;
  }
  return out;
}

export function readSafetensors(bytes: Uint8Array): SafeFile {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const hl = Number(dv.getBigUint64(0, true));
  if (8 + hl > bytes.length) throw new Error("safetensors: header longer than the file");
  const header = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(8, 8 + hl))) as Record<string, unknown>;
  const base = 8 + hl, total = bytes.length - base;
  const meta: Record<string, string> = {};
  const spans: [number, number, string][] = [];
  const tensors = new Map<string, Tensor>();
  for (const [k, v] of Object.entries(header)) {
    if (k === "__metadata__") { for (const [mk, mv] of Object.entries(v as Record<string, unknown>)) { if (typeof mv !== "string") throw new Error(`safetensors: metadata ${mk} is not a string`); meta[mk] = mv; } continue; }
    const d = v as { dtype: string; shape: number[]; data_offsets: [number, number] };
    if (!(d.dtype in SIZE)) throw new Error(`safetensors: ${k} dtype ${d.dtype} not used by this contract`);
    const dtype = d.dtype as Dtype, [b, e] = d.data_offsets;
    if (e - b !== count(d.shape) * SIZE[dtype]) throw new Error(`safetensors: ${k} span ${b}..${e} does not match shape`);
    spans.push([b, e, k]);
    const raw = bytes.slice(base + b, base + e);   // 拷一份：对齐、不和整包共用底层
    const data = dtype === "F64" ? new Float64Array(raw.buffer) : dtype === "I32" ? new Int32Array(raw.buffer) : raw;
    if (dtype === "BOOL") for (const x of data) if (x !== 0 && x !== 1) throw new Error(`safetensors: ${k} BOOL value ${x}`);
    tensors.set(k, { dtype, shape: d.shape, data });
  }
  spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let at = 0;
  for (const [b, e, k] of spans) { if (b !== at) throw new Error(`safetensors: ${k} starts at ${b}, expected ${at} (holes or overlaps)`); at = e; }
  if (at !== total) throw new Error(`safetensors: data ends at ${at}, file has ${total}`);
  return { tensors, meta };
}
