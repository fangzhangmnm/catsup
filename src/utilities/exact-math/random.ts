// src/utilities/exact-math/random.ts —— 新的线里唯一的随机数来源：带种子，每台机器每一位都一样。
// created 2026-11-28 by Claude Opus 5.5（user 11-28「随机也全家统一一下」「我说的是三维仓新代码」「和之前守卫的范围一致」）。
// 算法 = mulberry32（Tommy Ettinger 公开的那一版）：只用 32 位整数的加、乘（Math.imul）、移位、异或，最后除以 2^32（精确），
//   所以同一个种子在哪个引擎上都是同一串数。仓里的测试一直在用同一个算法（test/undo-contract.ts 等各抄了一份），这里的输出和它们逐位一样。
// 不是给 GUID、口令的盐这些「必须真随机」的东西用的：那些照旧用 crypto（守卫 test/exact-math-switch.test.ts 第 25 条只拦 Math.random）。

/** 带种子的随机数：每叫一次交 [0, 1) 里的下一个数。种子按 32 位无符号整数取。 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
