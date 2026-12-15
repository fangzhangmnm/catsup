// minccino/providers/three/bevel-edges.ts —— 倒角要的那几列：照几何交的拓扑事实，用到时在引擎里算（全量那条 shader 读，pbr-shader.ts 的 bevelTerm）。
// created 2026-12-14 by Claude Opus 5.5（绘制工单第 49 刀第二版；user 12-14：「如果引擎能自己推断的话接口是可以窄一点，关键是哪种性能消耗贵」→ 只在画风开着倒角时算）
// edited 2026-12-15 by Claude Fable 5.2（绘制工单第 57 刀）：只照这份几何自己的下标连——三角形的 line（每条边落在第几段线、哪一侧）、polygon（第几张面）。
//   以前拿 tris.face、lines.edge（对外的行号，修改器算过之后同一个行号会出现几次）去查 faceEdges、线的 faces（最后那一份表的行号）：开着 mirror 时全部对不上、不倒角。
//   藏起来的边也倒角：它们在 hiddenLines 里（不画），line 指得到。
//
// 读几何交的（scene-source.ts 的 PoolGeometry）：三角形的 position、line、polygon；lines 和 hiddenLines 的 a、b、w1、w2、flag。不读任何行号。
// 交出去的（每个三角形顶点一格，一个三角形的三个顶点写一样的；三角形的第 i 条边 = 顶点 i 对着的那条边）：
//   n0 / n1 / n2（3，有符号字节、归一化）= 第 i 条边是两张面之间的一条硬边时，另一张面的法向（翻成和这张面绕向一致的那一面）；不是 = 0。
//   height（3）= 顶点 i 到第 i 条边的距离（片元离第 i 条边多远 = 重心坐标的第 i 格 × 它）。
//   thick（3）= 第 i 条边那里有多厚 = 两侧两张面的水力直径（4 × 面积 ÷ 周长）取小的；不是硬边 = 0。
//     user 12-14：「这个就是改一点点visual但是快很多对吧，可以」——以前是「面上的点离这条边最远多远」，一张面要扫边数的平方遍。
//     水力直径在正方形的面上 = 边长；细长的面上接近宽的两倍，所以倒角宽度（画风的 bevel × 它）在细长的面上两侧可以叠在一起（shader 里两条边的弯法各算各的、加起来）。
// 硬边 = 挨着正好两张面、着色上不平滑（线的 flag 没有 SMOOTH）、两侧不是同一张面。
// 一样东西一个长度单位：height、thick 都是这份几何自己的坐标（米）；shader 里只用两者的比，摆放的缩放不影响。
import { LINE_FLAG, type PoolGeometry } from "../../contract/scene-source.ts";

export interface BevelColumns { readonly n0: Int8Array; readonly n1: Int8Array; readonly n2: Int8Array; readonly height: Float32Array; readonly thick: Float32Array }

/** 几何没交三角形的 line、polygon = null（这份几何不倒角）。 */
export function bevelColumns(pg: PoolGeometry): BevelColumns | null {
  const V = pg.tris.count, line = pg.tris.line, polygon = pg.tris.polygon;
  if (!line || !polygon || V < 3) return null;
  const X = pg.tris.attributes.position.array, T = (V / 3) | 0;
  // 第几段线 → 它在哪一份里（画的 / 藏着的）、那一份里的第几段
  const shown = pg.lines, hidden = pg.hiddenLines, nShown = shown.count, nLines = nShown + (hidden?.count ?? 0);
  const part = (li: number) => (li < nShown ? shown : hidden!).attributes, at = (li: number): number => (li < nShown ? li : li - nShown);
  const p = (v: number, q: number): number => X[3 * v + q];
  const len = (u: number, v: number): number => Math.hypot(p(v, 0) - p(u, 0), p(v, 1) - p(u, 1), p(v, 2) - p(u, 2));
  /** 三角形 t 的第 i 条边（顶点 i 对着的）落在哪段线、哪一侧（line 那一格的值；不是面的边、指不到线 = −1）。 */
  const lineOfEdge = (t: number, i: number): number => { const c = line[3 * t + (i + 1) % 3]; return c >= 0 && c >> 1 < nLines ? c : -1; };

  // 每张面的水力直径：面积 = 它的三角形加起来；周长 = 它的三角形里是面的边的那几条加起来（每条面的边正好在一个三角形里）。顺手记下每段线两侧各是第几张面。
  let nPoly = 0;
  for (let t = 0; t < T; t++) if (polygon[t] >= nPoly) nPoly = polygon[t] + 1;
  const area = new Float64Array(nPoly), perim = new Float64Array(nPoly), cross = new Float64Array(3 * T), sidePolygon = new Int32Array(2 * nLines).fill(-1);
  for (let t = 0; t < T; t++) {
    const v0 = 3 * t, f = polygon[t];
    const ux = p(v0 + 1, 0) - p(v0, 0), uy = p(v0 + 1, 1) - p(v0, 1), uz = p(v0 + 1, 2) - p(v0, 2);
    const wx = p(v0 + 2, 0) - p(v0, 0), wy = p(v0 + 2, 1) - p(v0, 1), wz = p(v0 + 2, 2) - p(v0, 2);
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    cross[3 * t] = cx; cross[3 * t + 1] = cy; cross[3 * t + 2] = cz;
    if (f < 0) continue;
    area[f] += Math.hypot(cx, cy, cz) / 2;
    for (let i = 0; i < 3; i++) { const c = lineOfEdge(t, i); if (c >= 0) { perim[f] += len(v0 + (i + 1) % 3, v0 + (i + 2) % 3); sidePolygon[c] = f; } }
  }
  const diameter = (f: number): number => (f >= 0 && perim[f] > 0 ? (4 * area[f]) / perim[f] : 0);

  const n0 = new Int8Array(3 * V), n1 = new Int8Array(3 * V), n2 = new Int8Array(3 * V), height = new Float32Array(3 * V), thick = new Float32Array(3 * V);
  const normals = [n0, n1, n2];
  const q = (v: number): number => Math.max(-127, Math.min(127, Math.round(v * 127)));
  for (let t = 0; t < T; t++) {
    const v0 = 3 * t, f = polygon[t], area2 = Math.hypot(cross[3 * t], cross[3 * t + 1], cross[3 * t + 2]);
    if (area2 <= 0) continue;
    const nfx = cross[3 * t] / area2, nfy = cross[3 * t + 1] / area2, nfz = cross[3 * t + 2] / area2;   // 这张面的法向（三角形的绕向 = 面的绕向）
    for (let i = 0; i < 3; i++) {
      const l = len(v0 + (i + 1) % 3, v0 + (i + 2) % 3), h = l > 0 ? area2 / l : 0;
      let gx = 0, gy = 0, gz = 0, th = 0;
      const c = lineOfEdge(t, i);
      if (c >= 0 && f >= 0) {
        const li = c >> 1, A = part(li), k = at(li), fl = A.flag.array[k], g = sidePolygon[c ^ 1];   // g = 另一侧是第几张面（藏着、没有三角形 = −1）
        if ((fl & LINE_FLAG.FACES) === 2 && !(fl & LINE_FLAG.SMOOTH) && g !== f) {
          const a = A.a.array, b = A.b.array, mine = (c & 1 ? A.w2 : A.w1).array, other = (c & 1 ? A.w1 : A.w2).array;
          // 两张面绕向一致时，过这条边的走向相反：n_g 的朝向照 n_f 在 d × w 上的符号反过来取（绕向不一致也算得对）
          const dx = b[3 * k] - a[3 * k], dy = b[3 * k + 1] - a[3 * k + 1], dz = b[3 * k + 2] - a[3 * k + 2];
          const mx = mine[3 * k], my = mine[3 * k + 1], mz = mine[3 * k + 2], ox = other[3 * k], oy = other[3 * k + 1], oz = other[3 * k + 2];
          const sf = Math.sign(nfx * (dy * mz - dz * my) + nfy * (dz * mx - dx * mz) + nfz * (dx * my - dy * mx));
          const cx = dy * oz - dz * oy, cy = dz * ox - dx * oz, cz = dx * oy - dy * ox, cl = Math.hypot(cx, cy, cz);
          if (sf !== 0 && cl > 0) {
            gx = (-sf * cx) / cl; gy = (-sf * cy) / cl; gz = (-sf * cz) / cl;
            const df = diameter(f), dg = diameter(g);
            th = df > 0 && dg > 0 ? Math.min(df, dg) : Math.max(df, dg);   // 对面藏着（没有三角形）= 只看这一侧
          }
        }
      }
      for (let c2 = 0; c2 < 3; c2++) {
        const o = 3 * (v0 + c2);
        height[o + i] = h; thick[o + i] = th;
        const nn = normals[i]!; nn[o] = q(gx); nn[o + 1] = q(gy); nn[o + 2] = q(gz);
      }
    }
  }
  return { n0, n1, n2, height, thick };
}
