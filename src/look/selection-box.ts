// src/look/selection-box.ts —— 选中的部件画成什么样：外框的十二条边（上岸表第 103 件，user 11-29「改成不涂选中色而是画外框吧」）。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 37 件时从 src/app/boot.ts 搬来；user 12-02「选中部件的外框你可以修」）。
// 外框的八个角来自派生数据「选中的标记」（src/derived-data/selection-marks 的 boxes），不是交互交出来的标记；这里只定「画成十二条边、选中的颜色」。
import type { AuxItem } from "./aux.ts";

/** 外框的十二条边（角的先后：第 i 个角 x、y、z 各取 i 的一位）。 */
const BOX_EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];

/** 每个外框 = 八个角的坐标（24 个数）→ 一组线。 */
export function selectionBoxAux(boxes: readonly ArrayLike<number>[]): AuxItem[] {
  return boxes.map((b, i): AuxItem => {
    const positions: number[] = [];
    for (const k of BOX_EDGES) positions.push(b[3 * k], b[3 * k + 1], b[3 * k + 2]);
    return { kind: "lines", role: "selectionBox", id: `selbox-${i}`, key: Array.prototype.join.call(b, ","), positions, color: "selected" };
  });
}
