// 冻结副本，只读（筑基第一步刀 0，2026-11-14 Claude Opus 5.5）：src/format/migrate/mesh.ts @ c9c134c3。改了 = test/format-legacy-guard.test.ts 红；现行的读法在 src/format/，这里不跟着改。
// migrate/mesh.ts —— CATSUP_mesh 的老形读法（持久化立宪 §7：老文件永远能开；迁移代码住 migrate/）。created 2026-10-27 by Claude Fable 5.1
// 0.14（2026-10-24 契约的最小形）的 mesh 载荷 = 三角汤：positions（f32 xyz）/ indices（u32 三角）/ 可选 triMaterial（u16，0xffff = 默认），没有拍子、没有多边形。
// 读成 CATSUP_mesh 1.0.0 的多边形形：每个三角形一张面（退化的跳过）、没有边标记、没有隐藏面。重存就是多边形载荷。
// 注意：这一步需要二进制（不是纯 JSON 变换），所以不走 STEPS 表，由 mesh-payload.ts 在「没有 faceStart 键」时调。
import type { MeshDoc } from "../document.ts";

const NO_MAT = 0xffff;

export function polygonsFromTriangles(positions: Float32Array, indices: Uint32Array, triMaterial?: Uint16Array): { doc: MeshDoc; skipped: number } {
  const nV = Math.floor(positions.length / 3);
  const faceStart: number[] = [], faceLen: number[] = [], loopVert: number[] = [], faceMat: number[] = [];
  let skipped = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (a === b || b === c || a === c || a >= nV || b >= nV || c >= nV) { skipped++; continue; }
    const mat = triMaterial ? triMaterial[i / 3] : NO_MAT;
    faceStart.push(loopVert.length); faceLen.push(3); loopVert.push(a, b, c); faceMat.push(mat === NO_MAT ? -1 : mat);
  }
  const pos = new Float64Array(nV * 3);
  for (let i = 0; i < nV * 3; i++) pos[i] = positions[i];
  return {
    doc: { positions: pos, faceStart: Int32Array.from(faceStart), faceLen: Int32Array.from(faceLen), loopVert: Int32Array.from(loopVert), faceMat: Int32Array.from(faceMat), faceFlags: new Uint8Array(faceStart.length), edgePairs: new Int32Array(0), edgeFlags: new Uint8Array(0) },
    skipped,
  };
}

/**
 * 网格体的默认平滑，缺了怎么办（2026-11-12 Claude Opus 5.5，从 mesh/mesh-kernel.ts 的 SMOOTH_DEFAULT_LEGACY 搬来 = 读的门口；user 11-13「backward compatibility的税……严格隔离」）：
 * CATSUP_mesh 1.1 起才有 smoothDefault；没这个键的文件（1.0）= 全是棱、只看手标（和以前逐字一样）。网格内核建出来时一律按这里给的设，内核里没有「老文件的默认」。
 * MeshDoc 本身不填（读进来缺就缺着，原样写回去字节不变）；只在 MeshDoc → 网格内核那一下（mesh/mesh-doc.ts kernelFromMeshDoc）问这里。
 */
export const OLD_FILE_SMOOTH_DEFAULT: NonNullable<MeshDoc["smoothDefault"]> = { mode: "hard", deg: 30 };
export const smoothDefaultOf = (d: MeshDoc): NonNullable<MeshDoc["smoothDefault"]> => d.smoothDefault ?? OLD_FILE_SMOOTH_DEFAULT;
