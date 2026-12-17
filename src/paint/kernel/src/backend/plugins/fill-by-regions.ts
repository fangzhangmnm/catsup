// fill-by-regions —— 照区号图填色：一张区号图里点了名的几个区，在一个图层上填成一个颜色，或者清空（照插件的标准写）。
// created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 26 刀，36.4、36.5；user 12-17 批；只在 catsup-version 分支）。
//
// 插件的标准（家族根 CLAUDE.md「画画内核是画画和三维共用的」第 3 条）：画画自己现在还没有用它的地方，src/ 下面别的文件不 import 它
//   （守卫 = test/kernel-boundary.test.mjs，名单 = test/kernel-tests.json "plugins"）。画画自己开始用它的那一天（平涂的分区图、魔棒的选区直接填），从名单里拿掉。
//
// 做什么：区号在 regions 里的 texel
//   color = 一个颜色 —— 填成这个颜色、不透明，没有软边。图层锁着不透明度 = 只换颜色，alpha 不动，空白的 texel 不写。
//   color = null    —— 清成空白（四个字节全是 0），和橡皮擦干净一样。不看锁（橡皮也不看）。
//   别的 texel（没点名的区、没有矩形盖到的）一个字节不动。一次 = 一步撤销；和原来一样的图块不换、不记。
// 颜色怎么盖上去 = algorithms/over-pixel.ts，和选区填色同一份。
// 不看选区、浮层：填哪些 texel 由区号图说；浮层开着时先落定再叫。
//
// 临时的内存：每个点名的号一个字节（照最大的号）、一个图块的缓冲。
import type { WeebPaintBackend } from "../weebpaint-backend.ts";
import { overPixel } from "../algorithms/over-pixel.ts";
import { TILE_SIZE, tilesAcross } from "../../common/tile-geometry.ts";
import { checkRegionMap, type RegionMap } from "../../common/region-map.ts";

export interface RegionFill {
  readonly layerId: number;
  /** 区号图，照画布，矩形不许伸到画布外面。 */
  readonly map: RegionMap;
  /** 点名的区号，都不是负的；先后、重复都不要紧，图里没有的号 = 没有 texel。 */
  readonly regions: Int32Array;
  /** 每通道 0–255 的整数；null = 清空。 */
  readonly color: readonly [number, number, number] | null;
}
export type RegionFillResult =
  /** texels = 点了名的区一共有几个 texel（包括本来就是这个颜色的、锁着没写的）；changed = 有没有像素真的变了；rect = 点了名的 texel 的外框（null = 一个都没有）。 */
  | { readonly ok: true; readonly texels: number; readonly changed: boolean; readonly rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null }
  | { readonly ok: false; readonly msg: string };

/** 照区号图填色。样子不对 = 抛，这时一个字节都还没写；写到一半失败 = 整步退回，交 ok: false。 */
export function fillByRegions(root: WeebPaintBackend, fill: RegionFill): RegionFillResult {
  const C = "fillByRegions", { map, regions, color } = fill, W = root.view.width, H = root.view.height;
  checkRegionMap(map, `${C}: map`);
  for (const r of map.rects) if (r.x + r.w > W || r.y + r.h > H) throw new Error(`${C}: map reaches outside the canvas (${W} x ${H})`);
  if (color && (color.length !== 3 || color.some((c) => !Number.isInteger(c) || c < 0 || c > 255))) throw new Error(`${C}: color is three whole numbers from 0 to 255`);
  const leaf = root.wp2.layerTree!.leafById(fill.layerId), pixels = leaf ? root.wp2.layerTiles.tilesetPixels(leaf.pixelsRef) : null;
  if (!leaf || !pixels) throw new Error(`${C}: there is no layer with id ${fill.layerId}`);
  let top = -1;
  for (const id of regions) { if (id < 0) throw new Error(`${C}: regions holds a negative number`); if (id > top) top = id; }
  const named = new Uint8Array(top + 1), locked = leaf.lockAlpha, [cr, cg, cb] = color ?? [0, 0, 0];
  for (const id of regions) named[id] = 1;

  const { ids, rects } = map, across = tilesAcross(W), buf = new Uint8ClampedArray(4 * TILE_SIZE * TILE_SIZE);
  // 哪几个图块碰得到：矩形盖着的
  const tiles = new Set<number>();
  for (const r of rects) for (let ty = (r.y / TILE_SIZE) | 0; ty * TILE_SIZE < r.y + r.h; ty++) for (let tx = (r.x / TILE_SIZE) | 0; tx * TILE_SIZE < r.x + r.w; tx++) tiles.add(ty * across + tx);
  let texels = 0, changed = false, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  const done = root.history.withPoint("fill", {}, () => {
    for (const t of tiles) {
      const tx = t % across, ty = (t / across) | 0, ox = tx * TILE_SIZE, oy = ty * TILE_SIZE, old = pixels.getTile(tx, ty);
      let dirty = false, loaded = false;
      for (const r of rects) for (let y = Math.max(oy, r.y), yEnd = Math.min(oy + TILE_SIZE, r.y + r.h); y < yEnd; y++) for (let x = Math.max(ox, r.x), xEnd = Math.min(ox + TILE_SIZE, r.x + r.w), p = r.offset + (y - r.y) * r.stride + x - r.x; x < xEnd; x++, p++) {
        const id = ids[p];
        if (id < 0 || id > top || named[id] === 0) continue;
        texels++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (!loaded) { loaded = true; if (old) buf.set(old); else buf.fill(0); }
        const o = 4 * ((y - oy) * TILE_SIZE + x - ox), a = buf[o + 3];
        if (a === 0 && (color === null || locked)) continue;   // 本来就空白
        const r0 = buf[o], g0 = buf[o + 1], b0 = buf[o + 2];
        if (color === null) buf[o] = buf[o + 1] = buf[o + 2] = buf[o + 3] = 0;
        else { overPixel(buf, o, cr, cg, cb, 1); if (locked) buf[o + 3] = a; }
        dirty ||= buf[o] !== r0 || buf[o + 1] !== g0 || buf[o + 2] !== b0 || buf[o + 3] !== a;
      }
      if (dirty) { pixels.putTile(tx, ty, buf); changed = true; }
    }
  });
  if (!done.ok) return { ok: false, msg: done.msg ?? "no reason given" };
  return { ok: true, texels, changed, rect: texels ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null };
}
