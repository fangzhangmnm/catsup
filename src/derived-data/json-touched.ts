// src/derived-data/json-touched.ts —— 账上一样东西的 JSON 写到了哪：整个，还是顶上那一层的哪几个键。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）：原来是交给显示的三角形和线（./display-geometry/index.ts）里的一个局部函数，
//   derived attributes（./derived-attributes）也要问同一件事（清单从哪几个 property 读、哪一个被写过），搬出来两处共用。算法没改。
import type { AssetTouched } from "../document-model/asset-workpiece/index.ts";

/** root = 整个（加了 / 没了 / 换了）；keys = 顶上那一层的哪几个键（写在它们里面也算）。 */
export function jsonTouched(a: AssetTouched): { readonly root: boolean; readonly keys: ReadonlySet<string> } {
  let root = false;
  const keys = new Set<string>();
  for (const t of a.json) {
    if (t.at.length) { const k = t.at[0]; if (typeof k === "string") keys.add(k); continue; }
    if (t.children === null) { root = true; continue; }
    if (t.children.by === null) for (const id of t.children.ids) keys.add(String(id));
  }
  return { root, keys };
}
