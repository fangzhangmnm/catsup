// src/freeform/tools/erase.ts —— 自由建模的「删除」（大刀第四十刀；施工单 ai-docs/20261121-big-knife-workorder.md「第四十刀」两把工具第 2 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。规矩照老的 src/editor/tools/mesh-erase.ts 原样搬，只重写碰数据的那一半：
//   · 直接操作：按下点到的点 / 边 / 面，按住刮过去的都算，松手一次删掉（一步撤销）。交出去的命令 = mesh.delete_elements：
//     点 → 连着的边和面一起走；边 → 连着的面一起走；面 → 只删这张面（它独占的边和孤立的点一起走）。
//   · 按住 Shift = 溶解（不开洞；user 10-30「自由建模里面shift是溶解」，以前是 Ctrl）：只收点和边，面不收。交出去的命令 = mesh.dissolve（2026-11-28 起，照 Blender 的溶解点 / 溶解边）。
//   · 按真身拾取：底座每一帧先退回记号再问工具，读到的是这一下开头的样子（预演里已经删掉的照样点得到）。
//   · 悬停 = 预选（2026-11-30 Claude Opus 5.5，user 11-30「鼠标移动到东西上面应该高亮」）：亮按下去会删 / 溶解的那一样，规矩同 collect。
//   · 只收这一层自己的（别的部件上的、锁着的点到了不算）。
//   · 有选区时选区旁边挂一张小页：「删除」「溶解」两个钮（UX 表第 74 件，2026-12-02）；刮的那一套不看选区，照旧。
// 和老的不一样（施工记录里列着）：左柱钮再点一下切「默认溶解」的选项没搬（ToolCtx 没有配置项）；强行对称时另一半一起删没搬（新线还没有镜像）；
//   溶解时一样都溶不了，命令说一句 nothingToDissolve；溶了一部分、跳过几处不报（同 Blender）。
// edited 2026-11-28 by Claude Fable 5.2（上岸表第 14 件前一半）：溶解改叫 mesh.dissolve（mesh.deleteElements 的 dissolve 开关没有了）。
// 落定后的提示（第四十一刀，ToolGesture.settled）：删除 = 「删除了 N 处」（N = 刮到的个数，照老的话；删除不会跳过）；
//   溶解不说「溶解了 N 处」：跳过了几处问不到，说了可能是谎报，提示行留着预演时那句「溶解 N 处」。
import { uiText } from "../../controller/ui-language.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { PointerSample, ToolClass, ToolCtx, ToolKeys } from "../../user-space/tools/tool.ts";
import { preselectHit } from "../../user-space/tools/preselect.ts";
import { selectionSphere } from "./layer-points.ts";

const sorted = (s: ReadonlySet<number>): number[] => [...s].sort((a, b) => a - b);

/** 提示表（UX 表第 6 件）：点到的、按住刮过去的都算，松手一次删掉；Shift = 溶解（面不收）。 */
const KEYS = (dissolve: boolean): ToolKeys => ({ any: dissolve
  ? [{ keys: "点 / 刮过去", does: "溶解（只收点、边）" }, { keys: "Shift 点 / 刮过去", does: uiText("删除", "Delete") }]
  : [{ keys: "点 / 刮过去", does: uiText("删除", "Delete") }, { keys: "Shift 点 / 刮过去", does: "溶解（只收点、边）" }] });
/** 两种橡皮（user 2026-12-03「需要两种不同的橡皮，这样更好？和sketchup对齐，不是仪表盘，而是小三角」）：橡皮 = 删除，溶解橡皮 = 溶解；左栏上一格装两把（小三角）。
 *  按住 Shift = 这一下临时换成另一种（有键盘的人的捷径）。以前是一把橡皮加仪表盘上「动作」那一格，那一格拿掉了。 */
const eraseTool = (id: string, byDefault: boolean): ToolClass => ({
  id,
  mode: {
    kind: "no-selection-command",
    movedRows: true,   // 交给命令的只有行号（修改器工单第 4 刀）
    keys: KEYS(byDefault),
    /** 有选区 = 选区旁边挂「删除」「溶解」两个钮（user 2026-12-02「橡皮应该是分删除和溶解」）：点一下对选区做，和 Delete 键、X 的小菜单同一个动作。 */
    page(ctx) {
      const pin = selectionSphere(ctx);
      return pin ? { pin, items: [{ id: "delete", label: uiText("删除", "Delete"), icon: "trash-can", action: "delete" }, { id: "dissolve", label: uiText("溶解", "Dissolve"), icon: "dissolve", action: "dissolve" }] } : null;
    },
    hover(ctx, at) {
      const h = preselectHit(ctx, at), dissolve = byDefault !== at.mods.shift;
      const ok = h !== null && !h.locked && h.asset === ctx.layer && h.path.length === ctx.layerPath.length && h.path.every((x, i) => x === ctx.layerPath[i]) && !(dissolve && h.domain === "face");
      ctx.preselect(ok ? h : null, "remove");   // 红：按下去会删掉 / 溶掉它（和刀会切开的那一样同一种）
    },
    begin(ctx, at) {
      const layer = ctx.layer;
      if (!meshViewOf(ctx.reader, layer)) {   // 几何类型不是 mesh = null（上岸表第 100 件）
      ctx.hint("这一层不是自由建模的几何"); return null; }
      const path = ctx.layerPath, dissolve = byDefault !== at.mods.shift, verb = dissolve ? uiText("溶解", "Dissolve") : uiText("删除", "Delete");
      const got = { point: new Set<number>(), edge: new Set<number>(), face: new Set<number>() };
      const collect = (c: ToolCtx, s: PointerSample): void => {
        const h = c.pick(s);
        if (!h || h.locked || h.asset !== layer || h.path.length !== path.length || !h.path.every((x, i) => x === path[i])) return;
        if (h.domain === "point") got.point.add(h.row);
        else if (h.domain === "edge") got.edge.add(h.row);
        else if (h.domain === "face" && !dissolve) got.face.add(h.row);
      };
      return {
        label: verb,
        frame(c, s) {
          collect(c, s);
          const n = got.point.size + got.edge.size + got.face.size;
          if (!n) { c.hint(dissolve ? "溶解：刮过要溶解的边 / 点" : "删除：刮过要删的点 / 边 / 面"); return null; }
          c.hint(`${verb} ${n} 处`);
          const args = { asset: layer, ...(got.point.size ? { points: sorted(got.point) } : {}), ...(got.edge.size ? { edges: sorted(got.edge) } : {}), ...(got.face.size ? { faces: sorted(got.face) } : {}) };
          return [dissolve ? { name: "mesh.dissolve", args } : { name: "mesh.delete_elements", args }];
        },
        settled() {
          if (dissolve) return;
          // 这句凭的是「删除不会跳过」：mesh.delete_elements 要么全删、要么整条被拒，落定成了 = 刮到的 N 处都删了（命令不交回数）。
          //   哪天删除会跳过了，这句必须改成读命令说的话（comments，第四十九刀起 settled 拿的是它）——「命令交回删了几处、跳过几处」是改契约，统筹去问 user（11-26）。
          return `删除了 ${got.point.size + got.edge.size + got.face.size} 处`;
        },
      };
    },
  },
});
export const ERASE_TOOL: ToolClass = eraseTool("erase", false);
export const DISSOLVE_ERASE_TOOL: ToolClass = eraseTool("dissolve_erase", true);
