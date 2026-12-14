// src/freeform/tools/soft-erase.ts —— 自由建模的柔边橡皮（SketchUp 橡皮按住 Ctrl 的那一种；老程序的软边橡皮 soft_erase 搬到新程序）。
// created 2026-12-14 by Claude Opus 5.5。user 12-14：「catsup 能紧急补一下柔边橡皮吗，应该不需要动数据契约吧」「我说的是3d的柔边橡皮」。
// 规矩照老程序配置表 soft_erase 那一行写着的（tool-options.ts：「共面就删边，不共面就改软边」；二面角 ≤ 最大角度才软化，更尖的不碰）：
//   · 按住刮过去的边都算（只收边；点、面不收），松手一次做完（一步撤销）。
//   · 软化：两张面共面（二面角 < COPLANAR_DEG）= 溶掉这条边、两张面并成一张（mesh.dissolve）；二面角 ≤ 最大角度 = 标成光滑（mesh.set_edge_marks smooth，带软边淡线）；
//     更尖的、不是正好两张面的边（边界边、三张面以上）= 不碰。
//   · 硬化（「动作」那一格选硬化，或者按住 Shift 临时反过来）= 刮过的边全部标成棱（mesh.set_edge_marks sharp），不看角度。
//   · 只收这一层自己的（别的部件上的、锁着的点到了不算），和删除、溶解两把橡皮同一条。
// 不碰数据契约：只叫现成的两条命令；边上的 sharp / smooth / soft 三列怎么读 = 交给显示的三角形和线（src/derived-data/display-geometry/from-mesh.ts）。
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import type { MeshView } from "../kernel/edit-mesh.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { PointerSample, ToolClass, ToolCtx, ToolKeys } from "../../user-space/tools/tool.ts";
import { preselectHit } from "../../user-space/tools/preselect.ts";
import { acos, hypot } from "../../utilities/exact-math/index.ts";   // 数学小库的开关（不用引擎近似的 Math 函数）

/** 二面角小于这个度数算共面（溶掉、并面）。单位：度。 */
const COPLANAR_DEG = 0.01;

const sorted = (s: ReadonlySet<number>): number[] => [...s].sort((a, b) => a - b);

/** 一张面的法向（Newell，单位长；退化的面 = null）。 */
function normalOf(A: MeshView, f: number): readonly [number, number, number] | null {
  const ring = A.ringPoints(f);
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = A.pointAt(ring[i]), q = A.pointAt(ring[(i + 1) % ring.length]);
    x += (p[1] - q[1]) * (p[2] + q[2]); y += (p[2] - q[2]) * (p[0] + q[0]); z += (p[0] - q[0]) * (p[1] + q[1]);
  }
  const l = hypot(x, y, z);
  return l > 1e-18 ? [x / l, y / l, z / l] : null;
}
/** 一条边两边的二面角（度，0 = 共面）；不是正好两张面、有退化的面 = null。 */
export function dihedralDeg(A: MeshView, e: number): number | null {
  const [a, b] = A.edgePoints(e), fs = A.facesOnPair(a, b);
  if (fs.length !== 2 || fs[0] === fs[1]) return null;
  const n0 = normalOf(A, fs[0]), n1 = normalOf(A, fs[1]);
  if (!n0 || !n1) return null;
  const c = Math.max(-1, Math.min(1, n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]));
  return (acos(c) * 180) / Math.PI;
}

const KEYS = (harden: boolean): ToolKeys => ({ any: harden
  ? [{ keys: "点 / 刮过去", does: "标成棱" }, { keys: "Shift 点 / 刮过去", does: "柔化" }]
  : [{ keys: "点 / 刮过去", does: "柔化（共面的并成一张面）" }, { keys: "Shift 点 / 刮过去", does: "标成棱" }] });

const inLayer = (ctx: ToolCtx, h: { readonly locked?: boolean; readonly asset: string; readonly path: readonly string[] }): boolean =>
  !h.locked && h.asset === ctx.layer && h.path.length === ctx.layerPath.length && h.path.every((x, i) => x === ctx.layerPath[i]);

export const SOFT_ERASE_TOOL: ToolClass = {
  id: "soft_erase",
  mode: {
    kind: "no-selection-command",
    movedRows: true,   // 交给命令的只有行号（同删除、溶解两把橡皮）
    shift: "反过来（柔化 / 标成棱）",
    keys: KEYS(false),
    hover(ctx, at) {
      const h = preselectHit(ctx, at);
      ctx.preselect(h !== null && h.domain === "edge" && inLayer(ctx, h) ? h : null);
    },
    begin(ctx, at) {
      const layer = ctx.layer, A0 = meshViewOf(ctx.reader, layer);
      if (!A0) { ctx.hint("这一层不是自由建模的几何"); return null; }
      const harden = (ctx.config.options.action === "harden") !== at.mods.shift;
      const maxDeg = Number(ctx.config.options.maxDeg ?? 45);
      const got = new Set<number>();
      const collect = (c: ToolCtx, s: PointerSample): void => {
        const h = c.pick(s);
        if (h && h.domain === "edge" && inLayer(c, h)) got.add(h.row);
      };
      return {
        label: harden ? "标成棱" : "柔化",
        frame(c, s) {
          collect(c, s);
          if (!got.size) { c.hint(harden ? "标成棱：刮过要变硬的边" : "柔化：刮过要变光滑的边"); return null; }
          const edges = sorted(got);
          if (harden) { c.hint(`标成棱 ${edges.length} 条`); return [{ name: "mesh.set_edge_marks", args: { asset: layer, edges, mark: "sharp", on: true } }]; }
          const A = meshViewOf(c.reader, layer) ?? A0;   // 底座每一帧先退回记号：读到的是这一下开头的样子
          const flat: number[] = [], soft: number[] = [];
          let skipped = 0;
          for (const e of edges) {
            const d = dihedralDeg(A, e);
            if (d === null || d > maxDeg) skipped++;
            else if (d < COPLANAR_DEG) flat.push(e);
            else soft.push(e);
          }
          const calls: ApiCall[] = [];
          if (soft.length) calls.push({ name: "mesh.set_edge_marks", args: { asset: layer, edges: soft, mark: "smooth", on: true } });
          if (flat.length) calls.push({ name: "mesh.dissolve", args: { asset: layer, edges: flat } });
          c.hint(`柔化 ${soft.length} 条${flat.length ? `，共面的并面 ${flat.length} 条` : ""}${skipped ? `，${skipped} 条比 ${maxDeg}° 尖或者不在两张面之间，没碰` : ""}`);
          return calls.length ? calls : null;
        },
      };
    },
  },
};
