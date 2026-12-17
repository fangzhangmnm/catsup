// src/utilities/tip-coverage/index.ts —— 笔尖的标准答案：一格的一个位置对一颗笔尖吃多少，一笔之内怎么攒。
// created 2026-12-09 by Claude Fable 5.2（绘制工单第 7 刀探路；口的出处 = ai-docs/20261209-paint-kernel-architecture-proposal.md 第五节）。
// edited 2026-12-17 by Claude Opus 5.5（绘制返工工单第 27 刀）：交一格一格的函数（tipEats、accumulate），不再收一批格的单子；定义一个字没变。
//   整批的写法（一批格 × 一串笔尖）只剩对照用，住 test/tip-coverage-kit.ts，叫的也是这里的两个函数。
// 小库：纯函数，Node 里能跑。不认识元婴、UV、图、画画内核；只 import 不到任何东西。
//
// 这一页是定义。显卡版（用户态写、总接线递给绘制系统）要和它逐位一样，所以定义照「显卡上每一步都算得一模一样」来写：
//
//   进来的数只在两处用小数：
//     ① 一格的位置、一颗笔尖的球心各取成 32 位小数（Math.fround）；
//     ② 位置减球心（一次 32 位小数的减法）；差的大小超过这颗笔尖的 reach（半径的两倍，32 位小数）= 不吃；
//        不然乘上这颗笔尖的倍数 2^e，截成整数（往零截）。
//        倍数是 2 的整数次幂：乘它不舍入，所以先减后乘、合成一步乘加，结果都一样。先比 reach 再乘，所以乘出来的数不会溢出。
//   之后全是整数（都在 32 位以内）：距离的平方、开方（往下取整）、笔尖边缘的曲线、乘浓度、一笔之内怎么攒。
//   整数的加减乘、整数除法、移位在哪种机器上都一样，所以两份不靠「小数恰好舍入成一样」来对上。
//
//   每颗笔尖自己的整数由 CPU 算一次（prepareTips），标准答案和显卡版用同一份：
//     e      让半径 × 2^e 落在 [16384, 32768)；
//     radius = 半径 × 2^e 往下取整（这颗笔尖的长度单位 = 半径的一万六千分之一到三万二千分之一）；
//     core   = 硬芯（硬度夹在 0–0.999 之间 × radius，往下取整；和二维笔尖同一个夹法）；
//     alpha  = 浓度 × 32768 四舍五入。
//
//   一格对一颗笔尖吃多少（0–32768 的整数，32768 = 吃满）：
//     n = 三个方向上的差（上面 ② 的整数）；有一个方向上 |n| ≥ radius = 不吃；d2 = n·n；d2 ≥ radius² = 不吃。
//     像素笔（pixel）：吃 alpha。
//     叫的人点名「这颗笔尖一定吃到这一格」：吃 alpha，不看位置，不用叫 tipEats（texel 的映射第 6 刀，2026-12-16 Claude Opus 5.5：像素笔落在哪一格，那一格一定画上）。
//     别的：s = d2 开方往下取整；s ≤ core = 1；不然 u = (s − core) / (radius − core)，吃 1 − u²(3 − 2u)（和二维笔尖 stampFalloff 同一条曲线，定点 15 位）；再乘 alpha。
//   一格有几个位置（mirror 的两半共用一格）= 每颗笔尖对它取吃得多的那个位置。
//   一笔之内：max = 每一格留吃得最多的那一颗；over = 照笔尖的先后一颗一颗盖上去（a + v·(1 − a)，每盖一次四舍五入到 15 位）。
//
// 交出去的小数 = 整数 / 32768（32 位小数里一位不差）。
// 暂住的一处（欠账表 ai-docs/20261123-v2-debt-ledger.md 末尾）：曲线和硬度的夹法是照画画内核的 stampFalloff、gl-stamp.ts 用整数重写的，现在是两份。
//   画画仓做 multiplayer 那一轮把整数的曲线搬进画画内核，这里改成收内核的那一条；搬之前不在别处再写第三份。
// 不算的笔尖：半径或者浓度不是正数，半径小于 1e-20 或者大于 1e20，球心不是有限的数或者大过 1e30。
// 不算的位置：不是有限的数或者大过 1e30 = 吃 0（这一格别的位置照算）。
// 这两条让上面每一步都不会出现无穷大和 NaN（显卡上这两样怎么算没有保证）。

/** 吃满 = 这个整数。 */
export const COVERAGE_ONE = 32768;
/** 一颗笔尖在单子里占几个数：球心 x、y、z，半径，浓度（0–1）。 */
export const TIP_STRIDE = 5;
const UNIT_BITS = 15, HALF = COVERAGE_ONE >> 1;
const RADIUS_MIN = 1e-20, RADIUS_MAX = 1e20, FAR = 1e30;
const near = (x: number): boolean => x >= -FAR && x <= FAR;   // NaN、无穷大 = false

export interface TipShape {
  /** 硬度 0–1：硬芯占半径的多少。 */
  readonly hardness: number;
  /** 一笔之内怎么攒。 */
  readonly accumulate: "max" | "over";
  /** 像素笔：球里面的格吃满（乘浓度），没有边缘的过渡。 */
  readonly pixel: boolean;
}

/** 每颗笔尖自己的那几个数（标准答案和显卡版用同一份）。count = 算数的笔尖有几颗（不算的已经拿掉，先后不变）。 */
export interface PreparedTips {
  readonly count: number;
  /** 一颗一个数：它是进来的单子里的第几颗。 */
  readonly source: Int32Array;
  /** 一颗三个数：球心，32 位小数。 */
  readonly center: Float32Array;
  /** 一颗一个数：倍数 2^e。 */
  readonly scale: Float32Array;
  /** 一颗一个数：半径的两倍（32 位小数）。位置和球心在一个方向上差得比它多 = 不吃。 */
  readonly reach: Float32Array;
  readonly radius: Int32Array;
  readonly core: Int32Array;
  readonly alpha: Int32Array;
}
export function prepareTips(tips: Float64Array, shape: TipShape): PreparedTips {
  if (tips.length % TIP_STRIDE !== 0) throw new Error(`tip-coverage: tips holds ${tips.length} numbers, not a multiple of ${TIP_STRIDE}`);
  const n = tips.length / TIP_STRIDE, source = new Int32Array(n), center = new Float32Array(3 * n), scale = new Float32Array(n), reach = new Float32Array(n), radius = new Int32Array(n), core = new Int32Array(n), alpha = new Int32Array(n);
  const hard = Math.max(0, Math.min(0.999, Number.isFinite(shape.hardness) ? shape.hardness : 0));
  let k = 0;
  for (let i = 0; i < n; i++) {
    const o = i * TIP_STRIDE, r = tips[o + 3], a = tips[o + 4];
    if (!(r >= RADIUS_MIN && r <= RADIUS_MAX) || !(a > 0) || !near(tips[o]) || !near(tips[o + 1]) || !near(tips[o + 2])) continue;
    const aq = Math.round(Math.min(1, a) * COVERAGE_ONE);
    if (aq <= 0) continue;
    let sc = 1;   // 2 的整数次幂：一次乘 2、除 2 地找（乘 2、除 2 不舍入；半径在 1e-20 到 1e20 之间，最多一百来次）
    while (r * sc >= COVERAGE_ONE) sc /= 2;
    while (r * sc < HALF) sc *= 2;
    const R = Math.floor(r * sc);
    center[3 * k] = tips[o]; center[3 * k + 1] = tips[o + 1]; center[3 * k + 2] = tips[o + 2];
    source[k] = i; scale[k] = sc; reach[k] = 2 * r; radius[k] = R; core[k] = Math.floor(hard * R); alpha[k] = aq;
    k++;
  }
  return { count: k, source: source.subarray(0, k), center: center.subarray(0, 3 * k), scale: scale.subarray(0, k), reach: reach.subarray(0, k), radius: radius.subarray(0, k), core: core.subarray(0, k), alpha: alpha.subarray(0, k) };
}

const fround = Math.fround;
/** 一个方向上：位置减球心、比 reach、乘倍数、截成整数（文件头 ②）。交回 OUT = 这个方向上已经出了球。 */
const OUT = COVERAGE_ONE;
function step(p: number, c: number, reach: number, scale: number, R: number): number {
  const d = fround(p - c);
  if (d > reach || d < -reach) return OUT;
  const n = Math.trunc(d * scale);
  return n >= R || n <= -R ? OUT : n;
}

/** 一个位置对一颗笔尖吃多少（整数，0–32768）。n = 三个方向上的整数（都不是 OUT）。 */
function eats(nx: number, ny: number, nz: number, R: number, core: number, alpha: number, pixel: boolean): number {
  const d2 = nx * nx + ny * ny + nz * nz;
  if (d2 >= R * R) return 0;
  if (pixel) return alpha;
  let s = Math.floor(Math.sqrt(d2));
  while (s * s > d2) s--;
  while ((s + 1) * (s + 1) <= d2) s++;
  let f = COVERAGE_ONE;
  if (s > core) {
    const u = Math.floor(((s - core) * COVERAGE_ONE) / (R - core)), uu = (u * u) >>> UNIT_BITS;
    f = COVERAGE_ONE - Math.floor((uu * (3 * COVERAGE_ONE - 2 * u)) / COVERAGE_ONE);
  }
  return (f * alpha + HALF) >>> UNIT_BITS;
}

/** 一格的一个位置对第 k 颗笔尖吃多少（整数，0–32768；文件头 ①②）。k = prepareTips 交的里面的第几颗；pixel = 像素笔。
 *  一格有几个位置 = 各问一次、取大的。 */
export function tipEats(tips: PreparedTips, k: number, pixel: boolean, x: number, y: number, z: number): number {
  const px = fround(x), py = fround(y), pz = fround(z);
  if (!near(px) || !near(py) || !near(pz)) return 0;
  const scale = tips.scale[k], reach = tips.reach[k], R = tips.radius[k];
  const nx = step(px, tips.center[3 * k], reach, scale, R);
  if (nx === OUT) return 0;
  const ny = step(py, tips.center[3 * k + 1], reach, scale, R);
  if (ny === OUT) return 0;
  const nz = step(pz, tips.center[3 * k + 2], reach, scale, R);
  return nz === OUT ? 0 : eats(nx, ny, nz, R, tips.core[k], tips.alpha[k], pixel);
}
/** 一笔之内，一格攒到 had 之后又来一颗吃 eaten 的：攒到多少（整数，0–32768）。笔尖照先后一颗一颗来；从哪一颗断开、分几次算，结果一位不差。 */
export function accumulate(had: number, eaten: number, how: TipShape["accumulate"]): number {
  return how === "over" ? had + ((eaten * (COVERAGE_ONE - had) + HALF) >>> UNIT_BITS) : Math.max(had, eaten);
}
