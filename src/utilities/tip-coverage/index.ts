// src/utilities/tip-coverage/index.ts —— 笔尖的标准答案：一串笔尖 × 一批格，每一格吃多少。
// created 2026-12-09 by Claude Fable 5.2（绘制工单第 7 刀探路；口的出处 = ai-docs/20261209-paint-kernel-architecture-proposal.md 第五节）。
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
//     叫的人点名「这颗笔尖一定吃到这一格」（coverageUnits 的 sits）：吃 alpha，不看位置（texel 的映射第 6 刀，2026-12-16 Claude Opus 5.5：像素笔落在哪一格，那一格一定画上）。
//     别的：s = d2 开方往下取整；s ≤ core = 1；不然 u = (s − core) / (radius − core)，吃 1 − u²(3 − 2u)（和二维笔尖 stampFalloff 同一条曲线，定点 15 位）；再乘 alpha。
//   一格有几个位置（mirror 的两半共用一格）= 每颗笔尖对它取吃得多的那个位置。
//   一笔之内：max = 每一格留吃得最多的那一颗；over = 照笔尖的先后一颗一颗盖上去（a + v·(1 − a)，每盖一次四舍五入到 15 位）。
//
// 交出去的小数 = 整数 / 32768（32 位小数里一位不差）。
// 暂住的一处（欠账表 ai-docs/20261123-v2-debt-ledger.md 末尾）：曲线和硬度的夹法是照画画内核的 stampFalloff、gl-stamp.ts 用整数重写的，现在是两份。
//   画画仓做 multiplayer 那一轮把整数的曲线搬进画画内核，这里改成收内核的那一条；搬之前不在别处再写第三份。
// 不算的笔尖：半径或者浓度不是正数，半径小于 1e-20 或者大于 1e20，球心不是有限的数或者大过 1e30。
// 不算的位置：不是有限的数或者大过 1e30（这一格别的位置照算；一个位置都不剩的格 = 吃 0，照样交）。
// 这两条让上面每一步都不会出现无穷大和 NaN（显卡上这两样怎么算没有保证）。

/** 吃满 = 这个整数。 */
export const COVERAGE_ONE = 32768;
/** 一颗笔尖在单子里占几个数：球心 x、y、z，半径，浓度（0–1）。 */
export const TIP_STRIDE = 5;
const UNIT_BITS = 15, HALF = COVERAGE_ONE >> 1;
const RADIUS_MIN = 1e-20, RADIUS_MAX = 1e20, FAR = 1e30;
const near = (x: number): boolean => x >= -FAR && x <= FAR;   // NaN、无穷大 = false

export interface CoverageCells {
  readonly count: number;
  /** 一格两个数：列、行。 */
  readonly cell: Int32Array;
  /** 一格三个数：这一格的空间位置。一格有几个主人 = 这一格出现几次。 */
  readonly position: Float64Array;
}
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
/** 格并好之后的样子：第 i 格的位置 = position 里从 start[i] 起的 start[i + 1] − start[i] 个（一个三个数，32 位小数）。先后 = 每一格第一次出现的先后。 */
export interface GroupedCells {
  readonly count: number;
  /** 一格两个数：列、行。 */
  readonly cell: Int32Array;
  /** count + 1 个。 */
  readonly start: Int32Array;
  readonly position: Float32Array;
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

export function groupCells(cells: CoverageCells): GroupedCells {
  const n = cells.count;
  if (cells.cell.length < 2 * n || cells.position.length < 3 * n) throw new Error("tip-coverage: cells is shorter than its count");
  const index = new Map<number, Map<number, number>>(), of = new Int32Array(n), size: number[] = [], cell: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = cells.cell[2 * i], y = cells.cell[2 * i + 1];
    let row = index.get(y);
    if (!row) { row = new Map(); index.set(y, row); }
    let g = row.get(x);
    if (g === undefined) { g = size.length; row.set(x, g); size.push(0); cell.push(x, y); }
    const ok = near(fround(cells.position[3 * i])) && near(fround(cells.position[3 * i + 1])) && near(fround(cells.position[3 * i + 2]));
    of[i] = ok ? g : -1;
    if (ok) size[g]++;
  }
  const count = size.length, start = new Int32Array(count + 1);
  for (let g = 0; g < count; g++) start[g + 1] = start[g] + size[g];
  const fill = start.slice(0, count), position = new Float32Array(3 * start[count]);
  for (let i = 0; i < n; i++) {
    if (of[i] < 0) continue;
    const at = 3 * fill[of[i]]++;
    position[at] = cells.position[3 * i]; position[at + 1] = cells.position[3 * i + 1]; position[at + 2] = cells.position[3 * i + 2];
  }
  return { count, cell: Int32Array.from(cell), start, position };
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

/** 整数的那一份（0–32768），一格一个，照 grouped 的先后。显卡版对拍的就是这个。
 *  from = 接着攒：这些格已经吃了多少（同一批格、同一个先后；前面的笔尖攒出来的）。给了它 = 只算新来的笔尖，结果和把前后的笔尖放在一串里从头算一位不差。
 *  sits = 进来的单子里第 i 颗笔尖一定吃到第几格（grouped 的先后；−1 = 没有点名）：那一格吃这颗的 alpha，不看位置。 */
export function coverageUnits(grouped: GroupedCells, tips: PreparedTips, shape: TipShape, from?: Uint16Array, sits?: Int32Array): Uint16Array {
  if (from && from.length !== grouped.count) throw new Error(`tip-coverage: from holds ${from.length} cells, the cells are ${grouped.count}`);
  const out = new Uint16Array(grouped.count), over = shape.accumulate === "over", pixel = shape.pixel, P = grouped.position;
  for (let g = 0; g < grouped.count; g++) {
    const first = grouped.start[g], to = grouped.start[g + 1];
    let a = from ? Math.min(from[g], COVERAGE_ONE) : 0;
    for (let k = 0; k < tips.count; k++) {
      const cx = tips.center[3 * k], cy = tips.center[3 * k + 1], cz = tips.center[3 * k + 2], sc = tips.scale[k], rc = tips.reach[k], R = tips.radius[k], core = tips.core[k], alpha = tips.alpha[k];
      let best = sits !== undefined && sits[tips.source[k]] === g ? alpha : 0;
      for (let j = first; j < to; j++) {
        const nx = step(P[3 * j], cx, rc, sc, R);
        if (nx === OUT) continue;
        const ny = step(P[3 * j + 1], cy, rc, sc, R);
        if (ny === OUT) continue;
        const nz = step(P[3 * j + 2], cz, rc, sc, R);
        if (nz === OUT) continue;
        const v = eats(nx, ny, nz, R, core, alpha, pixel);
        if (v > best) best = v;
      }
      if (best === 0) continue;
      a = over ? a + ((best * (COVERAGE_ONE - a) + HALF) >>> UNIT_BITS) : best > a ? best : a;
    }
    out[g] = a;
  }
  return out;
}

/** 每一格吃多少（0–1），照 cells 的先后；同一格出现几次的取大的、只交一次（先后 = 第一次出现的先后）。tips = 一颗 TIP_STRIDE 个数。
 *  from = 接着攒（同 coverageUnits）：上一次对同一批 cells 交出来的那一份。 */
export function tipCoverage(cells: CoverageCells, tips: Float64Array, shape: TipShape, from?: Float32Array): Float32Array {
  const start = from ? Uint16Array.from(from, (v) => Math.round(Math.max(0, Math.min(1, v)) * COVERAGE_ONE)) : undefined;
  const units = coverageUnits(groupCells(cells), prepareTips(tips, shape), shape, start), out = new Float32Array(units.length);
  for (let i = 0; i < units.length; i++) out[i] = units[i] / COVERAGE_ONE;
  return out;
}
