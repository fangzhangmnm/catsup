// src/freeform/ops/keep-side.ts —— 一条命令新造的几何落到夹住的坐标面另一侧时怎么办（命令收尾时 ../commands.ts 的 def 叫）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-12-09 by Claude Opus 5.5（修改器收尾，试行；user 12-09 照 AI 的推荐拍：「就这么做」「都是试行」）。
// 起因：开着对称时，创建、画面造出来的几何可以落在不留的那一半，镜出来之后两半叠在一起；以前不切、不拦（修改器工单第十四节「没做的」）。
// 规矩（每个面各看各的；在不在面上 = 那个坐标恰好是 0，没有容差）：
//   · 只看这一条命令新长出来的点里、严格落在不留那一侧的。没有 = 什么都不做。
//   · 这些点照「共用一条边、一张面」连成一块一块。一块连着的面和边（它们的全部点）没有一个严格在留的那一侧 = 整块在另一侧：
//     这些点那个坐标反号，这些面翻过来（一圈倒着走）。镜出来之后看到的和造的时候一样，存着的那一份在留的那一侧。
//   · 有一块跨着面（连着的面、边里有点严格在留的那一侧）= 沿面切开、清掉不留的那一侧（../ops/bisect.ts，和「加对称」那一下同一个算法）。
//     镜像开着的时候存着的老几何都在留的那一侧或者面上（加对称、改轴、打开时切过；挪点时夹住），所以清掉的只有这一条命令新造的。
// 不知道修改器、mirror：只认递进来的坐标面和留哪一侧。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { bisectPlane } from "./bisect.ts";

export interface KeepSideResult {
  /** 翻过来的点有几个。 */
  readonly mirrored: number;
  /** 沿面切开、清掉了另一侧的有几次（一个面一次）；清掉的面数。 */
  readonly cut: number; readonly goneFaces: number;
}

export function keepBornOnSide(A: EditMesh, born: readonly number[], planes: readonly { readonly axis: 0 | 1 | 2; readonly keep?: 1 | -1 }[], free: (fn: () => void) => void): KeepSideResult {
  let mirrored = 0, cut = 0, goneFaces = 0;
  for (const { axis, keep } of planes) {
    if (!keep) continue;
    const side = (p: number): -1 | 0 | 1 => { const x = A.pointAt(p)[axis]; return x > 0 ? 1 : x < 0 ? -1 : 0; };
    const far = born.filter((p) => A.pointAlive(p) && side(p) === -keep);
    if (!far.length) continue;
    const seen = new Set<number>(), flipPts: number[] = [], flipFaces = new Set<number>();
    let needsCut = false;
    for (const start of far) {
      if (seen.has(start)) continue;
      // 一块：从 start 起，经共用的边、面走到的严格在另一侧的点
      const block: number[] = [], faces = new Set<number>(), edges = new Set<number>(), stack = [start];
      seen.add(start);
      while (stack.length) {
        const p = stack.pop()!;
        block.push(p);
        const next: number[] = [];
        for (const e of A.edgesOfPoint(p)) { edges.add(e); next.push(...A.edgePoints(e)); }
        for (const f of A.facesOfPoint(p)) { faces.add(f); next.push(...A.ringPoints(f)); }
        for (const q of next) if (!seen.has(q) && side(q) === -keep) { seen.add(q); stack.push(q); }
      }
      const touched = new Set<number>();
      for (const e of edges) for (const q of A.edgePoints(e)) touched.add(q);
      for (const f of faces) for (const q of A.ringPoints(f)) touched.add(q);
      if ([...touched].some((q) => side(q) === keep)) { needsCut = true; continue; }
      flipPts.push(...block);
      for (const f of faces) flipFaces.add(f);
    }
    if (flipPts.length) {
      const at = new Float64Array(3 * flipPts.length);
      A.pointsAt(flipPts, at);
      for (let i = 0; i < flipPts.length; i++) at[3 * i + axis] = -at[3 * i + axis];
      free(() => A.movePoints(flipPts, at));   // 要穿过面过去：这一下不夹
      if (flipFaces.size) A.flipFaces([...flipFaces]);
      mirrored += flipPts.length;
    }
    if (needsCut) {
      const r = bisectPlane(A, axis, (-keep) as 1 | -1);
      cut++; goneFaces += r.gone.faces;
    }
  }
  return { mirrored, cut, goneFaces };
}
