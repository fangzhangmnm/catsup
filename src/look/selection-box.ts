// src/look/selection-box.ts —— 选中的部件画成什么样：外框八个角上的短线（照 SketchUp 选中组件的样子）。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 37 件时从 src/app/boot.ts 搬来；user 12-02「选中部件的外框你可以修」）。
// 2026-12-07 Claude Opus 5.5：十二条整边改成八个角、往外放大一点（user：「选中组件的时候的视觉也应该变一下，比如说做一个bbox的稍微大一点的八个角的线效果（类似sketchup），
//   不然的话搞不清楚自己在哪一层」）。颜色照旧是选中的蓝：「选着」只有一个颜色，选中部件和选中点、边、面靠形状分（角 vs 涂色 / 描边），不另开一种颜色。
// 打开的组件的外框（2026-12-07）也是同一个形状，颜色是灰（见末尾 layerBoxAux）；当天停用（LAYER_BOX_ON），路线留着。
// 拾取高亮、预选落在这一层下面的部件上时也画这个形状（src/view/highlight-aux.ts 叫 boxCornerLines；user 12-07）。
// 外框的八个角来自派生数据「选中的标记」（src/derived-data/selection-marks 的 boxes），不是交互交出来的标记；这里只定「画成什么形状」和交哪个词。
// 2026-12-16（画风和 UX 之间的接口工单第 3 刀）：交的是词（selection_box、layer_box），什么颜色、多粗在画风的函数里（src/look/ux/answer.ts）。
import type { UxItem } from "./ux/words.ts";

/** 外框的十二条边（角的先后：第 i 个角 x、y、z 各取 i 的一位）：每一对 = 一条边的两个角。 */
const BOX_EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
/** 往外放大多少（占这一根边长的比例，每边各放这么多）。 */
const OUTSET = 0.04;
/** 每个角上的短线占这一根边长的比例。 */
const ARM = 0.22;

/** 一个外框（八个角，24 个数）→ 八个角上的短线：先往外放大 OUTSET，每个角三根短线，顺着从这个角出发的三条边。选中的部件、打开的组件共用这一个形状（user 12-07）。 */
export function boxCornerLines(b: ArrayLike<number>): number[] {
  const at = (k: number, j: number): number => b[3 * k + j];
  // 放大：每条边两头各往外伸 OUTSET（沿边的方向），等于每个角沿它的三条边往外挪
  const grown: number[] = [];
  for (let k = 0; k < 8; k++) for (let j = 0; j < 3; j++) grown.push(at(k, j));
  for (let e = 0; e < BOX_EDGES.length; e += 2) {
    const p = BOX_EDGES[e], q = BOX_EDGES[e + 1];
    for (let j = 0; j < 3; j++) { const d = (at(q, j) - at(p, j)) * OUTSET; grown[3 * p + j] -= d; grown[3 * q + j] += d; }
  }
  const g = (k: number, j: number): number => grown[3 * k + j];
  const positions: number[] = [];
  for (let e = 0; e < BOX_EDGES.length; e += 2) {
    const p = BOX_EDGES[e], q = BOX_EDGES[e + 1];
    for (const [from, to] of [[p, q], [q, p]] as const) {
      for (let j = 0; j < 3; j++) positions.push(g(from, j));
      for (let j = 0; j < 3; j++) positions.push(g(from, j) + (g(to, j) - g(from, j)) * ARM);
    }
  }
  return positions;
}

/** 选中的部件：每个外框画成八个角，选中的蓝。 */
export function selectionBoxAux(boxes: readonly ArrayLike<number>[]): UxItem[] {
  return boxes.map((b, i): UxItem => ({ geometry: "lines", word: "selection_box", id: `selbox-${i}`, key: Array.prototype.join.call(b, ","), positions: boxCornerLines(b) }));
}

/** 打开的组件的灰框画不画（2026-12-07 停用；user：「灰框我试了一下，干扰大，还是先不要，disable掉，而不是清路线」）。
 *  派生数据照旧交 layerBox，打开 = 改成 true。 */
const LAYER_BOX_ON = false;

/** 打开的组件（正在编辑的那一层）的外框（2026-12-07；user「打开的组件画一个灰色虚线框」，随后改：「框还是和选择的框一个样式，只是颜色不一样，而不是dashed，我觉得这样好看一点」）：
 *  和选中的部件同一个形状（八个角），颜色是灰（layerBox）。 */
export function layerBoxAux(box: ArrayLike<number> | null): UxItem[] {
  if (!LAYER_BOX_ON || !box) return [];
  return [{ geometry: "lines", word: "layer_box", id: "layerbox", key: Array.prototype.join.call(box, ","), positions: boxCornerLines(box) }];
}
