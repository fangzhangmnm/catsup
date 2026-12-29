// src/freeform/tools/target-weld.ts —— 左栏的「焊接」（Maya 的 Target Weld）：拖一个点、放到另一个点上 = 并过去（效果 = Blender 的 Merge > At Last，放下去的那个点是 last）。
// created 2026-12-11 by Claude Opus 5.5。user 12-11：「catsup 左栏加一个焊接工具，放在面后面，效果是你拖动一个点到另外一个点就merge，主要是笔用的」
//   「其实就是blender的merge to last的shortcut，你看一下应该是哪个工具分类」「这个算是 立即选择指令式模式工具吧」。
// 分类 = ②b 立即选择指令式（同「挪」）：点一下 = 普通的选区操作（底座交给默认选择行为）；按住拖 = 焊。
//   按在选着的点上（选区的点 / 边 / 面的点里有它）= 整块选区的点一起并到放下去的那个点上；按在没选着的点上 = 只并它自己，选区不变。
//   放下去的点也可以是选区里的另一个点（= Merge > At Last 把 active 换成它）。
// 这一版定的（user 没拍）：
//   · 有选区时不出把手、不出小页：拖的终点就是目标，没有可以拖的量（规范页第三节的表里写了）。键盘那一边不另开快捷工具：M 的 At Last 是即时命令。
//   · 按在边 / 面上 = 取那一样上屏幕上离光标最近、又在拾取半径以内的点（同「面」，笔点不准时也能起手）；都不是 = 不认，底座交给默认选择行为（空处拖 = 框选）。
//   · 拖着时放下去的目标照同一个规矩找；没有目标 = 这一帧不动数据，只画一条从起手的点到光标的引导线；这时松手 = 什么都不做。
//   · 笔用默认音系（笔尖碰到就算按下，同「挪」）：碰到点、拖、抬笔在目标上 = 焊。
// 命令只交一条 mesh.merge（group all、target last，点的先后 = 拖起来的那几个 + 放下去的那一个）；焊的规矩全在命令里，这里不碰几何。
import { uiText } from "../../controller/ui-language.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { type M34, applyM, layerGeom, pointsOf } from "./layer-points.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { onScreen, pointedSample } from "../../systems/pick/index.ts";
import { HIT_PX } from "../../controller/feel.ts";
import type { CommandComment } from "../../document-model/undo/gestures.ts";
import type { PointerSample, ToolClass, ToolCtx, ToolGesture, ToolKeys } from "../../user-space/tools/tool.ts";

type View = NonNullable<ReturnType<typeof meshViewOf>>;
const toPt = (v: readonly number[]): Pt3 => ({ x: v[0], y: v[1], z: v[2] });

/** 光标这一下指着的是这一层的哪个点：点中点 = 它；点中边 / 面 = 那一样上屏幕上离光标最近、又在拾取半径以内的那个点；都不是 = null。 */
function pointAt(ctx: ToolCtx, V: View, M: M34, layer: string, raw: PointerSample): number | null {
  const hit = ctx.pick(raw), s = pointedSample(raw);
  if (!hit || hit.locked || hit.asset !== layer || hit.path.length !== ctx.layerPath.length || !hit.path.every((x, i) => x === ctx.layerPath[i])) return null;
  if (hit.domain === "point") return hit.row;
  const cands = hit.domain === "edge" ? [...V.edgePoints(hit.row)] : hit.domain === "face" ? [...V.ringPoints(hit.row)] : [];
  const r = s.pf.eps?.(s.vp).hit ?? HIT_PX;
  let best: number | null = null, bd = Infinity;
  for (const p of cands) { const q = s.pf.project?.(applyM(M, toPt([...V.pointAt(p)])), s.vp); if (!q || !onScreen(s.vp, q)) continue; const d = hypot(q.x - s.x, q.y - s.y); if (d <= r && d < bd) { bd = d; best = p; } }
  return best;
}

const KEYS: ToolKeys = { point: [{ keys: "拖到另一个点上", does: "并过去（选着的 = 整块选区一起并）" }] };
export const TARGET_WELD_TOOL: ToolClass = {
  id: "target_weld",
  mode: {
    kind: "immediate-selection-command",
    movedRows: true,   // 交给命令的是存着的点的行号（同「面」）
    keys: KEYS,
    hover(ctx, at) {
      const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
      const p = G && V ? pointAt(ctx, V, G.M, G.layer, at) : null;
      ctx.mark(p !== null && G && V ? { at: applyM(G.M, toPt([...V.pointAt(p)])), kind: "endpoint", on: null } : null);
      ctx.hint(p === null ? "焊接：按住一个点，拖到另一个点上松手 = 并过去" : "焊接：按住拖到另一个点上 = 并过去");
    },
    begin(ctx, at) { return start(ctx, at); },
  },
};

function start(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !V) return null;
  const { layer, M } = G;
  const grabbed = pointAt(ctx, V, M, layer, at);
  if (grabbed === null) return null;   // 没按在点上 = 不认，归默认选择行为
  const selected = pointsOf(ctx, layer, ctx.selection);
  const moving = selected.includes(grabbed) ? selected : [grabbed];
  const W = (p: number): Pt3 => applyM(M, toPt([...V.pointAt(p)]));
  const from = W(grabbed);
  let target: number | null = null;
  return {
    label: uiText("焊接", "Weld"),
    frame(c, s) {
      const h = pointAt(c, V, M, layer, s);
      target = h !== null && h !== grabbed ? h : null;
      if (target === null) {
        const r = s.pf.ray(s.x, s.y, s.vp), d = { x: from.x - r.origin.x, y: from.y - r.origin.y, z: from.z - r.origin.z };
        const t = (d.x * r.dir.x + d.y * r.dir.y + d.z * r.dir.z) / ((r.dir.x * r.dir.x + r.dir.y * r.dir.y + r.dir.z * r.dir.z) || 1);
        c.guides([{ a: from, b: { x: r.origin.x + r.dir.x * t, y: r.origin.y + r.dir.y * t, z: r.origin.z + r.dir.z * t }, axis: null }]);   // 光标那一点取在起手的点的深度上
        c.mark(null);
        c.hint(`焊接：拖到另一个点上松手 = 并过去${moving.length > 1 ? `（选区的 ${moving.length} 个点一起）` : ""}；不在点上松手 = 不做`);
        return null;
      }
      const at2 = W(target);
      c.guides([{ a: from, b: at2, axis: null }]);
      c.mark({ at: at2, kind: "endpoint", on: null });
      c.hint(`焊接：松手 = ${moving.length > 1 ? `选区的 ${moving.length} 个点` : "这个点"}并到这个点上`);
      return [{ name: "mesh.merge", args: { asset: layer, points: [...moving.filter((p) => p !== target), target], group: "all", target: "last" } }];
    },
    settled(_c, cm: readonly CommandComment[]) {
      const n = cm.filter((x) => x.code === "merged").reduce((t, x) => t + Number(x.count ?? 0), 0);
      return target === null ? undefined : `焊接：并掉了 ${n} 个点`;
    },
  };
}
