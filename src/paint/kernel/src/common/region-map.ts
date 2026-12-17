// region-map —— 区号图：画布上每个 texel 一个区号的一张整数的图，用一个或者几个矩形盖住要管的范围。纯数据，零依赖。
// created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 16 刀，34.17、35.1；只在 catsup-version 分支）
//
// 用处：「哪些 texel 是一块」由交图的人算一次，画画只比号。现在一处用它（plugins/warp-by-regions.ts）；以后别的照分区干活的操作（漫延、颜色聚类的分区）用同一个，不另立样子。
// 区号 < 0 = 这个 texel 不属于任何区；没有矩形盖到的 texel 一样。
// 矩形可以指着一张更大的图里的一截（offset、stride）：手上现成有一张整幅的，原样递就行，不用裁、不用抄。

/** [x, x + w) × [y, y + h)：texel (x + i, y + j) 的区号 = ids[offset + j × stride + i]。 */
export interface RegionRect { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly offset: number; readonly stride: number }
/** 几个矩形互相不叠。 */
export interface RegionMap { readonly ids: Int32Array; readonly rects: readonly RegionRect[] }

/** 样子对不对：都是整数、不空、从 (0, 0) 起、不互相叠、没有指到 ids 外面。不对 = 抛，what = 报错时怎么叫它。 */
export function checkRegionMap(map: RegionMap, what: string): void {
  const { ids, rects } = map;
  if (!(ids instanceof Int32Array)) throw new Error(`${what}: ids is an Int32Array`);
  rects.forEach((r, i) => {
    if (![r.x, r.y, r.w, r.h, r.offset, r.stride].every((n) => Number.isInteger(n) && n >= 0) || r.w === 0 || r.h === 0 || r.stride < r.w) throw new Error(`${what}: rect ${i} is { x, y, w, h, offset, stride } of whole numbers, not empty, stride at least w`);
    if (r.offset + (r.h - 1) * r.stride + r.w > ids.length) throw new Error(`${what}: rect ${i} reaches past the end of ids (${ids.length})`);
    for (let k = 0; k < i; k++) { const q = rects[k]; if (r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h) throw new Error(`${what}: rects ${k} and ${i} overlap`); }
  });
}

/** texel (x, y) 的区号；没有矩形盖到 = −1。 */
export function regionAt(map: RegionMap, x: number, y: number): number {
  for (const r of map.rects) if (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) return map.ids[r.offset + (y - r.y) * r.stride + x - r.x];
  return -1;
}
