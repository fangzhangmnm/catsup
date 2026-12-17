// src/systems/assets/orphans.ts —— 现在可以清的有哪些。清理的政策只写在这里，命令和界面都问它。
// created 2026-12-17 by Claude Opus 5.5（设计 = ai-docs/20261217-orphan-cleanup-design.md 第三节；三条政策 user 12-17 批）。
//   ① 只管组件定义和图（CLEANABLE_TYPES）。音频、文本、插件放进来的本来就常常没人引用，不算没人用。
//   ② 根 = 文件里每一样不是这两种的东西，它们指着的都算有人用；从根顺着引用走不到的 = 孤儿（走法是元婴的 orphans()，从头数）。
//      所以没人摆的定义和只有它用的图一次一起出来。
//   ③ 文件里有拒读的东西（整样的、或者哪样东西上的一个 property）= 不给清：里面可能指着别的东西，程序看不见。
// 代价（指导意见）：问一次随整份文件的 JSON（不碰几何、图的内容）；给面板和命令问，不放进每帧的路上。
import { notReadOf, type AssetDoc, type AssetReader, type Guid } from "../../document-model/asset-workpiece/index.ts";
import { orphans } from "../../document-model/dependency/index.ts";

/** 清理管的 asset 类型。 */
export const CLEANABLE_TYPES: readonly string[] = Object.freeze(["definitions", "images"]);
/** blocked = 为什么这一份现在不给清（null = 给清）；assets = 可以清的（照 GUID 排），不给清 = 空。 */
export interface CleanableOrphans { readonly blocked: "unreadableData" | null; readonly assets: readonly Guid[] }

export function cleanableOrphans(reader: AssetReader): CleanableOrphans {
  const roots: Guid[] = [];
  for (const g of reader.guids()) {
    if (notReadOf(reader, g) !== undefined) return Object.freeze({ blocked: "unreadableData", assets: Object.freeze([]) });
    if (!CLEANABLE_TYPES.includes((reader.find(g, []) as AssetDoc)._type)) roots.push(g);
  }
  return Object.freeze({ blocked: null, assets: orphans(reader, roots) });
}
