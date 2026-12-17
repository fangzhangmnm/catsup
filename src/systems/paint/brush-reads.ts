// src/systems/paint/brush-reads.ts —— 给画笔、吸管的两样读法（绘制工单第 25 刀）。不是命令，只读，不碰浏览器。
// created 2026-12-13 by Claude Opus 5.5。
//   · paintTargetState：一个定义的 image_mapping 里 paint target 那一项现在是什么样（有没有这一项、有没有自己的图、图解开了没有、照哪一列；密度归 UV 系统，这一家不 import 它）。
//     画笔的前提照它说「没有画布 → 创建画布…」「画布还在解开」。
//   · surfaceTexelAt：最后那一份上的一个落点在一列 UV 上取哪个 texel（和画面上取的是同一格）——吸管用。2026-12-16 前叫 surfaceUvAt，交的是 uv 的值。
//   · surfaceTexelLength：同一个落点那里，一个 texel 在空间里实际多长（texel 的映射第 6 刀，2026-12-16）——像素笔的间距、光标处那一圈用。
//   · sampleImageColor：一张图合成好的那一份里某个 texel 的颜色（吸管）。读的是合成好的图（所有可见图层叠起来的样子），不是某一层。
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { Painting } from "../../paint-blob/painting.ts";
import { IMAGE_MAPPING, readImageMapping } from "./properties.ts";
import { imagesOn } from "./remap.ts";
import { finalSurface, texelInTriangle, texelLengthInTriangle } from "./reads.ts";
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

/** 照一个 UV map 画的图这一刻多大（绘制工单第 89 刀：改分辨率的弹窗给人看）：几张图 = 最大的那一张。没有图 = "none"；有一张还没解开 = "folded"。 */
export function uvMapCanvas(reader: AssetReader, asset: Guid, column: string): { readonly width: number; readonly height: number } | "none" | "folded" {
  let width = 0, height = 0;
  for (const image of imagesOn(reader, asset, column)) {
    const blob = reader.has(image) ? reader.blob(image) : undefined, size = blob instanceof Painting ? blob.size() : null;
    if (!size) return "folded";
    width = Math.max(width, size.width); height = Math.max(height, size.height);
  }
  return width ? { width, height } : "none";
}

/** 一张图合成好的那一份里 texel (x, y)（整数的格号）的颜色（sRGB 0–255，带 alpha）。图不在、还没解开、出了画布 = null。 */
export function sampleImageColor(reader: AssetReader, image: Guid, x: number, y: number): readonly [number, number, number, number] | null {
  const blob = reader.has(image) ? reader.blob(image) : undefined;
  if (!(blob instanceof Painting) || blob.state !== "unfolded") return null;
  const p = blob.picture();
  if (!p) return null;
  if (x < 0 || y < 0 || x >= p.width || y >= p.height) return null;
  const o = 4 * (y * p.width + x);
  return [p.rgba[o], p.rgba[o + 1], p.rgba[o + 2], p.rgba[o + 3]];
}

/** 最后那一份上的一个落点（derived query「最后那一份上的落点」交的）在 column 这一列上取哪个 texel（整数的格号）。列不在、有角没有值 = null。 */
export function surfaceTexelAt(src: DerivedDataSource, asset: Guid, column: string, hit: FinalSurfaceHit): readonly [number, number] | null {
  const s = finalSurface({ derivedData: src }, asset, column);
  if (!s || !s.uv) return null;
  return texelInTriangle(s.uv, hit.corners[0], hit.corners[1], hit.corners[2], hit.weights[1], hit.weights[2]);
}
/** 同一个落点那里，一个 texel 在空间里实际多长（定义自己的坐标；落点所在的三角形上最短的那个方向）。列不在、这张面在这一列上没有位置 = null。 */
export function surfaceTexelLength(src: DerivedDataSource, asset: Guid, column: string, hit: FinalSurfaceHit): number | null {
  const s = finalSurface({ derivedData: src }, asset, column);
  if (!s || !s.uv) return null;
  const { mesh } = s;
  for (let k = mesh.triStart[hit.face], e = k + mesh.triCount[hit.face]; k < e; k++) {
    const j = [0, 1, 2].map((i) => mesh.ringStart[hit.face] + mesh.tri[3 * k + i]);
    if (j.every((x, i) => mesh.ringCorner[x] === hit.corners[i])) return texelLengthInTriangle(mesh.position, mesh.ringPoint[j[0]], mesh.ringPoint[j[1]], mesh.ringPoint[j[2]], s.uv, hit.corners[0], hit.corners[1], hit.corners[2]);
  }
  return null;
}
