// test/walk-share.ts —— 随机乱走跑多少组，只在这里定。created 2026-12-16 by Claude Opus 5.5
// user 12-16：平时提交跑少一些、完整的放后台跑，「可以，要」。起因：全套一次 80 秒、273 秒处理器时间，test/freeform-walk.test.ts 一份就占 81 秒，几个会话一起提交时互相拖。
//   平时（npm test、test:changed）= 每一段只走前几组种子（固定的几组，红了照样复现得出来）；查对不对的断言一条不少。
//   完整（node test/par.mjs --full，环境变量 WALK_FULL=1）= 全部种子，外加「真走到过几次」的门槛——组数少了凑不满次数，所以那些门槛只在完整的这一档查。
export const WALK_FULL = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.WALK_FULL === "1";
/** 这一次走哪几组：完整 = 全部；平时 = 前 quick 组。 */
export const walkSeeds = <T>(all: readonly T[], quick: number): T[] => (WALK_FULL ? [...all] : all.slice(0, quick));
/** 覆盖面的门槛（某条命令真做成过、真被拒过几次）：只在完整的这一档查。查对不对的一律照旧用 assert / eq，不许换成它。 */
export function covered(ok: boolean, what: string): void { if (WALK_FULL && !ok) throw new Error(`完整乱走里没走够：${what}`); }
