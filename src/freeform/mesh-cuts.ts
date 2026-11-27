// src/workpiece-view/mesh-cuts.ts —— 切好的网格照戳留一份（名单上叫 MeshCut）：显示那一层和能吸的样子都读这一份，切三角形只算一次。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十四刀「合并——切三角形只算一处」；施工单 ai-docs/20261121-big-knife-workorder.md 那一节；user 1.733）。
// 一份 document 开一次（页面起来时，谁搭页面 / 测试谁开），显示（scene-source.ts）和能吸的样子（src/snap/cache.ts openSnapShapes）拿同一个。
// 留着的是 document 的 derived.addPerAsset：一样东西一份，照戳认（这一步里写过 = 现切、不留）；不承重。值 = display-geometry.ts 的 CutResult，普通数据（没有函数、不带读的面）；
//   不是网格体 = null。拿到的人只读、不改。
// 一样东西不在世界里了：照能吸的样子现在的做法，不放（欠账同那一处：什么时候放掉，大场景时定）；历史作废（名单的 rebuildAll）整份重来。
// 名单拍照 = 摘要：每个数组的长度 + 散列（FNV-1a，按字节），切三角形的每张面一串。
// 形状照 document 的 derived.addPerAsset 交回的那一个写（新的线里别处不许 import lib/document）；读的面的类型借 display-geometry.ts 的 cutOf（出这个文件夹的 import 钉着行数）。
import { cutOf, type CutResult } from "./display-geometry.ts";

type Reader = Parameters<typeof cutOf>[0];
type Guid = Parameters<typeof cutOf>[1];
type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
type AddPerAsset = <V>(name: string, spec: { compute(reader: Reader, guid: Guid): V; photo(value: V): Json; readonly loadBearing: boolean }) => { get(guid: Guid): V; forgetExcept(keep: ReadonlySet<Guid>): void; close(): void };

/** 一份 document 上照戳留着的切好的网格。get = 这样东西现在的那一份（不是网格体 = null）。 */
export interface MeshCuts { get(guid: Guid): CutResult | null; forgetExcept(keep: ReadonlySet<Guid>): void; close(): void }

/** 开这份 document 的切好的网格：在自由建模的注册单的 derived 钩子里开（src = 钩子拿到的那一份；大刀第四十七刀），一份 document 一次（名字重了 = 抛）。 */
export function openMeshCuts(src: { readonly addPerAsset: AddPerAsset }): MeshCuts {
  return src.addPerAsset<CutResult | null>("MeshCut", {
    compute: (r, g) => ((r.find(g, ["definition_type"]) === "mesh") ? cutOf(r, g) : null),   // 照路读（窄的读法不给整份 JSON）
    photo: cutPhoto, loadBearing: false,
  });
}

function hash(a: ArrayLike<number> & { readonly buffer?: ArrayBufferLike; readonly byteOffset?: number; readonly byteLength?: number }): string {
  let h = 0x811c9dc5;
  if (a.buffer && a.byteLength !== undefined) {
    const b = new Uint8Array(a.buffer, a.byteOffset ?? 0, a.byteLength);
    for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
  } else for (let i = 0; i < a.length; i++) { const x = a[i] | 0; for (let k = 0; k < 4; k++) h = Math.imul(h ^ ((x >>> (8 * k)) & 255), 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
/** 摘要：每个数组的长度 + 散列。读不懂 = 原样那一句；不是网格体 = null。 */
function cutPhoto(c: CutResult | null): Json {
  if (!c) return null;
  if ("kind" in c) return { kind: c.kind, detail: c.detail };
  const arr = (a: ArrayLike<number> & { readonly buffer?: ArrayBufferLike; readonly byteOffset?: number; readonly byteLength?: number }): Json => [a.length, hash(a)];
  const tris: number[] = [];
  for (let f = 0; f < c.faceTris.length; f++) { const t = c.faceTris[f]; if (!t) { tris.push(-1); continue; } tris.push(t.length); for (const [a, b, q] of t) tris.push(a, b, q); }
  return { nP: c.nP, nF: c.nF, nE: c.nE, triCount: c.triCount, P: arr(c.P), start: arr(c.start), cpr: arr(c.cpr), ring: arr(c.ring), formed: arr(c.formed), N: arr(c.N),
    faceTris: arr(tris), hideFace: arr(c.hideFace), hideEdge: arr(c.hideEdge) };
}
