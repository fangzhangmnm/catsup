// src/user-space/tools/origin.ts —— 原点工具：用把手挪一个物体的原点、转它的轴，东西在世界里不动（part.set_origin）。
// created 2026-12-11 by Claude Opus 5.5。user 12-11：「设置原点是一个和座标架长得一样的合租的工具，我们可以把它做好，然后也有一些set x y z to zero的仪表盘工具」
//   「rotate和scale怎么办，就是轴对齐，xyz all复位，应用缩放大概这么几个选项，xyz单独复位只在工具的小窗里面有」「原点工具里面不能拖缩放」；讨论 = ai-docs/talks/20261211-origin-on-separate-and-origin-tool.md。
// 对着谁（一个物体 = 一份部件 + 它摆的定义）：这一层只选着一个部件 = 它；别的 = 现在这一层自己（不在场景的根：根没有摆放，挪它的原点世界会动）。
// 种类 = ①a 选择和 Gizmos：只认按在把手上的，别的每一下归默认选择行为。把手 = 变换那一家只留挪和转（箭头、平面片、中心、三个环、视线环），摆在那个物体的原点上、朝它自己的轴。
// 拖箭头 / 平面片 / 中心 = 挪原点（吸附开着 = 原点吸到光标下的点、线、面）；拖环 = 绕那根轴转轴。每一帧交一条 part.set_origin（底座照常先退回上一帧）。
// 跟着的小页（工具的小窗）：X、Y、Z 各自归零、全部归零（part.reset_origin）、轴对齐（part.align_axes）、应用缩放（part.apply_scale）。逐轴归零只在这里有（user 12-11）。
// 只是「挪原点」，不是坐标架：坐标架（SketchUp 的 Axes，画图用的那一套轴，视图态）以后再想要不要，左栏那一格两把合租（user 12-11「改成原点工具，然后合租座标架，以后慢慢想要不要」）。
import { uiText } from "../../controller/ui-language.ts";
import type { CommandComment, Json } from "../../document-model/undo/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { partsOf } from "../../document-model/expansion/index.ts";
import { TRANSFORM, parseTransform, placementValue } from "../../document-model/expansion/placement.ts";
import type { AssetDoc } from "../../document-model/asset-workpiece/index.ts";
import { type Pt3, type Xform, add3, applyDir, applyPt, conformalOf, dot3, invertXform, len3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { atan2, cos, hypot, sin } from "../../utilities/exact-math/index.ts";
import { selectionAt } from "../../systems/select/index.ts";
import { dragDelta, dragMaxLen } from "../../controller/lock-drag.ts";
import { moveLock, rotateLock } from "../../controller/axis-apply.ts";
import { parseQuantity } from "../../controller/units.ts";
import { FINE_ANGLE_FACTOR } from "../../controller/fine-cursor.ts";
import type { OptionDef } from "../../controller/tool-options.ts";
import type { AxisName } from "../../view/transform-gizmo.ts";
import type { HandleGizmo, ToolHandles } from "./handles.ts";
import { preselectHit } from "./preselect.ts";
import { axisNameOf, centerLine, type Guide, type LastStepEdit, type PointerSample, type ToolClass, type ToolCtx, type ToolGesture, type ToolKeys, type ToolPage, type ToolPageItem } from "./tool.ts";

/** 原点工具对着的那一个物体。owner = 摆着它的那一层的定义；part = 那一份部件；asset = 它摆的定义；W = 这一份摆在世界里的矩阵（定义自己的坐标 → 世界）。 */
interface Target { readonly owner: Guid; readonly part: string; readonly asset: Guid; readonly W: Xform; readonly Winv: Xform }

/** 这一刻原点工具对着谁；对不着 = null（场景的根）。 */
export function originTarget(ctx: ToolCtx): Target | null {
  const lp = ctx.layerPath, layer = ctx.layer;
  let owner: Guid, part: string, path: readonly string[];
  if (ctx.selection.parts.length === 1 && !ctx.selection.point.length && !ctx.selection.edge.length && !ctx.selection.face.length) { owner = layer; part = ctx.selection.parts[0]; path = [...lp, part]; }
  else if (lp.length > 0) {
    const up = selectionAt(ctx.reader, ctx.sceneGuid, lp.slice(0, -1));
    if (!up) return null;
    owner = up.owner; part = lp[lp.length - 1]; path = lp;
  } else return null;
  const L = partsOf(ctx.reader, owner), it = L === "unreadable" ? undefined : L.find((x) => x.guid === part);
  const m = it ? ctx.matrixAt(path) : null, W = m ? (Array.from(m) as unknown as Xform) : null, Winv = W ? invertXform(W) : null;
  return it && W && Winv ? { owner, part, asset: it.asset.ref, W, Winv } : null;
}
const originOf = (T: Target): Pt3 => ({ x: T.W[3], y: T.W[7], z: T.W[11] });
const axesOf = (T: Target): Readonly<Record<AxisName, Pt3>> => ({ x: normalize3({ x: T.W[0], y: T.W[4], z: T.W[8] }), y: normalize3({ x: T.W[1], y: T.W[5], z: T.W[9] }), z: normalize3({ x: T.W[2], y: T.W[6], z: T.W[10] }) });
const v3 = (p: Pt3): [number, number, number] => [p.x, p.y, p.z];

/** 这一份部件现在的摆放（它自己的覆盖，没有 = 它摆的定义自己的）；读不懂 = null。 */
function placementNow(ctx: ToolCtx, T: Target): { p: readonly number[]; angle: number; s: readonly number[] } | null {
  const L = partsOf(ctx.reader, T.owner), it = L === "unreadable" ? undefined : L.find((x) => x.guid === T.part);
  if (!it) return null;
  const own = (ctx.reader.find(it.asset.ref, []) as AssetDoc | undefined)?.[TRANSFORM], block = placementValue(it.override, own), t = block === undefined ? {} : parseTransform(block);
  return t ? { p: t.position ?? [0, 0, 0], angle: t.rotation?.angle ?? 0, s: t.scale ?? [1, 1, 1] } : null;
}

/** 命令说做不了的那一句 → 提示行。 */
function sayRefused(comments: readonly CommandComment[]): string | undefined {
  const c = comments.find((x) => (x as { outcome?: unknown }).outcome === "canceled") as (CommandComment & { code?: string }) | undefined;
  if (!c) return undefined;
  if (c.code === "wouldShear") return "没做：这一份（或者别处摆着同一个定义的一份）缩放不均匀，转轴会带切变。先应用缩放";
  if (c.code === "notPlaced") return "没做：没有部件摆着它（场景的根），挪原点世界会动";
  if (c.code === "usedOutsideParts") return "没做：有别的地方指着这个定义，挪原点那里看到的会动";
  if (c.code === "noGeometryCommand") return "没做：这种几何还不能整份挪";
  if (c.code === "zeroScale") return "没做：这一份有一根轴缩放是 0";
  return `没做（${c.code ?? "被拒"}）`;
}

const KEYS: ToolKeys = (() => { const h = [{ keys: uiText("拖手柄", "Drag handle"), does: "挪原点 / 转轴（东西在世界里不动）" }]; return { point: h, edge: h, face: h, part: h, none: h }; })();

/** 小页上的钮：做得到才给（位置那一格不是 0、旋转不是 0、缩放不是 1）。 */
function pageItems(ctx: ToolCtx, T: Target): ToolPageItem[] {
  const pl = placementNow(ctx, T);
  if (!pl) return [];
  const out: ToolPageItem[] = [], reset = (axes?: readonly ("x" | "y" | "z")[]): readonly ApiCall[] => [{ name: "part.reset_origin", args: { owner: T.owner, part: T.part, ...(axes ? { axes: [...axes] } : {}) } }];
  (["x", "y", "z"] as const).forEach((k, i) => { if (pl.p[i] !== 0) out.push({ id: `zero_${k}`, label: `${k.toUpperCase()} 归零`, calls: () => reset([k]) }); });
  if (out.length > 1) out.push({ id: "zero_all", label: "位置归零", icon: "origin-reset", calls: () => reset() });
  if (pl.angle !== 0) out.push({ id: "align_axes", label: "轴对齐", icon: "orient-world", calls: () => [{ name: "part.align_axes", args: { owner: T.owner, part: T.part } }] });
  if (pl.s.some((x) => x !== 1)) out.push({ id: "apply_scale", label: "应用缩放", icon: "scale-uniform", calls: () => [{ name: "part.apply_scale", args: { owner: T.owner, part: T.part } }] });
  return out;
}

const handles: ToolHandles = {
  family: "transform",
  gizmo(ctx): HandleGizmo | null {
    const T = originTarget(ctx);
    return T ? { origin: originOf(T), axes: axesOf(T), ops: ["move", "rotate"] } : null;
  },
};

function startOrigin(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const T = originTarget(ctx), op = ctx.grip?.op;
  if (!T || (op !== "move" && op !== "rotate")) return null;
  const O = originOf(T), r0 = at.pf.ray(at.x, at.y, at.vp), conf = conformalOf(T.W);
  let last = at;
  const turn = { prev: null as number | null, acc: 0 };
  type Done = { k: "move"; d: Pt3 } | { k: "rotate"; axis: Pt3; th: number };
  let done: Done | null = null, blocked: string | null = null;
  /** 一下 → 交的调用：挪 = 新原点在定义自己的坐标里；转 = 世界里的轴换算到定义的坐标里（这一份摆得「转 × 等比缩」才换得成）。 */
  const callsOf = (x: Done): readonly ApiCall[] | null => {
    blocked = null;
    if (x.k === "move") return [{ name: "part.set_origin", args: { asset: T.asset, origin: v3(applyPt(T.Winv, add3(O, x.d))) } }];
    if (!conf) { blocked = "没做：这一份（或者它外面的哪一层）缩放不均匀，转轴会带切变。先应用缩放"; return null; }
    if (x.th === 0) return [];
    const axis = normalize3(applyDir(T.Winv, x.axis)), angle = (x.th * 180 / Math.PI) * conf.sign;
    return [{ name: "part.set_origin", args: { asset: T.asset, origin: [0, 0, 0], rotation: { axis: v3(axis), angle } } }];
  };
  const guide = (c: ToolCtx, s: PointerSample, dir: Pt3 | null, toCenter: boolean): void => {
    const out: Guide[] = toCenter ? [centerLine(s, O)] : [];
    if (dir) out.push({ a: add3(O, scale3(dir, -1000)), b: add3(O, scale3(dir, 1000)), axis: axisNameOf(dir, c.world().frame) });
    if (out.length) c.guides(out);
  };
  const solve = (c: ToolCtx, s: PointerSample, typed: number | null): Done | null => {
    const so = c.config.options, geo = c.snaps(s) && so.snapToGeometry !== false;
    if (op === "move") {
      const kk = moveLock(c.lock), k = kk.axis || kk.plane || !c.grip ? kk : { axis: c.grip.axis, plane: c.grip.plane };
      const t = geo && typed === null ? c.snapFreeform(s, { has: () => false }, []) : null;
      let d: Pt3;
      if (t) { d = sub3(t.p, O); if (k.axis) d = scale3(k.axis, dot3(d, k.axis)); else if (k.plane) d = sub3(d, scale3(k.plane, dot3(d, k.plane))); c.mark({ at: t.p, kind: t.kind, on: t.on ?? null }); }
      else { const top = s.pf.ray(s.x, 0, s.vp), bot = s.pf.ray(s.x, s.vp.h, s.vp); d = dragDelta(r0, s.pf.ray(s.x, s.y, s.vp), O, k, dragMaxLen(r0, top, bot, O)).d; }
      if (typed !== null) { const dir = k.axis ?? (len3(d) > 1e-9 ? normalize3(d) : null); d = dir ? scale3(dir, typed) : { x: 0, y: 0, z: 0 }; }
      guide(c, s, kk.axis ?? c.grip?.axis ?? null, false);
      c.hint(`挪原点 ${len3(d).toFixed(4)} m（东西不动）`);
      return { k: "move", d };
    }
    const ps = s.pf.project?.(O, s.vp);
    if (!ps) return null;
    const k = rotateLock(c.lock), toCam = scale3(s.pf.ray(ps.x, ps.y, s.vp).dir, -1), axis = normalize3(k.axis ?? c.grip?.axis ?? toCam);
    if (turn.prev === null) turn.prev = atan2(at.y - ps.y, at.x - ps.x);
    if (hypot(s.x - ps.x, s.y - ps.y) > 0) {
      const a1 = atan2(s.y - ps.y, s.x - ps.x), d = turn.prev - a1;
      turn.acc += atan2(sin(d), cos(d)) * (s.mods.shift ? FINE_ANGLE_FACTOR : 1);
      turn.prev = a1;
    }
    let th = turn.acc; if (dot3(axis, toCam) < 0) th = -th;
    if (c.snaps(s) && so.snapToGrid === true) th = Math.round(th / (Math.PI / 12)) * (Math.PI / 12);
    if (typed !== null) th = typed;
    guide(c, s, k.axis ?? c.grip?.axis ?? null, true);
    c.hint(`转轴 ${(th * 180 / Math.PI).toFixed(1)}°（东西不动）`);
    return { k: "rotate", axis, th };
  };
  const run = (c: ToolCtx, s: PointerSample, typed: number | null): readonly ApiCall[] | null => {
    const x = solve(c, s, typed);
    if (!x) return null;
    done = x;
    const calls = callsOf(x);
    if (blocked) c.hint(blocked);
    return calls;
  };
  const num = (label: string, def: number, q: "length" | "angle"): OptionDef => ({ kind: "number", label, def, min: q === "angle" ? -100 * Math.PI : -10000, max: q === "angle" ? 100 * Math.PI : 10000, step: q === "angle" ? Math.PI / 180 : 0.001, quantity: { q }, scope: "session", pinned: "bar" });
  const lastStepEdit = (): LastStepEdit | null => {
    const d0 = done;
    if (!d0) return null;
    if (d0.k === "move") return { title: "挪原点", fields: [{ key: "x", def: num("X", d0.d.x, "length") }, { key: "y", def: num("Y", d0.d.y, "length") }, { key: "z", def: num("Z", d0.d.z, "length") }],
      values: { x: d0.d.x, y: d0.d.y, z: d0.d.z },
      changed: (v) => { const d = { x: Number(v.x), y: Number(v.y), z: Number(v.z) }; return [d.x, d.y, d.z].every(Number.isFinite) ? callsOf({ k: "move", d }) : null; } };
    return { title: "转轴", fields: [{ key: "angle", def: num(uiText("角度", "Angle"), d0.th, "angle") }], values: { angle: d0.th },
      changed: (v) => { const th = Number(v.angle); return Number.isFinite(th) ? callsOf({ k: "rotate", axis: d0.axis, th }) : null; } };
  };
  return {
    label: op === "move" ? "挪原点" : "转轴",
    shift: uiText("微调", "Fine control"),
    frame(c, s) { last = s; return run(c, s, null); },
    typed(c, text) {
      const v = parseQuantity(text, { q: op === "move" ? "length" : "angle" });
      if (typeof v !== "number") { const r = run(c, last, null); c.hint(`打的数读不懂：${v.error}`); return r; }
      return run(c, last, v);
    },
    said: (_c, cm) => sayRefused(cm),
    lastStepEdit,
  };
}

/** 原点工具（左栏第四组那一格，和坐标架合租）。 */
export const ORIGIN_TOOL: ToolClass = {
  id: "origin",
  mode: {
    kind: "select-and-gizmos",
    keys: KEYS,
    wants: "原点工具：最外面这一层没有原点可挪。选一个部件，或者进到部件里",
    handles,
    hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },
    begin(ctx, at) { return startOrigin(ctx, at); },
    page(ctx): ToolPage | null {
      const T = originTarget(ctx);
      if (!T) return null;
      const items = pageItems(ctx, T);
      return items.length ? { pin: { center: originOf(T), radius: 0 }, items } : null;
    },
  },
};
