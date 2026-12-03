// test/nurbs.test.ts —— NURBS 小库（src/utilities/nurbs/）：插值过点、直线还是直线、圆还是圆、四分之一圆的有理表示、蒙皮在列上等于列的插值曲线。
// created 2026-12-03 by Claude Opus 5.5。数是手算的（或者是几何上必然的：对称、共线）。
import { describe, it, eq, assert as ok } from "./runner.mjs";
import { curvePoint, interpolateCurve, skin, surfacePoint, averagedKnots } from "../src/utilities/nurbs/index.ts";

const near = (a: readonly number[], b: readonly number[], tol = 1e-9) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= tol;

describe("曲线插值（The NURBS Book 9.2.1）", () => {
  it("开的三次：在自己的参数处正好经过五个点", () => {
    const P = [0, 0, 0, 1, 2, 0, 3, 3, 1, 4, 1, 2, 6, 0, 0];
    const c = interpolateCurve(P, { degree: 3 });
    eq(c.degree, 3, "三次");
    c.params.forEach((t, k) => ok(near(curvePoint(c, t), P.slice(3 * k, 3 * k + 3)), `第 ${k} 个点`));
  });
  it("等距的共线点：插出来还是那条直线，参数一半处在正中", () => {
    const P = [0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0, 4, 0, 0];
    const c = interpolateCurve(P);
    for (const t of [0.1, 0.37, 0.5, 0.93]) { const q = curvePoint(c, t); ok(Math.abs(q[1]) < 1e-12 && Math.abs(q[2]) < 1e-12, `t = ${t} 在 x 轴上`); }
    ok(near(curvePoint(c, 0.5), [2, 0, 0]), "正中 = (2, 0, 0)");
  });
  it("两个点：降成一次，就是线段", () => {
    const c = interpolateCurve([0, 0, 0, 2, 4, 6]);
    eq(c.degree, 1, "一次");
    ok(near(curvePoint(c, 0.25), [0.5, 1, 1.5]), "四分之一处");
  });
  it("节点求平均（9.8 式）：五个点、三次 = 0 0 0 0 · (t1+t2+t3)/3 · 1 1 1 1", () => {
    const U = averagedKnots([0, 0.1, 0.5, 0.6, 1], 3);
    eq(U.length, 9, "5 + 3 + 1");
    ok(Math.abs(U[4] - 0.4) < 1e-15, "(0.1 + 0.5 + 0.6) / 3 = 0.4");
  });
  it("闭的：正八边形的八个顶点，插出来过这八个点；八个点之间的正中离圆心一样远（对称），而且接近 1", () => {
    const P: number[] = [];
    for (let i = 0; i < 8; i++) P.push(Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4), 0);
    const c = interpolateCurve(P, { closed: true });
    c.params.forEach((t, k) => ok(near(curvePoint(c, t), P.slice(3 * k, 3 * k + 3)), `第 ${k} 个点`));
    const radii = c.params.map((t) => { const q = curvePoint(c, t + 1 / 16); return Math.hypot(q[0], q[1]); });
    ok(Math.max(...radii) - Math.min(...radii) < 1e-9, "八处一样");
    ok(Math.abs(radii[0] - 1) < 0.01, `接近 1（${radii[0]}）`);
    ok(near(curvePoint(c, c.params[3] + 1), P.slice(9, 12)), "周期是 1");
  });
});

describe("有理（A4.1）", () => {
  it("四分之一圆：控制点 (1,0) (1,1) (0,1)，权重 1 √2/2 1，二次 —— 每一处离圆心都正好是 1", () => {
    const c = { degree: 2, knots: [0, 0, 0, 1, 1, 1], points: [1, 0, 0, 1, 1, 0, 0, 1, 0], weights: [1, Math.SQRT1_2, 1], closed: false };
    for (const u of [0, 0.2, 0.5, 0.77, 1]) { const q = curvePoint(c, u); ok(Math.abs(Math.hypot(q[0], q[1]) - 1) < 1e-15, `u = ${u}`); }
    ok(near(curvePoint(c, 0.5), [Math.SQRT1_2, Math.SQRT1_2, 0], 1e-15), "正中在 45°");
  });
});

describe("蒙皮（10.3 / 9.2.5）", () => {
  const sec = (r: number, z: number) => { const s: number[] = []; for (let i = 0; i < 6; i++) s.push(r * Math.cos((i * Math.PI) / 3), r * Math.sin((i * Math.PI) / 3), z); return s; };
  it("在数据参数处正好落在截面的点上", () => {
    const S = [sec(1, 0), sec(2, 1), sec(1.5, 2), sec(1, 3)];
    const { surface, uParams, vParams } = skin(S, { closedU: true });
    vParams.forEach((v, k) => uParams.forEach((u, i) => ok(near(surfacePoint(surface, u, v), S[k].slice(3 * i, 3 * i + 3), 1e-9), `截面 ${k} 第 ${i} 个`)));
  });
  it("在第 i 列的参数上，曲面 = 第 i 列点照同一组参数插出来的曲线（放样只解列，靠的就是这个）", () => {
    const S = [sec(1, 0), sec(2, 1), sec(1.5, 2), sec(1, 3)];
    const { surface, uParams, vParams } = skin(S, { closedU: true });
    const col = (i: number) => S.flatMap((s) => s.slice(3 * i, 3 * i + 3));
    for (const i of [0, 2, 5]) {
      const c = interpolateCurve(col(i), { params: vParams });
      for (const v of [0.13, 0.5, 0.81]) ok(near(surfacePoint(surface, uParams[i], v), curvePoint(c, v), 1e-9), `第 ${i} 列 v = ${v}`);
    }
  });
});
