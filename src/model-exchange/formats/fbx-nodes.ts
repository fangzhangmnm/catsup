// src/model-exchange/formats/fbx-nodes.ts —— 二进制 FBX 的外壳：一棵带数的节点树 ↔ 字节。模型进出工单第 1 刀。created 2026-12-29 by Claude Code。
// edited 2026-12-29 by Claude Code（第 3 刀）：读的那一半。
// 这里不知道哪个节点是什么意思，那在 fbx.ts。FBX 没有公开的规范；这里的排法是 Blender 开发者 2013 年公开的那份说明里的（FBX binary file format specification）。
import type { ZipCodec } from "../../utilities/binary-layout/index.ts";
import { ExchangeError } from "../scene.ts";

/** 一个数带着它在文件里的种类：C 布尔，I 32 位整数，L 64 位整数，D 双精度，S 字，R 字节，i / d 一整列。 */
export type FbxValue =
  | { readonly t: "C"; readonly v: boolean } | { readonly t: "I"; readonly v: number } | { readonly t: "D"; readonly v: number } | { readonly t: "L"; readonly v: bigint }
  | { readonly t: "S"; readonly v: string } | { readonly t: "R"; readonly v: Uint8Array } | { readonly t: "i"; readonly v: Int32Array } | { readonly t: "d"; readonly v: Float64Array };
export interface FbxNode { readonly name: string; readonly values: readonly FbxValue[]; readonly children: readonly FbxNode[] }

export const C = (v: boolean): FbxValue => ({ t: "C", v });
export const I = (v: number): FbxValue => ({ t: "I", v });
export const L = (v: bigint): FbxValue => ({ t: "L", v });
export const D = (v: number): FbxValue => ({ t: "D", v });
export const S = (v: string): FbxValue => ({ t: "S", v });
export const R = (v: Uint8Array): FbxValue => ({ t: "R", v });
export const ints = (v: ArrayLike<number>): FbxValue => ({ t: "i", v: Int32Array.from(v) });
export const doubles = (v: ArrayLike<number>): FbxValue => ({ t: "d", v: Float64Array.from(v) });
export const node = (name: string, values: readonly FbxValue[] = [], children: readonly FbxNode[] = []): FbxNode => ({ name, values, children });

const HEAD = "Kaydara FBX Binary  \u0000\u001a\u0000", VERSION = 7400;
const hex = (s: string): Uint8Array => Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16));
/** 文件末尾两段固定的字节。文件里的 FileId、CreationTime 和头一段是配着的一组，写在 fbx.ts。 */
const FOOT_ID = hex("fabcab09d0c8d466b176fb831cf7267e"), FOOT_END = hex("f85a8c6adef5d97eece90ce3758f290b");

class Bytes {
  private _b = new Uint8Array(1 << 16);
  private _v = new DataView(this._b.buffer);
  length = 0;
  private _room(n: number): number {
    const at = this.length;
    if (at + n > this._b.length) { const b = new Uint8Array(Math.max(2 * this._b.length, at + n)); b.set(this._b); this._b = b; this._v = new DataView(b.buffer); }
    this.length = at + n;
    return at;
  }
  u8(x: number): void { const at = this._room(1); this._b[at] = x; }
  u32(x: number): void { const at = this._room(4); this._v.setUint32(at, x, true); }
  i64(x: bigint): void { const at = this._room(8); this._v.setBigInt64(at, x, true); }
  f64(x: number): void { const at = this._room(8); this._v.setFloat64(at, x, true); }
  raw(x: Uint8Array): void { const at = this._room(x.length); this._b.set(x, at); }
  zeros(n: number): void { this._room(n); }
  setU32(at: number, x: number): void { this._v.setUint32(at, x, true); }
  done(): Uint8Array { return this._b.slice(0, this.length); }
}

function put(out: Bytes, n: FbxNode): void {
  const start = out.length, name = new TextEncoder().encode(n.name);
  out.u32(0); out.u32(n.values.length); out.u32(0); out.u8(name.length); out.raw(name);
  const from = out.length;
  for (const p of n.values) {
    out.u8(p.t.charCodeAt(0));
    if (p.t === "C") out.u8(p.v ? 1 : 0);
    else if (p.t === "I") out.u32(p.v >>> 0);
    else if (p.t === "L") out.i64(p.v);
    else if (p.t === "D") out.f64(p.v);
    else if (p.t === "S" || p.t === "R") { const b = p.t === "S" ? new TextEncoder().encode(p.v) : p.v; out.u32(b.length); out.raw(b); }
    else if (p.t === "i" || p.t === "d") { out.u32(p.v.length); out.u32(0); out.u32(p.v.byteLength); out.raw(new Uint8Array(p.v.buffer, p.v.byteOffset, p.v.byteLength)); }   // 0 = 没压
  }
  out.setU32(start + 8, out.length - from);
  for (const c of n.children) put(out, c);
  if (n.children.length || !n.values.length) out.zeros(13);   // 一层写完的记号
  out.setU32(start, out.length);
}

export function writeFbxNodes(top: readonly FbxNode[]): Uint8Array {
  const out = new Bytes();
  out.raw(Uint8Array.from(HEAD, (c) => c.charCodeAt(0))); out.u32(VERSION);
  for (const n of top) put(out, n);
  out.zeros(13);
  out.raw(FOOT_ID); out.zeros(4);
  out.zeros(16 - (out.length % 16));
  out.u32(VERSION); out.zeros(120); out.raw(FOOT_END);
  return out.done();
}

const damaged = (why: string): ExchangeError => new ExchangeError("damagedFile", `fbx: ${why}`);
/** 一列里一个数几个字节。c 和 b 是一样的（布尔一格一个字节）。 */
const ELEMENT: Readonly<Record<string, number>> = { f: 4, i: 4, d: 8, l: 8, b: 1, c: 1 };

/** 字节 → 节点树。认二进制 7.0 到 7.7；文字版、更老的明说读不了。整数的种类收成 I 和 L，小数收成 D，一整列的收成 i 和 d（64 位整数的一列只有动画用，跳过）。 */
export async function readFbxNodes(b: Uint8Array, codec: ZipCodec): Promise<FbxNode[]> {
  const starts = (s: string): boolean => [...s].every((c, i) => b[i] === c.charCodeAt(0));
  if (!starts(HEAD)) {
    if (/^\s*;\s*FBX|FBXHeaderExtension/.test(new TextDecoder().decode(b.subarray(0, 1024)))) throw new ExchangeError("unsupportedFile", "fbx: text FBX");
    throw damaged("not an FBX file");
  }
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), version = v.getUint32(23, true), wide = version >= 7500, word = wide ? 8 : 4;
  if (version < 7000) throw new ExchangeError("unsupportedFile", `fbx: version ${version}`);
  const size = (o: number): number => (wide ? Number(v.getBigUint64(o, true)) : v.getUint32(o, true));

  const list = async (from: number, end: number): Promise<FbxNode[]> => {
    const out: FbxNode[] = [];
    let at = from;
    while (at + 3 * word + 1 <= end) {
      const stop = size(at), count = size(at + word), length = size(at + 2 * word), nameLength = b[at + 3 * word]!;
      if (stop === 0) break;
      const first = at + 3 * word + 1 + nameLength;
      if (stop > end || stop <= at || first + length > stop) throw damaged(`a node at ${at} runs past its parent`);
      out.push({ name: new TextDecoder().decode(b.subarray(at + 3 * word + 1, first)), values: await values(first, count, first + length), children: await list(first + length, stop) });
      at = stop;
    }
    return out;
  };
  const values = async (from: number, count: number, end: number): Promise<FbxValue[]> => {
    const out: FbxValue[] = [];
    let at = from;
    for (let i = 0; i < count; i++) {
      const t = String.fromCharCode(b[at++]!);
      if (t === "C" || t === "B") { out.push(C((b[at]! & 1) !== 0)); at += 1; }
      else if (t === "Y") { out.push(I(v.getInt16(at, true))); at += 2; }
      else if (t === "I") { out.push(I(v.getInt32(at, true))); at += 4; }
      else if (t === "F") { out.push(D(v.getFloat32(at, true))); at += 4; }
      else if (t === "D") { out.push(D(v.getFloat64(at, true))); at += 8; }
      else if (t === "L") { out.push(L(v.getBigInt64(at, true))); at += 8; }
      else if (t === "S" || t === "R") { const n = v.getUint32(at, true), d = b.subarray(at + 4, at + 4 + n); out.push(t === "S" ? S(new TextDecoder().decode(d)) : R(d)); at += 4 + n; }
      else if (ELEMENT[t]) {
        const n = v.getUint32(at, true), packed = v.getUint32(at + 4, true), bytes = v.getUint32(at + 8, true), raw = b.subarray(at + 12, at + 12 + bytes), want = n * ELEMENT[t]!;
        at += 12 + bytes;
        if (at > end) throw damaged("an array runs past its node");
        if (t === "l" || t === "b" || t === "c") { out.push(ints([])); continue; }
        let d = raw;
        if (packed) { try { d = await codec.inflateRaw(raw.subarray(2, raw.length - 4), want); } catch (e) { throw damaged(`an array does not inflate (${String(e)})`); } }   // zlib 的外壳：头两个字节、尾四个字节
        if (d.length !== want) throw damaged("an array has the wrong length");
        const a = new DataView(d.buffer, d.byteOffset, d.byteLength);
        out.push(t === "i" ? { t: "i", v: Int32Array.from({ length: n }, (_, k) => a.getInt32(4 * k, true)) } : { t: "d", v: Float64Array.from({ length: n }, (_, k) => (t === "d" ? a.getFloat64(8 * k, true) : a.getFloat32(4 * k, true))) });
      } else throw damaged(`value type "${t}"`);
      if (at > end) throw damaged("a value runs past its node");
    }
    return out;
  };
  return list(27, b.length);
}
