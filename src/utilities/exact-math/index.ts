// src/utilities/exact-math/index.ts —— 数学小库的口（第六刀之五，施工单 ai-docs/20261121-knife6e-math-switch-boxing-workorder.md 第一节）。别处用数学函数只许从这里拿。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀之五）。
// 同一组名字，两份来源，加载的那一刻看一次 globalThis.EXACT_MATH_SOURCE 挑一份，之后不变：
//   没有这个名字 / "exact" = 自己写的那一份（./exact.ts，每台机器每一位都一样）；"native" = 引擎自带的 Math（快，各家引擎可以不一样）；别的值 = 加载时抛。
// "native" 时「每台机器每一位都一样」不成立：两种来源算出来的位可以不一样，混着用，命令重放会对不上。这个开关是量快慢的工具，不进文件、不是用户的设置。
// "native" 时 hypot 就是 Math.hypot：第三个参数明着传 undefined 会交 NaN（exact 当 0）；只传两个参数两边一样。
// 口上的名字都是加载时绑死的常数，类型照抄 exact.ts（typeof）（就是那个函数对象本身，不包一层），每次调用没有判断、没有多一层调用。这个文件里不许有函数体（守卫第 24 条）。
import * as E from "./exact.ts";

const asked: unknown = (globalThis as { EXACT_MATH_SOURCE?: unknown }).EXACT_MATH_SOURCE;
if (asked !== undefined && asked !== "exact" && asked !== "native") {
  throw new Error(`EXACT_MATH_SOURCE must be "exact" or "native" (or unset), got ${typeof asked === "string" ? JSON.stringify(asked) : String(asked)}`);
}
/** 现在用的是哪一份。"exact" = 自己的那一份；"native" = 引擎自带的 Math。加载时定一次，之后不变。 */
export const mathSource: "exact" | "native" = asked === "native" ? "native" : "exact";
const N = mathSource === "native";

export const sin: typeof E.sin = N ? Math.sin : E.sin;
export const cos: typeof E.cos = N ? Math.cos : E.cos;
export const atan2: typeof E.atan2 = N ? Math.atan2 : E.atan2;
export const asin: typeof E.asin = N ? Math.asin : E.asin;
export const acos: typeof E.acos = N ? Math.acos : E.acos;
export const atan: typeof E.atan = N ? Math.atan : E.atan;
export const tan: typeof E.tan = N ? Math.tan : E.tan;
export const exp: typeof E.exp = N ? Math.exp : E.exp;
export const log: typeof E.log = N ? Math.log : E.log;
export const hypot: typeof E.hypot = N ? (Math.hypot as typeof E.hypot) : E.hypot;   // as 只是给 TS 的类型（Math.hypot 写成剩余参数），对象还是它本身
export const log2: typeof E.log2 = N ? Math.log2 : E.log2;
export const log10: typeof E.log10 = N ? Math.log10 : E.log10;
export const cbrt: typeof E.cbrt = N ? Math.cbrt : E.cbrt;
export const expm1: typeof E.expm1 = N ? Math.expm1 : E.expm1;
export const log1p: typeof E.log1p = N ? Math.log1p : E.log1p;
export const sinh: typeof E.sinh = N ? Math.sinh : E.sinh;
export const cosh: typeof E.cosh = N ? Math.cosh : E.cosh;
export const tanh: typeof E.tanh = N ? Math.tanh : E.tanh;
export const asinh: typeof E.asinh = N ? Math.asinh : E.asinh;
export const acosh: typeof E.acosh = N ? Math.acosh : E.acosh;
export const atanh: typeof E.atanh = N ? Math.atanh : E.atanh;
export const pow: typeof E.pow = N ? Math.pow : E.pow;
