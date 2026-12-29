// src/user-space/tools/area-select.ts —— 框选 / 套索 / 刷选的手势：默认选择行为的一部分（default-selection.ts 在空处、在图元上拖时叫；UX 表第 38 件起各把工具不再自己叫）。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 15 件：配置表「空处拖」那一格接上；user 11-28「做彻底」）。照老的 src/editor/marquee.ts、tools/selecting.ts 的意思，代码没抄。
// 框 / 套索 / 刷选 = 这把工具那一行的 drag（配置表 SELECT_DRAG，几把工具共用）；怎么合进已有选区 = 立场表 areaModeNow（选区方式 × Shift / Ctrl）。
// 点（at.motion = "tap"，输入抽象层分的）= 点空处：清掉这一层的选区（和选择工具点空处一样）。拖 = 每一帧照框里的样子重算选区（预演就是真的选上），松手落定 = 一步。
// 刷选（2026-12-11，Claude Opus 5.5；user：「选择模式除了框，套索之外，还有一个画，blender里面也有这个，和blender的名字对齐」= Blender 的 Select Circle，中文版叫刷选）：
//   按住拖过去，一个圆刷过的地方（每两下之间连成一条胶囊）都算，刷到就算（拾取的 rule = crossing：点在圈里；实体显示下边、面上看得见的任何一处在圈里，X 光下边上任何一处、面心在圈里；
//   判法在 src/systems/pick/index.ts 的 pickArea，输入模块工单第 10 刀 2026-12-11 改）；刷过的越攒越多，一笔一步。
//   圆的半径 = 手感表 CIRCLE_SELECT_PX（照 800 px 高的视口折）。
import { uiText } from "../../controller/ui-language.ts";
import { areaCalls, clickCalls } from "../../systems/select/index.ts";
import { areaModeNow } from "../../controller/stance.ts";
import { CIRCLE_SELECT_PX } from "../../controller/feel.ts";
import { cos, hypot, sin } from "../../utilities/exact-math/index.ts";
import { pointedSample, type ScreenArea } from "../../systems/pick/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { PointerSample, ToolCtx, ToolGesture } from "./tool.ts";

/** 拖出一块区域的三种样子（配置表「空处拖」的三档）。 */
export type AreaShape = "box" | "lasso" | "circle";
const LABEL: Readonly<Record<AreaShape, string>> = { box: uiText("框选", "Box select"), lasso: uiText("套索", "Lasso"), circle: uiText("刷选", "Brush select") };
type Pt = { readonly x: number; readonly y: number };
type Rows = { readonly point: readonly number[]; readonly edge: readonly number[]; readonly face: readonly number[] };

/** 样子照这把工具那一行的「空处拖」。 */
export function areaSelectGesture(ctx: ToolCtx, raw0: PointerSample): ToolGesture | null {
  const at = pointedSample(raw0);   // 圈住谁 = 问指着哪：框的角、套索的点、刷的圆心都落在鼠标位置的子像素的正中，画出来的虚线是同一份
  const how: AreaShape = ctx.config.options.drag === "lasso" ? "lasso" : ctx.config.options.drag === "circle" ? "circle" : "box";
  const path: Pt[] = [{ x: at.x, y: at.y }];
  const drag = at.motion === "drag";   // 2026-11-30（UX 表第 2 件）：点还是拖由输入抽象层分（笔的容差大一些，防误滑），这里不再自己量
  const brushed = { point: new Set<number>(), edge: new Set<number>(), face: new Set<number>() };   // 刷选：这一笔刷到过的
  return {
    label: LABEL[how],
    // 拖着的每一帧照这一下的 Shift 重算怎么合进选区（下面 areaModeNow），所以拖着时 Shift 有意思：屏幕上的 Shift 钮照它露着、写「加选」
    // （2026-12-11，Claude Opus 5.5；没写的时候手势一开钮就藏了，界面小部件当场松开 Shift，按着 Shift 起的框选拖到第二下就变回「换」）。
    shift: uiText("加选", "Add"),
    frame(c, raw) {
      const s = pointedSample(raw);
      if (!drag) { c.hint(""); return clickCalls(c.reader, c.sceneGuid, c.layerPath, null, "replace"); }   // 点空处 = 清掉这一层的
      const last = path[path.length - 1];
      if (s.x !== last.x || s.y !== last.y) path.push({ x: s.x, y: s.y });
      let rows: Rows;
      if (how === "circle") {
        const r = CIRCLE_SELECT_PX, from = path[Math.max(0, path.length - 2)];
        const got = c.pickArea({ pts: capsule(from, s, r) }, s, "crossing");
        for (const k of ["point", "edge", "face"] as const) for (const i of got[k]) brushed[k].add(i);
        rows = { point: [...brushed.point].sort((a, b) => a - b), edge: [...brushed.edge].sort((a, b) => a - b), face: [...brushed.face].sort((a, b) => a - b) };
        c.area(capsule(s, s, r));   // 画的是笔尖现在的那个圈
      } else {
        const area: ScreenArea = how === "lasso" ? { pts: path } : { minX: Math.min(at.x, s.x), minY: Math.min(at.y, s.y), maxX: Math.max(at.x, s.x), maxY: Math.max(at.y, s.y) };
        c.area(how === "lasso" ? path.slice() : [{ x: at.x, y: at.y }, { x: s.x, y: at.y }, { x: s.x, y: s.y }, { x: at.x, y: s.y }]);
        rows = c.pickArea(area, s);
      }
      const mode = areaModeNow(String(c.config.options.mode ?? "replace"), s.mods);
      c.hint(`${LABEL[how]}（${mode === "replace" ? "换" : mode === "add" ? "加" : mode === "subtract" ? "减" : uiText("切换", "Toggle")}）：${rows.point.length} 个点、${rows.edge.length} 条边、${rows.face.length} 张面`);
      const calls: readonly ApiCall[] = areaCalls(c.reader, c.sceneGuid, c.layerPath, rows, mode);
      return calls.length ? calls : null;
    },
  };
}

/** 半径 r 的圆从 a 挪到 b 扫过的那一块（胶囊；a = b 时就是一个圆），折成 32 边以内的多边形，屏幕坐标。 */
function capsule(a: Pt, b: Pt, r: number): Pt[] {
  const N = 16, L = hypot(b.x - a.x, b.y - a.y), ux = L > 1e-9 ? (b.x - a.x) / L : 1, uy = L > 1e-9 ? (b.y - a.y) / L : 0;
  const out: Pt[] = [];
  // b 那一头：从 +法向 经过前方转到 −法向；a 那一头：从 −法向 经过后方转回 +法向
  for (const [o, start] of [[b, Math.PI / 2], [a, -Math.PI / 2]] as const) {
    for (let i = 0; i <= N; i++) {
      const t = start - (Math.PI * i) / N, cx = cos(t), sy = sin(t);
      out.push({ x: o.x + r * (ux * cx - uy * sy), y: o.y + r * (uy * cx + ux * sy) });
    }
  }
  return out;
}
