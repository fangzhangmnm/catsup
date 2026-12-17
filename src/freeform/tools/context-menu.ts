// src/freeform/tools/context-menu.ts —— 自由建模在右键弹出下半截（上下文菜单）里挂的命令（UX 表第 5 件，含原上岸表第 119 件）。
// created 2026-11-30 by Claude Opus 5.5。
// UX 表第 42 件（2026-12-02，Claude Opus 5.5）：右键菜单照点中的是什么分三份（ContextTarget），这里只交「这一层自己的点、边、面」那一份；
//   孩子、空处那两份不分引擎，在 src/user-space/tools/context-menu.ts。user 11-30「右键=快捷工具+即时命令」：这一份分两节——
//   快捷工具（和键表里键盘起手的同一个动作名 modal:…，进来照那个工具类型的快捷工具的变体办：移动这一类马上起手，刀、环切等下一下按下）；
//   即时命令（造面、删除、溶解，和下面的合并一组）。
// 先挂白模要用的合并那一组（UX 表第 5 件：「白模要用的至少是合并点」）：合并 › 到中心 / 到点中的这一个 / 分别合并（原名塌缩，user 12-03 改：Blender 叫 Collapse，难懂）/ 按距离 / 按距离（也并到没选中的点上）。
//   有限溶解、溶解退化的、删松散的、只删不清还没上架（user 11-30「先默认所有命令全部下架」「一个一个上」）。
//   Blender 的「到第一个 / 到最后一个」没上架：那两样按选的先后，我们的选区不记先后，交给命令的就只是行号的先后，名字会骗人。
//   2026-12-11（Claude Opus 5.5；user「我们merge确实缺了一个merge last，补一下」）：「到最后一个」上架了——Blender 的 At Last 并到 active 的那个点上，
//     我们 12-02 起有 Active（Shift 点 = 换成 Active），所以照 Active 做：Active 是这一层选着的一个点才出（同 Blender：没有 active 点就做不了）。「到第一个」照旧不上（没有记先后）。
//   改成「到点中的这一个」：右键点在一个点上时，合到那个点的位置（命令的 target "first"，点中的那一个排在最前面）。
// 菜单的每一项照 FREEFORM_MENU_SHELF 生成，同一张表交给上架清单（scripts/gen-command-shelf.mts），界面和清单不会对不上。
// 选区在点的那一刻从文档现读（扩一圈、缩一圈点完弹出不关，弹出那一刻的选区会旧）。
// 2026-12-02（胶囊退役，Claude Opus 5.5；user「不分哪一种」「点线面编辑合租」）：不再分「快捷工具 / 即时命令」两节，只交项；排在编辑那一栏的哪一格、
//   什么选区下推荐，照 id 查中心表 src/user-space/tools/context-menu.ts。删除不分引擎，挪到那边。「沿法线」改名「膨胀/收缩」（user 12-02；Blender 叫 Shrink/Fatten）。
// 选区 → 点 / 边：点 = 选着的点 + 选着的边的两头 + 选着的面的一圈点（同移动，layer-points.ts pointsOf）；边 = 选着的边 + 选着的面的一圈边。
// 2026-12-02（Claude Opus 5.5，user「合并相关的快捷键好像没做，然后选两个点切线的快捷键和选项也没做」）：
//   ① M = 光标处弹合并那一组（Blender M），J = 连线（键和 Blender 的 J 一样，连法只对齐了一部分，见 ②），键在 src/controller/keymap.ts 自由建模层；键表认出的动作经交互内核问 freeformKeyItems 要项。
//   ② 即时命令那一节加「连线」：每张面上选着的点照圈上的先后，相邻的两个之间切一刀，最后一个连回第一个；圈上挨着的、已经有边的不连。
//      和 Blender 对过源码（2026-12-02，editmesh_tools.cc edbm_vert_connect_path_exec、bmo_connect.cc bm_face_connect_verts）：
//      · 选着两个点、在同一张面上 = 和 Blender J 一样（J 这时调 connect_verts）。
//      · 选着两个点、不在同一张面上：Blender J 调 connect_vert_pair 跨面切一条路；这里没做，提示行说没有两个在同一张面上。
//      · 选着三个以上：Blender J 照选的先后连成一条路（选区里没有先后 = 报错不做）；我们的选区不记先后，做不了。
//        这里用的是 Blender 另一个命令 Connect Vertex Pairs（bmo_connect_verts）的连法，细节没对齐两处：
//        Blender 一串连着选上的点只拿两头（中间的跳过），这里中间的也算；Blender 在凹的面上查切线合不合法（BM_face_splits_check_legal），这里不查。
//      落到 mesh.knife（刀网的刀点都在老点上，刀线说它在哪张面里），不加新命令。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { ContextTarget, LastStepEdit, PointerSample, SelectionWindowItem, ToolCtx } from "../../user-space/tools/tool.ts";
import type { OptionDef } from "../../controller/tool-options.ts";
import type { ShelfEntry } from "../../user-space/command-shelf.ts";
import { keyTextOf } from "../../controller/keymap.ts";
import { selectedElements } from "../../../lib/editor-scene/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { bridgeSurvey } from "../ops/bridge.ts";
import { layerGeom, pointsOf } from "./layer-points.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";   // 一米是多少格（同倒角、插入工具）
import { clickCalls } from "../../systems/select/index.ts";
import { activeSelectionOf } from "../../document-model/geometry-type/index.ts";
import { hypot } from "../../utilities/exact-math/index.ts";   // 数学小库的开关（不用引擎近似的 Math.hypot）

type Sel = { point: number[]; edge: number[]; face: number[] };
interface MenuDef {
  readonly id: string;
  /** 图标（家族图标库的名字；合并一家 2026-12-03 收进来）。 */
  readonly icon?: string;
  readonly label: string;
  readonly command: string;
  /** 点中的是这一层自己的点才出。 */
  readonly needsPointHit?: true;
  /** Active 是这一层选着的一个点才出（到最后一个）。 */
  readonly needsActivePoint?: true;
  calls(g: Guid, ctx: ToolCtx, sel: Sel, hitPoint: number | null): readonly ApiCall[];
  /** 马后炮（UX 表第 43 件，2026-12-02）：照刚跑过的那串调用交能回头改的参数；没有 = 不出。 */
  edit?(g: Guid, ran: readonly ApiCall[], ctx: ToolCtx): LastStepEdit | null;
}
/** 按距离合并的马后炮：距离（Blender Merge by Distance 的 Merge Distance）、也并到没选中的点上（Unselected）。点 = 跑的时候那一组，不变。 */
const mergeDistanceEdit = (g: Guid, ran: readonly ApiCall[], ctx: ToolCtx): LastStepEdit | null => {
  const a = ran.find((c) => c.name === "mesh.merge" && (c.args as { group?: unknown } | undefined)?.group === "by_distance")?.args as { points: readonly number[]; distance?: number; unselected?: boolean } | undefined;
  if (!a) return null;
  const S = "session" as const;
  const fields: { key: string; def: OptionDef }[] = [
    { key: "distance", def: { kind: "number", label: "距离", def: MERGE_DISTANCE, min: 0, max: 10000, step: 0.0001, quantity: { q: "length" }, scope: S, pinned: "bar" } },
    { key: "unselected", def: { kind: "bool", label: "也并到没选中的点上", def: false, scope: S } },
  ];
  return { title: "按距离合并", fields, values: { distance: a.distance ?? MERGE_DISTANCE, unselected: a.unselected === true },
    note: (said) => { const n = said.filter((c) => c.code === "merged").reduce((t, c) => t + Number((c as { count?: unknown }).count ?? 0), 0); return n > 0 ? `并掉了 ${n} 个点` : "一个点都没并"; },
    changed: (v) => { const d = Number(v.distance); return d >= 0 ? [{ name: "mesh.merge", args: { asset: g, group: "by_distance", points: [...a.points], distance: d, ...(v.unselected === true ? { unselected: true } : {}) } }] : null; },
    repeat: (v, now) => { const d = Number(v.distance), ps = now === g ? pointsOf(ctx, g, liveSel(ctx, g)) : []; return ps.length && d >= 0 ? [{ name: "mesh.merge", args: { asset: g, group: "by_distance", points: ps, distance: d, ...(v.unselected === true ? { unselected: true } : {}) } }] : null; } };
};
/** 按距离合并的出厂距离 = 命令的默认（mesh.merge 的 group by_distance：0.0001 m，同 Blender）。 */
const MERGE_DISTANCE = 0.0001;

/** 合并那一组（Blender 的 Merge 菜单 M）。 */
const MERGE: readonly MenuDef[] = [
  { id: "merge:center", icon: "merge-center", label: "到中心", command: "mesh.merge", calls: (g, ctx, s) => [{ name: "mesh.merge", args: { asset: g, group: "all", points: pointsOf(ctx, g, s), target: "center" } }] },
  { id: "merge:here", icon: "merge-here", label: "到点中的这一个", command: "mesh.merge", needsPointHit: true,
    calls: (g, ctx, s, h) => [{ name: "mesh.merge", args: { asset: g, group: "all", points: [h!, ...pointsOf(ctx, g, s).filter((p) => p !== h)], target: "first" } }] },
  { id: "merge:last", icon: "merge-last", label: "到最后一个", command: "mesh.merge", needsActivePoint: true,
    calls: (g, ctx, s) => { const a = activePointOf(ctx, g, s); return a === null ? [] : [{ name: "mesh.merge", args: { asset: g, group: "all", points: [...pointsOf(ctx, g, s).filter((p) => p !== a), a], target: "last" } }]; } },
  { id: "merge:each", icon: "merge-each", label: "分别合并", command: "mesh.merge", calls: (g, ctx, s) => [{ name: "mesh.merge", args: { asset: g, group: "connected", edges: edgesOf(ctx, g, s) } }] },
  { id: "merge:distance", icon: "merge-by-distance", label: "按距离", command: "mesh.merge", calls: (g, ctx, s) => [{ name: "mesh.merge", args: { asset: g, group: "by_distance", points: pointsOf(ctx, g, s) } }], edit: mergeDistanceEdit },
  { id: "merge:distanceUnselected", icon: "merge-by-distance", label: "按距离（含没选的）", command: "mesh.merge", calls: (g, ctx, s) => [{ name: "mesh.merge", args: { asset: g, group: "by_distance", points: pointsOf(ctx, g, s), unselected: true } }], edit: mergeDistanceEdit },
];
const GROUP = { id: "merge", label: "合并", hint: keyTextOf("merge.menu") };
/** 连线（两点同面 = Blender J；三个以上 = Connect Vertex Pairs 的连法，细节没对齐，见文件头 ②）。 */
const CONNECT: MenuDef = { id: "connect", label: "连线", command: "mesh.knife", calls: (g, ctx, s) => connectCalls(ctx, g, s) };

/** 交给上架清单的（菜单就是照这张表生成的）。 */
export const FREEFORM_MENU_SHELF: readonly ShelfEntry[] = [
  { command: CONNECT.command, surface: "右键菜单" as const, path: `右键点在这一层的点、边、面上 › ${CONNECT.label}`, file: "src/freeform/tools/context-menu.ts" },
  { command: "mesh.bridge_edge_loops", surface: "右键菜单" as const, path: "右键点在这一层的点、边、面上 › 桥接（选着两圈边或者两片面）", file: "src/freeform/tools/context-menu.ts" },
  ...MERGE.map((m) => ({ command: m.command, surface: "右键菜单" as const, path: `右键点在这一层的点、边、面上 › ${GROUP.label} › ${m.label}`, file: "src/freeform/tools/context-menu.ts" })),
];

/** 右键里的即时命令（2026-12-02，user「右键菜单里面的环切，倒角，应该是即时命令，就是点了之后就环切了，要调整可以用马后炮」「右键菜单favor即时命令」）：
 *  点一下就用默认的量做完，量在马后炮里改（照 Blender 的「调整上一步」面板）。默认的量（user 12-02「可以，不过可以和blender对标」）：
 *    环切 = 1 刀、在正中（同 Blender Loop Cut 的 number_cuts 1、edge slide 0）；倒角 = 百分比 10%、1 段、形状 0.5（Blender 的 Percent 量法，段数、形状同它的缺省）；
 *    插入、挤出 = 选区里最短那条边的 10%（Blender 菜单里点这两样会进拖动、缺省量是 0；我们不进拖动，0 等于没做，所以取一个看得见的量，user 12-02 同意）。
 *  键：写同一个工具类型的快捷键，哪怕按键进来是跟着光标拖、这里是点了就做（user 12-02 改口：「同一个class还是显示快捷键吧，快捷键发现还是做，即使交互的模态不一样」）。
 *  移动、旋转、缩放、切割、膨胀 / 收缩不在右键里（user 12-02「GRS可以拿掉」「刀也拿掉」；膨胀 / 收缩新程序还没有这把工具）。 */
function instantItems(ctx: ToolCtx, g: Guid, at: PointerSample): SelectionWindowItem[] {
  const view = meshViewOf(ctx.reader, g);
  if (!view) return [];
  const hit = ctx.pick(at);
  const own = hit !== null && hit.asset === g && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]);
  // 弹出之前要先跑的那一步（点在没选着的图元上 = 先只选它）这时还没跑：照它跑完的样子判能不能做（default-selection.ts 的 unselected）；点的那一刻再现读选区
  const now = liveSel(ctx, g), inSel = own && now[hit.domain].includes(hit.row);
  const sel: Sel = own && !inSel ? { point: [], edge: [], face: [], [hit.domain]: [hit.row] } : now;
  const out: SelectionWindowItem[] = [];
  const S = "session" as const;
  const len = (key: string, label: string, def: number): { key: string; def: OptionDef } => ({ key, def: { kind: "number", label, def, min: 0, max: 10000, step: 0.001, quantity: { q: "length" }, scope: S } });
  const anySel = sel.point.length + sel.edge.length + sel.face.length > 0;
  const d0 = defaultLength(ctx, g, sel);
  if (anySel) {
    let geo: Record<string, number[]> | null = null;
    const geom = (s: Sel): Record<string, number[]> => ({ ...(s.face.length ? { faces: s.face } : {}), ...(s.edge.length ? { edges: s.edge } : {}), ...(s.point.length ? { points: s.point } : {}) });
    const call = (along: number): ApiCall => ({ name: "mesh.extrude_region", args: { asset: g, ...geo!, along } });
    out.push({ id: "extrude", label: "挤出", hint: keyTextOf("modal:extrude"), calls: () => { geo = geom(liveSel(ctx, g)); return [call(d0)]; },
      lastStepEdit: () => (geo ? editOf("挤出", [len("along", "距离", d0)], (v) => [call(Number(v.along))],
        (v, now) => { const s = now === g ? liveSel(ctx, g) : null; return s && s.point.length + s.edge.length + s.face.length ? [{ name: "mesh.extrude_region", args: { asset: g, ...geom(s), along: Number(v.along) } }] : null; }) : null) });   // 再做一次（UX 表第 68 件）：现在的选区
  }
  if (sel.face.length) {
    let faces: number[] | null = null;
    const bo = (key: string, label: string, def: boolean) => ({ key, def: { kind: "bool", label, def, scope: S } as OptionDef });
    out.push({ id: "inset", label: "插入", hint: keyTextOf("modal:inset"), calls: () => { faces = liveSel(ctx, g).face; return [{ name: "mesh.inset_faces", args: { asset: g, faces, distance: d0 } }]; },
      lastStepEdit: () => faces && editOf("插入", [len("distance", "厚度", d0), len("depth", "高度", 0), bo("individual", "各自插", false), bo("even", "等宽", true)],
        (v) => Number(v.distance) >= 0 ? [{ name: "mesh.inset_faces", args: { asset: g, faces: faces!, distance: Number(v.distance), depth: Number(v.depth), individual: v.individual === true, even: v.even !== false } }] : null,
        (v, now) => { const fs = now === g ? liveSel(ctx, g).face : []; return fs.length && Number(v.distance) >= 0 ? [{ name: "mesh.inset_faces", args: { asset: g, faces: fs, distance: Number(v.distance), depth: Number(v.depth), individual: v.individual === true, even: v.even !== false } }] : null; }) });
  }
  const bevelEdges = edgesOf(ctx, g, sel);
  if (bevelEdges.length) {
    let edges: number[] | null = null;
    const num = (key: string, label: string, def: number, min: number, max: number, step: number, unit?: string) => ({ key, def: { kind: "number", label, def, min, max, step, ...(unit ? { unit } : {}), scope: S } as OptionDef });
    const call = (edges: readonly number[], pct: number, seg: number, pf: number): ApiCall => ({ name: "mesh.bevel_edges", args: { asset: g, edges: [...edges], width: pct, offset_type: "percent", segments: seg, profile: pf } });
    out.push({ id: "bevel", label: "倒角", hint: keyTextOf("modal:bevel"), calls: () => { edges = edgesOf(ctx, g, liveSel(ctx, g)); return [call(edges, 10, 1, 0.5)]; },
      lastStepEdit: () => edges && editOf("倒角", [num("percent", "百分比", 10, 0.1, 100, 1, "%"), num("segments", "段数", 1, 1, 100, 1), num("profile", "形状", 0.5, 0, 1, 0.05)],
        (v) => { const pc = Number(v.percent), sg = Math.round(Number(v.segments)), pf = Number(v.profile); return pc > 0 && pc <= 100 && sg >= 1 && pf >= 0 && pf <= 1 ? [call(edges!, pc, sg, pf)] : null; },
        (v, now) => { const es = now === g ? edgesOf(ctx, g, liveSel(ctx, g)) : [], pc = Number(v.percent), sg = Math.round(Number(v.segments)), pf = Number(v.profile); return es.length && pc > 0 && pc <= 100 && sg >= 1 && pf >= 0 && pf <= 1 ? [call(es, pc, sg, pf)] : null; }) });
  }
  const bridge = sel.edge.length + sel.face.length ? bridgeItem(ctx, g, sel) : null;
  if (bridge) out.push(bridge);
  const hitEdge = own && hit.domain === "edge" ? hit.row : null;
  if (hitEdge !== null) {
    const clear = (): readonly ApiCall[] => clickCallsOf(ctx);   // 照 Blender：先全不选，切完选连出来的那一圈（同环切工具）
    const call = (cuts: number, factor: number): ApiCall => ({ name: "mesh.loop_cut", args: { asset: g, edge: hitEdge, cuts, ...(factor ? { factor } : {}) } });
    out.push({ id: "loop_cut", label: "环切", hint: keyTextOf("modal:loop_cut"), calls: () => [...clear(), call(1, 0)],
      lastStepEdit: () => editOf("环切", [{ key: "cuts", def: { kind: "number", label: "几刀", def: 1, min: 1, max: 64, step: 1, scope: S } }, { key: "factor", def: { kind: "number", label: "滑到", def: 0, min: -1, max: 1, step: 0.05, scope: S } }],
        (v) => { const c = Math.round(Number(v.cuts)), f = Number(v.factor); return c >= 1 && c <= 64 && f >= -1 && f <= 1 ? [...clear(), call(c, f)] : null; }) });
  }
  return out;
}
/** 桥接（Blender 的 Bridge Edge Loops / Bridge Faces；2026-12-16 Claude Opus 5.5，user「做一下」「我一般用右键」）：两圈以上、或者外沿有分叉（点了说为什么做不了）才出。
 *  面和边可以混选：选着的面夹着的边不算，剩下面的外沿和另外选的边一起找圈（user 12-16）。点一下 = 直接连，量在马后炮里改。
 *  三圈以上的缺省：旁边没有面 = 一圈接一圈（同 Blender）；旁边有面 = 两两成对（一圈接一圈会在中间的圈上挤三张面），单数 = 命令不做、说一句。 */
function bridgeItem(ctx: ToolCtx, g: Guid, atOpen: Sel): SelectionWindowItem | null {
  const surveyOf = (s: Sel) => { const v = meshViewOf(ctx.reader, g); return v ? bridgeSurvey(v, s.edge, s.face) : null; };
  const first = surveyOf(atOpen);
  if (!first || (first.count < 2 && !first.forked)) return null;
  const S = "session" as const;
  type Values = Parameters<LastStepEdit["changed"]>[0];
  const call = (s: Sel, v: Values): ApiCall => {
    const cuts = Math.round(Number(v.cuts)), twist = Math.round(Number(v.twist ?? 0));
    return { name: "mesh.bridge_edge_loops", args: { asset: g, edges: s.edge, faces: s.face, ...(v.type !== undefined ? { type: String(v.type) } : {}), ...(twist ? { twist } : {}),
      ...(cuts > 0 ? { cuts, interpolation: String(v.interpolation), smoothness: Number(v.smoothness), profile_shape: String(v.profile_shape), profile_factor: Number(v.profile_factor) } : {}) } };
  };
  let ran: Sel | null = null, edit: LastStepEdit | null = null;
  return { id: "bridge", label: "桥接",
    calls: () => {
      const s = liveSel(ctx, g), n = surveyOf(s);
      ran = s; edit = null;
      if (!n || n.forked || n.mixed || n.count < 2) return [{ name: "mesh.bridge_edge_loops", args: { asset: g, edges: s.edge, faces: s.face } }];   // 命令不做，说为什么；没有马后炮
      const fields: { key: string; def: OptionDef }[] = [
        ...(n.count > 2 ? [{ key: "type", def: { kind: "enum", label: "怎么连", values: [{ id: "single", label: "一圈接一圈" }, { id: "closed", label: "首尾也接上" }, { id: "pairs", label: "两两成对" }], def: n.besideFaces ? "pairs" : "single", scope: S, pinned: "bar" } as OptionDef }] : []),
        { key: "cuts", def: { kind: "number", label: "切几刀", def: 0, min: 0, max: 64, step: 1, scope: S, pinned: "bar" } },
        ...(n.closed ? [{ key: "twist", def: { kind: "number", label: "扭转", def: 0, min: -1000, max: 1000, step: 1, scope: S, pinned: "bar" } as OptionDef }] : []),
        { key: "interpolation", def: { kind: "enum", label: "中间怎么弯", values: [{ id: "linear", label: "直线" }, { id: "path", label: "沿路径" }, { id: "surface", label: "顺着两头的面" }], def: "path", scope: S, section: "切了几刀之后" } },
        { key: "smoothness", def: { kind: "number", label: "弯多少", def: 1, min: 0, max: 1000, step: 0.1, scope: S, section: "切了几刀之后" } },
        { key: "profile_factor", def: { kind: "number", label: "中间胀缩", def: 0, min: -1000, max: 1000, step: 0.1, scope: S, section: "切了几刀之后" } },
        { key: "profile_shape", def: { kind: "enum", label: "胀缩的形状", values: [{ id: "smooth", label: "平滑" }, { id: "sphere", label: "球" }, { id: "root", label: "平方根" }, { id: "inverse_square", label: "反平方" }, { id: "sharp", label: "尖" }, { id: "linear", label: "直线" }], def: "smooth", scope: S, section: "切了几刀之后" } },
      ];
      edit = editOf("桥接", fields, (v) => [call(ran!, v)],
        (v, now) => { const s2 = now === g ? liveSel(ctx, g) : null, n2 = s2 && surveyOf(s2); return s2 && n2 && n2.count > 1 && !n2.forked && !n2.mixed ? [call(s2, v)] : null; });
      return [call(s, edit.values)];
    },
    lastStepEdit: () => edit };
}
/** 马后炮：照字段的缺省起头。 */
function editOf(title: string, fields: readonly { key: string; def: OptionDef }[], changed: LastStepEdit["changed"], repeat?: LastStepEdit["repeat"]): LastStepEdit {
  return { title, fields, values: Object.fromEntries(fields.map((f) => [f.key, f.def.def])), changed, ...(repeat ? { repeat } : {}) };
}
/** 插入、挤出的缺省量：选区里最短那条边（选着的边、选着的面的一圈边、选着的点连着的边）的 10%（几何自己的空间、米）。一条边都没有 = 0.1。 */
function defaultLength(ctx: ToolCtx, g: Guid, sel: Sel): number {
  const view = meshViewOf(ctx.reader, g), P = ctx.reader.table(g, "point")?.column("position");
  if (!view || !P) return 0.1;
  const es = new Set(edgesOf(ctx, g, sel));
  for (const p of sel.point) for (const e of view.edgesOfPoint(p)) es.add(e);
  const k = pointPositionPerMeterOf(ctx.reader, g);
  let m = Infinity;
  for (const e of es) {
    const [a, b] = view.edgePoints(e);
    const l = hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]) / k;
    if (l > 1e-9 && l < m) m = l;
  }
  return Number.isFinite(m) ? m * 0.1 : 0.1;
}
/** 即时命令（动作名进交互内核的同一个门 actions.ts）。删除不分引擎，在 src/user-space/tools/context-menu.ts。 */
const INSTANT: readonly SelectionWindowItem[] = [
  { id: "makeFace", label: "造面", hint: keyTextOf("mesh.makeFace"), action: "mesh.makeFace" },   // F 和这里同一个动作，键照写
  { id: "dissolve", label: "溶解", action: "dissolve" },
];

/** 这一层是自由建模的几何、右键点在这一层自己的点、边、面上：交的那几项。排在哪一栏、什么选区下推荐，照 id 查中心表（src/user-space/tools/context-menu.ts，2026-12-02）。别的情况 = 空。 */
export function freeformContextMenu(ctx: ToolCtx, at: PointerSample, on: ContextTarget): SelectionWindowItem[] {
  if (on !== "element") return [];
  const G = layerGeom(ctx);
  if (!G) return [];
  return [
    ...instantItems(ctx, G.layer, at),
    ...INSTANT,
    connectItem(ctx, G.layer),
    { ...GROUP, children: mergeItems(ctx, G.layer, at) },
  ];
}

/** 键表认出的动作里归自由建模的那几个（M = merge.menu → 合并那一组；J = mesh.connect → 连线那一项）：交回的项和右键菜单里的是同一份。
 *  这一层不是自由建模的几何、或者不是这几个动作 = null。 */
export function freeformKeyItems(ctx: ToolCtx, at: PointerSample, action: string): SelectionWindowItem[] | null {
  const G = layerGeom(ctx);
  if (!G) return null;
  if (action === "merge.menu") return mergeItems(ctx, G.layer, at);
  if (action === "mesh.connect") return [connectItem(ctx, G.layer)];
  return null;
}

/** Active 是这一层选着的一个点 = 它的行号；不是 = null。 */
const activePointOf = (ctx: ToolCtx, g: Guid, sel: Sel): number | null => { const a = activeSelectionOf(ctx.reader, g); return a && a.domain === "point" && sel.point.includes(a.row) ? a.row : null; };
const liveSel = (ctx: ToolCtx, g: Guid): Sel => ({ point: selectedElements(ctx.reader, g, "point"), edge: selectedElements(ctx.reader, g, "edge"), face: selectedElements(ctx.reader, g, "face") });
/** 合并那一组的项：「到点中的这一个」只在 at 落在这一层的一个点上时出。 */
function mergeItems(ctx: ToolCtx, g: Guid, at: PointerSample): SelectionWindowItem[] {
  const hit = ctx.pick(at);
  const hitPoint = hit && hit.domain === "point" && hit.asset === g && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]) ? hit.row : null;
  const activeNow = activePointOf(ctx, g, liveSel(ctx, g));
  return MERGE.filter((m) => (!m.needsPointHit || hitPoint !== null) && (!m.needsActivePoint || activeNow !== null)).map((m): SelectionWindowItem => {
    let ran: readonly ApiCall[] = [];   // 点的那一刻算出来的调用（马后炮照它起头）
    return { id: m.id, label: m.label, ...(m.icon ? { icon: m.icon } : {}), calls: () => (ran = m.calls(g, ctx, liveSel(ctx, g), hitPoint)), ...(m.edit ? { lastStepEdit: () => m.edit!(g, ran, ctx) } : {}) };
  });
}
/** 连线那一项：现在的选区连不出一刀 = 灰着。 */
function connectItem(ctx: ToolCtx, g: Guid): SelectionWindowItem {
  const none = connectCalls(ctx, g, liveSel(ctx, g)).length === 0;
  return { id: CONNECT.id, label: CONNECT.label, hint: keyTextOf("mesh.connect"), ...(none ? { disabled: true } : {}), calls: () => CONNECT.calls(g, ctx, liveSel(ctx, g), null) };
}

/** 连线（照 Blender bmo_connect_verts 的大意，没对齐的两处见文件头 ②）：选着的点（同 pointsOf）落在哪几张面上；每张面上选着的点照圈上的先后排，两个 = 连这两个，
 *  三个以上 = 首尾相接两两连；圈上挨着的、已经有边的不连。连不出任何一刀 = 空。 */
function connectCalls(ctx: ToolCtx, g: Guid, sel: Sel): ApiCall[] {
  const view = meshViewOf(ctx.reader, g);
  if (!view) return [];
  const pts = new Set(pointsOf(ctx, g, sel));
  if (pts.size < 2) return [];
  const faces = new Set<number>();
  for (const p of pts) if (view.pointAlive(p)) for (const f of view.facesOfPoint(p)) faces.add(f);
  const verts: { point: number }[] = [], slot = new Map<number, number>(), edges: { a: number; b: number; face: number }[] = [];
  const vertOf = (p: number): number => { let k = slot.get(p); if (k === undefined) { k = verts.length; verts.push({ point: p }); slot.set(p, k); } return k; };
  for (const f of [...faces].sort((a, b) => a - b)) {
    if (!view.faceAlive(f)) continue;
    const ring = view.ringPoints(f), n = ring.length, at = ring.flatMap((p, i) => (pts.has(p) ? [i] : []));
    if (at.length < 2) continue;
    const pairs = at.length === 2 ? [[at[0], at[1]]] : at.map((i, k) => [i, at[(k + 1) % at.length]]);
    for (const [i, j] of pairs) {
      if ((j - i + n) % n === 1 || (i - j + n) % n === 1) continue;   // 圈上挨着 = 已经是这张面的边
      if (view.edgeRowsOfPair(ring[i], ring[j]).length) continue;
      edges.push({ a: vertOf(ring[i]), b: vertOf(ring[j]), face: f });
    }
  }
  return edges.length ? [{ name: "mesh.knife", args: { asset: g, points: verts, edges } }] : [];
}

/** 选区 → 边的行号（升序、不重）：选着的边 + 选着的面的一圈边。 */
function edgesOf(ctx: ToolCtx, g: Guid, sel: Sel): number[] {
  const out = new Set<number>(sel.edge);
  if (sel.face.length) {
    const view = meshViewOf(ctx.reader, g);
    if (view) for (const f of sel.face) {
      if (!view.faceAlive(f)) continue;
      const ring = view.ringPoints(f);
      for (let i = 0; i < ring.length; i++) for (const e of view.edgeRowsOfPair(ring[i], ring[(i + 1) % ring.length])) out.add(e);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** 全不选（环切切之前；同环切工具 knife.ts 的 clear）。 */
function clickCallsOf(ctx: ToolCtx): readonly ApiCall[] { return clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, null, "replace"); }
