// src/utilities/binary-layout/safetensors.ts —— .safetensors 的读写（管字节的那一层，第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 原先转换工具里有一份（第二段丙 2026-11-17 删了，全仓只留这一份；转换工具本身大刀第零刀 2026-11-21 删了），写法不变：8 个字节的头长 + 一段 JSON + 裸的小端数。
// 写出来的字节只由内容决定：数组照官方库的排法——数的种类 F64 > I32 > U8 > BOOL（官方按种类的枚举倒排），同种类按名字（每个数组对齐在自己的宽度上）；
// 调的人可以点名几个数组排在最前面（first，照给的先后；契约第三稿：名单用的数组排最前，施工单第二十节第 1 条），别的照上面接在后面。
// 点名排前面的那几个之后，后面的数组不一定对齐在自己的宽度上：官方库照样读得开（安全张量的区间只要求首尾相接）；本文件的 tensorAt 一律拷一份再读，不靠对齐。edited by Claude Opus 5.5 2026-11-17
// 说明（__metadata__）为空就不写（官方库也不写），有就放在头的最前面、键按名字排；头补空格到 8 的倍数。
// 读的时候核：区间首尾相接、不重叠、正好用完；布尔只能是 0 / 1；说明只有字符串对字符串。
// 这次加的：头可以单独读（parseHeader 只要头那一段，不要后面的数据），点名取某一个数组（tensorAt）。
// 第二段乙（edited by Claude Opus 5.5 2026-11-17；提案 7.2、7.3）：加 I64（BigInt64Array；官方库排在 F64 前面，0.8.0 实测 U64 > I64 > F64 > I32 > U8 > BOOL）；
//   写的时候可以在点名排前面的那几个之后放一个全零的 U8 数组，把后面的垫到 8 的倍数（padAfterFirst），这样每个数组都从它每个数的字节数的整数倍开始。
// 第三段（edited by Claude Opus 5.5 2026-11-17；施工单第三十六、三十七节）：头里 safetensors 认的种类全收（AnyDtype）；
//   rawAt = 一个数组的字节，不解、不查（不认识的数组只拿字节，种类再怪也不绊倒读）；写的一边收 RawTensor（原样写，只查长度对不对、不查 0 / 1），
//   tail = 排在最后、照给的先后的那几个（自定义的数组照来源里原来的先后写回，施工单第三十七节第 14 条）。
// 这一层不认识表，也不认识契约。本文件不 import 任何东西。

export type Dtype = "F64" | "I64" | "I32" | "U8" | "BOOL";
/** 头里认得的种类（官方库认的全部）。解得开的只有 Dtype 那几种；别的只能按字节拿（rawAt）。 */
export type AnyDtype = Dtype | "I8" | "I16" | "U16" | "U32" | "U64" | "F16" | "BF16" | "F32" | "F8_E4M3" | "F8_E5M2";
export type TensorData = Float64Array | BigInt64Array | Int32Array | Uint8Array;
export interface Tensor { readonly dtype: Dtype; readonly shape: readonly number[]; readonly data: TensorData }
/** 原样写的数组：raw = 小端的字节（长度 = 元素数 × 每个几字节）。不解释，BOOL 也不查 0 / 1。 */
export interface RawTensor { readonly dtype: AnyDtype; readonly shape: readonly number[]; readonly raw: Uint8Array }

/** 头里写的一个数组：数据在数据段里的起止（相对数据段开头）。dtype 照文件里写的（官方的种类都认得，契约只用其中几种）。 */
export interface ArrayInfo { readonly name: string; readonly dtype: AnyDtype; readonly shape: readonly number[]; readonly begin: number; readonly end: number }
export interface SafeHeader {
  /** 头一共多少字节（8 + JSON 的长度）= 数据段从哪开始。 */
  readonly headerBytes: number;
  readonly arrays: ReadonlyMap<string, ArrayInfo>;
  readonly meta: Readonly<Record<string, string>>;
}

/** 官方库认得的种类，每个数几个字节。 */
const SIZE: Record<string, number> = { BOOL: 1, U8: 1, I8: 1, F8_E4M3: 1, F8_E5M2: 1, I16: 2, U16: 2, F16: 2, BF16: 2, I32: 4, U32: 4, F32: 4, I64: 8, U64: 8, F64: 8 };
/** 一个数几个字节（官方库认的种类；不认识 = undefined）。 */
export const dtypeSize = (d: string): number | undefined => (Object.prototype.hasOwnProperty.call(SIZE, d) ? SIZE[d] : undefined);
/** 官方库写的时候的排法：按种类的枚举倒排（0.8.0：U64 > I64 > F64 > F32 > U32 > I32 > BF16 > F16 > U16 > I16 > F8_E4M3 > F8_E5M2 > I8 > U8 > BOOL）。 */
const RANK: Record<string, number> = { BOOL: 0, U8: 1, I8: 2, F8_E5M2: 3, F8_E4M3: 4, I16: 5, U16: 6, F16: 7, BF16: 8, I32: 9, U32: 10, F32: 11, F64: 12, I64: 13, U64: 14 };
const isRaw = (t: Tensor | RawTensor): t is RawTensor => (t as RawTensor).raw !== undefined;
const count = (shape: readonly number[]): number => shape.reduce((a, b) => a * b, 1);
const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export interface WriteOptions {
  /** 排在最前面的数组（照给的先后；不在 tensors 里的跳过）。别的照官方库的排法接在后面。 */
  readonly first?: readonly string[];
  /** 给了名字：first 那几个之后放一个这个名字的 U8 全零数组，把后面的垫到 8 的倍数（用不着就不放）。 */
  readonly padAfterFirst?: string;
  /** 排在最后面的数组（照给的先后；不在 tensors 里的跳过；和 first 重了算 first 的）。 */
  readonly tail?: readonly string[];
}

export function writeSafetensors(tensors: ReadonlyMap<string, Tensor | RawTensor>, meta: Readonly<Record<string, string>>, opts?: WriteOptions): Uint8Array {
  const front = [...new Set(opts?.first ?? [])].filter((n) => tensors.has(n));
  const inFront = new Set(front);
  const back = [...new Set(opts?.tail ?? [])].filter((n) => tensors.has(n) && !inFront.has(n));
  const inBack = new Set(back);
  const rank = (n: string): number => RANK[tensors.get(n)!.dtype] ?? -1;
  const rest = [...tensors.keys()].filter((n) => !inFront.has(n) && !inBack.has(n)).sort((a, b) => rank(b) - rank(a) || byName(a, b));
  let all: ReadonlyMap<string, Tensor | RawTensor> = tensors;
  let names = [...front, ...rest, ...back];
  const padName = opts?.padAfterFirst;
  if (padName !== undefined) {
    if (tensors.has(padName)) throw new Error(`safetensors: padding name ${padName} is also an array`);
    let frontBytes = 0;
    for (const n of front) { const t = tensors.get(n)!; frontBytes += count(t.shape) * (SIZE[t.dtype] ?? 0); }
    const pad = (8 - (frontBytes % 8)) % 8;
    if (pad && rest.length + back.length) {
      const m = new Map(tensors);
      m.set(padName, { dtype: "U8", shape: [pad], data: new Uint8Array(pad) });
      all = m;
      names = [...front, padName, ...rest, ...back];
    }
  }
  const header: Record<string, unknown> = {};
  const keys = Object.keys(meta).sort(byName);
  if (keys.length) {
    const m: Record<string, string> = {};
    for (const k of keys) { if (typeof meta[k] !== "string") throw new Error(`safetensors: metadata ${k} is not a string`); m[k] = meta[k]; }
    header.__metadata__ = m;
  }
  let off = 0;
  for (const n of names) {
    const t = all.get(n)!;
    if (n === "__metadata__") throw new Error("safetensors: __metadata__ is a reserved name");
    for (const d of t.shape) if (!Number.isInteger(d) || d < 0) throw new Error(`safetensors: ${n} shape ${JSON.stringify(t.shape)} is not a list of sizes`);
    const want = count(t.shape);
    if (isRaw(t)) {
      const sz = dtypeSize(t.dtype);
      if (sz === undefined) throw new Error(`safetensors: ${n} dtype ${String(t.dtype)} is not a safetensors dtype`);
      if (!(t.raw instanceof Uint8Array) || t.raw.length !== want * sz) throw new Error(`safetensors: ${n} has ${t.raw?.length} bytes, shape ${JSON.stringify(t.shape)} of ${t.dtype} wants ${want * sz}`);
      header[n] = { dtype: t.dtype, shape: [...t.shape], data_offsets: [off, off + t.raw.length] };
      off += t.raw.length;
      continue;
    }
    if (!(t.dtype in BYTES_OF)) throw new Error(`safetensors: ${n} dtype ${String(t.dtype)} is not used by this contract`);
    if (t.data.length !== want) throw new Error(`safetensors: ${n} has ${t.data.length} values, shape ${JSON.stringify(t.shape)} wants ${want}`);
    const ok = t.dtype === "F64" ? t.data instanceof Float64Array : t.dtype === "I64" ? t.data instanceof BigInt64Array : t.dtype === "I32" ? t.data instanceof Int32Array : t.data instanceof Uint8Array;
    if (!ok) throw new Error(`safetensors: ${n} data does not match dtype ${t.dtype}`);
    if (t.dtype === "BOOL") for (let i = 0; i < t.data.length; i++) if (t.data[i] !== 0 && t.data[i] !== 1) throw new Error(`safetensors: ${n} BOOL value ${t.data[i]}`);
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
    const t = all.get(n)!;
    const b = isRaw(t) ? t.raw : new Uint8Array(t.data.buffer, t.data.byteOffset, t.data.byteLength);   // 这台机器是小端（x86 / ARM），typed array 的字节就是小端
    out.set(b, at);
    at += b.length;
  }
  return out;
}
/** 解得开的那几种（写 Tensor 时查）。 */
const BYTES_OF: Record<Dtype, number> = { F64: 8, I64: 8, I32: 4, U8: 1, BOOL: 1 };

/** 头一共多少字节：给开头 8 个字节就够。 */
export function headerSize(first8: Uint8Array): number {
  if (first8.length < 8) throw new Error("safetensors: shorter than 8 bytes");
  const hl = new DataView(first8.buffer, first8.byteOffset, 8).getBigUint64(0, true);
  if (hl > 100_000_000n) throw new Error(`safetensors: header length ${hl} is not believable`);
  return 8 + Number(hl);
}

/** 读头。bytes 至少要有 headerSize 那么长（后面的数据可以没有）；totalSize = 整个文件多长（核数据段正好用完）。 */
export function parseHeader(bytes: Uint8Array, totalSize: number): SafeHeader {
  const hb = headerSize(bytes);
  if (hb > bytes.length || hb > totalSize) throw new Error("safetensors: header longer than the file");
  let header: unknown;
  try { header = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(8, hb))); }
  catch (e) { throw new Error(`safetensors: header is not JSON (${e instanceof Error ? e.message : String(e)})`); }
  if (!header || typeof header !== "object" || Array.isArray(header)) throw new Error("safetensors: header is not an object");
  const meta: Record<string, string> = {};
  const arrays = new Map<string, ArrayInfo>();
  const spans: [number, number, string][] = [];
  for (const [k, v] of Object.entries(header as Record<string, unknown>)) {
    if (k === "__metadata__") {
      if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("safetensors: __metadata__ is not an object");
      for (const [mk, mv] of Object.entries(v as Record<string, unknown>)) { if (typeof mv !== "string") throw new Error(`safetensors: metadata ${mk} is not a string`); meta[mk] = mv; }
      continue;
    }
    const d = v as { dtype?: unknown; shape?: unknown; data_offsets?: unknown };
    if (!d || typeof d !== "object") throw new Error(`safetensors: ${k} is not an array description`);
    if (typeof d.dtype !== "string" || !(d.dtype in SIZE)) throw new Error(`safetensors: ${k} dtype ${String(d.dtype)} is not a safetensors dtype`);
    if (!Array.isArray(d.shape) || !d.shape.every((x) => Number.isInteger(x) && x >= 0)) throw new Error(`safetensors: ${k} shape is not a list of sizes`);
    if (!Array.isArray(d.data_offsets) || d.data_offsets.length !== 2 || !d.data_offsets.every((x) => Number.isInteger(x) && x >= 0)) throw new Error(`safetensors: ${k} data_offsets is not two offsets`);
    const [b, e] = d.data_offsets as number[];
    if (e - b !== count(d.shape as number[]) * SIZE[d.dtype]) throw new Error(`safetensors: ${k} span ${b}..${e} does not match its shape`);
    arrays.set(k, { name: k, dtype: d.dtype as AnyDtype, shape: d.shape as number[], begin: b, end: e });
    spans.push([b, e, k]);
  }
  spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let at = 0;
  for (const [b, e, k] of spans) { if (b !== at) throw new Error(`safetensors: ${k} starts at ${b}, expected ${at} (holes or overlaps)`); at = e; }
  if (at !== totalSize - hb) throw new Error(`safetensors: data ends at ${at}, the file has ${totalSize - hb} bytes of data`);
  return { headerBytes: hb, arrays, meta };
}

/** 取一个数组（拷一份：对齐、不和整个文件共用底层）。bytes 要有到这个数组结尾那么长。 */
export function tensorAt(bytes: Uint8Array, h: SafeHeader, name: string): Tensor {
  const a = h.arrays.get(name);
  if (!a) throw new Error(`safetensors: no array ${name}`);
  if (!(a.dtype in BYTES_OF)) throw new Error(`safetensors: ${name} dtype ${a.dtype} is not used by this contract`);
  const dtype = a.dtype as Dtype;
  if (h.headerBytes + a.end > bytes.length) throw new Error(`safetensors: ${name} is past the bytes given`);
  const raw = bytes.slice(h.headerBytes + a.begin, h.headerBytes + a.end);
  const data = dtype === "F64" ? new Float64Array(raw.buffer) : dtype === "I64" ? new BigInt64Array(raw.buffer) : dtype === "I32" ? new Int32Array(raw.buffer) : raw;
  if (dtype === "BOOL") for (let i = 0; i < data.length; i++) if (data[i] !== 0 && data[i] !== 1) throw new Error(`safetensors: ${name} BOOL value ${data[i]}`);
  return { dtype, shape: a.shape, data };
}

/** 一个数组的字节：不解、不查、不拷（subarray，和 bytes 共用底层；要留着就自己 slice）。bytes 要有到这个数组结尾那么长。 */
export function rawAt(bytes: Uint8Array, h: SafeHeader, name: string): Uint8Array {
  const a = h.arrays.get(name);
  if (!a) throw new Error(`safetensors: no array ${name}`);
  if (h.headerBytes + a.end > bytes.length) throw new Error(`safetensors: ${name} is past the bytes given`);
  return bytes.subarray(h.headerBytes + a.begin, h.headerBytes + a.end);
}

/** 整个文件读进来：头 + 每个数组。 */
export function readSafetensors(bytes: Uint8Array): { readonly header: SafeHeader; readonly tensors: ReadonlyMap<string, Tensor> } {
  const header = parseHeader(bytes, bytes.length);
  const tensors = new Map<string, Tensor>();
  for (const name of header.arrays.keys()) tensors.set(name, tensorAt(bytes, header, name));
  return { header, tensors };
}
