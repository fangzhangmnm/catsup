// 漫延加容隙，邻居由叫的人答（绘制工单第 72 刀的小实验，不是产品代码）。
// created 2026-12-17 by Claude Opus 5.5
// 规矩照画画的 _gapFloodMask（离线 ≥ r 的格 E → E 往外 < r 的格 O → O 里自由走、窄处只进不出）；
// 换掉的只有量距离：每格记着到最近那一格的向量，沿邻居一格一格传，过接缝照对面的朝向转。
// step(p, dir, visit)：从格 p 往 dir 走，对面每一格叫一次 visit(q, a, b, c, d, sx, sy)：
//   p 的坐标系里的向量 v，换到 q 那边 = [a b; c d]·v − s。普通的一步 = 单位矩阵，s = 走的方向。
//   返回 false = 这边要停（停的棱）：当成外面紧贴着一格线。
export const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const T = 6, SIZE = 1 << T;
/** 按图块开的平面：写到才开。stats 记开了多少字节。 */
class Plane {
  constructor(w, h, Kind, per, stats, name) { Object.assign(this, { w, tw: (w + SIZE - 1) >> T, Kind, per, stats, name, tiles: new Map() }); }
  at(p, make) {
    const x = p % this.w, y = (p - x) / this.w, k = (y >> T) * this.tw + (x >> T);
    let t = this.tiles.get(k);
    if (!t && make) { t = new this.Kind(SIZE * SIZE * this.per); this.tiles.set(k, t); this.stats[this.name] = (this.stats[this.name] ?? 0) + t.byteLength; }
    this.i = ((y & (SIZE - 1)) * SIZE + (x & (SIZE - 1))) * this.per;
    return t;
  }
  get(p) { const t = this.at(p, false); return t ? t[this.i] : 0; }
  set(p, v) { this.at(p, true)[this.i] = v; }
}
/** 到最近的源的向量，传到 limit 为止。keep = 每格留几个候选。 */
function spread(w, h, seeds, limit2, inside, step, keep, stats, name) {
  const pl = new Plane(w, h, Float32Array, 2 * keep, stats, name), queue = [];
  const offer = (p, x, y) => {
    const d = x * x + y * y; if (d > limit2) return;
    let t = pl.at(p, true), i = pl.i;
    // 没写过 = (0,0)；源自己的向量也是 0，用 NaN 区分不值得：存的时候 x 加 1e4
    for (let k = 0; k < keep; k++) {
      const X = t[i + 2 * k]; if (X === 0) { t[i + 2 * k] = x + 1e4; t[i + 2 * k + 1] = y; queue.push(p, x, y); return; }
      const ox = X - 1e4, oy = t[i + 2 * k + 1];
      if (Math.abs(ox - x) < 1e-2 && Math.abs(oy - y) < 1e-2) return;
      if (d < ox * ox + oy * oy - 1e-3) { for (let m = keep - 1; m > k; m--) { t[i + 2 * m] = t[i + 2 * m - 2]; t[i + 2 * m + 1] = t[i + 2 * m - 1]; } t[i + 2 * k] = x + 1e4; t[i + 2 * k + 1] = y; queue.push(p, x, y); return; }
    }
  };
  for (const [p, x, y] of seeds) offer(p, x, y);
  for (let n = 0; n < queue.length; n += 3) { const p = queue[n], x = queue[n + 1], y = queue[n + 2];
    for (let d = 0; d < 4; d++) step(p, d, (q, a, b, c, e, sx, sy) => { if (inside(q)) offer(q, a * x + b * y - sx, c * x + e * y - sy); }); }
  return (p) => { const t = pl.at(p, false); if (!t || t[pl.i] === 0) return Infinity; const x = t[pl.i] - 1e4, y = t[pl.i + 1]; return x * x + y * y; };
}
export function flood({ w, h, start, isBarrier, step, gap = 0, keep = 2, stats = {} }) {
  if (isBarrier(start)) return null;
  // ① 普通漫延：容隙的结果一定在它里面，所以后面只在它里面量
  const C = new Plane(w, h, Uint8Array, 1, stats, "mark"), cells = [start], walls = []; C.set(start, 1);
  for (let n = 0; n < cells.length; n++) { const p = cells[n]; for (let d = 0; d < 4; d++) {
    const open = step(p, d, (q, a, b, c, e, sx, sy) => { if (isBarrier(q)) { if (gap > 0) walls.push([p, a * sx + c * sy, b * sx + e * sy]); } else if (!C.get(q)) { C.set(q, 1); cells.push(q); } });
    if (open === false && gap > 0) walls.push([p, DIRS[d][0], DIRS[d][1]]); } }
  if (!(gap > 0)) return cells;
  const r = gap / 2, r2 = r * r, inside = (q) => C.get(q) === 1, eps = 1e-2;
  const toWall = spread(w, h, walls, r2, inside, step, keep, stats, "distance");
  const E = cells.filter((p) => toWall(p) >= r2 - eps); if (!E.length) return cells;
  const toE = spread(w, h, E.map((p) => [p, 0, 0]), r2, inside, step, keep, stats, "distance");
  const inO = (p) => toE(p) < r2 - eps;
  let seeds = inO(start) ? [start] : [];
  for (let seen = new Set([start]), front = [start], k = 0; k < Math.ceil(r) && front.length && !seeds.length; k++) { const next = [];
    for (const p of front) for (let d = 0; d < 4; d++) step(p, d, (q) => { if (seen.has(q) || isBarrier(q)) return; seen.add(q); if (inO(q)) seeds.push(q); next.push(q); }); front = next; }
  if (!seeds.length) return cells;
  const M = new Plane(w, h, Uint8Array, 1, stats, "mark"), out = []; for (const p of seeds) if (!M.get(p)) { M.set(p, 1); out.push(p); }
  for (let n = 0; n < out.length; n++) { const p = out[n], o = inO(p); for (let d = 0; d < 4; d++) step(p, d, (q) => { if (M.get(q) || isBarrier(q) || (!o && inO(q))) return; M.set(q, 1); out.push(q); }); }
  return out;
}
export const plainStep = (w, h) => (p, d, visit) => { const x = p % w, y = (p - x) / w, X = x + DIRS[d][0], Y = y + DIRS[d][1]; if (X >= 0 && Y >= 0 && X < w && Y < h) visit(Y * w + X, 1, 0, 0, 1, DIRS[d][0], DIRS[d][1]); return true; };
