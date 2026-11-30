// src/view/preselect-aux.ts —— 把预选（光标下这一下按下去会作用在谁）画成辅助几何（画风表 src/look/aux.ts 的「preselect」那几行），经 translateAux 交给渲染器。
// created 2026-11-30 by Claude Opus 5.5（user 11-30 手势基座讨论第十二、十三轮：「除了选区之外我们还需要另外一种高亮」，名字用 Blender 的「预选」）。
// 显示的东西归画风（三维 CLAUDE.md 第七节）：不走渲染引擎的「标记」（标记只留给选中的）。几何从拾取读的那一份世界（SnapWorld）拿，世界坐标。
//   这一层自己的点 = 一个大点；边 = 一条粗线；面 = 淡淡涂一层 + 一圈边线；这一层下面的部件 = 它底下所有几何的外框（世界坐标轴对齐）。
import type { PickHit } from "../systems/pick/index.ts";
import type { SnapWorld } from "../derived-data/snap-world/index.ts";
import type { AuxItem } from "../look/aux.ts";

export function preselectAux(w: SnapWorld, hit: PickHit, layerPath: readonly string[]): AuxItem[] {
  const id = `${hit.path.join("/")}|${hit.domain}|${hit.row}`;
  const ownLayer = hit.path.length === layerPath.length && hit.path.every((x, i) => x === layerPath[i]);
  if (!ownLayer) {
    if (hit.path.length <= layerPath.length || !layerPath.every((x, i) => hit.path[i] === x)) return [];
    const part = hit.path.slice(0, layerPath.length + 1);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < w.count; k++) {
      const p = w.path(k);
      if (p.length < part.length || !part.every((x, i) => p[i] === x)) continue;
      const M = w.matrix(k), P = w.shape(k).points;
      for (let i = 0; i < P.count; i++) {
        const x = P.position[3 * i], y = P.position[3 * i + 1], z = P.position[3 * i + 2];
        const v = [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]];
        for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], v[j]); hi[j] = Math.max(hi[j], v[j]); }
      }
    }
    if (!(lo[0] <= hi[0])) return [];
    const c = (i: number) => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]];
    const positions: number[] = [];
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) positions.push(...c(a), ...c(b));
    return [{ kind: "lines", role: "preselect", id: `pre-part`, key: `${id}|${positions.join(",")}`, positions, color: "preselect" }];
  }
  const k = w.find(hit.path);
  if (k < 0) return [];
  const sh = w.shape(k), M = w.matrix(k), P = sh.points.position;
  const at = (i: number): number[] => { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; return [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]]; };
  const find = (rows: Int32Array): number => { for (let i = 0; i < rows.length; i++) if (rows[i] === hit.row) return i; return -1; };
  if (hit.domain === "point") {
    const i = find(sh.points.row);
    if (i < 0) return [];
    const positions = at(i);
    return [{ kind: "points", role: "preselect", id: "pre-point", key: `${id}|${positions.join(",")}`, positions, color: "preselect" }];
  }
  if (hit.domain === "edge") {
    const s = find(sh.segments.row);
    if (s < 0) return [];
    const positions = [...at(sh.segments.ends[2 * s]), ...at(sh.segments.ends[2 * s + 1])];
    return [{ kind: "lines", role: "preselect", id: "pre-edge", key: `${id}|${positions.join(",")}`, positions, color: "preselect" }];
  }
  const f = find(sh.faces.row);
  if (f < 0) return [];
  const tris: number[] = [], ring: number[] = [];
  for (let t = 0; t < sh.tris.count; t++) if (sh.tris.face[t] === f) for (let j = 0; j < 3; j++) tris.push(...at(sh.tris.corners[3 * t + j]));
  const a = sh.faces.loopStart[f], b = sh.faces.loopStart[f + 1];
  for (let j = a; j < b; j++) ring.push(...at(sh.faces.loop[j]), ...at(sh.faces.loop[j + 1 < b ? j + 1 : a]));
  const out: AuxItem[] = [{ kind: "lines", role: "preselect", id: "pre-face-ring", key: `${id}|${ring.join(",")}`, positions: ring, color: "preselect" }];
  if (tris.length) out.push({ kind: "tris", role: "preselect", id: "pre-face", key: `${id}|${tris.join(",")}`, positions: tris, color: "preselect" });
  return out;
}
