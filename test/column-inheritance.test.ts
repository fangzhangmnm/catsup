// test/column-inheritance.test.ts —— 照来历带列的取值规则（src/utilities/column-inheritance）。
// created 2026-12-23 by Claude Code（BRep 工单第 29 刀）。两家用起来对不对 = 自由建模、修改器、冻结样本各自的测试；这里只钉规则的边角。
import { describe, eq, it } from "./runner.mjs";
import { copyRow, grownRow, heaviestRow, mergeCells, mixCells, mixRows, sameCell, shares } from "../src/utilities/column-inheritance/index.ts";

describe("照来历带列的取值规则", () => {
  it("照抄一行：只动那一行的几格", () => {
    const out = [9, 9, 9, 9, 9, 9];
    copyRow([1, 2, 3, 4], 1, 2, out, 2);
    eq(out.join(), "9,9,3,4,9,9");
  });
  it("按权重混：占 0 的不读不算（NaN 不带进来）；没有一行占着份 = 不动、说一声", () => {
    const src = [NaN, NaN, 2, 4, 6, 8], out = new Float64Array(4);
    eq(mixRows(src, 2, [0, 1, 2], [0, 0.5, 0.5], 0, 3, out, 2), true);
    eq([...out].join(), "0,0,4,6");
    eq(mixRows(src, 2, [0, 1], [0, 0], 0, 2, out, 0), false);
    eq([...out].join(), "0,0,4,6");
    const read: number[] = [];
    eq(mixCells([0, 1, 2], [0, 0.5, 0.5], (r) => { read.push(r); return [src[2 * r], src[2 * r + 1]]; }, 2)!.join(), "4,6");
    eq(read.join(), "1,2");
    eq(mixCells([0], [0], () => [1], 1), null);
  });
  it("权重照给的用，不归一；要归一先过 shares", () => {
    const sixth = new Array<number>(6).fill(1 / 6), rows = [0, 1, 2, 3, 4, 5], ones = new Array<number>(6).fill(1);
    let sum = 0; for (const w of sixth) sum += w;
    eq(mixCells(rows, sixth, (r) => [ones[r]], 1)![0], sum);
    eq(shares([1, 3, 0])!.join(), "0.25,0.75,0");
    eq(shares([0, 0]), null);
    eq(shares([]), null);
  });
  it("占得最多的那一行：一样多 = 先写的；没有大于 0 的 = −1；只看给的那一段", () => {
    eq(heaviestRow([7, 8, 9], [0.4, 0.4, 0.2]), 7);
    eq(heaviestRow([7, 8, 9], [0.1, 0.2, 0.7], 0, 2), 8);
    eq(heaviestRow([7, 8], [0, 0]), -1);
    eq(heaviestRow([], []), -1);
  });
  it("凭空：neighbour 抄旁边，没有旁边和 default_value 都是 −1", () => {
    eq([grownRow("neighbour", 5), grownRow("neighbour", -1), grownRow("default_value", 5)].join(), "5,-1,-1");
  });
  it("并成一行：四个词各取谁、一不一样", () => {
    const m = (merge: "all" | "any" | "first" | "same", ...cells: number[][]): string => { const x = mergeCells(merge, cells, [-1]); return `${x.cell.join("/")} ${x.differ}`; };
    eq(m("all", [2], [3]), "2 true"); eq(m("all", [2], [0]), "0 true");
    eq(m("any", [0], [3], [4]), "3 true"); eq(m("any", [0], [0]), "0 false");
    eq(m("first", [0], [3]), "0 true");
    eq(m("same", [3], [3]), "3 false"); eq(m("same", [3], [4]), "-1 true");
    eq(m("same", [NaN], [NaN]), "NaN false");   // NaN 和 NaN 算一样
    eq(sameCell([1, NaN], [1, 2]), false);
  });
});
