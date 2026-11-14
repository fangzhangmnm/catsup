// 一个硬表面内核的「样子」：面（外环、洞、两侧材质、藏没藏）和边（两头、各种标记）。和点的号、面的号无关。
import type { Kernel } from "../snap/src/kernel/kernel.ts";
const key = (p: { x: number; y: number; z: number }): string => `${+p.x.toFixed(6)},${+p.y.toFixed(6)},${+p.z.toFixed(6)}`;
const canon = (r: string[]): string => { let best = ""; for (const seq of [r, [...r].reverse()]) for (let i = 0; i < seq.length; i++) { const s = [...seq.slice(i), ...seq.slice(0, i)].join(" "); if (!best || s < best) best = s; } return best; };
export interface Sig { faces: string[]; edges: string[]; nFaces: number; holes: number; repeats: number }
export function sigOf(k: Kernel): Sig {
  const faces: string[] = []; let holes = 0, repeats = 0;
  for (const f of k.faces()) {
    const P = (v: number): string => key(k.graph.pt(v));
    const o = f.outer.vids.map(P), hs = f.holes.map((h) => canon(h.vids.map(P))).sort();
    holes += hs.length; if (new Set(f.outer.vids).size !== f.outer.vids.length) repeats++;
    faces.push(`外[${canon(o)}] 洞[${hs.join(" | ")}] 材${k.faceMaterialOf(f.id, 0) ?? "-"}/${k.faceMaterialOf(f.id, 1) ?? "-"}${k.isFaceHidden(f.id) ? " 藏" : ""}`);
  }
  const edges: string[] = [];
  for (const e of k.edges()) { const a = key(k.graph.pt(e.a)), b = key(k.graph.pt(e.b)); edges.push(`${a < b ? a : b} — ${a < b ? b : a} ${k.isSoft(e.id) ? "软" : "硬"}${k.isSmooth(e.id) ? "滑" : ""}${k.isEdgeHidden(e.id) ? "藏" : ""}${k.isFold(e.id) ? "折" : ""} 挨${e.faceLinks.length}面${e.faceLinks.length === 2 && e.faceLinks[0] === e.faceLinks[1] ? "(同一张)" : ""}`); }
  return { faces: faces.sort(), edges: edges.sort(), nFaces: faces.length, holes, repeats };
}
export function diff(a: string[], b: string[]): { gone: string[]; came: string[] } {
  const cb = new Map<string, number>(); for (const x of b) cb.set(x, (cb.get(x) ?? 0) + 1);
  const gone: string[] = []; for (const x of a) { const n = cb.get(x) ?? 0; if (n > 0) cb.set(x, n - 1); else gone.push(x); }
  const came: string[] = []; for (const [x, n] of cb) for (let i = 0; i < n; i++) came.push(x);
  return { gone, came };
}
