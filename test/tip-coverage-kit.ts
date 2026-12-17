// test/tip-coverage-kit.ts —— 笔尖的标准答案的整批写法：一批格（每格带空间位置）× 一串笔尖 → 每一格攒到多少。只给测试和实验当对照，产品里没有人用。
// created 2026-12-17 by Claude Opus 5.5（绘制返工工单第 27 刀）：从小库 src/utilities/tip-coverage 搬来（2026-12-09 Claude Fable 5.2 写的 groupCells、coverageUnits、tipCoverage）。
//   一格吃多少、怎么攒叫小库的 tipEats、accumulate，这里不另写算式；这里只有「把出现几次的同一格并起来」和「一格一格、一颗一颗地问」。
import { COVERAGE_ONE, accumulate, prepareTips, tipEats, type PreparedTips, type TipShape } from "../src/utilities/tip-coverage/index.ts";

export interface CoverageCells {
  readonly count: number;
  /** 一格两个数：列、行。 */
  readonly cell: Int32Array;
  /** 一格三个数：这一格的空间位置。一格有几个主人 = 这一格出现几次。 */
  readonly position: Float64Array;
}
/** 格并好之后的样子：第 i 格的位置 = position 里从 start[i] 起的 start[i + 1] − start[i] 个（一个三个数，32 位小数）。先后 = 每一格第一次出现的先后。 */
export interface GroupedCells {
  readonly count: number;
  readonly cell: Int32Array;
  /** count + 1 个。 */
  readonly start: Int32Array;
  readonly position: Float32Array;
}
const counts = (v: number): boolean => Math.abs(Math.fround(v)) <= 1e30;   // 小库文件头「不算的位置」：显卡那一份收到的里面不许有
export function groupCells(cells: CoverageCells): GroupedCells {
  const n = cells.count;
  if (cells.cell.length < 2 * n || cells.position.length < 3 * n) throw new Error("tip-coverage-kit: cells is shorter than its count");
  const at = new Map<string, number[]>(), cell: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = cells.cell[2 * i], y = cells.cell[2 * i + 1], key = `${x},${y}`;
    let mine = at.get(key);
    if (!mine) { at.set(key, mine = []); cell.push(x, y); }
    const p = cells.position.subarray(3 * i, 3 * i + 3);
    if (p.every(counts)) mine.push(...p);
  }
  const lists = [...at.values()], start = new Int32Array(lists.length + 1);
  lists.forEach((l, g) => { start[g + 1] = start[g] + l.length / 3; });
  const position = new Float32Array(3 * start[lists.length]);
  lists.forEach((l, g) => position.set(l, 3 * start[g]));
  return { count: lists.length, cell: Int32Array.from(cell), start, position };
}
/** 整数的那一份（0–32768），一格一个，照 grouped 的先后。from = 接着攒：这些格已经吃了多少（同一批格、同一个先后）。 */
export function coverageUnits(grouped: GroupedCells, tips: PreparedTips, shape: TipShape, from?: Uint16Array): Uint16Array {
  const out = new Uint16Array(grouped.count), P = grouped.position;
  for (let g = 0; g < grouped.count; g++) {
    let a = from ? from[g] : 0;
    for (let k = 0; k < tips.count; k++) {
      let best = 0;
      for (let j = grouped.start[g]; j < grouped.start[g + 1]; j++) best = Math.max(best, tipEats(tips, k, shape.pixel, P[3 * j], P[3 * j + 1], P[3 * j + 2]));
      a = accumulate(a, best, shape.accumulate);
    }
    out[g] = a;
  }
  return out;
}
/** 每一格吃多少（0–1），照 cells 的先后；同一格出现几次的取大的、只交一次（先后 = 第一次出现的先后）。from = 上一次对同一批 cells 交出来的那一份。 */
export function tipCoverage(cells: CoverageCells, tips: Float64Array, shape: TipShape, from?: Float32Array): Float32Array {
  const start = from ? Uint16Array.from(from, (v) => Math.round(v * COVERAGE_ONE)) : undefined;
  return Float32Array.from(coverageUnits(groupCells(cells), prepareTips(tips, shape), shape, start), (u) => u / COVERAGE_ONE);
}
