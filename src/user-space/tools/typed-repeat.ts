// src/user-space/tools/typed-repeat.ts —— 打数里的份数：「量 /N」= 这个量切成 N 份，「量 *N」= 这个量重复 N 次（UX 表第 44 件）。
// created 2026-12-02 by Claude Opus 5.5。user 11-30：「/5 *5其实超级有用，然后也许这个也可以用来设置extrude, bevel的，这个一定要」；
//   / 是切成 N 份、* 是重复 N 次（讨论日记 20261130-gesture-base.md 第二十六轮）。
// 写法：量在前、份数在后（「1m/4」「30°*6」），只打份数（「/4」「*4」）= 量照鼠标。份数只认写在最后的那一段、后面跟正整数；
//   不认 Blender 的算式（「2*3」读成量 2、重复 3 次，不是 6）。英制的分数（6 1/2"）以 " 或 in 结尾，不会被认成份数。
// 各把工具里 /N、*N 是什么意思各自定（挤出 = 节、插入 = 圈、倒角 = 段数、移动 / 旋转 / 缩放 = 复制几份），这里只拆字。

/** 打字里的份数：op = 切成几份（/）还是重复几次（*）。 */
export interface TypedRepeat { readonly op: "/" | "*"; readonly n: number }
/** 拆开的结果：量的那一半（没打 = null，量照鼠标）、份数（没打 = null）。 */
export interface TypedSplit { readonly amount: string | null; readonly repeat: TypedRepeat | null }
/** 份数最多多少（和倒角的段数上限一样）。 */
export const TYPED_REPEAT_MAX = 1000;

const TAIL = /([*×/])\s*(\d*)\s*$/;

/** 把打的字拆成量和份数。份数写了一半（「1m/」）= 份数 null、error 说一句；份数是 0 或者太大 = error。 */
export function splitTypedRepeat(text: string): TypedSplit | { readonly error: string } {
  const t = text.trim();
  if (/(?:"|in)\s*$/i.test(t)) return { amount: t, repeat: null };   // 英制带分数的写法，整段都是量
  const m = TAIL.exec(t);
  if (!m) return { amount: t === "" ? null : t, repeat: null };
  const head = t.slice(0, m.index).trim(), amount = head === "" ? null : head;
  if (m[2] === "") return { error: `${m[1] === "/" ? "切成几份" : "重复几次"}：在 ${m[1]} 后面打一个数` };
  const n = Number(m[2]);
  if (!(n >= 1) || n > TYPED_REPEAT_MAX) return { error: `份数要在 1 到 ${TYPED_REPEAT_MAX} 之间` };
  return { amount, repeat: { op: m[1] === "/" ? "/" : "*", n } };
}

/** 照份数拆一个量：交回每一份多少、一共几份。/N = 量 ÷ N、N 份；*N = 量、N 份；没份数 = 量、1 份。 */
export function perStep(amount: number, repeat: TypedRepeat | null): { readonly each: number; readonly steps: number } {
  if (!repeat) return { each: amount, steps: 1 };
  return repeat.op === "/" ? { each: amount / repeat.n, steps: repeat.n } : { each: amount, steps: repeat.n };
}

/** 提示行上的那一截：「，分成 4 节」/「，每节这么多、一共 4 节」。unit = 节 / 圈 / 份。 */
export function repeatSay(repeat: TypedRepeat | null, unit: string): string {
  if (!repeat || repeat.n === 1) return "";
  return repeat.op === "/" ? `，平分成 ${repeat.n} ${unit}` : `，重复 ${repeat.n} ${unit}`;
}
