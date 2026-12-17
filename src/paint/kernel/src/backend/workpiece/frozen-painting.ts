// frozen-painting —— 拷出来的一份画里，像素怎么拿着：共用图块，不拷；和每个图层上次编好的 PNG。
// created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 25 刀）。
//
// 图块不可变、带引用计数（tiles/cpu-tile-pool.ts），所以「这一刻的样子」= 拿住这一刻的图块：之后画怎么改、放没放掉都不影响它。
// js 没有析构函数：拿着的人用完要 release()，漏了 = 图块一直占着（图块池会报）。
import { disposePixelsSnapshot, type LayerPixels, type PixelsSnapshot } from "../tiles/tile-layer.ts";
import { TILE_SIZE, tileCoord } from "../../common/tile-geometry.ts";
import type { Rect } from "./layer-tiles.ts";

/** 一个图层这一刻的像素：拿着图块。样子和 PaintingDataLeaf.pixels 一样，读 bytes 的那一下才摊成整块的一份，这里不留。 */
export class SharedPixels {
  readonly rect: Rect;
  readonly docW: number;
  readonly docH: number;
  private _snap: PixelsSnapshot | null;

  private constructor(lp: LayerPixels, rect: Rect) { this.rect = rect; this.docW = lp.docW; this.docH = lp.docH; this._snap = lp.snapshot(); }
  /** 空白的图层 = null。 */
  static of(lp: LayerPixels): SharedPixels | null { const b = lp.contentBounds(true); return b && new SharedPixels(lp, b); }

  /** 拿着的图块（只读；要留的自己 acquire）。 */
  get tiles(): PixelsSnapshot {
    if (!this._snap) throw new Error("SharedPixels: read after release");
    return this._snap;
  }
  /** rect 里的像素，每读一次摊一份新的。 */
  get bytes(): Uint8ClampedArray {
    const { across, tiles } = this.tiles, { x, y, w, h } = this.rect, out = new Uint8ClampedArray(4 * w * h);
    for (const [key, handle] of tiles) {
      const { tx, ty } = tileCoord(key, across), left = tx * TILE_SIZE, top = ty * TILE_SIZE;
      const x0 = Math.max(x, left), x1 = Math.min(x + w, left + TILE_SIZE), y0 = Math.max(y, top), y1 = Math.min(y + h, top + TILE_SIZE);
      if (x0 >= x1 || y0 >= y1) continue;
      const from = handle.clampedView();
      for (let row = y0; row < y1; row++) {
        const at = 4 * ((row - top) * TILE_SIZE + x0 - left);
        out.set(from.subarray(at, at + 4 * (x1 - x0)), 4 * ((row - y) * w + x0 - x));
      }
    }
    return out;
  }
  release(): void { if (this._snap) { disposePixelsSnapshot(this._snap); this._snap = null; } }
}

interface Kept { readonly rect: Rect; readonly across: number; readonly ids: ReadonlyMap<number, number>; readonly png: Uint8Array }

/** 每个图层上次编好的 PNG，和编的时候是哪几个图块。图块一个没换 = 像素逐字节没变（图块的号不复用）= 原样用。
 *  记的只是图块的号，不拿着图块。 */
export class LayerPngs {
  private _kept = new Map<number, Kept>();

  get(layerId: number, px: SharedPixels): Uint8Array | null {
    const k = this._kept.get(layerId), { across, tiles } = px.tiles, r = px.rect;
    if (!k || k.across !== across || k.ids.size !== tiles.length || k.rect.x !== r.x || k.rect.y !== r.y || k.rect.w !== r.w || k.rect.h !== r.h) return null;
    return tiles.every(([key, h]) => k.ids.get(key) === h.id) ? k.png : null;
  }
  put(layerId: number, px: SharedPixels, png: Uint8Array): void {
    const { across, tiles } = px.tiles;
    this._kept.set(layerId, { rect: px.rect, across, ids: new Map(tiles.map(([key, h]) => [key, h.id])), png });
  }
  /** 只留这几个图层的（删掉的图层的不留着）。 */
  keepOnly(layerIds: ReadonlySet<number>): void { for (const id of this._kept.keys()) if (!layerIds.has(id)) this._kept.delete(id); }
  /** 另一份画自己的一份：PNG 的字节共用，之后各记各的。 */
  copy(): LayerPngs { const out = new LayerPngs(); out._kept = new Map(this._kept); return out; }
}
