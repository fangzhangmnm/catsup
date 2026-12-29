// src/freeform/tools/bridge.ts —— 桥接在界面上的两处入口：右键的「桥接」一项、左栏的桥接工具。交出去的命令只有 mesh.bridge_edge_loops（照 Blender 的 Bridge Edge Loops，../ops/bridge.ts）。
// created 2026-12-16 by Claude Opus 5.5。右键那一项原来在 ./context-menu.ts，同日搬来，两处用同一份「这一步交什么、马后炮有哪几格」。
// 左栏的工具 = ②c 直接指令式，多步，和刀、面同一类（user 2026-12-16：「不同意拖，需要按两下，因为大部分造桥的时候都需要转视角」「你不应该自己造轮子，看一下一共有哪些工具类型，刀不就可以点好几下吗」）：
//   · 点第一头 = 起手、等着；转视角；停到第二头上 = 预演；点下去 = 落定。点在空处、连不上的地方 = 不算，说为什么、接着等。Esc、小页「取消」= 不要了。
//   · 笔照刀、面：轻按是找，重按才算点；笔留在屏上，两指转视角。抬笔 = 全部落定（全局规则）：还没停到第二头上就抬 = 什么都没做。
//   · 不看选区。一头：点在面上 = 这张面；点在破口的边、没有面的边上 = 顺着它一直走到底的那一整圈 / 一整串。两边都有面的边不认。
//   · 一头有好几张面 = 先选好两头再拿工具，选区旁边的小页上一颗「桥接」（同橡皮的「删除」「溶解」），或者右键。整个选区是连着的一块（桥接刚连出来的那一圈就是）= 不挂。
//   · 走过又退回来的：同日先做成了「第一下 = 选中，选区就是第一头」——点一下有时是选、有时是连，破坏了②b「点一下 = 普通的选区操作」，拿掉了。
import { uiText } from "../../controller/ui-language.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import { TOOL_OPTIONS } from "../../controller/tool-options.ts";
import { GESTURE_CANCEL, type LastStepEdit, type PointerSample, type SelectionWindowItem, type ToolClass, type ToolCtx, type ToolGesture } from "../../user-space/tools/tool.ts";
import type { CommandComment } from "../../document-model/undo/gestures.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { selectedElements } from "../../../lib/editor-scene/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { bridgeSurvey, type LoopSurvey } from "../ops/bridge.ts";
import { type M34, applyM, layerGeom, selectionSphere } from "./layer-points.ts";

type View = NonNullable<ReturnType<typeof meshViewOf>>;
interface Ends { readonly edge: readonly number[]; readonly face: readonly number[] }
type Values = Readonly<Record<string, OptionValue>>;

const liveEnds = (ctx: ToolCtx, g: Guid): Ends => ({ edge: selectedElements(ctx.reader, g, "edge"), face: selectedElements(ctx.reader, g, "face") });
const surveyOf = (ctx: ToolCtx, g: Guid, s: Ends): LoopSurvey | null => { const v = meshViewOf(ctx.reader, g); return v && (s.edge.length || s.face.length) ? bridgeSurvey(v, s.edge, s.face) : null; };
const joins = (n: LoopSurvey | null): n is LoopSurvey => n !== null && n.count > 1 && !n.forked && !n.mixed;

const callOf = (g: Guid, s: Ends, v: Values): ApiCall => {
  const cuts = Math.round(Number(v.cuts)), twist = Math.round(Number(v.twist ?? 0));
  return { name: "mesh.bridge_edge_loops", args: { asset: g, edges: [...s.edge], faces: [...s.face], ...(v.type !== undefined ? { type: String(v.type) } : {}), ...(twist ? { twist } : {}),
    ...(cuts > 0 ? { cuts, interpolation: String(v.interpolation), smoothness: Number(v.smoothness), profile_shape: String(v.profile_shape), profile_factor: Number(v.profile_factor) } : {}) } };
};
/** 桥接这一步的马后炮：能改的几格。start = 这几格从什么值起（左栏的工具 = 仪表盘上的；右键 = 不给，照缺省）。
 *  三圈以上的缺省：旁边没有面 = 一圈接一圈（同 Blender）；旁边有面 = 两两成对（一圈接一圈会在中间的圈上挤三张面），单数 = 命令不做、说一句。 */
function editOf(ctx: ToolCtx, g: Guid, s: Ends, n: LoopSurvey, start: Values): LastStepEdit {
  const S = "session" as const, { pinned: _bar, wheel: _wheel, ...cuts } = TOOL_OPTIONS.bridge.cuts, { cuts: _cuts, ...shape } = TOOL_OPTIONS.bridge;
  const fields: { key: string; def: OptionDef }[] = [
    ...(n.count > 2 ? [{ key: "type", def: { kind: "enum", label: "怎么连", values: [{ id: "single", label: "一圈接一圈" }, { id: "closed", label: "首尾也接上" }, { id: "pairs", label: "两两成对" }], def: n.besideFaces ? "pairs" : "single", scope: S, pinned: "bar" } as OptionDef }] : []),
    { key: "cuts", def: { ...cuts, pinned: "bar" } },
    ...(n.closed ? [{ key: "twist", def: { kind: "number", label: "扭转", def: 0, min: -1000, max: 1000, step: 1, scope: S, pinned: "bar" } as OptionDef }] : []),
    ...Object.entries(shape).map(([key, def]) => ({ key, def: def as OptionDef })),
  ];
  return { title: uiText("桥接", "Bridge"), fields, values: Object.fromEntries(fields.map((f) => [f.key, start[f.key] ?? f.def.def])), changed: (v) => [callOf(g, s, v)],
    repeat: (v, now) => { if (now !== g) return null; const s2 = liveEnds(ctx, g); return joins(surveyOf(ctx, g, s2)) ? [callOf(g, s2, v)] : null; } };
}

/** 一项「桥接」（右键的、小页上的）：对选区做。两圈以上、或者外沿有分叉（点了说为什么做不了）才出。面和边可以混选：选着的面夹着的边不算，
 *  剩下面的外沿和另外选的边一起找圈（user 12-16）。atOpen = 弹出那一刻算数的选区；点的那一刻再现读。 */
export function bridgeItem(ctx: ToolCtx, g: Guid, atOpen: Ends, start: Values = {}): SelectionWindowItem | null {
  const first = surveyOf(ctx, g, atOpen);
  if (!first || (first.count < 2 && !first.forked)) return null;
  let edit: LastStepEdit | null = null;
  return { id: "bridge", label: uiText("桥接", "Bridge"),
    calls: () => {
      const s = liveEnds(ctx, g), n = surveyOf(ctx, g, s);
      edit = joins(n) ? editOf(ctx, g, s, n, start) : null;
      return [edit ? callOf(g, s, edit.values) : { name: "mesh.bridge_edge_loops", args: { asset: g, edges: [...s.edge], faces: [...s.face] } }];   // 连不起来 = 命令不做、说为什么；没有马后炮
    },
    lastStepEdit: () => edit };
}

// ---------------- 左栏的工具 ----------------
/** 点中的这一样说的是哪一头；不认 = null。 */
function endAt(ctx: ToolCtx, V: View, layer: Guid, at: PointerSample): Ends | null {
  const h = ctx.pick(at);
  if (!h || h.locked || h.selectLocked || h.asset !== layer || h.path.length !== ctx.layerPath.length || !h.path.every((x, i) => x === ctx.layerPath[i])) return null;
  if (h.domain === "face") return { edge: [], face: [h.row] };
  if (h.domain !== "edge" || !isRim(V, h.row)) return null;
  return { edge: rimFrom(V, h.row), face: [] };
}
/** 破口的边，或者没有面的边。 */
const isRim = (V: View, e: number): boolean => { const [a, b] = V.edgePoints(e); return V.facesOnPair(a, b).length < 2; };
/** 从一条这样的边往两头走：一个点上正好两条这样的边就接着走，走回来 = 一圈。 */
function rimFrom(V: View, e0: number): number[] {
  const out = new Set([e0]);
  for (const from of V.edgePoints(e0)) {
    let e = e0, p = from;
    for (;;) {
      const next = V.edgesOfPoint(p).filter((x) => V.edgeAlive(x) && isRim(V, x));
      if (next.length !== 2) break;
      const n = next[0] === e ? next[1] : next[0];
      if (out.has(n)) break;
      out.add(n);
      const [a, b] = V.edgePoints(n);
      p = a === p ? b : a; e = n;
    }
  }
  return [...out].sort((a, b) => a - b);
}
const both = (a: Ends, b: Ends): Ends => { const u = (x: readonly number[], y: readonly number[]) => [...new Set([...x, ...y])].sort((p, q) => p - q); return { edge: u(a.edge, b.edge), face: u(a.face, b.face) }; };
const centerOf = (V: View, M: M34, s: Ends): Pt3 => {
  const ps = new Set<number>([...s.face.flatMap((f) => [...V.ringPoints(f)]), ...(s.face.length ? [] : s.edge.flatMap((e) => [...V.edgePoints(e)]))]);
  let x = 0, y = 0, z = 0;
  for (const p of ps) { const q = V.pointAt(p); x += q[0]; y += q[1]; z += q[2]; }
  const n = ps.size || 1;
  return applyM(M, { x: x / n, y: y / n, z: z / n });
};
/** 选区是不是连着的一块（共着点算连着）。 */
function onePiece(V: View, s: Ends): boolean {
  const groups = [...s.face.map((f) => [...V.ringPoints(f)]), ...s.edge.map((e) => [...V.edgePoints(e)])];
  if (!groups.length) return true;
  const at = new Map<number, number[]>(), seen = new Set([0]), todo = [0];
  groups.forEach((ps, i) => { for (const p of ps) (at.get(p) ?? at.set(p, []).get(p)!).push(i); });
  while (todo.length) for (const p of groups[todo.pop()!]) for (const i of at.get(p)!) if (!seen.has(i)) { seen.add(i); todo.push(i); }
  return seen.size === groups.length;
}

/** 一头的轮廓（世界坐标的线段）：等着第二头的时候画出来，看得见从哪一头连起。 */
function outlineOf(V: View, M: M34, s: Ends): { a: Pt3; b: Pt3; axis: null }[] {
  const W = (p: number): Pt3 => { const q = V.pointAt(p); return applyM(M, { x: q[0], y: q[1], z: q[2] }); };
  const pairs = [...s.edge.map((e) => [...V.edgePoints(e)]), ...s.face.flatMap((f) => { const r = V.ringPoints(f); return [...r].map((p, i) => [p, r[(i + 1) % r.length]]); })];
  return pairs.map(([a, b]) => ({ a: W(a), b: W(b), axis: null }));
}

export const BRIDGE_TOOL: ToolClass = {
  id: "bridge",
  pickPriority: "face",
  phonology: { penLight: "hover" },   // 要先找位置再点（同刀、面）
  mode: {
    kind: "no-selection-command",
    movedRows: true,   // 交给命令的只有行号
    keys: { any: [{ keys: "点一头、再点另一头", does: "连上（中间可以转视角）" }] },
    page(ctx) {
      const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
      if (!G || !V) return null;
      const s = liveEnds(ctx, G.layer);
      if (onePiece(V, s)) return null;
      const item = bridgeItem(ctx, G.layer, s, ctx.config.options), pin = item && selectionSphere(ctx);
      return item && pin ? { pin, items: [{ id: item.id, label: item.label, icon: "bridge", calls: () => item.calls!(), lastStepEdit: () => item.lastStepEdit!() }] } : null;
    },
    hover(ctx, at) {
      const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null, end = G && V ? endAt(ctx, V, G.layer, at) : null;
      ctx.preselect(end ? ctx.pick(at) : null);
      ctx.guides(G && V && end?.edge.length ? outlineOf(V, G.M, end) : []);
      ctx.hint(end ? "桥接：点一下 = 从这一头起" : "桥接：点第一头（一张面，或者破口的边），转过去再点另一头");
    },
    begin(ctx, at) { return start(ctx, at); },
  },
};

function start(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !V) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer, M } = G, first = endAt(ctx, V, layer, at);
  if (!first) { ctx.hint("桥接：这一下没点在面上，也没点在破口的边上"); return null; }
  const from = centerOf(V, M, first), outline = outlineOf(V, M, first);
  const inFirst = (e: Ends): boolean => e.face.some((x) => first.face.includes(x)) || e.edge.some((x) => first.edge.includes(x));
  /** 光标这一下指着的第二头（读的是手势开头的样子：底座每一帧、问 lift / more 之前都退回了记号）。why = 指着一头但连不上，为什么。 */
  const secondAt = (c: ToolCtx, s: PointerSample): { readonly end: Ends; readonly all: Ends; readonly seen: LoopSurvey } | { readonly why: string } | null => {
    const end = endAt(c, V, layer, s);
    if (!end || inFirst(end)) return null;
    const all = both(first, end), seen = surveyOf(c, layer, all);
    if (!seen) return null;
    if (joins(seen) && seen.count === 2) return { end, all, seen };
    return { why: seen.forked || seen.count < 2 ? "这两头挨着" : "一头闭合、一头开口" };
  };
  const ready = (c: ToolCtx, s: PointerSample): boolean => { const t = secondAt(c, s); return t !== null && "all" in t; };
  let edit: LastStepEdit | null = null;
  return {
    label: uiText("桥接", "Bridge"),
    keys: (phase) => (phase === "wait" ? [{ keys: "点另一头", does: "连上" }] : []),
    frame(c, s) {
      const t = secondAt(c, s);
      edit = null;
      if (!t || !("all" in t)) {
        c.guides(outline);
        c.hint(t ? `桥接：连不上，${t.why}；点别的一头` : "桥接：转到另一头，点它 = 连上");
        return null;
      }
      edit = editOf(c, layer, t.all, t.seen, c.config.options);
      c.guides([...outline, { a: from, b: centerOf(V, M, t.end), axis: null }]);
      c.hint("桥接：点下去 = 连上");
      return [callOf(layer, t.all, edit.values)];
    },
    more: (c, s) => !ready(c, s),   // 指着连得上的第二头 = 这是最后一步
    lift: (c, s) => !ready(c, s),
    page: () => ({ pin: { center: from, radius: 0 }, side: "right-below", items: [{ id: "cancel", label: uiText("取消", "Cancel"), icon: "x", hint: "Esc", action: GESTURE_CANCEL }] }),
    settled(_c, said: readonly CommandComment[]) { return !edit ? "桥接：没点第二头，没连" : said.some((x) => x.code === "bridgeNoNewFaces") ? "桥接：没有新面，两头之间本来就有面；只挖掉了点中的面" : "桥接：连上了"; },
    lastStepEdit: () => edit,
  };
}
