// src/systems/paint/base/stroke-coverage.ts —— 笔迹缓冲（用语规范 H39）：一笔之内每个 texel 攒到现在的量。合同、CPU 的那一份、一笔开的时候选哪一份。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 4 刀；归属 = 那一页 15.7，user 12-17 定）：从 ./open-stroke.ts 里拿出来成绘制的底座的第四样。
//
// 知道：一批笔尖 × 表面怎么攒进去、尾巴怎么盖在上面、怎么上色成伪图层的图、收笔时画到了几个 texel、哪几张面一个都没画到。
// 不知道：笔尖的单子从哪来、一笔什么时候开什么时候收、钟和记号、命令、画画内核、伪图层的那一格。
//
// 两份实现，同一份合同，拿着它的人（./open-stroke.ts）不知道手上是哪一份：
//   · CPU 的（这个文件）：整数小库 src/utilities/tip-coverage。慢、精确、在 Node 里能跑；像素笔、油漆桶（照一批 face 的一笔）只有它。
//   · 显卡的（./stroke-coverage-graphics.ts；总接线递显卡画面、照 configureStrokeCoverage 递给每份文档）：圆笔（max、over、橡皮）。没递、这块显卡不行 = 用 CPU 的。
//   以后要一份慢一点、逐位可复现的显卡版 = 再写一份照这个合同的，换递进来的那一个。
// 两份对得上的容差 = ai-docs/20261216-render-correctness-and-precision.md 第五节；对照 = experiments/20261216-paint-rework-4-graphics/。
// 它是缓存：扔了只会慢。和源头对不对得上归拿着它的人管；这里只答一句「攒着的还在不在」（lost：画布变小了、显卡画面丢了 = 不在了，照源头重画；画布长大了 = 还在，接着攒，第 15 刀）。
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import { Painting, type PaintingRect } from "../../../paint-blob/painting.ts";
import { unionRect } from "../../../paint-blob/pseudo-layer.ts";
import type { TexelOwnersOf } from "../../../derived-data/texel-owners/index.ts";
import { COVERAGE_ONE } from "../../../utilities/tip-coverage/index.ts";
import type { DerivedDataSource } from "../../api/registry.ts";
import { texelOwners, type PaintFinalSurface } from "../reads.ts";
import { coverFaces, coverTips, type StrokeTipShape, type TexelCoverage } from "./tips-on-surface.ts";
import { facesNotPainted } from "./tips-on-triangles.ts";

/** 画在哪份表面上。owners 叫了才去算「每一格归谁」；读不出 = null。 */
export interface StrokeSurface { readonly surface: PaintFinalSurface; owners(): TexelOwnersOf | null }
/** 一笔的笔：笔尖的样子、颜色（sRGB，0–1）。 */
export interface StrokeCoverageBrush { readonly shape: StrokeTipShape; readonly color: readonly [number, number, number] }
/** 收笔时说的：画到的（落成每通道 8 位看得见的）texel 有几个、写过的 texel 围着的矩形（没写过 = null）、点了名的面里一个看得见的 texel 都没有的几张。 */
export interface StrokeCoverageEnd { readonly cells: number; readonly box: PaintingRect | null; readonly unpainted: readonly number[] }
/** 上好颜色的图怎么交：要像素时回头问（CPU），或者一张和画布一样大的贴图（显卡）。 */
export type StrokeCoveragePicture = { pixels(rect: PaintingRect): Uint8Array } | { texture(): unknown };

export interface StrokeCoverage {
  /** 攒着的不在了：扔掉这一份、另开一份、照源头从头来。 */
  lost(): boolean;
  /** 接着攒定了的这一段，再把尾巴整个换成给的这一串（以定了的为底，从不攒进去）。交回图上变了的矩形（没变 = null）；表面读不出来 = false。 */
  add(on: StrokeSurface, settled: Float64Array, tail: Float64Array): PaintingRect | null | false;
  /** 图占着的矩形（定了的和尾巴一起；外面是透明的）；什么都没有 = null。可以比写到的大。 */
  readonly box: PaintingRect | null;
  readonly picture: StrokeCoveragePicture;
  /** 收笔前问一次（这时没有尾巴）。laid = 点名的存着的面；没有位置的不算在 unpainted 里。 */
  finish(on: StrokeSurface, laid: ReadonlySet<number>): StrokeCoverageEnd;
  /** 手上占多少字节（量内存用）。 */
  readonly bytes: number;
  /** 不用了。 */
  release(): void;
}
export interface StrokeCoverageMaker {
  /** 开一份笔迹缓冲；canvas = 画布现在多大（随时问）。开不了 = null。 */
  open(brush: StrokeCoverageBrush, canvas: () => { readonly width: number; readonly height: number }): StrokeCoverage | null;
  /** 接下来要在这么大的画布上下笔：要先开的现在开好。叫几遍都一样；没叫过只是第一笔慢一点。 */
  prepare(canvas: { readonly width: number; readonly height: number }): void;
}

const MAKERS = new WeakMap<object, StrokeCoverageMaker>();
/** 总接线在建文档时递：这份文档上圆笔的笔迹缓冲由谁开（显卡的那一份）。不递 = 都用 CPU 的。一份文档递一次。 */
export function configureStrokeCoverage(src: Pick<DerivedDataSource, "derived">, maker: StrokeCoverageMaker): void {
  if (MAKERS.has(src.derived)) throw new Error("configureStrokeCoverage: this document already has its stroke coverage");
  MAKERS.set(src.derived, maker);
}

/** 照笔尖的一笔用哪一份。像素笔 = CPU 的（user 12-17：「像素笔 油漆桶可以CPU版，好写」）。 */
export function openTipCoverage(src: Pick<DerivedDataSource, "derived">, brush: StrokeCoverageBrush, canvas: () => { readonly width: number; readonly height: number }): StrokeCoverage {
  return (brush.shape.pixel ? null : MAKERS.get(src.derived)?.open(brush, canvas)) ?? new CpuCoverage(brush, null);
}
/** 接下来要在这个定义上、照这一列 UV 画这张图（进绘制模式、换 paint target 时用户态说一声；不是命令，什么都不写）：第一笔要用的先开好，开什么、开多大归这里。图不在、还没摊开 = 什么都不做。
 *  先开好的两样：① 笔迹缓冲；② 「每一格归谁」（第 17 刀，2026-12-16）：它是问到才算的派生数据，重开文件之后头一次从头算，4K 上约半秒，不先问就落在头一次碰到没有位置的面的那一笔上。
 *  ② 是替财政部暂放在这里的（user 12-17：「得说好归财政部」）：派生数据什么时候先算好、什么时候放，归财政部；财政部管到「进绘制模式」这个时机之后，这一句收走（上岸表第 183 件）。 */
export function prepareToPaint(src: DerivedDataSource, on: { readonly asset: Guid; readonly uv: string; readonly image: Guid }): void {
  const blob = src.reader.has(on.image) ? src.reader.blob(on.image) : undefined;
  if (!(blob instanceof Painting) || blob.state !== "unfolded") return;
  MAKERS.get(src.derived)?.prepare(blob.size()!);
  texelOwners({ derivedData: src }, on.asset, on.uv);
}
/** 照一批存着的 face 的一笔（归它们的每个 texel 吃满）：只有 CPU 的。 */
export const openFaceCoverage = (brush: StrokeCoverageBrush, faces: ReadonlySet<number>): StrokeCoverage => new CpuCoverage(brush, faces);

// ───── CPU 的那一份
/** 一块多大（texel）；一块的名字 = 行 × TILE_KEY + 列。 */
const TILE = 256, TILE_KEY = 65536;
/** 落成每通道 8 位之后看得见（四舍五入不是 0）。 */
const visible = (units: number): boolean => Math.round((units / COVERAGE_ONE) * 255) > 0;

/** 一格一个 0–32768 的整数，一块一块按需要开。 */
class Tiles implements TexelCoverage {
  #tiles = new Map<number, Uint16Array>();
  /** 写过的 texel 围着的矩形。 */
  box: PaintingRect | null = null;
  at(x: number, y: number): number {
    const t = this.#tiles.get(Math.floor(y / TILE) * TILE_KEY + Math.floor(x / TILE));
    return t ? t[(y % TILE) * TILE + (x % TILE)] : 0;
  }
  put(x: number, y: number, units: number): void {
    const key = Math.floor(y / TILE) * TILE_KEY + Math.floor(x / TILE);
    let t = this.#tiles.get(key);
    if (!t) this.#tiles.set(key, t = new Uint16Array(TILE * TILE));
    t[(y % TILE) * TILE + (x % TILE)] = units;
    this.box = grown(this.box, x, y);
  }
  clear(): void { if (this.#tiles.size) this.#tiles = new Map(); this.box = null; }
  /** 看得见的有几个。 */
  count(): number { let n = 0; for (const t of this.#tiles.values()) for (let i = 0; i < t.length; i++) if (t[i] !== 0 && visible(t[i])) n++; return n; }
  get bytes(): number { return this.#tiles.size * TILE * TILE * 2; }
}
/** 矩形长到含 (x, y) 这个 texel。 */
const grown = (b: PaintingRect | null, x: number, y: number): PaintingRect => (b && x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h ? b : b ? unionRect(b, { x, y, w: 1, h: 1 }) : { x, y, w: 1, h: 1 });
const either = (a: PaintingRect | null, b: PaintingRect | null): PaintingRect | null => (a && b ? unionRect(a, b) : a ?? b);

class CpuCoverage implements StrokeCoverage {
  readonly #settled = new Tiles();
  readonly #tail = new Tiles();
  readonly #brush: StrokeCoverageBrush;
  /** 照一批 face 的一笔：还没盖的那批（盖过 = null）。 */
  #faces: ReadonlySet<number> | null;
  constructor(brush: StrokeCoverageBrush, faces: ReadonlySet<number> | null) { this.#brush = brush; this.#faces = faces; }
  lost(): boolean { return false; }
  add(on: StrokeSurface, settled: Float64Array, tail: Float64Array): PaintingRect | null | false {
    const owners = this.#faces ? on.owners() : null;   // 只有填一批 face 问归属（绘制返工工单第 13 刀）
    if (this.#faces && !owners) return false;
    let changed = this.#tail.box;
    const into = (tiles: Tiles): Pick<TexelCoverage, "put"> => ({ put: (x, y, units) => { tiles.put(x, y, units); changed = grown(changed, x, y); } });
    this.#tail.clear();
    if (this.#faces && owners) { coverFaces(on.surface, owners, this.#faces, COVERAGE_ONE, into(this.#settled)); this.#faces = null; }
    if (settled.length) coverTips(on.surface, settled, this.#brush.shape, this.#settled, into(this.#settled));
    if (tail.length) coverTips(on.surface, tail, this.#brush.shape, this.#settled, into(this.#tail));
    return changed;
  }
  get box(): PaintingRect | null { return either(this.#settled.box, this.#tail.box); }
  readonly picture: StrokeCoveragePicture = { pixels: (rect) => {
    const px = new Uint8Array(4 * rect.w * rect.h), [r, g, b] = this.#brush.color;
    for (let cy = 0, o = 0; cy < rect.h; cy++) for (let cx = 0; cx < rect.w; cx++, o += 4) {
      const x = rect.x + cx, y = rect.y + cy, c = Math.max(this.#settled.at(x, y), this.#tail.at(x, y)) / COVERAGE_ONE;
      if (c === 0) continue;
      px[o] = Math.round(r * c * 255); px[o + 1] = Math.round(g * c * 255); px[o + 2] = Math.round(b * c * 255); px[o + 3] = Math.round(c * 255);
    }
    return px;
  } };
  finish(on: StrokeSurface, laid: ReadonlySet<number>): StrokeCoverageEnd {
    return { cells: this.#settled.count(), box: this.#settled.box, unpainted: facesNotPainted(on.surface, laid, (x, y) => visible(this.#settled.at(x, y))) };
  }
  get bytes(): number { return this.#settled.bytes + this.#tail.bytes; }
  release(): void { this.#settled.clear(); this.#tail.clear(); }
}
