// src/systems/paint/brush-reads.ts —— 给画笔、吸管的两样读法（绘制工单第 25 刀）。不是命令，只读，不碰浏览器。
// created 2026-12-13 by Claude Opus 5.5。
//   · paintTargetState：一个定义的 image_mapping 里 paint target 那一项现在是什么样（有没有这一项、有没有自己的图、图解开了没有、照哪一列；密度归 UV 系统，这一家不 import 它）。
//     画笔的前提照它说「没有画布 → 创建画布…」「画布还在解开」。
//   · surfaceUvAt：最后那一份上的一个落点在一列上的值（三个角照权重混）——吸管拿它找 texel。
//   · sampleImageColor：一张图合成好的那一份里某个 texel 的颜色（吸管）。读的是合成好的图（所有可见图层叠起来的样子），不是某一层。
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { Painting } from "../../paint-blob/painting.ts";
import { IMAGE_MAPPING, readImageMapping } from "./properties.ts";
import { finalSurface } from "./reads.ts";
import type { DerivedDataSource } from "../api/registry.ts";
import type { FinalSurfaceHit } from "../../derived-data/final-surface-hit/index.ts";

export type PaintTargetState =
  /** image_mapping 里没有这一项（或者读不懂）：开始画 = paint.add_image 新建这一项和它的图。 */
  | { readonly kind: "noRow" }
  /** 有这一项，但没有自己的图（图由材质带来）：这一期画笔不画这种。 */
  | { readonly kind: "noImage"; readonly uv: string }
  /** 有图，还收着（重开文件之后显示还没解开它）：等一下。 */
  | { readonly kind: "folded"; readonly uv: string; readonly image: Guid }
  | { readonly kind: "ready"; readonly uv: string; readonly image: Guid };

export function paintTargetState(reader: AssetReader, asset: Guid, target: string): PaintTargetState {
  const props = reader.find(asset, []) as AssetDoc | undefined;
  const row = readImageMapping(props?.[IMAGE_MAPPING]).find((r) => r.name === target);
  if (!row) return { kind: "noRow" };
  if (row.image === null) return { kind: "noImage", uv: row.uv };
  const image = row.image as Guid, blob = reader.has(image) ? reader.blob(image) : undefined;
  if (!(blob instanceof Painting) || blob.state !== "unfolded") return { kind: "folded", uv: row.uv, image };
  return { kind: "ready", uv: row.uv, image };
}

/** 一张图合成好的那一份里 (x, y) 那个 texel 的颜色（sRGB 0–255，带 alpha）。图不在、还没解开、出了画布 = null。 */
export function sampleImageColor(reader: AssetReader, image: Guid, x: number, y: number): readonly [number, number, number, number] | null {
  const blob = reader.has(image) ? reader.blob(image) : undefined;
  if (!(blob instanceof Painting) || blob.state !== "unfolded") return null;
  const p = blob.picture();
  if (!p) return null;
  const ix = Math.floor(x), iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= p.width || iy >= p.height) return null;
  const o = 4 * (iy * p.width + ix);
  return [p.rgba[o], p.rgba[o + 1], p.rgba[o + 2], p.rgba[o + 3]];
}

/** 最后那一份上的一个落点（derived query「最后那一份上的落点」交的）在 column 这一列上的值：三个角照权重混。列不在、有角没有值 = null。 */
export function surfaceUvAt(src: DerivedDataSource, asset: Guid, column: string, hit: FinalSurfaceHit): readonly [number, number] | null {
  const s = finalSurface({ derivedData: src }, asset, column);
  if (!s || !s.uv) return null;
  let u = 0, v = 0;
  for (let k = 0; k < 3; k++) { const c = hit.corners[k], w = hit.weights[k], a = s.uv[2 * c], b = s.uv[2 * c + 1]; if (!Number.isFinite(a) || !Number.isFinite(b)) return null; u += a * w; v += b * w; }
  return [u, v];
}
