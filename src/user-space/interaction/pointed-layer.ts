// src/user-space/interaction/pointed-layer.ts —— 点着的图层是哪一个（绘制工单第 33 刀）。
// created 2026-12-14 by Claude Opus 5.5。
// 视图里存的是图层的 GUID（工作台的 paint_layer_guid，null = 最上面；层次控件工单第 3 刀起，之前存位置），画笔和命令要的是图层的 id（只在这一次打开期间有意思）。
// GUID → 图层只在这里换一次：画笔（组装递给工具的底座）和大纲窗的图层页都问这一个函数，不各写一份。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { paintLayers, type PaintLayer } from "../../systems/paint/index.ts";

export interface PointedLayer {
  /** 这张画的图层，从最底下到最上面。 */
  readonly layers: readonly PaintLayer[];
  /** 点着的那一个在 layers 里第几个。 */
  readonly index: number;
  readonly layer: PaintLayer;
}
/** 这个定义的这个语义的 image 里点着的图层。guid 是 null 或者这张画里没有这个图层 = 最上面的那一个。没有画（没有 image、还收着）= null。 */
export function pointedLayer(reader: AssetReader, asset: Guid | null, semantic: string, guid: string | null): PointedLayer | null {
  if (asset === null) return null;
  const layers = paintLayers(reader, asset, semantic);
  if (!layers || !layers.length) return null;
  const at = guid === null ? -1 : layers.findIndex((l) => l.guid === guid), index = at >= 0 ? at : layers.length - 1;
  return { layers, index, layer: layers[index] };
}
