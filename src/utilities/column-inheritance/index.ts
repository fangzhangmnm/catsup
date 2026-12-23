// src/utilities/column-inheritance/index.ts —— 照来历带列：一格的值照这一列声明的继承规则怎么取。纯函数。
// created 2026-12-23 by Claude Code（BRep 工单第 29 刀）。从自由建模的中层（src/freeform/kernel/edit-mesh-core.ts）和修改器（src/systems/modifiers/carry.ts）提出来的，两家都叫这里；硬表面的结算机（第 38 刀）也从这里拿。
// 四种取法，词 = 列的声明 ColumnInheritance 的那几栏（src/document-model/undo/arrays.ts）：
//   · 照着一行   = copyRow。
//   · 夹在几行之间 = interpolation：linear = mixRows / mixCells，nearest = heaviestRow。
//   · 几行并成一行 = merge：mergeCells。
//   · 凭空       = grown：grownRow 说抄不抄旁边那一行；不抄 = 填这一列的 default_value（填什么问元婴的 cellFromNothing，这里不判）。
// 不归这里：来历是谁（哪一行是哪一行的拷贝、权重怎么算）、读表写表、真相列没有声明时怎么办、要不要说一声。那些归叫的人。
// 权重是「各占多少」，照给的数用，不归一：修改器交来的约定加起来是 1；自由建模交来的不一定，先过 shares。在这里统一归一会改掉细分出来的数的最后几位（六边形的面点：六个 1/6 加起来不正好是 1）。
import type { ColumnInheritance } from "../../document-model/undo/index.ts";

/** 一格：一列在一行上的数（宽度个）。 */
export type Cell = readonly number[];
/** 只读的一串数（普通数组、typed array 都行）。 */
export interface Numbers { readonly length: number; readonly [i: number]: number }
/** 写得进去的一串数。 */
export interface NumbersOut { readonly length: number; [i: number]: number }

/** 照抄：src 的第 row 行（宽 width）写到 out 的 at 起。 */
export function copyRow(src: Numbers, row: number, width: number, out: NumbersOut, at: number): void {
  for (let k = 0, s = row * width; k < width; k++) out[at + k] = src[s + k];
}

/** 几个权重换成各占多少（加起来是 1）。加起来是 0 = null。 */
export function shares(weights: readonly number[]): number[] | null {
  let total = 0;
  for (const w of weights) if (w !== 0) total += w;
  return total !== 0 ? weights.map((w) => w / total) : null;
}

/** 一行按它占的份加进 out。占 0 的不叫它，所以占 0 的不读、不算：它是 NaN 也不带进来（叫的人先判）。 */
function addShare(share: number, src: Numbers, from: number, width: number, out: NumbersOut, at: number): void {
  for (let k = 0; k < width; k++) out[at + k] += share * src[from + k];
}

/** 按各占多少混（linear）：rows、weights 的 [from, to) 那一段，加进 out 的 at 起（out 那几格先要是 0）。
 *  直接加在 out 里，不过中间的数组。没有一行占着份 = 交回 false，out 没动，叫的人照凭空办。 */
export function mixRows(src: Numbers, width: number, rows: Numbers, weights: Numbers, from: number, to: number, out: NumbersOut, at: number): boolean {
  let any = false;
  for (let j = from; j < to; j++) if (weights[j] !== 0) { any = true; addShare(weights[j], src, rows[j] * width, width, out, at); }
  return any;
}

/** 同一件事，值一格一格读的那一种（自由建模的底座）。没有一行占着份 = null。 */
export function mixCells(rows: readonly number[], weights: readonly number[], cellOf: (row: number) => Cell, width: number): Cell | null {
  const out = new Array<number>(width).fill(0);
  let any = false;
  rows.forEach((r, i) => { if (weights[i] !== 0) { any = true; addShare(weights[i], cellOf(r), 0, width, out, 0); } });
  return any ? out : null;
}

/** 占得最多的那一行（nearest）：rows、weights 的 [from, to) 那一段里权重最大的；一样大 = 先写的。没有一行的权重大于 0 = −1。 */
export function heaviestRow(rows: Numbers, weights: Numbers, from = 0, to = rows.length): number {
  let k = -1;
  for (let j = from; j < to; j++) if (weights[j] > 0 && (k < 0 || weights[j] > weights[k])) k = j;
  return k < 0 ? -1 : rows[k];
}

/** 凭空挨着 neighbour 那一行长出来的一行抄谁（grown）。−1 = 谁也不抄，填这一列的 default_value（没有旁边 = neighbour 给 −1，结果也是 −1）。 */
export function grownRow(grown: ColumnInheritance["grown"], neighbour: number): number {
  return grown === "neighbour" ? neighbour : -1;
}

/** 两格一不一样。NaN 和 NaN 算一样。 */
export function sameCell(x: Cell, y: Cell): boolean {
  return x === y || (x.length === y.length && x.every((v, i) => v === y[i] || (v !== v && y[i] !== y[i])));
}
const truthy = (x: Cell): boolean => x.some((v) => v !== 0);

/** 几行并成一行取谁（merge）。cells 照叫的人给的先后，至少一格；empty = 这一列的 default_value 那一格。
 *  all = 都不是 0 才留第一个，不然取头一个是 0 的；any = 头一个不是 0 的，都是 0 取第一个；first = 第一个；same = 都一样才留，不一样 = empty。
 *  differ = 这几格不全一样（说不说一声由叫的人看声明的 differ 那一栏）。 */
export function mergeCells(merge: ColumnInheritance["merge"], cells: readonly Cell[], empty: Cell): { readonly cell: Cell; readonly differ: boolean } {
  const first = cells[0], differ = cells.some((x) => !sameCell(x, first));
  const cell = merge === "all" ? cells.find((x) => !truthy(x)) ?? first
    : merge === "any" ? cells.find(truthy) ?? first
    : merge === "first" ? first
    : differ ? empty : first;
  return { cell, differ };
}
