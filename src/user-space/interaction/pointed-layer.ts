// src/user-space/interaction/pointed-layer.ts —— 点着的图层是哪一个（绘制工单第 33 刀）。
// created 2026-12-14 by Claude Opus 5.5。
// 视图里存的是图层的 GUID（工作台的 paint_layer_guid，null = 最上面；层次控件工单第 3 刀起，之前存位置），画笔和命令要的是图层的 id（只在这一次打开期间有意思）。
// GUID → 图层只在这里换一次：画笔（组装递给工具的底座）和大纲窗的图层页都问这一个函数，不各写一份。
// 点着的可以是一个图层组（层次控件工单第 5 刀，2026-12-17，Claude Opus 5.5）：照样交它的 id，画笔的前提看出是组就不画（tools/paint/brush.ts），不落到别的图层上。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { layerPath, paintLayers, paintLayerTree, type PaintLayer, type PaintLayerNode } from "../../systems/paint/index.ts";

export interface PointedLayer {
  /** 这张画的图层树，最外面一级从最底下到最上面。 */
  readonly tree: readonly PaintLayerNode[];
  /** 这张画的图层（压平的，不含组），从最底下到最上面。 */
  readonly layers: readonly PaintLayer[];
  /** 点着的那一个：图层，或者图层组（有 children）。 */
  readonly layer: PaintLayerNode;
  /** 它外面的组，最外面的在前。 */
  readonly groups: readonly PaintLayerNode[];
}
/** 这个定义的这个语义的 image 里点着的图层（或者组）。guid 是 null 或者这张画里没有它 = 最上面的那个图层。没有画（没有 image、还收着）= null。 */
export function pointedLayer(reader: AssetReader, asset: Guid | null, semantic: string, guid: string | null): PointedLayer | null {
  if (asset === null) return null;
  const tree = paintLayerTree(reader, asset, semantic), layers = paintLayers(reader, asset, semantic);
  if (!tree || !layers || !layers.length) return null;
  const top = layers[layers.length - 1].id, path = (guid === null ? null : layerPath(tree, (n) => n.guid === guid)) ?? layerPath(tree, (n) => n.id === top)!;
  return { tree, layers, layer: path[path.length - 1], groups: path.slice(0, -1) };
}
