// src/derived-data/final-surface-hit/index.ts —— derived query「最后那一份上的落点」：一条射线打在一个定义最后那一份的哪里。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 6 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第 3.2 节）。
//
// derived query（见 ../in-part-tree）：派生数据这一家的，不存任何东西，每次问都当场从输入答；不订阅、不上名单。
// 读的两样（都是派生数据）：照「最后那一份」切的三角形的缓存（和显示的三角形同一份：开了细分 = 光滑的那一份，镜出来的那一半也在里面）；
//   derived attributes 的来历（最后那一份的面 → 存着的哪张面）。
// 不认识：UV、图、笔、相机、屏幕、部件的摆放、别的东西挡没挡着。
//   · 要落点在某一列上的值（UV）：问的人拿 corners、weights 去那一列上自己混。
//   · 屏幕上一点 → 射线、是哪一份部件、别的东西挡着没有：画笔工具的事（第 16 刀）。射线是这个定义自己的坐标（米）。
//   · 藏起来的面（面上的 hide_poly）照样打得中：三角形的缓存不认识藏没藏，要不要跳过由问的人看 face 定。
// 怎么答：每个三角形求一次交（两面都算），留离射线起点最近的那一个；一样近 = 面的行号小的那一个。方向不用归一。
// 代价（指导意见，没量）：问一次 = 这个定义最后那一份的三角形全过一遍。内核架构提案第七½节第 2 条报过：画的时候每个采样点问一次，是每帧的事；
//   要不要加一样三角形的索引（多一样派生数据）等 user 定，加了之后这个函数的样子不变。
import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "../base.ts";
import { derivedAttributesOf, finalTriMeshOf } from "../of-document.ts";

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList };
type Vec3 = readonly [number, number, number];

export interface FinalSurfaceHit {
  /** 最后那一份的面的行号。 */
  readonly face: number;
  /** 存着的哪张面；回不到 = −1。 */
  readonly storedFace: number;
  /** 落点（定义自己的坐标，米）。 */
  readonly at: Vec3;
  /** 打中的三角形的三个角（最后那一份的角的行号）。 */
  readonly corners: Vec3;
  /** 落点在三个角上各占多少（和是 1）。 */
  readonly weights: Vec3;
}

const finite3 = (v: ArrayLike<number> | undefined): v is ArrayLike<number> => !!v && v.length >= 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);

/** 一条射线（定义自己的坐标）打在这个定义最后那一份的哪里。没打中、这样东西不是形状、三角形读不懂 = null。 */
export function finalSurfaceHit(doc: Src, asset: Guid, ray: { readonly origin: ArrayLike<number>; readonly dir: ArrayLike<number> }): FinalSurfaceHit | null {
  if (!ray || !finite3(ray.origin) || !finite3(ray.dir)) throw new Error("finalSurfaceHit: ray is { origin: [x, y, z], dir: [x, y, z] } of finite numbers");
  const ox = ray.origin[0], oy = ray.origin[1], oz = ray.origin[2], dx = ray.dir[0], dy = ray.dir[1], dz = ray.dir[2];
  if (dx === 0 && dy === 0 && dz === 0) throw new Error("finalSurfaceHit: ray.dir is not zero");
  const t = finalTriMeshOf(doc, asset);
  if (t === null || typeof t === "string") return null;
  const p = t.position;
  let best = Infinity, face = -1, k0 = 0, k1 = 0, k2 = 0, w1 = 0, w2 = 0;
  for (let f = 0; f < t.faceRows; f++) {
    const s = t.ringStart[f];
    for (let k = t.triStart[f], e = k + t.triCount[f]; k < e; k++) {
      const j0 = s + t.tri[3 * k], j1 = s + t.tri[3 * k + 1], j2 = s + t.tri[3 * k + 2];
      const a = 3 * t.ringPoint[j0], b = 3 * t.ringPoint[j1], c = 3 * t.ringPoint[j2];
      // Möller–Trumbore
      const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2], e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
      const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
      if (det === 0) continue;
      const sx = ox - p[a], sy = oy - p[a + 1], sz = oz - p[a + 2], u = (sx * hx + sy * hy + sz * hz) / det;
      if (!(u >= 0 && u <= 1)) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / det;
      if (!(v >= 0 && u + v <= 1)) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (!(d >= 0) || d >= best) continue;
      best = d; face = f; k0 = j0; k1 = j1; k2 = j2; w1 = u; w2 = v;
    }
  }
  if (face < 0) return null;
  const origin = derivedAttributesOf(doc).get(asset).origin("final", "face");
  return {
    face, storedFace: origin ? (face < origin.length ? origin[face] : -1) : face,
    at: [ox + best * dx, oy + best * dy, oz + best * dz],
    corners: [t.ringCorner[k0], t.ringCorner[k1], t.ringCorner[k2]],
    weights: [1 - w1 - w2, w1, w2],
  };
}
