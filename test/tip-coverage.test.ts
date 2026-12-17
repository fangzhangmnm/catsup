// test/tip-coverage.test.ts —— 笔尖的标准答案（小库 src/utilities/tip-coverage/；绘制工单第 7 刀）。
// created 2026-12-09 by Claude Fable 5.2。都是算出来的对照，不抄期望值：
//   · 和小数的写法比（距离用 64 位小数量，曲线用画画内核的 stampFalloff）：差在整数那一份的分辨率之内；
//   · 一格有几个位置 = 每个位置单独算的里面取大的；
//   · max 和笔尖的先后无关；只有一颗笔尖时 over = max；over 永远不小于 max；
//   · 位置、球心、半径一起乘 2 的整数次幂：结果一位不变（定义里的倍数是 2 的整数次幂）；
//   · 接着攒（from）：分两次算 = 一次算；
//   · 像素笔：只有 0 和浓度两种值；
//   · 不算的笔尖、不算的位置不影响别的。
import { describe, it, eq, assert } from "./runner.mjs";
import { COVERAGE_ONE, TIP_STRIDE, prepareTips, type TipShape } from "../src/utilities/tip-coverage/index.ts";
import { coverageUnits, groupCells, tipCoverage, type CoverageCells } from "./tip-coverage-kit.ts";
import { stampFalloff } from "../src/paint/kernel/src/backend/gl/stamp-falloff.ts";

function rng(seed: number): () => number { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

/** 一块歪着摆的平面上的格子（列 × 行），外加可选的第二份位置（镜过去的那一半）。 */
function sheet(cols: number, rows: number, o: { mirror?: boolean; scale?: number } = {}): CoverageCells {
  const k = o.scale ?? 1, cell: number[] = [], position: number[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const u = (x + 0.5) / cols, v = (y + 0.5) / rows, p = [0.3 + 1.1 * u + 0.2 * v, -0.4 + 0.9 * v, 0.25 * u - 0.15 * v + 0.6];
    cell.push(x, y); position.push(p[0] * k, p[1] * k, p[2] * k);
    if (o.mirror) { cell.push(x, y); position.push((1.7 - p[0]) * k, p[1] * k, p[2] * k); }
  }
  return { count: cell.length / 2, cell: Int32Array.from(cell), position: Float64Array.from(position) };
}
function tipsOn(n: number, rnd: () => number, o: { scale?: number; radius?: [number, number] } = {}): Float64Array {
  const k = o.scale ?? 1, [r0, r1] = o.radius ?? [0.05, 0.35], t = new Float64Array(n * TIP_STRIDE);
  for (let i = 0; i < n; i++) {
    const u = rnd(), v = rnd();
    t.set([(0.3 + 1.1 * u + 0.2 * v) * k, (-0.4 + 0.9 * v) * k, (0.25 * u - 0.15 * v + 0.6 + 0.05 * (rnd() - 0.5)) * k, (r0 + (r1 - r0) * rnd()) * k, 0.2 + 0.8 * rnd()], i * TIP_STRIDE);
  }
  return t;
}
/** 两串数一位不差（不一样 = 说第一处，不把整串打出来）。 */
function same(a: ArrayLike<number>, b: ArrayLike<number>, what: string): void {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { assert(false, `${what}：第 ${i} 个 ${a[i]} ≠ ${b[i]}`); return; }
}
const SOFT: TipShape = { hardness: 0.4, accumulate: "max", pixel: false };

describe("笔尖的标准答案：和小数的写法差在分辨率之内", () => {
  for (const hardness of [0, 0.4, 0.8]) it(`硬度 ${hardness}，一颗一颗比`, () => {
    const rnd = rng(7 + hardness * 100), cells = sheet(48, 40), tips = tipsOn(12, rnd), shape = { ...SOFT, hardness };
    let worst = 0, eaten = 0;
    for (let i = 0; i < tips.length / TIP_STRIDE; i++) {
      const one = tips.slice(i * TIP_STRIDE, (i + 1) * TIP_STRIDE), got = tipCoverage(cells, one, shape), [cx, cy, cz, r, a] = one;
      eq(got.length, cells.count, "一格一个");
      for (let c = 0; c < cells.count; c++) {
        const d = Math.hypot(cells.position[3 * c] - cx, cells.position[3 * c + 1] - cy, cells.position[3 * c + 2] - cz), want = d >= r ? 0 : stampFalloff(d, r, hardness * r) * a;
        if (got[c] > 0) eaten++;
        worst = Math.max(worst, Math.abs(got[c] - want));
      }
    }
    // 距离量到半径的 1/16384（三个方向各截一次 + 开方往下取整 < 4 个单位）；曲线最陡的地方 = 1.5 / 过渡带；再加定点的舍入
    const bound = (4 / 16384) * (1.5 / (1 - hardness)) + 4 / COVERAGE_ONE;
    assert(eaten > 500, `吃到的格够多（${eaten}）`);
    assert(worst <= bound, `最大的差 ${worst} ≤ ${bound}`);
  });
});

describe("笔尖的标准答案：一格几个位置、一笔之内怎么攒", () => {
  it("一格有两个位置 = 两个位置单独算的里面取大的（每颗笔尖）", () => {
    const rnd = rng(21), both = sheet(30, 24, { mirror: true }), tips = tipsOn(6, rnd, { radius: [0.2, 0.5] });
    const half = (which: 0 | 1): CoverageCells => {
      const n = both.count / 2, cell = new Int32Array(2 * n), position = new Float64Array(3 * n);
      for (let i = 0; i < n; i++) { cell.set(both.cell.subarray(4 * i, 4 * i + 2), 2 * i); position.set(both.position.subarray(3 * (2 * i + which), 3 * (2 * i + which) + 3), 3 * i); }
      return { count: n, cell, position };
    };
    let differ = 0;
    for (let i = 0; i < tips.length / TIP_STRIDE; i++) {
      const one = tips.slice(i * TIP_STRIDE, (i + 1) * TIP_STRIDE), ab = tipCoverage(both, one, SOFT), a = tipCoverage(half(0), one, SOFT), b = tipCoverage(half(1), one, SOFT);
      eq(ab.length, both.count / 2, "同一格只交一次");
      for (let c = 0; c < ab.length; c++) { eq(ab[c], Math.max(a[c], b[c]), `笔尖 ${i} 格 ${c}`); if (a[c] !== b[c]) differ++; }
    }
    assert(differ > 100, `两半真的不一样（${differ}）`);
  });
  it("max 和笔尖的先后无关；一颗笔尖时 over = max；over 不小于 max、不超过 1", () => {
    const rnd = rng(33), cells = sheet(40, 32), tips = tipsOn(20, rnd), n = tips.length / TIP_STRIDE;
    const back = new Float64Array(tips.length);
    for (let i = 0; i < n; i++) back.set(tips.subarray(i * TIP_STRIDE, (i + 1) * TIP_STRIDE), (n - 1 - i) * TIP_STRIDE);
    const max = tipCoverage(cells, tips, SOFT), over = tipCoverage(cells, tips, { ...SOFT, accumulate: "over" });
    same(tipCoverage(cells, back, SOFT), max, "倒着排，max 一样");
    const one = tips.slice(0, TIP_STRIDE);
    same(tipCoverage(cells, one, { ...SOFT, accumulate: "over" }), tipCoverage(cells, one, SOFT), "一颗笔尖：over = max");
    let more = 0;
    for (let c = 0; c < max.length; c++) { assert(over[c] >= max[c] && over[c] <= 1, `格 ${c}: over ${over[c]} max ${max[c]}`); if (over[c] > max[c]) more++; }
    assert(more > 100, `叠起来真的更浓（${more}）`);
  });
  it("over = 照先后一颗一颗盖（拿只有一颗笔尖的结果自己盖一遍）", () => {
    const rnd = rng(34), cells = sheet(24, 20), tips = tipsOn(9, rnd), shape: TipShape = { ...SOFT, accumulate: "over" }, g = groupCells(cells);
    const acc = new Array<number>(g.count).fill(0);
    for (let i = 0; i < tips.length / TIP_STRIDE; i++) {
      const v = coverageUnits(g, prepareTips(tips.slice(i * TIP_STRIDE, (i + 1) * TIP_STRIDE), shape), shape);
      for (let c = 0; c < g.count; c++) acc[c] = acc[c] + Math.floor((v[c] * (COVERAGE_ONE - acc[c])) / COVERAGE_ONE + 0.5);   // 四舍五入，正好一半时往上
    }
    const all = coverageUnits(g, prepareTips(tips, shape), shape);
    for (let c = 0; c < g.count; c++) eq(all[c], acc[c], `格 ${c}`);
  });
});

describe("笔尖的标准答案：定义里的几条性质", () => {
  it("接着攒：前一半笔尖的结果当起点、只算后一半 = 整串从头算，一位不差（max、over、像素笔、一格几个位置）", () => {
    for (const shape of [SOFT, { ...SOFT, accumulate: "over" as const }, { ...SOFT, pixel: true }]) {
      const cells = sheet(34, 26, { mirror: true }), tips = tipsOn(17, rng(61)), cut = 7 * TIP_STRIDE;
      const whole = tipCoverage(cells, tips, shape), head = tipCoverage(cells, tips.slice(0, cut), shape), both = tipCoverage(cells, tips.slice(cut), shape, head);
      same(both, whole, `${shape.accumulate}${shape.pixel ? " 像素笔" : ""}`);
      assert(whole.some((v, i) => v !== head[i]), "后一半真的改了结果");
    }
  });
  it("位置、球心、半径一起乘 2 的整数次幂：一位不变", () => {
    for (const mode of ["max", "over"] as const) {
      const shape: TipShape = { hardness: 0.6, accumulate: mode, pixel: false };
      const base = coverageUnits(groupCells(sheet(36, 28)), prepareTips(tipsOn(15, rng(5)), shape), shape);
      for (const k of [2 ** -12, 2 ** -3, 8, 2 ** 20]) {
        const got = coverageUnits(groupCells(sheet(36, 28, { scale: k })), prepareTips(tipsOn(15, rng(5), { scale: k }), shape), shape);
        same(got, base, `${mode} × ${k}`);
      }
      assert(base.some((v) => v > 0 && v < COVERAGE_ONE), "有吃了一部分的格");
    }
  });
  it("像素笔：只有 0 和浓度两种值；球里面（留出一个单位的边）都吃、球外面都不吃", () => {
    const cells = sheet(50, 40), tip = Float64Array.of(0.9, 0, 0.65, 0.3, 0.7), got = tipCoverage(cells, tip, { hardness: 0.5, accumulate: "max", pixel: true }), full = Math.round(0.7 * COVERAGE_ONE) / COVERAGE_ONE;
    let inside = 0;
    for (let c = 0; c < cells.count; c++) {
      const d = Math.hypot(cells.position[3 * c] - 0.9, cells.position[3 * c + 1], cells.position[3 * c + 2] - 0.65);
      assert(got[c] === 0 || got[c] === full, `格 ${c} = ${got[c]}`);
      if (d < 0.3 * (1 - 4 / 16384)) { eq(got[c], full, `里面的格 ${c}`); inside++; }
      if (d > 0.3 * (1 + 4 / 16384)) eq(got[c], 0, `外面的格 ${c}`);
    }
    assert(inside > 100, `里面的格够多（${inside}）`);
  });
  it("不算的笔尖、不算的位置：别的照算", () => {
    const cells = sheet(20, 16), good = tipsOn(4, rng(9)), base = tipCoverage(cells, good, SOFT);
    const bad = Float64Array.of(0.5, 0, 0.6, 0, 1, 0.5, 0, 0.6, -1, 1, 0.5, 0, 0.6, 0.2, 0, NaN, 0, 0.6, 0.2, 1, 0.5, 0, 0.6, Infinity, 1, 1e35, 0, 0, 0.2, 1, 0.5, 0, 0.6, 1e-25, 1);
    const mixed = new Float64Array(good.length + bad.length);
    mixed.set(good.subarray(0, 2 * TIP_STRIDE), 0); mixed.set(bad, 2 * TIP_STRIDE); mixed.set(good.subarray(2 * TIP_STRIDE), 2 * TIP_STRIDE + bad.length);
    eq(prepareTips(mixed, SOFT).count, 4, "只有四颗算数");
    same(tipCoverage(cells, mixed, SOFT), base, "夹着不算的笔尖，结果一样");
    // 每一格多带一个不是有限的数的位置、最后多一格只有这种位置
    const cell: number[] = [], position: number[] = [];
    for (let i = 0; i < cells.count; i++) { cell.push(cells.cell[2 * i], cells.cell[2 * i + 1], cells.cell[2 * i], cells.cell[2 * i + 1]); position.push(NaN, 0, 0, cells.position[3 * i], cells.position[3 * i + 1], cells.position[3 * i + 2]); }
    cell.push(999, 999); position.push(Infinity, 0, 0);
    const got = tipCoverage({ count: cell.length / 2, cell: Int32Array.from(cell), position: Float64Array.from(position) }, good, SOFT);
    same(got, [...base, 0], "不算的位置不影响这一格；一个位置都不剩的格吃 0");
  });
});
