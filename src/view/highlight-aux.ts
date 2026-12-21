// src/view/highlight-aux.ts —— 跟着光标的高亮：交给画风的是词（preselect / pick / remove）和几何，线、点、面各自长什么样由画风的函数答（src/look/ux/；接口工单第 3 刀，2026-12-16）。
// created 2026-11-30 by Claude Opus 5.5（原名 preselect-aux.ts；user 11-30 手势基座讨论第十二、十三轮：「除了选区之外我们还需要另外一种高亮」，名字用 Blender 的「预选」）。
// UX 表第 6 件（2026-11-30）起两种共用这一份画法，只是角色不同（手势基座图第六节：选区、预选、拾取三种高亮各一种样子，都归画风）：
//   · preselect（预选）：没按下时光标下、这一下按下去会作用在谁；
//   · pick（拾取高亮）：多步工具里这一下吸到 / 拾到的点、边、面（只会是这一层自己的）。
//   · remove（2026-12-03）：按下去会被删掉、溶掉、切开的那一样（橡皮、溶解橡皮的预选；刀这一下会落刀的那一样）。
// 显示的东西归画风（三维 CLAUDE.md 第七节）：不走渲染引擎的「标记」（标记只留给选中的）。几何从拾取读的那一份世界（SnapWorld）拿，世界坐标。
//   这一层自己的点 = 一个大点；边 = 一条粗线；面 = 淡淡涂一层 + 一圈边线；这一层下面的部件 = 它底下所有几何的外框（世界坐标轴对齐），
//   画成和选中的部件同一个八个角的形状（2026-12-07，user：「对组件来说有一个选中的框和一个拾取高亮的框，重复了，能不能拾取高亮走的是八角框？」），只是颜色照角色。
import { forEachBoundaryLoop, occurrenceIn } from "../derived-data/snap-target/index.ts";
import type { SnapWorld } from "../derived-data/snap-world/index.ts";
import type { UxItem } from "../look/ux/words.ts";
import { boxCornerLines } from "../look/selection-box.ts";

/** 高亮的是哪一样：从根下来的部件路径 + 那一份几何里的点 / 边 / 面和行号（拾取的 PickHit 就是这个形状）。
 *  motion（2026-12-09）= 那一行的哪一次出现（PickHit.motion、ElementRef.motion 原样交进来）；没有 = 存着的那一次。同一个行号可以出现两次，画在哪一次上看它。 */
export interface HighlightTarget { readonly path: readonly string[]; readonly domain: "point" | "edge" | "face"; readonly row: number; readonly motion?: Float64Array }

export function highlightAux(w: SnapWorld, hit: HighlightTarget, layerPath: readonly string[], role: "preselect" | "pick" | "remove"): UxItem[] {
  const id = `${hit.path.join("/")}|${hit.domain}|${hit.row}`;   // 两次出现的 key 靠后面拼的坐标分开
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
    const box: number[] = [];   // 八个角，第 i 个角 x、y、z 各取 i 的一位（和选中的标记的外框同一个先后）
    for (let i = 0; i < 8; i++) box.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
    const positions = boxCornerLines(box);
    return [{ geometry: "lines", word: role, id: `${role}-part`, key: `${id}|${positions.join(",")}`, positions }];
  }
  const k = w.find(hit.path);
  if (k < 0) return [];
  const sh = w.shape(k), M = w.matrix(k), P = sh.points.position;
  const at = (i: number): number[] => { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; return [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]]; };
  if (hit.domain === "point") {
    const i = occurrenceIn(sh, hit);
    if (i < 0) return [];
    const positions = at(i);
    return [{ geometry: "points", word: role, id: `${role}-point`, key: `${id}|${positions.join(",")}`, positions }];
  }
  if (hit.domain === "edge") {
    const s = occurrenceIn(sh, hit);
    if (s < 0) return [];
    const positions = [...at(sh.segments.ends[2 * s]), ...at(sh.segments.ends[2 * s + 1])];
    return [{ geometry: "lines", word: role, id: `${role}-edge`, key: `${id}|${positions.join(",")}`, positions }];
  }
  const f = occurrenceIn(sh, hit);
  if (f < 0) return [];
  const tris: number[] = [], ring: number[] = [];
  for (let t = 0; t < sh.tris.count; t++) if (sh.tris.face[t] === f) for (let j = 0; j < 3; j++) tris.push(...at(sh.tris.corners[3 * t + j]));
  forEachBoundaryLoop(sh.faces, f, (a, b) => {
    for (let j = a; j < b; j++) ring.push(...at(sh.faces.loop[j]), ...at(sh.faces.loop[j + 1 < b ? j + 1 : a]));
  });
  const out: UxItem[] = [{ geometry: "lines", word: role, id: `${role}-face-ring`, key: `${id}|${ring.join(",")}`, positions: ring }];
  if (tris.length) out.push({ geometry: "faces", word: role, id: `${role}-face`, key: `${id}|${tris.join(",")}`, positions: tris });
  return out;
}
