// src/user-space/tools/enter-part-page.ts —— 只选着一个部件时，选区旁边的小页上一颗「进入」（进到这个部件里）。
// created 2026-12-14 by Claude Opus 5.5（user 12-14：「选中单个子物体的时候有一个进入的按钮……因为新手不一定熟悉双击」）。
// 钮 = 动作 layer.enterActive（和右键「进到里面」、双击部件同一个门；只选着一个 = 它就是 Active）。
// 钉子 = 这个部件在世界里的外框（外接球 + 八个角；小页贴在八个角投到屏幕上的外框的右上角外面）：这一层的吸附世界里路径以它开头的每一份，点照各自的世界矩阵摆过去，取外框。
// 摆着的东西没有点（空的组件）= 钉在它的原点上。
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { mouseKeyText } from "../../controller/keymap.ts";
import { boxCorners, type ToolCtx, type ToolPage, type ToolPageItem } from "./tool.ts";

export const ENTER_PART_ITEM: ToolPageItem = { id: "enter", label: "进入", icon: "hierarchy-tree", hint: mouseKeyText("", 2), action: "layer.enterActive" };

/** 这一层只选着一个部件、没选着图元 = 它的路径；别的 = null。 */
export function singleSelectedPart(ctx: ToolCtx): readonly string[] | null {
  const s = ctx.selection;
  if (s.parts.length !== 1 || s.point.length || s.edge.length || s.face.length) return null;
  return [...ctx.layerPath, s.parts[0]];
}

/** 一个部件（从根下来的路径）在世界里的外接球；这一份世界里找不到 = null。 */
export function partSphere(ctx: ToolCtx, path: readonly string[]): { center: Pt3; radius: number; extent?: Pt3[] } | null {
  const w = ctx.world();
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], any = false;
  for (let k = 0; k < w.count; k++) {
    const p = w.path(k);
    if (p.length < path.length || !path.every((g, i) => p[i] === g)) continue;
    const M = w.matrix(k), P = w.shape(k).points;
    for (let i = 0; i < P.count; i++) {
      const x = P.position[3 * i], y = P.position[3 * i + 1], z = P.position[3 * i + 2];
      const q = [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]];
      for (let a = 0; a < 3; a++) { if (q[a] < lo[a]) lo[a] = q[a]; if (q[a] > hi[a]) hi[a] = q[a]; }
      any = true;
    }
  }
  if (any) {
    const c = { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2 };
    return { center: c, radius: hypot(hi[0] - c.x, hi[1] - c.y, hi[2] - c.z), extent: boxCorners(lo, hi) };
  }
  const m = ctx.matrixAt(path);
  return m ? { center: { x: m[3], y: m[7], z: m[11] }, radius: 0 } : null;
}

/** 只选着一个部件时的小页（只有「进入」一颗）；别的情形 = null。 */
export function enterPartPage(ctx: ToolCtx): ToolPage | null {
  const path = singleSelectedPart(ctx);
  const pin = path ? partSphere(ctx, path) : null;
  return pin ? { pin, items: [ENTER_PART_ITEM] } : null;
}
