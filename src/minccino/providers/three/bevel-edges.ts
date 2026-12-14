// minccino/providers/three/bevel-edges.ts —— 倒角要的那几列：照几何交的拓扑事实，用到时在引擎里算（全量那条 shader 读，pbr-shader.ts 的 bevelTerm）。
// created 2026-12-14 by Claude Opus 5.5（绘制工单第 49 刀第二版；user 12-14：「如果引擎能自己推断的话接口是可以窄一点，关键是哪种性能消耗贵」→ 只在画风开着倒角时算）
//
// 读几何交的（scene-source.ts 的 PoolGeometry）：三角形的 position、face、ring；faceEdges；线的 edge、a、b、w1、w2、faces、flag。全部按下标查表，不按位置比。
// 交出去的（每个三角形顶点一格，一个三角形的三个顶点写一样的；三角形的第 i 条边 = 顶点 i 对着的那条边）：
//   n0 / n1 / n2（3，有符号字节、归一化）= 第 i 条边是两张面之间的一条硬边时，另一张面的法向（翻成和这张面绕向一致的那一面）；不是 = 0。
//   height（3）= 顶点 i 到第 i 条边的距离（片元离第 i 条边多远 = 重心坐标的第 i 格 × 它）。
//   thick（3）= 第 i 条边那里有多厚 = 两侧两张面的水力直径（4 × 面积 ÷ 周长）取小的；不是硬边 = 0。
//     user 12-14：「这个就是改一点点visual但是快很多对吧，可以」——以前是「面上的点离这条边最远多远」，一张面要扫边数的平方遍。
// 硬边 = 挨着正好两张面、着色上不平滑（线的 flag 没有 SMOOTH）。藏起来的边不在线里：那里不倒角（要补，记在绘制工单第三十九节）。
// 一样东西一个长度单位：height、thick 都是这份几何自己的坐标（米）；shader 里只用两者的比，摆放的缩放不影响。
import { LINE_FLAG, type PoolGeometry } from "../../contract/scene-source.ts";

export interface BevelColumns { readonly n0: Int8Array; readonly n1: Int8Array; readonly n2: Int8Array; readonly height: Float32Array; readonly thick: Float32Array }

/** 几何没交 ring、faceEdges、线的 faces 其中一样 = null（这份几何不倒角）。 */
export function bevelColumns(pg: PoolGeometry): BevelColumns | null {
  const V = pg.tris.count, TA = pg.tris.attributes, LA = pg.lines.attributes, fe = pg.faceEdges;
  const ringA = TA.ring, sidesA = LA.faces;
  if (!fe || !ringA || !sidesA || V < 3) return null;
  const X = TA.position.array, face = pg.tris.face, ring = ringA.array, start = fe.start, ringEdge = fe.edge;
  const L = pg.lines.count, lineEdge = pg.lines.edge, sides = sidesA.array, flag = LA.flag.array, a = LA.a.array, b = LA.b.array, w1 = LA.w1.array, w2 = LA.w2.array;
  const nF = start.length - 1;

  // 边的行号 → 第几段线（没有线 = −1：藏起来的边）
  let maxE = -1;
  for (let i = 0; i < L; i++) if (lineEdge[i] > maxE) maxE = lineEdge[i];
  const lineOf = new Int32Array(maxE + 1).fill(-1);
  for (let i = 0; i < L; i++) lineOf[lineEdge[i]] = i;
  const lineAt = (e: number): number => (e >= 0 && e <= maxE ? lineOf[e] : -1);

  /** 三角形 t 的第 i 条边是它那张面一圈上的第几条边（不是面的边 = −1：面里切出来的对角线）。 */
  const ringEdgeOf = (t: number, i: number): number => {
    const f = face[t], m = start[f + 1] - start[f], ja = ring[3 * t + (i + 1) % 3], jb = ring[3 * t + (i + 2) % 3];
    return (ja + 1) % m === jb ? ja : (jb + 1) % m === ja ? jb : -1;
  };
  const T = (V / 3) | 0;
  const p = (v: number, q: number): number => X[3 * v + q];
  const len = (u: number, v: number): number => Math.hypot(p(v, 0) - p(u, 0), p(v, 1) - p(u, 1), p(v, 2) - p(u, 2));

  // 每张面的水力直径：面积 = 它的三角形加起来；周长 = 它的三角形里是面的边的那几条加起来（每条面的边正好在一个三角形里）
  const area = new Float64Array(nF), perim = new Float64Array(nF), cross = new Float64Array(3 * T);
  for (let t = 0; t < T; t++) {
    const v0 = 3 * t, f = face[t];
    const ux = p(v0 + 1, 0) - p(v0, 0), uy = p(v0 + 1, 1) - p(v0, 1), uz = p(v0 + 1, 2) - p(v0, 2);
    const wx = p(v0 + 2, 0) - p(v0, 0), wy = p(v0 + 2, 1) - p(v0, 1), wz = p(v0 + 2, 2) - p(v0, 2);
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    cross[3 * t] = cx; cross[3 * t + 1] = cy; cross[3 * t + 2] = cz;
    area[f] += Math.hypot(cx, cy, cz) / 2;
    for (let i = 0; i < 3; i++) if (ringEdgeOf(t, i) >= 0) perim[f] += len(v0 + (i + 1) % 3, v0 + (i + 2) % 3);
  }
  const diameter = (f: number): number => (f >= 0 && f < nF && perim[f] > 0 ? (4 * area[f]) / perim[f] : 0);

  const n0 = new Int8Array(3 * V), n1 = new Int8Array(3 * V), n2 = new Int8Array(3 * V), height = new Float32Array(3 * V), thick = new Float32Array(3 * V);
  const normals = [n0, n1, n2];
  const q = (v: number): number => Math.max(-127, Math.min(127, Math.round(v * 127)));
  for (let t = 0; t < T; t++) {
    const v0 = 3 * t, f = face[t], area2 = Math.hypot(cross[3 * t], cross[3 * t + 1], cross[3 * t + 2]);
    if (area2 <= 0) continue;
    const nfx = cross[3 * t] / area2, nfy = cross[3 * t + 1] / area2, nfz = cross[3 * t + 2] / area2;   // 这张面的法向（三角形的绕向 = 面的绕向）
    for (let i = 0; i < 3; i++) {
      const l = len(v0 + (i + 1) % 3, v0 + (i + 2) % 3), h = l > 0 ? area2 / l : 0;
      let gx = 0, gy = 0, gz = 0, th = 0;
      const k = ringEdgeOf(t, i), ln = k >= 0 ? lineAt(ringEdge[start[f] + k]) : -1;
      const fl = ln >= 0 ? flag[ln] : 0;
      if (ln >= 0 && (fl & LINE_FLAG.FACES) === 2 && !(fl & LINE_FLAG.SMOOTH)) {
        const s0 = sides[2 * ln], s1 = sides[2 * ln + 1];
        const mine = s0 === f && s1 !== f ? w1 : s1 === f && s0 !== f ? w2 : null, other = mine === w1 ? w2 : w1, g = mine === w1 ? s1 : s0;
        if (mine) {
          // 两张面绕向一致时，过这条边的走向相反：n_g 的朝向照 n_f 在 d × w 上的符号反过来取（绕向不一致也算得对）
          const dx = b[3 * ln] - a[3 * ln], dy = b[3 * ln + 1] - a[3 * ln + 1], dz = b[3 * ln + 2] - a[3 * ln + 2];
          const mx = mine[3 * ln], my = mine[3 * ln + 1], mz = mine[3 * ln + 2], ox = other[3 * ln], oy = other[3 * ln + 1], oz = other[3 * ln + 2];
          const sf = Math.sign(nfx * (dy * mz - dz * my) + nfy * (dz * mx - dx * mz) + nfz * (dx * my - dy * mx));
          const cx = dy * oz - dz * oy, cy = dz * ox - dx * oz, cz = dx * oy - dy * ox, cl = Math.hypot(cx, cy, cz);
          if (sf !== 0 && cl > 0) {
            gx = (-sf * cx) / cl; gy = (-sf * cy) / cl; gz = (-sf * cz) / cl;
            const df = diameter(f), dg = diameter(g);
            th = df > 0 && dg > 0 ? Math.min(df, dg) : Math.max(df, dg);   // 对面藏着（没有三角形）= 只看这一侧
          }
        }
      }
      for (let c = 0; c < 3; c++) {
        const o = 3 * (v0 + c);
        height[o + i] = h; thick[o + i] = th;
        const nn = normals[i]!; nn[o] = q(gx); nn[o + 1] = q(gy); nn[o + 2] = q(gz);
      }
    }
  }
  return { n0, n1, n2, height, thick };
}
