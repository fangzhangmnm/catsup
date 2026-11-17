// lib/file-format/omitted.ts —— 省掉的数组的说明：写法、读法、铺满（第 2 集刀 3 第二段甲）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单第二十节第 7 条 + 契约第三稿第三节：整列同一个值的数组可以不写，说明里留 `omitted.<数组名>`，写明类型、每行几个、那个值。
// 写法（小弟定的，报统筹）：说明的值是一段 JSON，键的先后固定：
//   {"dtype":"F64","row_shape":[3],"value":"0"}
// · dtype = F64 / I64 / I32 / U8 / BOOL（I64 第二段乙加的：整数格的列可以是 64 位，值不超过 ±2^53）；row_shape = 去掉行那一维之后的形状（一行一个数 = []，一行三个 = [3]）；
//   value = 那个值的文字（−0 写「-0」，整数的种类没有负零）。
// · 只拿到文件的人照这一条就能把数组铺回来：行数 = 同一张表里写着的数组的行数。
// 本文件只 import lib/binary-layout 的类型。

import type { Dtype, Tensor } from "../binary-layout/index.ts";

export interface Omitted {
  readonly dtype: Dtype;
  /** 去掉行那一维之后的形状：[] = 一行一个数，[3] = 一行三个。 */
  readonly rowShape: readonly number[];
  readonly value: number;
}

const DTYPES: readonly Dtype[] = ["F64", "I64", "I32", "U8", "BOOL"];

/** 说明里的数：−0 写「-0」（String(-0) 是「0」），别的照 String。 */
export const numText = (x: number): string => (Object.is(x, -0) ? "-0" : String(x));

/** 一个数在这种类型里合不合法；合法就返回它（整数的种类里 −0 就是 0）。what = 出错时说是哪一条。 */
export function parseNum(s: string, dtype: Dtype, what: string): number {
  const x = s === "-0" ? -0 : Number(s);
  if (s.trim() !== s || s === "" || !Number.isFinite(x)) throw new Error(`${what}: omitted value "${s}" is not a number`);
  if (dtype === "F64") return x;
  if (!Number.isInteger(x)) throw new Error(`${what}: omitted value "${s}" is not an integer`);
  if (dtype === "I32" && (x < -2147483648 || x > 2147483647)) throw new Error(`${what}: omitted value ${s} is out of range for I32`);
  if (dtype === "I64" && Math.abs(x) > 2 ** 53) throw new Error(`${what}: omitted value ${s} is beyond ±2^53 (kept exactly only up to there)`);
  if (dtype === "U8" && (x < 0 || x > 255)) throw new Error(`${what}: omitted value ${s} is out of range for U8`);
  if (dtype === "BOOL" && x !== 0 && x !== 1) throw new Error(`${what}: omitted value ${s} is not 0 or 1`);
  return Object.is(x, -0) ? 0 : x;   // 整数没有负零
}

/** 写成说明里的那一段文字（同样的内容同样的字节）。 */
export function omittedText(o: Omitted): string {
  return JSON.stringify({ dtype: o.dtype, row_shape: [...o.rowShape], value: numText(o.value) });
}

/** 读说明里的那一段文字。不合 = 抛 Error（what = 说是哪一条）。 */
export function parseOmitted(text: string, what: string): Omitted {
  let j: unknown;
  try { j = JSON.parse(text); } catch { throw new Error(`${what}: "${text}" is not the JSON {"dtype","row_shape","value"}`); }
  if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error(`${what}: "${text}" is not an object`);
  const o = j as Record<string, unknown>;
  const extra = Object.keys(o).filter((k) => k !== "dtype" && k !== "row_shape" && k !== "value");
  if (extra.length) throw new Error(`${what}: unknown keys ${extra.join(", ")}`);
  if (typeof o.dtype !== "string" || !(DTYPES as readonly string[]).includes(o.dtype)) throw new Error(`${what}: dtype ${JSON.stringify(o.dtype)} is not one of ${DTYPES.join(" / ")}`);
  if (!Array.isArray(o.row_shape) || !o.row_shape.every((x) => Number.isInteger(x) && x >= 1)) throw new Error(`${what}: row_shape ${JSON.stringify(o.row_shape)} is not a list of sizes of at least 1`);
  if (typeof o.value !== "string") throw new Error(`${what}: value must be written as text`);
  const dtype = o.dtype as Dtype;
  return { dtype, rowShape: o.row_shape as number[], value: parseNum(o.value, dtype, what) };
}

/** 照说明铺满 rows 行。 */
export function fillOmitted(o: Omitted, rows: number): Tensor {
  const per = o.rowShape.reduce((a, b) => a * b, 1), len = rows * per;
  if (o.dtype === "I64") {
    const d = new BigInt64Array(len);
    if (len) d.fill(BigInt(o.value));
    return { dtype: o.dtype, shape: [rows, ...o.rowShape], data: d };
  }
  const data = o.dtype === "F64" ? new Float64Array(len) : o.dtype === "I32" ? new Int32Array(len) : new Uint8Array(len);
  if (len) data.fill(o.value);
  return { dtype: o.dtype, shape: [rows, ...o.rowShape], data };
}
