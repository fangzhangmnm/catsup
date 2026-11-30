// src/freeform/ops/select-linked.ts —— 选连着的一块（Blender 的 Select Linked Pick，L / Shift+L）。只读网格，交回那一块，不写。
// created 2026-11-29 by Claude Opus 5.5（user 11-29：键表里登记了、新程序没接的键「都接一下」）。
// 照 Blender 4.5.0 editmesh_select.cc 的 edbm_select_linked_pick（delimit 不开）：从点中的那一个出发，顺着边走到的点都算一块；
//   交回的是点中的那一种：点中点 = 那一块的点，点中边 = 那一块的边，点中面 = 那一块的面（我们点、边、面三列各记各的，同 select-more.ts 开头那段）。
// Blender 默认的 delimit（缝线）这里不看：我们的缝线标记还没接到选择上。没有「藏起来」（网格还没有这个功能）。
import type { MeshView } from "../kernel/edit-mesh.ts";

export type LinkedFrom = { readonly point: number } | { readonly edge: number } | { readonly face: number };

export function selectLinked(m: MeshView, from: LinkedFrom): { domain: "point" | "edge" | "face"; rows: number[] } {
  const seeds = "point" in from ? [from.point] : "edge" in from ? [...m.edgePoints(from.edge)] : m.ringCorners(from.face).map((c) => m.cornerPoint(c));
  const pts = new Set<number>(), stack = [...seeds];
  while (stack.length) {
    const v = stack.pop()!;
    if (pts.has(v) || !m.pointAlive(v)) continue;
    pts.add(v);
    for (const e of m.edgesOfPoint(v)) { const [a, b] = m.edgePoints(e); stack.push(a === v ? b : a); }
  }
  if ("point" in from) return { domain: "point", rows: [...pts].sort((a, b) => a - b) };
  const out = new Set<number>();
  if ("edge" in from) { for (const v of pts) for (const e of m.edgesOfPoint(v)) out.add(e); return { domain: "edge", rows: [...out].sort((a, b) => a - b) }; }
  for (const v of pts) for (const f of m.facesOfPoint(v)) out.add(f);
  return { domain: "face", rows: [...out].sort((a, b) => a - b) };
}
