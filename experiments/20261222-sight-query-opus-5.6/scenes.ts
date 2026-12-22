// 视线查询原型：几种场景，面数凑到 N 附近。Claude Opus 5.6 · 2026-12-21
import { ModelBuilder, add, cross, randomUnit, rng, unit, type Model, type V3 } from "./model.ts";

export const SCENES = ["house", "house30", "louver", "chaos", "wall"] as const;
export type SceneName = (typeof SCENES)[number];

/** 面数随「小面的边长」平方反比地变：试两三次凑到 N 的 3% 以内。 */
function fit(N: number, guess: number, make: (s: number) => ModelBuilder): ModelBuilder {
  let s = guess, b = make(s);
  for (let i = 0; i < 6 && Math.abs(b.faces / N - 1) > 0.03; i++) { s *= Math.sqrt(b.faces / N); b = make(s); }
  return b;
}
/** 平面上一块矩形铺满小方块。skip = 哪几格不铺（窗洞）。 */
function tiles(b: ModelBuilder, o: V3, u: V3, v: V3, lu: number, lv: number, s: number, skip?: (x: number, y: number) => boolean): void {
  const nu = Math.max(1, Math.round(lu / s)), nv = Math.max(1, Math.round(lv / s));
  const at = (i: number, j: number): V3 => add(add(o, u, (lu * i) / nu), v, (lv * j) / nv);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    if (skip?.((lu * (i + 0.5)) / nu, (lv * (j + 0.5)) / nv)) continue;
    b.face([[at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]]);
  }
}
/** 一块矩形的面，上面 nx × ny 个矩形洞；碎片 = 照洞的边线切出来的格子（没有 T 形接头）。fill = 洞里另放一张面。 */
function pierced(b: ModelBuilder, o: V3, u: V3, v: V3, lu: number, lv: number, nx: number, ny: number, fill: boolean): void {
  const xs: number[] = [0], ys: number[] = [0];
  for (let i = 0; i < nx; i++) xs.push((lu * (i + 0.25)) / nx, (lu * (i + 0.75)) / nx);
  for (let j = 0; j < ny; j++) ys.push((lv * (j + 0.25)) / ny, (lv * (j + 0.75)) / ny);
  xs.push(lu); ys.push(lv);
  const at = (x: number, y: number): V3 => add(add(o, u, x), v, y);
  const holes: V3[][] = [], pieces: V3[][] = [];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const q = [at(xs[i], ys[j]), at(xs[i + 1], ys[j]), at(xs[i + 1], ys[j + 1]), at(xs[i], ys[j + 1])];
    if (i % 2 === 1 && j % 2 === 1) holes.push([q[0], q[3], q[2], q[1]]); else pieces.push(q);
  }
  b.face([[at(0, 0), at(lu, 0), at(lu, lv), at(0, lv)], ...holes], pieces);
  if (fill) for (const h of holes) b.face([[...h].reverse()]);
}

/** 铺满小面的房子：两层楼，楼板、内外墙两侧、坡屋顶都铺小方块；另有一整块大地面、一张开了 60 个灯孔的吊顶、窗框。turn = 整栋绕竖轴转多少度。 */
function house(N: number, turn: number): ModelBuilder {
  const c = Math.cos((turn * Math.PI) / 180), sn = Math.sin((turn * Math.PI) / 180);
  const X: V3 = [c, sn, 0], Y: V3 = [-sn, c, 0], Z: V3 = [0, 0, 1], at = (x: number, y: number, z: number): V3 => add(add(add([0, 0, 0], X, x), Y, y), Z, z);
  return fit(N, Math.sqrt(1500 / N), (s) => {
    const b = new ModelBuilder(), L = 12, W = 9, H = 3, T = 0.2;
    b.face([[at(-15, -15, -0.3), at(27, -15, -0.3), at(27, 24, -0.3), at(-15, 24, -0.3)]]);
    for (let k = 0; k < 2; k++) {
      tiles(b, at(0, 0, k * H), X, Y, L, W, s); tiles(b, at(0, 0, k * H - 0.15), X, Y, L, W, s);
      pierced(b, at(0, 0, (k + 1) * H - 0.4), X, Y, L, W, 10, 6, false);
      const win = (x: number, z: number): boolean => x % 3 > 1 && x % 3 < 2.2 && z > 0.9 && z < 2.1;
      for (const y of [0, W]) for (const t of [0, T]) tiles(b, at(0, y + (y ? t : -t), k * H), X, Z, L, H, s, win);
      for (const x of [0, L]) for (const t of [0, T]) tiles(b, at(x + (x ? t : -t), 0, k * H), Y, Z, W, H, s, win);
      for (const x of [4, 8]) for (const t of [0, 0.12]) tiles(b, at(x + t, 0, k * H), Y, Z, W, H, s, (y, z) => y % 4.5 > 1 && y % 4.5 < 1.9 && z < 2.1);
      for (const t of [0, 0.12]) tiles(b, at(0, 4.5 + t, k * H), X, Z, L, H, s, (x, z) => x % 4 > 1.5 && x % 4 < 2.4 && z < 2.1);
      for (let x = 1; x < L; x += 3) for (const y of [-0.12, W + 0.06]) b.box(at(x, y, k * H + 0.9), add([0, 0, 0], X, 1.2), add([0, 0, 0], Y, 0.06), [0, 0, 0.06]);
    }
    const up1 = unit(add(add([0, 0, 0], Y, 5), Z, 3)), up2 = unit(add(add([0, 0, 0], Y, -5), Z, 3)), slope = Math.hypot(5, 3);
    for (const t of [0, 0.15]) { tiles(b, at(-0.5, -0.5, 6 + t), X, up1, L + 1, slope, s); tiles(b, at(-0.5, W + 0.5, 6 + t), X, up2, L + 1, slope, s); }
    return b;
  });
}
/** 百叶窗：一扇 6 米见方、150 片，每片 6 米长 5 厘米宽 5 毫米厚、间距 4 厘米；每一扇的朝向随机（片是斜的），散在一栋大楼那么大的地方。 */
function louver(N: number): ModelBuilder {
  const b = new ModelBuilder(), r = rng(7), panels = Math.max(1, Math.round(N / 900)), side = 6 * Math.cbrt(panels) * 1.6;
  for (let i = 0; i < panels; i++) {
    const o: V3 = [side * r(), side * r(), side * r() * 0.5], d = randomUnit(r), n = unit(cross(d, randomUnit(r))), m = cross(n, d);
    const tilt = r() * Math.PI, wd: V3 = add(add([0, 0, 0], m, Math.cos(tilt)), n, Math.sin(tilt)), th = cross(d, wd);
    for (let k = 0; k < 150; k++) b.box(add(o, m, 0.04 * k), add([0, 0, 0], d, 6), add([0, 0, 0], wd, 0.05), add([0, 0, 0], th, 0.005));
  }
  return b;
}
/** 方向杂乱的：盒子，三条棱各从 3 厘米到 3 米（对数均匀），朝向随机。密度不随 N 变（N 大 = 地方大）。 */
function chaos(N: number): ModelBuilder {
  const b = new ModelBuilder(), r = rng(11), boxes = Math.round(N / 6), side = 30 * Math.cbrt(boxes / 16667), len = (): number => 0.03 * Math.pow(100, r());
  for (let i = 0; i < boxes; i++) {
    const u = randomUnit(r), v = unit(cross(u, randomUnit(r))), w = cross(u, v), z: V3 = [0, 0, 0];
    b.box([side * r(), side * r(), side * r()], add(z, u, len()), add(z, v, len()), add(z, w, len()));
  }
  return b;
}
/** 一面大墙开 N − 1 个窗洞，每个洞里一块玻璃：一张面的圈特别长（4N 个角）。墙是斜放的。 */
function wall(N: number): ModelBuilder {
  const b = new ModelBuilder(), nx = Math.round(Math.sqrt(N * 2)), ny = Math.round(N / nx), u = unit([1, 0.4, 0]), v = unit([-0.08, 0.2, 1]);
  pierced(b, [0, 0, 0], u, unit(add(v, u, -(v[0] * u[0] + v[1] * u[1] + v[2] * u[2]))), nx * 0.5, ny * 0.5, nx, ny, true);
  return b;
}
export function scene(name: SceneName, N: number): Model {
  const b = name === "house" ? house(N, 0) : name === "house30" ? house(N, 30) : name === "louver" ? louver(N) : name === "chaos" ? chaos(N) : wall(N);
  return b.finish(name);
}
