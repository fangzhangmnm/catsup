// src/paint-blob/pseudo-layer.ts —— 伪图层：一张画的一个图层上这一刻盖着哪张图（用语规范 H38：落笔预览伪图层）。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 2 刀；归属和词 = 那一页 8.1、8.2，user 12-16 批）。
//
// 知道：一个图层一格；格里放着哪张图（占着的矩形、是不是橡皮、要像素时回头问谁）；怎么包成显卡接口上的一张图、合成时交给谁盖。
// 不知道：这张图是怎么算出来的、三维的网格、撤销和一步、画画内核（图怎么盖、怎么落进图层是画的底座 ./painting.ts 叫内核做的）。
// 它不是真相：不进文件、不进撤销、不算画变了。画的底座拿着全部的格（PseudoLayers），外面的人拿一格的把手（PseudoLayer）。
//
// 一格上两个动作：
//   show(image, changed) —— 格里放（或者换）一张图。changed = 和上一次相比哪一块的像素变了（画布坐标；null = 像素没变，只换了 box 这类）。
//       image.pixels(rect) 留着、以后还会问：画布换了大小重包、显卡画面丢了重传都照 box 再问一遍。所以叫的人要一直答得出，直到换一张图或者 clear()。
//     图有两种交法（绘制返工工单第 4 刀，2026-12-16 Claude Opus 5.5）：交像素（上面那种，包的时候传上显卡），或者交一张已经在那块显卡画面上的贴图（不传、不抄，直接交给合成和落层）。
//       image.texture() 每次合成、落层之前都问；交的是和画布一样大、现在的内容；问的当中叫的人可以再 show 一次（画面丢了又回来时重画）。现在交不出 = null，这一次当作没有盖着。
//   clear() —— 清空。本来就空 = 什么都不做；什么时候叫都行。
import type { PaintingGraphics, PaintingRect, WrappedThinLayer } from "./painting.ts";

/** 盖在一个图层上的一张图：两种交法共有的。 */
interface Covering {
  /** true = 照这张图的 alpha 擦掉图层；false = 盖在图层上面。 */
  readonly erase: boolean;
  /** 占着的矩形（画布坐标，格）：矩形外面是透明的。 */
  readonly box: PaintingRect;
}
/** 交像素的那一种。 */
export interface PseudoLayerPixels extends Covering {
  /** 这个矩形里现在的像素：预乘 RGBA、每通道 8 位、照行排、第 0 行在上。问的矩形可以不在 box 里（那里答透明）。 */
  pixels(rect: PaintingRect): Uint8Array;
}
/** 交贴图的那一种：和画布一样大，预乘 RGBA、每通道 8 位、第 0 行在上；归叫的人，这里不删。 */
export interface PseudoLayerTexture extends Covering { texture(): unknown }
export type PseudoLayerImage = PseudoLayerPixels | PseudoLayerTexture;
/** 一个图层的那一格。 */
export interface PseudoLayer {
  show(image: PseudoLayerImage, changed: PaintingRect | null): void;
  clear(): void;
}
/** 包好的一格：交给合成、落层的那张图，和它占着的矩形（裁在画布里）。 */
export interface WrappedPseudoLayer { readonly layer: number; readonly erase: boolean; readonly box: PaintingRect; readonly wrap: Pick<WrappedThinLayer, "tex"> }

export const unionRect = (a: PaintingRect, b: PaintingRect): PaintingRect => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
/** 裁在画布里的那一块；没有 = null。 */
export const onCanvas = (r: PaintingRect, width: number, height: number): PaintingRect | null => {
  const x = Math.max(0, r.x), y = Math.max(0, r.y), w = Math.min(width, r.x + r.w) - x, h = Math.min(height, r.y + r.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
};

interface Slot {
  readonly handle: PseudoLayer;
  image: PseudoLayerImage | null;
  /** 包在显卡接口上的那一张（和画布一样大）、包的时候画布多大；没有 = 下一次要用时照 box 整块包。 */
  wrap: WrappedThinLayer | null; width: number; height: number;
  /** 包着的那一张里还没传上去的那一块。 */
  stale: PaintingRect | null;
}

/** 一张画的全部的格。changed = 盖着的样子变了哪一块（画的底座拿它记「要重新合成」）。 */
export class PseudoLayers {
  private readonly _slots = new Map<number, Slot>();
  private readonly _changed: (rect: PaintingRect) => void;
  constructor(changed: (rect: PaintingRect) => void) { this._changed = changed; }

  /** layer 这个图层的那一格；同一个图层每次交的是同一个把手。 */
  of(layer: number): PseudoLayer {
    const had = this._slots.get(layer);
    if (had) return had.handle;
    const slot: Slot = {
      image: null, wrap: null, width: 0, height: 0, stale: null,
      handle: Object.freeze({
        show: (image: PseudoLayerImage, changed: PaintingRect | null): void => {
          slot.image = image;
          if (!changed) return;
          if (slot.wrap) slot.stale = slot.stale ? unionRect(slot.stale, changed) : changed;
          this._changed(changed);
        },
        clear: (): void => {
          const was = slot.image;
          slot.wrap?.free(); slot.wrap = null; slot.stale = null; slot.image = null;
          if (was) this._changed(was.box);
        },
      }),
    };
    this._slots.set(layer, slot);
    return slot.handle;
  }
  /** 有图盖着的图层（照第一次问到的先后）。 */
  shown(): number[] { return [...this._slots].filter(([, s]) => s.image).map(([layer]) => layer); }
  /** layer 这一格现在的图，包在这个显卡接口上、像素是新的；格是空的、整张图在画布外面 = null。width、height = 画布现在多大。 */
  wrapped(layer: number, graphics: PaintingGraphics, width: number, height: number): WrappedPseudoLayer | null {
    const s = this._slots.get(layer);
    if (s?.image && "texture" in s.image) s.image.texture();   // 先让交图的人跟上：它可能当场换一张图（box、交法都可能变）
    const image = s?.image;
    if (!s || !image) return null;
    if ("texture" in image) {
      const tex = image.texture(), on = onCanvas(image.box, width, height);
      if (!tex || !on) return null;
      if (!graphics.wrapTexture) throw new Error("pseudo-layer: this graphics port takes no textures (it has no wrapTexture)");
      s.wrap?.free(); s.wrap = null; s.stale = null;   // 以前交的是像素：那一张不用了
      return { layer, erase: image.erase, box: on, wrap: { tex: graphics.wrapTexture(tex, width, height) } };
    }
    const box = onCanvas(image.box, width, height);
    if (!box) return null;
    if (s.wrap && (s.width !== width || s.height !== height)) { s.wrap.free(); s.wrap = null; }   // 画布换了大小：重包
    if (!s.wrap) { s.wrap = graphics.wrap(image.pixels(box), box, width, height); s.width = width; s.height = height; }
    else { const r = s.stale && onCanvas(s.stale, width, height); if (r) s.wrap.put(image.pixels(r), r); }
    s.stale = null;
    return { layer, erase: image.erase, box, wrap: s.wrap };
  }
  /** 显卡画面丢了：包着的都没了，下一次要用时重包。 */
  lost(): void { for (const s of this._slots.values()) { s.wrap = null; s.stale = null; } }
  /** 全部清空（放掉内核时）。 */
  clear(): void { for (const s of this._slots.values()) s.handle.clear(); }
}
