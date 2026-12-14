// src/view/thumbnail-crop.ts —— 缩略图的裁切（crop）：眼睛的位置不动，只换朝向和视场角（透视）/ 平移和 halfH（正交），把画出来的东西框进正方形。
// created 2026-12-14 by Claude Opus 5.5。讨论 = ai-docs/talks/20261214-thumbnail-framing.md（user 12-14：「不叫 zoom to fit，叫「裁切」（crop） 同意」
//   「注意不要跳变会好一点」「懒得想数学。tentative，做」）。下面几个数都是先拍的（tentative），要拿真图调。
// 不是 zoom to fit：zoom to fit 推近相机（dolly），近大远小跟着变；裁切的眼睛不动，透视和 user 眼前的一样，只是框取得不同。
//   透视下取景框不在正中时转动相机（pan / tilt，眼睛不动）对准它，不用离轴投影：渲染引擎的口不用加东西。
// 取景框怎么定（全部连续，模型、视角稍微变一点，缩略图也只稍微变一点）：
//   · 画出来的点投到相机的成像平面（透视 = 视线方向上的正切平面；正交 = 过 target 的平面），量外框：长边 L、短边 S。
//   · 正方形边长 t = max(min(L, k·S), L / k)：宽高比不到 k = 整个装下；更竖、更扁 = 按短边的 k 倍取，长边多出来的切掉（竖的贴上边 ≈ 胸像，扁的居中）；
//     最多切到长边的 1 / k。两式在宽高比 = k 处相等。框 = t × 留边 MARGIN。
//   · s = 框的半边 ÷ 现在正方形的半边。s ≤ FULL_AT = 全用内容的框（小块的裁进去，缺一只脚的放宽）；s ≥ KEEP_AT = 照原样（场景：内容远远出了画面）；
//     中间按 log s 线性插值（大小按对数、位置线性）。眼睛在内容里面 = 有点落到眼睛后面 = 照原样。
// 不碰 DOM、不认识渲染引擎；叫的人（总接线 src/app/boot.ts）递正方形视口的相机（package-thumbnail 的 centerSquare）和画出来的点的世界坐标。
import { type Pt3, add3, cross3, dot3, normalize3, scale3, sub3 } from "../utilities/exact-math/vec3.ts";
import { asin, atan, atan2, exp, log, tan } from "../utilities/exact-math/index.ts";
import { OrbitCamera } from "./camera.ts";

/** 留边：框比内容大多少倍。 */
export const CROP_MARGIN = 1.12;
/** 宽高比超过它就开始切长边（≈ 竖着的角色取上半身）。 */
export const CROP_ASPECT = 1.6;
/** s 不超过它 = 全用内容的框。 */
export const CROP_FULL_AT = 1.3;
/** s 不小于它 = 照原样（场景）。 */
export const CROP_KEEP_AT = 2;
/** 透视裁切后视场角的上限（半角的正切）：再宽就不裁，照原样。 */
const MAX_HALF_TAN = tan((80 * Math.PI) / 180);

/** 相机的这几格（OrbitCamera 和 centerSquare 交回的都有）。 */
type CameraLike = Pick<OrbitCamera, "target" | "yaw" | "pitch" | "halfH" | "projection" | "fovY" | "nearMin" | "eye" | "forward" | "right" | "up" | "nearClamp" | "eyeDist">;

/** 怎么裁：content = 全用内容的框，blend = 插值，as_is = 照原样。 */
export type CropVerdict = "content" | "blend" | "as_is";

export interface CropResult { readonly camera: OrbitCamera; readonly verdict: CropVerdict; readonly s: number }

function copyOf(c: CameraLike): OrbitCamera {
  const o = new OrbitCamera();
  o.target = { ...c.target }; o.yaw = c.yaw; o.pitch = c.pitch; o.halfH = c.halfH; o.projection = c.projection; o.fovY = c.fovY; o.nearMin = c.nearMin;
  return o;
}

/** 内容的外框 → 取景框（成像平面坐标，y 朝上）：中心和半边。 */
export function contentWindow(box: { minX: number; maxX: number; minY: number; maxY: number }): { cx: number; cy: number; half: number } {
  const w = box.maxX - box.minX, h = box.maxY - box.minY, L = Math.max(w, h), S = Math.min(w, h);
  const t = Math.max(Math.min(L, CROP_ASPECT * S), L / CROP_ASPECT);
  const cx = (box.minX + box.maxX) / 2;
  const cy = t >= h ? (box.minY + box.maxY) / 2 : box.maxY - t / 2;   // 竖的贴上边；t ≥ h 时两种算法同一个位置
  return { cx, cy, half: (CROP_MARGIN * t) / 2 };
}

/** 照内容的框和原来的框（中心 0、半边 h0）算 s、插值后的框。 */
export function blendWindow(win: { cx: number; cy: number; half: number }, h0: number): { cx: number; cy: number; half: number; s: number; a: number } {
  const s = win.half / h0;
  const a = s <= CROP_FULL_AT ? 1 : s >= CROP_KEEP_AT ? 0 : (log(CROP_KEEP_AT) - log(s)) / (log(CROP_KEEP_AT) - log(CROP_FULL_AT));
  return { cx: a * win.cx, cy: a * win.cy, half: exp(a * log(win.half) + (1 - a) * log(h0)), s, a };
}

/** 正方形视口的相机 + 画出来的点（世界坐标）→ 裁切后的相机。没有点、有点落到眼睛后面、框太小或太大 = 照原样（拷一份）。 */
export function cropForThumbnail(cam: CameraLike, points: readonly Pt3[]): CropResult {
  const asIs = (s: number): CropResult => ({ camera: copyOf(cam), verdict: "as_is", s });
  if (!points.length) return asIs(0);
  const persp = cam.projection === "persp";
  const r = cam.right(), u = cam.up(), f = cam.forward();
  const origin = persp ? cam.eye() : cam.target, near = persp ? cam.nearClamp() : 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    const rel = sub3(p, origin);
    let x = dot3(rel, r), y = dot3(rel, u);
    if (persp) { const z = dot3(rel, f); if (!(z > near)) return asIs(Infinity); x /= z; y /= z; }
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const h0 = persp ? tan(cam.fovY / 2) : cam.halfH;
  const win = contentWindow({ minX, maxX, minY, maxY });
  if (!(win.half > h0 * 1e-6)) return asIs(0);   // 一个点 / 退化成一条看不出宽度的线：不裁
  const b = blendWindow(win, h0);
  if (b.a === 0) return asIs(b.s);
  const verdict: CropVerdict = b.a === 1 ? "content" : "blend";
  const out = copyOf(cam);
  if (!persp) {
    out.target = add3(cam.target, add3(scale3(r, b.cx), scale3(u, b.cy)));
    out.halfH = b.half;
    return { camera: out, verdict, s: b.s };
  }
  // 透视：眼睛不动，转到框的中心，再按框的四个角在新朝向下的正切定视场角（框不在正中时转过去会有一点梯形，取最大的那个，框只会多不会少）。
  const eye = cam.eye(), D = cam.eyeDist();
  const dir = normalize3(add3(f, add3(scale3(r, b.cx), scale3(u, b.cy))));
  out.yaw = atan2(-dir.y, -dir.x);
  out.pitch = Math.max(-1.55, Math.min(1.55, asin(Math.max(-1, Math.min(1, -dir.z)))));
  const f2 = out.forward(), r2 = normalize3(cross3(f2, { x: 0, y: 0, z: 1 })), u2 = cross3(r2, f2);
  let need = 0;
  for (const [sx, sy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
    const c = add3(f, add3(scale3(r, b.cx + sx * b.half), scale3(u, b.cy + sy * b.half)));   // 框的一个角的方向（原来的相机下）
    const z = dot3(c, f2);
    if (!(z > 0)) return asIs(b.s);
    need = Math.max(need, Math.abs(dot3(c, r2)) / z, Math.abs(dot3(c, u2)) / z);
  }
  if (!(need > 0) || need > MAX_HALF_TAN) return asIs(b.s);
  out.fovY = 2 * atan(need);
  out.halfH = D * need;   // 眼距 = halfH / tan(fovY / 2) 不变
  out.target = add3(eye, scale3(f2, D));
  return { camera: out, verdict, s: b.s };
}
