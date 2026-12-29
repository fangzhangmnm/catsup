// src/user-space/tools/transform.ts —— 变换这一族工具：变换、移动、旋转、缩放、复制、挪。对 Selection 下指令（selection.transform / selection.duplicate）。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 6 刀；工单 ai-docs/20261204-part-engine-workorder.md 第十一节「第 6 刀」那张表）。
// 从 src/freeform/tools/transform.ts 搬来（2026-11-26 Claude Opus 5.5 写、之后陆续加的），手感的规矩一条不改；变的只有两样：
//   · 动的是这一层的 Selection：选着的点、边、面，和选着的直接部件，一起动。这一层没有网格（新文档的根）也能用。
//   · 交出去的调用是 selection.transform / selection.duplicate（系统层的 selection-broadcasting 分给部件引擎和管这一层几何的引擎）。这里不 import 任何一家引擎；
//     选着的图元那一半里只有那种几何知道的事（带着哪些点动、法向、软选择、沿边滑）由那一家照 transform-elements.ts 的接口交，总接线递进来。
// 手感的规矩（原样）：
//   · 不推断：过变换中心（抓住的点）、垂直于按下那条视线的平面上相对拖（controller/lock-drag.ts dragDelta）；锁 = 底座给的 AxisConstraint（controller/axis-apply.ts）；
//   · 吸附（总开关开着时照配置组 snap 勾着的那几种；拿着部件时别的部件里的几何也吸、拿着的不吸自己，2026-12-06）：移动 = 抓住的点落到光标下的点 > 线 > 面（拿着的点不算）；旋转 = 转到正对着吸到的东西，没吸到 15° 一档；缩放 = 缩到落在吸到的点上，没吸到 0.1 一档；
//   · 打数：移动 = 长度、旋转 = 角度、缩放 = 倍数；「量 *N」「量 /N」= 复制成几份（阵列，照 SketchUp：原来的留在原处，最后一份在选区里）；
//   · 缩放的倍数 = 光标离变换中心（屏幕）多远 ÷ 起点离它多远（照 Blender InputSpring）；旋转的角一帧一帧累加（照 Blender InputAngle）；Shift = 微调；
//   · 按下的三分法：按在选区上或空处 = 动选区；按在选区外的东西上 = 动它，落定的那一步里选区换成它；「挪」按在选区外的东西上 = 只动它、选区不变；
//   · 变换 = ①a 选择和 Gizmos（只认按在把手上的）；移动 / 旋转 / 缩放只有快捷工具的变体（G / R / S）；复制 = 左栏 ②b + Shift+D；挪 = ②b、没有把手；
//   · 马后炮：移动 = X Y Z；旋转 = 角度 + 朝向、变换中心；缩放 = 倍数 + 朝向、变换中心；再做一次上一步（Shift+R）读活的 Selection。
// 这一刀定的（工单第十一节）：
//   · 手柄和变换中心：只选着一个部件 = 朝向「物体」是这个部件自己的轴、变换中心「中间」是它的原点；别的 = 这一层的轴、包围盒的中心（user 10-26）。
//   · 复制 = 同一步里 selection.duplicate 接 selection.transform（抄出来的那一份在 Selection 里，接着被变换）；阵列 = 重复 N 次。新部件的 GUID 这里铸。
//   · 会让部件带切变的变换拦下、说原因，整条不做：部件引擎的 part.transform 拒（wouldShear），这里每一帧把它说的原因放进提示行（ToolGesture.said）；
//     这一层自己被不均匀地缩过、世界里的转和缩到了这一层里说不成挪转缩时：只选着图元 = 照矩阵做（那一家的命令）；选着部件 = 拦下说原因。
//   · 软选择、沿边滑只对图元起作用，交的是那一家自己的命令，和 selection.* 放在同一步；沿边滑在选着部件时不起作用（照常移动）。
//   · 「挪」按在没选着的东西上不过 Selection（它动的不是 Selection）：直接叫那一样东西的那一家的变换命令（图元 = 那一家交的，部件 = part.transform）。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import type { CommandComment, Json } from "../../document-model/undo/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { type Pt3, add3, cross3, dot3, len3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { atan2, cos, hypot, pow, sin } from "../../utilities/exact-math/index.ts";
import { clickCalls, selectionAt } from "../../systems/select/index.ts";
import { snapWins } from "../../systems/snap/increments.ts";
import { dragDelta, dragMaxLen } from "../../controller/lock-drag.ts";
import { moveLock, rotateLock, scaleLock } from "../../controller/axis-apply.ts";
import { parseQuantity } from "../../controller/units.ts";
import { FINE_ANGLE_FACTOR, fineCursor } from "../../controller/fine-cursor.ts";
import { TOOL_OPTIONS, type EnumOption, type OptionDef, type OptionValue } from "../../controller/tool-options.ts";
import type { AxisName } from "../../view/transform-gizmo.ts";
import type { HandleGizmo, Orient, Pivot, ToolHandles } from "./handles.ts";
import { enterPartPage } from "./enter-part-page.ts";
import { preselectHit } from "./preselect.ts";
import { axisNameOf, centerLine, type Guide, type LastStepEdit, type PointerSample, type ToolClass, type ToolCtx, type ToolGesture, type ToolKeys } from "./tool.ts";
import { repeatSay, splitTypedRepeat, type TypedRepeat } from "./typed-repeat.ts";
import type { TransformElements } from "./transform-elements.ts";
import { partsCloud } from "./parts-cloud.ts";

const ROT_STEP = Math.PI / 12, SCALE_STEP = 0.1;
type Kind = "move" | "rotate" | "scale";
type M34 = number[];   // 3 × 4 行优先
type Axes = Readonly<Record<AxisName, Pt3>>;
type Target = ToolCtx["selection"];

// ---- 3 × 4 的算术 ----
const IDENT: M34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const WORLD: Axes = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };
const apply = (m: ArrayLike<number>, p: Pt3): Pt3 => ({ x: m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], y: m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], z: m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11] });
/** 只用线性那一块（方向）。 */
const lin = (m: ArrayLike<number>, p: Pt3): Pt3 => ({ x: m[0] * p.x + m[1] * p.y + m[2] * p.z, y: m[4] * p.x + m[5] * p.y + m[6] * p.z, z: m[8] * p.x + m[9] * p.y + m[10] * p.z });
/** 线性那一块的转置乘一个方向。 */
const linT = (m: ArrayLike<number>, p: Pt3): Pt3 => ({ x: m[0] * p.x + m[4] * p.y + m[8] * p.z, y: m[1] * p.x + m[5] * p.y + m[9] * p.z, z: m[2] * p.x + m[6] * p.y + m[10] * p.z });
function inv(m: ArrayLike<number>): M34 | null {
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10], A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (!(Math.abs(det) > 0)) return null;
  const r = [A / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, B / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, C / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  const t = apply(r, { x: m[3], y: m[7], z: m[11] });
  r[3] = -t.x; r[7] = -t.y; r[11] = -t.z;
  return r;
}
const mul = (a: ArrayLike<number>, b: ArrayLike<number>): M34 => {   // a ∘ b
  const o = new Array<number>(12);
  for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) o[4 * r + c] = a[4 * r] * b[c] + a[4 * r + 1] * b[4 + c] + a[4 * r + 2] * b[8 + c]; o[4 * r + 3] = a[4 * r] * b[3] + a[4 * r + 1] * b[7] + a[4 * r + 2] * b[11] + a[4 * r + 3]; }
  return o;
};
const translate = (d: Pt3): M34 => [1, 0, 0, d.x, 0, 1, 0, d.y, 0, 0, 1, d.z];
const around = (c: Pt3, l: number[]): M34 => {   // p ↦ c + L (p − c)
  const t = apply([l[0], l[1], l[2], 0, l[3], l[4], l[5], 0, l[6], l[7], l[8], 0], c);
  return [l[0], l[1], l[2], c.x - t.x, l[3], l[4], l[5], c.y - t.y, l[6], l[7], l[8], c.z - t.z];
};
const rot = (k: Pt3, th: number): number[] => {   // Rodrigues
  const c = cos(th), s = sin(th), t = 1 - c, { x, y, z } = k;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
};
const scl = (f: number, ax: Pt3 | null, pn: Pt3 | null): number[] => {
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const outer = (u: Pt3, k: number) => { const v = [u.x, u.y, u.z]; return I.map((x, j) => x + k * v[Math.floor(j / 3)] * v[j % 3]); };
  if (ax) return outer(ax, f - 1);                              // 只沿这根轴
  if (pn) return outer(pn, 1 / f - 1).map((x) => x * f);        // 只在面内：f (I − n nᵀ) + n nᵀ
  return I.map((x) => x * f);
};
const unitAxes = (m: ArrayLike<number>): Axes => ({ x: normalize3({ x: m[0], y: m[4], z: m[8] }), y: normalize3({ x: m[1], y: m[5], z: m[9] }), z: normalize3({ x: m[2], y: m[6], z: m[10] }) });
const v3 = (p: Pt3): [number, number, number] => [p.x, p.y, p.z];
const startsWith = (p: readonly string[], head: readonly string[]): boolean => p.length >= head.length && head.every((x, i) => x === p[i]);

// ---- 拿着的东西 ----
/** 这一下动的东西（Selection，或者按下的那一样）在世界里的样子。 */
interface Held {
  readonly layer: Guid;
  /** 这一层摆在世界里的矩阵和它的逆。 */
  readonly M: M34; readonly Minv: M34;
  /** 这一层摆在世界里本来的矩阵（没乘起手那一下点中的那一次出现的换算）和它的逆；和 M 不一样 = 这一下是在算出来的那一半上起手的（2026-12-09）。
   *  部件不归这一层的修改器管，部件那一半照这一个算：跟着光标走。 */
  readonly P: M34; readonly Pinv: M34;
  /** 图元那一半带着动的点（行号、世界里的位置）；没有图元 / 这一层不是那一家的几何 = null。 */
  readonly el: { readonly rows: readonly number[]; readonly world: readonly Pt3[] } | null;
  /** 部件那一半：guid 和它摆在世界里的矩阵。 */
  readonly parts: readonly { readonly guid: string; readonly W: M34 }[];
  /** 量包围盒用的点（世界）：图元的点 + 每个部件里面的几何的点（没有几何的部件 = 它的原点）。 */
  readonly cloud: readonly Pt3[];
  /** 能当「抓住的那一点」的点：图元的点 + 每个部件的原点。 */
  readonly anchors: readonly Pt3[];
}
const targetOf = (t: { readonly point?: readonly number[]; readonly edge?: readonly number[]; readonly face?: readonly number[]; readonly parts?: readonly string[] }): Target => ({ point: t.point ?? [], edge: t.edge ?? [], face: t.face ?? [], parts: t.parts ?? [] });
const anyOf = (t: Target): boolean => t.point.length + t.edge.length + t.face.length + t.parts.length > 0;
/** 「3 张面 + 1 个部件」。 */
const sayOf = (t: Target): string => [t.face.length ? (englishUI ? `${t.face.length} ${t.face.length === 1 ? "face" : "faces"}` : `${t.face.length} 张面`) : t.edge.length ? (englishUI ? `${t.edge.length} ${t.edge.length === 1 ? "edge" : "edges"}` : `${t.edge.length} 条边`) : t.point.length ? (englishUI ? `${t.point.length} ${t.point.length === 1 ? "vertex" : "vertices"}` : `${t.point.length} 个点`) : "", t.parts.length ? (englishUI ? `${t.parts.length} ${t.parts.length === 1 ? "component" : "components"}` : `${t.parts.length} 个部件`) : ""].filter(Boolean).join(" + ");

/** 一条说做不了的话（命令登记给的记号 outcome: "canceled"）。 */
const canceled = (c: CommandComment): boolean => (c as { readonly outcome?: unknown }).outcome === "canceled";
/** 这一帧的命令说了做不了：换成提示行的一句。 */
function sayRefused(comments: readonly CommandComment[]): string | undefined {
  const c = comments.find(canceled) as (CommandComment & { readonly code?: string; readonly why?: string }) | undefined;
  if (!c) return undefined;
  if (c.code === "wouldShear") return "没做：这个缩放会让部件带切变（部件自己的轴和缩放的轴斜着），部件的摆放存不了切变。换成等比缩放，或者沿部件自己的轴缩";
  if (c.code === "transformUnreadable") return "没做：有一个部件的摆放读不懂";
  return `没做（${c.code ?? "被拒"}）`;
}

/** 变换这一族工具。elements = 管这一层的图元的那一家引擎交的那一半（总接线递进来；现在是自由建模的）。 */
export function makeTransformTools(E: TransformElements): readonly ToolClass[] {
  function heldOf(ctx: ToolCtx, tgt: Target): Held | null {
    const layer = ctx.layer, am = ctx.activeMatrix();
    if (!anyOf(tgt)) return null;
    const M: M34 | null = am ? Array.from(am) : ctx.layerPath.length === 0 ? [...IDENT] : null, Minv = M ? inv(M) : null;
    if (!M || !Minv) return null;
    const e = tgt.point.length + tgt.edge.length + tgt.face.length ? E.points(ctx, layer, tgt) : null;
    const el = e && e.rows.length ? { rows: e.rows, world: e.local.map((p) => apply(M, p)) } : null;
    const pc = partsCloud(ctx, tgt.parts), parts = pc.map((p) => ({ guid: p.guid, W: p.W }));
    if (!el && !parts.length) return null;
    const cloud: Pt3[] = el ? [...el.world] : [], anchors: Pt3[] = el ? [...el.world] : [];
    for (const p of pc) { anchors.push({ x: p.W[3], y: p.W[7], z: p.W[11] }); cloud.push(...p.points); }
    const pm = ctx.matrixAt(ctx.layerPath), P: M34 = pm ? Array.from(pm) : ctx.layerPath.length === 0 ? [...IDENT] : M, Pinv = inv(P) ?? Minv;
    return { layer, M, Minv, P, Pinv, el, parts, cloud, anchors };
  }
  /** 只拿着一个部件、没有别的。 */
  const loneOf = (H: Held): { readonly guid: string; readonly W: M34 } | null => (!H.el && H.parts.length === 1 ? H.parts[0] : null);
  /** 朝向那一档的三根轴：世界；法向（图元那一家交，说不出照物体）；物体 = 只拿着一个部件是它自己的轴，别的是这一层的轴。 */
  const axesFor = (ctx: ToolCtx, H: Held, tgt: Target, orient: string): Axes => {
    const lone = loneOf(H), obj = unitAxes(lone ? lone.W : H.M);
    if (orient === "world") return WORLD;
    if (orient === "normal") return (H.el ? E.normalAxes(ctx, H.layer, H.M, tgt) : null) ?? obj;
    return obj;
  };
  /** 变换中心那一档落在哪：物体 = 只拿着一个部件是它的原点，别的是这一层的原点；中间 = 只拿着一个部件是它的原点，别的是包围盒的中心；底面中间 = 包围盒背着 Z 的那一面的中心。
   *  包围盒照朝向的那三根轴量（user 12-03）。 */
  const originFor = (H: Held, A: Axes, pivot: string): Pt3 => {
    const lone = loneOf(H);
    if (pivot === "object") return lone ? { x: lone.W[3], y: lone.W[7], z: lone.W[11] } : apply(H.M, { x: 0, y: 0, z: 0 });
    if (pivot !== "bottom" && lone) return { x: lone.W[3], y: lone.W[7], z: lone.W[11] };
    const ax = [A.x, A.y, A.z], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of H.cloud) for (let k = 0; k < 3; k++) { const t = dot3(p, ax[k]); if (t < lo[k]) lo[k] = t; if (t > hi[k]) hi[k] = t; }
    const t = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, pivot === "bottom" ? lo[2] : (lo[2] + hi[2]) / 2];
    return add3(add3(scale3(ax[0], t[0]), scale3(ax[1], t[1])), scale3(ax[2], t[2]));
  };
  /** 这一刻的手柄 = 「三根轴朝哪、绕哪一点」的唯一来处：有 Selection 才有。把手、X / Y / Z 键、变换绕的那一点都问这里。改过的轴（ctx.customFrame）盖过规则档。
   *  只选着一个点 = 只给「挪」（转和缩绕的就是这个点）。 */
  const gizmoOf = (ctx: ToolCtx, orient: Orient | string, pivot: Pivot | string, tgt: Target = ctx.selection): HandleGizmo | null => {
    const H = heldOf(ctx, tgt);
    if (!H) return null;
    const cf = ctx.customFrame ?? null, axes = cf?.axes ?? axesFor(ctx, H, tgt, orient);
    const one = H.el && H.el.rows.length === 1 && !H.parts.length ? { ops: ["move"] as const } : {};
    return { origin: cf?.origin ?? originFor(H, axes, pivot), axes, ...one };
  };
  const handles = (family: ToolHandles["family"], purpose?: "copy"): ToolHandles => ({ family, gizmo: (ctx, orient, pivot) => gizmoOf(ctx, orient, pivot), alignTo: E.alignTo, ...(purpose ? { purpose } : {}) });

  /** 保持 UV（Correct Face Attributes；绘制工单第 25 刀，2026-12-13）：这把工具的选项 preserveUv 开着 = 这一下交出去的调用都带上 correct_face_attributes。
   *  selection.transform 自己收这个参数；管几何的那一家的调用由它自己加（TransformElements.correctFaceAttributes），这里不认识那几条命令。部件的摆放不受影响。 */
  const preserving = (g: ToolGesture | null, on: boolean): ToolGesture | null => {
    if (!g || !on) return g;
    const mark = (c: ApiCall): ApiCall => (c.name === "selection.transform" ? { name: c.name, args: { ...c.args, correct_face_attributes: true } } : E.correctFaceAttributes(c));
    const marks = (cs: readonly ApiCall[] | null): readonly ApiCall[] | null => (cs ? cs.map(mark) : cs);
    return {
      ...g,
      frame: (c, s) => marks(g.frame(c, s)),
      ...(g.typed ? { typed: (c: ToolCtx, text: string, s: PointerSample) => marks(g.typed!(c, text, s)) } : {}),
      ...(g.secondary ? { secondary: (c: ToolCtx, s: PointerSample) => marks(g.secondary!(c, s)) } : {}),
      ...(g.lastStepEdit ? { lastStepEdit: (c: ToolCtx) => { const e = g.lastStepEdit!(c); return e ? { ...e, changed: (v) => marks(e.changed(v)), ...(e.repeat ? { repeat: (v, l) => marks(e.repeat!(v, l)) } : {}) } : e; } } : {}),
    };
  };
  function startXform(kind: Kind, ctx: ToolCtx, at: PointerSample, keyboard: boolean, duplicate = false, keepSelection = false): ToolGesture | null {
    return preserving(startXformBare(kind, ctx, at, keyboard, duplicate, keepSelection), !duplicate && ctx.config.options.preserveUv === true);
  }
  function startXformBare(kind: Kind, ctx: ToolCtx, at: PointerSample, keyboard: boolean, duplicate = false, /** 按在选区外的东西上只动它、选区不换（挪）。 */ keepSelection = false): ToolGesture | null {
    const layer = ctx.layer, sel = ctx.selection, lp = ctx.layerPath, scene = ctx.sceneGuid;
    const raw = keyboard || ctx.grip ? null : ctx.pick(at), hit = raw && !raw.selectLocked ? raw : null;   // 按在把手上 = 动选区（手柄下面压着别的东西也不换目标）
    const own = hit !== null && hit.asset === layer && hit.path.length === lp.length && startsWith(hit.path, lp);
    const child = hit !== null && !own && hit.path.length > lp.length && startsWith(hit.path, lp) ? hit.path[lp.length] : null;
    const inSel = own ? (hit!.domain === "point" ? sel.point : hit!.domain === "edge" ? sel.edge : sel.face).includes(hit!.row) : child !== null && sel.parts.includes(child);
    const outside = (own || child !== null) && !inSel;   // 按在选区外的东西上 = 动它
    /** 动的是哪些：按在选区外的东西上 = 它，不然 = Selection。 */
    const tgt: Target = !outside ? sel : own ? targetOf({ [hit!.domain]: [hit!.row] }) : targetOf({ parts: [child!] });
    if (!anyOf(tgt)) { ctx.hint(duplicate ? uiText("复制：先选要复制的点、边、面或者部件", "Select geometry or a component to copy") : uiText("先选要动的点、边、面或者部件", "Select geometry or a component first")); return null; }   // 不认：指针起手的底座接着交给默认选择行为
    const H = heldOf(ctx, tgt);
    if (!H) return null;
    const { M, Minv } = H, what = sayOf(tgt);
    /** 落定的那一步里选区换成按下的那一样（挪 = 不换）。 */
    const adopt: readonly ApiCall[] = outside && !keepSelection ? clickCalls(ctx.reader, scene, lp, hit, "replace") : [];
    /** 这一下不过 Selection（挪按在没选着的东西上）：直接对那一样东西下指令。 */
    const direct = outside && keepSelection;
    // 新部件的 GUID（复制、阵列）：第 i 次复制用第 i 组，同一下手势里每一帧用同一组
    const minted: string[][] = [];
    const dupCall = (i: number): ApiCall => {
      while (minted.length <= i) minted.push(tgt.parts.map(() => crypto.randomUUID()));
      return { name: "selection.duplicate", args: { scene, active_path: [...lp], ...(tgt.parts.length ? { new_parts: minted[i] } : {}) } };
    };
    if (duplicate && !keyboard && ctx.grip?.id === "mc" && at.motion === "tap") {   // 点一下复制把手中心的圆圈加号 = 原地复制一份（user 2026-12-03：圆圈加号点一下 = 照默认的量做一次）
      return { label: uiText("复制", "Copy"), frame(c) { c.hint(`原地复制 ${what}`); return [dupCall(0)]; }, said: (_c, cm) => sayRefused(cm), settled: () => `原地复制了 ${what}（叠在原来的位置上，新的一份在选区里）：拖把手挪开` };
    }
    // 绕哪一点转、缩 = 变换中心，和把手摆的是同一点（gizmoOf 一个口；朝向、变换中心读这把工具自己那一行）。动的不是选区 = 照动的那一个算。
    const o = ctx.config.options, frame = gizmoOf(ctx, String(o.orient ?? "object"), String(o.pivot ?? "center"), tgt);
    let c0 = { x: 0, y: 0, z: 0 }; for (const p of H.anchors) c0 = add3(c0, p);
    const pivot = frame?.origin ?? scale3(c0, 1 / H.anchors.length), r0 = at.pf.ray(at.x, at.y, at.vp);
    // 马后炮里的朝向、变换中心：旋转、缩放落定后还能换。起手时把每一档朝向的轴记下（读的是起手时的样子）；变换中心照记下的点和换了的轴重算，不再读文档。
    const cf0 = ctx.customFrame ?? null, orient0 = cf0?.axes ? "custom" : String(o.orient ?? "object"), pivot0 = cf0?.origin ? "custom" : String(o.pivot ?? "center");
    const axesBy: Partial<Record<string, Axes>> = {};
    if (kind !== "move" && frame) {
      for (const id of ["object", "world", "normal"]) axesBy[id] = axesFor(ctx, H, tgt, id);
      if (cf0?.axes) axesBy.custom = cf0.axes;
    }
    const frameFor = (or: string, pv: string): { axes: Axes; origin: Pt3 } | null => {
      const A = axesBy[or] ?? frame?.axes;
      if (!A) return null;
      if (pv === "custom") return cf0?.origin ? { axes: A, origin: cf0.origin } : null;
      return { axes: A, origin: originFor(H, A, pv) };
    };
    /** 这一下用的轴是起手时三根轴里的哪一根（带正负）；不是其中任何一根 = null：换朝向不动它。 */
    const axisNameOfDir = (v: Pt3 | null): { k: AxisName; s: number } | null => {
      const A = frame?.axes;
      if (!v || !A) return null;
      for (const k of ["x", "y", "z"] as const) { const d = dot3(v, A[k]); if (Math.abs(d) > 1 - 1e-9) return { k, s: Math.sign(d) }; }
      return null;
    };
    const frameField = (key: "orient" | "pivot"): OptionDef => {
      const d = TOOL_OPTIONS.transform[key] as EnumOption;
      const used = key === "orient" ? !!cf0?.axes : !!cf0?.origin;
      const values = d.values.filter((x) => x.id !== "axes").map((x) => (x.id === "custom" && used ? { id: x.id, label: x.label, ...(x.hint ? { hint: x.hint } : {}), ...(x.icon ? { icon: x.icon } : {}) } : x));
      return { ...d, values, def: key === "orient" ? orient0 : pivot0, pinned: "bar" };
    };
    const grab = (own || child !== null) && hit ? hit.at : pivot;
    let handle = H.anchors[0], bd = Infinity;   // 吸附时落到目标上的那一点 = 离按下处最近的被挪的点 / 部件的原点
    H.anchors.forEach((p) => { const q = at.pf.project?.(p, at.vp); const d = q ? hypot(q.x - at.x, q.y - at.y) : Infinity; if (d < bd) { bd = d; handle = p; } });
    let prim = 0, pd = Infinity;   // 离按下处最近的被挪的点（图元那一半里的下标）：沿边滑的主点
    H.el?.world.forEach((p, i) => { const q = at.pf.project?.(p, at.vp); const d = q ? hypot(q.x - at.x, q.y - at.y) : Infinity; if (d < pd) { pd = d; prim = i; } });
    /** 挪的时候落到吸附目标上的那一点（user 2026-12-04）：按在把手上、键盘起手 = 变换中心；直接按在东西上拖 = 离按下处最近的那一点。 */
    const moveBase = keyboard || ctx.grip ? pivot : handle;
    const moving = new Set(H.el?.rows ?? []);
    let last = at;
    const fine = fineCursor(at);
    const turn = { prev: null as number | null, acc: 0 };
    const verb = duplicate ? uiText("复制", "Copy") : kind === "move" ? uiText("移动", "Move") : kind === "rotate" ? uiText("旋转", "Rotate") : uiText("缩放", "Scale");
    /** 最后一帧量出来的那一下。 */
    type Xf = { k: "move"; d: Pt3 } | { k: "rotate"; axis: Pt3; th: number; c: Pt3 } | { k: "scale"; ax: Pt3 | null; pn: Pt3 | null; f: number; c: Pt3 };
    type Done = Xf | { k: "slide"; t: number };
    let done = null as Done | null;
    /** 一下变换在世界里的矩阵；w = 软选择的系数（移动乘位移、旋转乘角度、缩放乘位移：Blender transform_mode_*.cc）。 */
    const matrixOf = (x: Xf, w = 1): M34 => {
      if (x.k === "move") return translate(scale3(x.d, w));
      if (x.k === "rotate") return around(x.c, rot(x.axis, x.th * w));
      const A = around(x.c, scl(x.f, x.ax, x.pn));
      return A.map((v, i) => (1 - w) * IDENT[i] + w * v);
    };
    // ---- 世界里的一下变换 → 这一层的坐标里的挪、转、缩（selection.transform 的参数）----
    /** 说得成 = { transform, pivot }；说不成（这一层自己被不均匀地缩过，到了这一层里带切变）= { why }。 */
    /** 图元和部件同时拿着、又是在算出来的那一半上起手的（M 和 P 不一样）：图元照 M（镜过的那一个）、部件照 P 分两条交（2026-12-09）。 */
    const split = !duplicate && !!H.el && H.parts.length > 0 && H.M.some((v, i) => v !== H.P[i]);   // 复制（先复制再变换选区里抄出来的那几样）没分：照旧一条 selection.transform
    const argOf = (x: Xf, Minv: M34 = H.Minv, M: M34 = H.M): { readonly transform: { [k: string]: Json }; readonly pivot?: [number, number, number] } | { readonly why: string } => {
      if (x.k === "move") return { transform: { translation: v3(lin(Minv, x.d)) } };
      const pv = v3(apply(Minv, x.c));
      if (x.k === "rotate") {
        // 这一层的线性那一块 L 是「旋转 × 等比缩放」时，世界里的旋转到了这一层里还是旋转：LᵀL = s²·I
        const cx = { x: M[0], y: M[4], z: M[8] }, cy = { x: M[1], y: M[5], z: M[9] }, cz = { x: M[2], y: M[6], z: M[10] };
        const sx = dot3(cx, cx), sy = dot3(cy, cy), sz = dot3(cz, cz), tol = 1e-9 * Math.max(sx, sy, sz);
        if (Math.abs(sx - sy) > tol || Math.abs(sx - sz) > tol || Math.abs(dot3(cx, cy)) > tol || Math.abs(dot3(cx, cz)) > tol || Math.abs(dot3(cy, cz)) > tol) return { why: "这一层自己被不均匀地缩放过，在世界里转一下到了这一层里带切变" };
        const det = dot3(cx, cross3(cy, cz));
        return { transform: { rotation: { axis: v3(normalize3(lin(Minv, x.axis))), angle: (x.th * 180 / Math.PI) * (det < 0 ? -1 : 1) } }, pivot: pv };
      }
      if (!x.ax && !x.pn) return { transform: { scale: [x.f, x.f, x.f] }, pivot: pv };
      // 沿一根轴 u（或者只在垂直于 u 的面里）缩：到了这一层里是 I + (f − 1)·(L⁻¹u)(Lᵀu)ᵀ，这两个方向平行才是「沿一根轴缩」
      const u = (x.ax ?? x.pn)!, a = lin(Minv, u), b = linT(M, u), la = len3(a), lb = len3(b);
      if (len3(cross3(a, b)) > 1e-9 * la * lb) return { why: "这一层自己被不均匀地缩放过，沿这根轴缩到了这一层里带切变" };
      const e = scale3(a, 1 / la), along = x.ax ? x.f : 1, across = x.ax ? 1 : x.f;
      for (const [i, k] of [[0, "x"], [1, "y"], [2, "z"]] as const) if (Math.abs(e[k]) > 1 - 1e-12) { const s: [number, number, number] = [across, across, across]; s[i] = along; return { transform: { scale: s }, pivot: pv }; }
      // 不是这一层的轴：缩放的朝向 = 把这一层的 Z 转到 e 上的那个旋转
      return { transform: { scale: [across, across, along], scale_axes_rotation: { axis: [-e.y, e.x, 0], angle: atan2(hypot(e.x, e.y), e.z) * 180 / Math.PI } }, pivot: pv };
    };
    /** 这一下变换要交的调用；说不成又选着部件 = { blocked }。 */
    const emit = (x: Xf): readonly ApiCall[] | { readonly blocked: string } => {
      const a = argOf(x);
      if ("why" in a) {
        if (H.parts.length || !H.el) return { blocked: `没做：${a.why}，部件的摆放存不了切变` };
        return [E.matrixCall(layer, H.el.rows, mul(Minv, mul(matrixOf(x), M)))];   // 只有图元：照矩阵做
      }
      const more = { transform: a.transform, ...(a.pivot ? { pivot: a.pivot } : {}) };
      if (!direct && split) {
        const b = argOf(x, H.Pinv, H.P);
        if ("why" in b) return { blocked: `没做：${b.why}，部件的摆放存不了切变` };
        return [E.matrixCall(layer, H.el!.rows, mul(Minv, mul(matrixOf(x), M))), { name: "part.transform", args: { owner: layer, parts: H.parts.map((q) => q.guid), transform: b.transform, ...(b.pivot ? { pivot: b.pivot } : {}) } }];
      }
      if (!direct) return [{ name: "selection.transform", args: { scene, active_path: [...lp], ...more } }];
      return own ? [E.matrixCall(layer, H.el!.rows, mul(Minv, mul(matrixOf(x), M)))] : [{ name: "part.transform", args: { owner: layer, parts: [child!], ...more } }];
    };
    // ---- 软选择（只对图元；那一家备好，交的是那一家自己的命令）----
    const soft = !duplicate && o.proportional === true && H.el ? E.soft(ctx, layer, M, H.el.rows, r0.dir) : null;
    let softNote = "", softCall: ApiCall | null = null;
    const softFrame = (c: ToolCtx, x: Xf | null) => {
      softNote = ""; softCall = null;
      if (!soft) return;
      const R = Number(c.config.options.proportionalSize), fl = String(c.config.options.proportionalFalloff);
      const A = Number(c.config.options.proportionalOpacity ?? 1);   // 不透明度：衰减的系数再乘它（2026-12-12）
      const r = soft.frame(R, fl, x ? (w) => matrixOf(x, w * A) : () => IDENT); softCall = r.call;
      const lab = ({ smooth: uiText("平滑", "Smooth"), sphere: uiText("球", "Sphere"), root: uiText("根", "Root"), inverse_square: uiText("反平方", "Inverse square"), sharp: uiText("尖", "Sharp"), linear: uiText("线性", "Linear"), constant: uiText("常数", "Constant"), random: uiText("随机", "Random") } as Record<string, string>)[fl] ?? fl;
      softNote = ` · 软选择 ${R} m（${lab}${A < 1 ? `，不透明度 ${A}` : ""}，带动 ${r.count} 个点）`;
    };
    let blockedSay: string | null = null;
    /** 一下变换 → 这一帧交的全部调用（换选区、复制、变换、软选择带动的点）。 */
    const callsFor = (x: Xf, c: ToolCtx): readonly ApiCall[] | null => {
      blockedSay = null;
      const e = emit(x);
      if ("blocked" in e) { blockedSay = e.blocked; return null; }
      if (duplicate) return [...adopt, dupCall(0), ...e];   // 复制出一份、接着变换抄出来的那一份（它在 Selection 里）
      if (!soft) return [...adopt, ...e];
      softFrame(c, x);
      return [...adopt, ...e, ...(softCall ? [softCall] : [])];
    };
    /** 这一帧的辅助线：锁着的轴（有的话）+ 软选择的半径圈（垂直于视线，过变换中心）。 */
    const guideFor = (c: ToolCtx, s: PointerSample, dir: Pt3 | null, through: Pt3, toCenter = false) => {
      const out: Guide[] = toCenter ? [centerLine(s, pivot)] : [];
      if (dir) out.push({ a: add3(through, scale3(dir, -1000)), b: add3(through, scale3(dir, 1000)), axis: axisNameOf(dir, c.world().frame) });
      if (soft) {
        const R = Number(c.config.options.proportionalSize), n = normalize3(s.pf.ray(s.x, s.y, s.vp).dir);
        const t = Math.abs(n.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }, u = normalize3(cross3(n, t)), v = cross3(n, u), K = 48;
        const pt = (k: number) => add3(pivot, add3(scale3(u, R * cos(2 * Math.PI * k / K)), scale3(v, R * sin(2 * Math.PI * k / K))));
        for (let k = 0; k < K; k++) out.push({ a: pt(k), b: pt(k + 1), axis: null });
      }
      if (out.length) c.guides(out);
    };
    /** 移动的取整（没吸到具体的点、边时）。箭头、平面片（锁了轴 / 面）= 相对：位移在这把工具的三根轴上的分量各取吸附长度的整数倍。
     *  中间的黑点、G 不锁轴 = 绝对：变换中心落到坐标架的格点上（user 2026-12-03）；视线几乎贴着那张面 = 退回相对。坐标架 = 这一层的摆放。 */
    const roundMove = (c: ToolCtx, s: PointerSample, d: Pt3, k: { readonly axis: Pt3 | null; readonly plane: Pt3 | null }): Pt3 => {
      const L = Number(c.config.options.snapLength) > 0 ? Number(c.config.options.snapLength) : 0.2, q = (v: number) => Math.round(v / L) * L || 0;
      const F = c.world().frame, lay = [normalize3(F.x), normalize3(F.y), normalize3(F.z)], A = frame ? [frame.axes.x, frame.axes.y, frame.axes.z] : lay;
      const relative = (): Pt3 => A.reduce((acc, a) => add3(acc, scale3(a, q(dot3(d, a)))), { x: 0, y: 0, z: 0 });
      if (k.axis) return scale3(k.axis, q(dot3(d, k.axis)));
      if (k.plane) return relative();
      const z = lay[2], O = apply(M, { x: 0, y: 0, z: 0 }), r1 = s.pf.ray(s.x, s.y, s.vp), hitZ = (r: { origin: Pt3; dir: Pt3 }): Pt3 | null => { const den = dot3(r.dir, z); return Math.abs(den) < 0.1 ? null : add3(r.origin, scale3(r.dir, dot3(sub3(pivot, r.origin), z) / den)); };
      const h0 = hitZ(r0), h1 = hitZ(r1);
      if (!h0 || !h1) return relative();
      const to = add3(pivot, sub3(h1, h0)), rel = sub3(to, O), snapped = add3(add3(O, scale3(lay[0], q(dot3(rel, lay[0])))), add3(scale3(lay[1], q(dot3(rel, lay[1]))), scale3(z, dot3(sub3(pivot, O), z))));
      return sub3(snapped, pivot);
    };
    /** 吸附时不吸自己：被挪的点和软选择跟着动的点（复制的不算，原来那一份留在原地）。拿着的部件：现在的吸附只看这一层自己的几何，部件里的东西不在目标里。 */
    const notSelf = (e: { readonly asset: string; readonly domain: string; readonly row: number }): boolean => !duplicate && e.asset === layer && e.domain === "point" && (moving.has(e.row) || !!soft?.has(e.row));
    // 拿着部件时别的部件里的几何也吸，拿着的那几份不吸自己（UX 表第 70 件、上岸表第 153 件）；复制 = 原来那几份留在原地、照样吸得到（同图元的复制），新的那几份不吸
    const heldParts = (): readonly (readonly string[])[] | undefined => tgt.parts.length ? (duplicate ? minted.flat() : tgt.parts).map((g) => [...lp, g]) : undefined;
    const snapAt = (c: ToolCtx, s: PointerSample, inc: boolean, locked = false) => { const t = c.snapFreeform(s, { has: notSelf }, heldParts()); return t && snapWins(t.kind, inc, locked) ? t : null; };
    const flat = (v: Pt3, axis: Pt3): Pt3 | null => { const w = sub3(v, scale3(axis, dot3(v, axis))); return len3(w) > 1e-9 ? w : null; };
    /** 照这一下的光标（或者打的数）量出这一下变换。 */
    const solve = (c: ToolCtx, rawS: PointerSample, typed: number | null): Xf | null => {
      const snapOn = c.snaps(rawS), so = c.config.options, geo = snapOn && so.snapToGeometry !== false, inc = snapOn && so.snapToGrid === true;
      const s = kind === "rotate" ? rawS : { ...rawS, ...fine.at(rawS) };   // 移动 / 缩放量的是虚光标（Shift 微调）；旋转的角自己乘 1/30
      const gripSay = c.grip ? `（手柄：${c.grip.say}）` : "";
      if (kind === "move") {
        const kk = moveLock(c.lock), k = kk.axis || kk.plane || !c.grip ? kk : { axis: c.grip.axis, plane: c.grip.plane }; let d: Pt3;
        const t = geo && typed === null ? snapAt(c, rawS, inc, !!(k.axis || k.plane)) : null;
        if (t) { d = sub3(t.p, moveBase); if (k.axis) d = scale3(k.axis, dot3(d, k.axis)); else if (k.plane) d = sub3(d, scale3(k.plane, dot3(d, k.plane))); c.mark({ at: t.p, kind: t.kind, on: t.on ?? null }); }
        else { const top = s.pf.ray(s.x, 0, s.vp), bot = s.pf.ray(s.x, s.vp.h, s.vp); d = dragDelta(r0, s.pf.ray(s.x, s.y, s.vp), grab, k, dragMaxLen(r0, top, bot, grab)).d; if (inc && typed === null) d = roundMove(c, s, d, k); }
        if (typed !== null) { const dir = k.axis ?? (len3(d) > 1e-9 ? normalize3(d) : null); d = dir ? scale3(dir, typed) : { x: 0, y: 0, z: 0 }; }
        guideFor(c, rawS, kk.axis, grab);
        c.hint(`${verb} ${len3(d).toFixed(4)} m${gripSay}${softNote}`);
        return { k: "move", d };
      }
      const ps = s.pf.project?.(pivot, s.vp);
      if (!ps) return null;
      if (kind === "rotate") {
        const k = rotateLock(c.lock), ax = k.axis ?? c.grip?.axis ?? null, toCam = scale3(s.pf.ray(ps.x, ps.y, s.vp).dir, -1), axis = normalize3(ax ?? toCam);
        if (turn.prev === null) turn.prev = atan2(at.y - ps.y, at.x - ps.x);
        if (hypot(s.x - ps.x, s.y - ps.y) > 0) {
          const a1 = atan2(s.y - ps.y, s.x - ps.x);
          if (turn.prev !== null) { const d = turn.prev - a1; turn.acc += atan2(sin(d), cos(d)) * (s.mods.shift ? FINE_ANGLE_FACTOR : 1); }
          turn.prev = a1;
        }
        let th = turn.acc; if (dot3(axis, toCam) < 0) th = -th;
        // 吸到几何（user 2026-12-03）：转到抓住的那一点正对着吸到的点、边、面为止
        const t = geo && typed === null ? snapAt(c, rawS, inc) : null;
        const u0 = t ? flat(sub3(handle, pivot), axis) : null, u1 = t ? flat(sub3(t.p, pivot), axis) : null;
        if (t && u0 && u1) { th = atan2(dot3(axis, cross3(u0, u1)), dot3(u0, u1)); c.mark({ at: t.p, kind: t.kind, on: t.on ?? null }); }
        else if (inc) th = Math.round(th / ROT_STEP) * ROT_STEP;
        if (typed !== null) th = typed;
        guideFor(c, rawS, k.axis, pivot, true);
        c.hint(`${verb} ${(th * 180 / Math.PI).toFixed(1)}°${gripSay}${softNote}`);
        return { k: "rotate", axis, th, c: pivot };
      }
      const k = scaleLock(c.lock), keyed = !!(k.axis || k.plane), ax = keyed ? k.axis : c.grip?.axis ?? null, pn = keyed ? k.plane : c.grip?.plane ?? null;
      const L0 = hypot(at.x - ps.x, at.y - ps.y), dist = hypot(s.x - ps.x, s.y - ps.y);
      let f = s.x === at.x && s.y === at.y ? 1 : dist / (L0 > 0 ? L0 : 1);
      // 吸到几何：缩到抓住的那一点落在吸到的那一点上
      const t = geo && typed === null ? snapAt(c, rawS, inc) : null;
      const along = (v: Pt3): number => (ax ? dot3(v, ax) : len3(pn ? sub3(v, scale3(pn, dot3(v, pn))) : v));
      const g0 = along(sub3(handle, pivot));
      if (t && Math.abs(g0) > 1e-9) { f = along(sub3(t.p, pivot)) / g0; c.mark({ at: t.p, kind: t.kind, on: t.on ?? null }); }
      else if (inc) f = Math.round(f / SCALE_STEP) * SCALE_STEP;
      if (typed !== null) f = typed;
      guideFor(c, rawS, k.axis, pivot, true);
      c.hint(`${verb} ×${f.toFixed(3)}${gripSay}${softNote}`);
      return { k: "scale", ax, pn, f, c: pivot };
    };
    /** 量一下、交这一帧的调用。 */
    const run = (c: ToolCtx, s: PointerSample, typed: number | null): readonly ApiCall[] | null => {
      if (soft) softFrame(c, null);   // 先数这一帧带动几个点（提示行里那一句），量完再照这一下变换算它们摆到哪
      const x = solve(c, s, typed);
      if (!x) return null;
      done = x;
      const calls = callsFor(x, c);
      if (blockedSay) c.hint(blockedSay);
      return calls;
    };
    // ---- 沿边滑（只对图元、选着部件时不起作用；那一家备好轨道）----
    const rails = kind === "move" && !ctx.grip && !duplicate && H.el && !H.parts.length ? E.slide(ctx, layer, M, H.el.rows, H.el.world, prim) : null;
    const slideOn = (c: ToolCtx): boolean => rails !== null && c.config.options.slide === true;
    const slideRun = (c: ToolCtx, s: PointerSample, typed: number | null): readonly ApiCall[] | null => {
      const r = rails!.frame(s, at, typed);
      if ("say" in r) { c.hint(r.say); return null; }
      c.hint(`沿边滑 ${(r.t * 100).toFixed(0)}%`);
      done = { k: "slide", t: r.t };
      return [...adopt, ...r.calls];
    };
    // ---- 再做一次上一步：对现在的 Selection（读活的）再做一次；xfAt = 照现在 Selection 的中心给这一下变换 ----
    const repeatWith = (c: ToolCtx, now: Guid, xfAt: (center: Pt3) => Xf | null): readonly ApiCall[] | null => {
      if (soft || now !== layer) return null;
      const live = selectionAt(c.reader, scene, lp);
      if (!live) return null;
      const LH = heldOf(c, targetOf(live));
      if (!LH) return null;
      let sum: Pt3 = { x: 0, y: 0, z: 0 }; for (const p of LH.anchors) sum = add3(sum, p);
      const x = xfAt(scale3(sum, 1 / LH.anchors.length));
      if (!x) return null;
      const a = argOf(x);
      if ("why" in a) return live.parts.length || !LH.el ? null : [E.matrixCall(layer, LH.el.rows, mul(Minv, mul(matrixOf(x), M)))];
      const xform: ApiCall = { name: "selection.transform", args: { scene, active_path: [...lp], transform: a.transform, ...(a.pivot ? { pivot: a.pivot } : {}) } };
      return duplicate ? [{ name: "selection.duplicate", args: { scene, active_path: [...lp], ...(live.parts.length ? { new_parts: live.parts.map(() => crypto.randomUUID()) } : {}) } }, xform] : [xform];
    };
    const lastStepEdit = (c: ToolCtx): LastStepEdit | null => {
      if (!done) return null;
      const S = "session" as const, d0 = done;
      const num = (label: string, def: number, min: number, max: number, step: number, q?: "length" | "angle" | "factor"): OptionDef => ({ kind: "number", label, def, min, max, step, ...(q ? { quantity: { q } } : {}), scope: S, pinned: "bar" });
      const fin = (...xs: number[]): boolean => xs.every(Number.isFinite);
      if (d0.k === "move") return { title: verb, fields: [{ key: "x", def: num("X", d0.d.x, -10000, 10000, 0.001, "length") }, { key: "y", def: num("Y", d0.d.y, -10000, 10000, 0.001, "length") }, { key: "z", def: num("Z", d0.d.z, -10000, 10000, 0.001, "length") }],
        values: { x: d0.d.x, y: d0.d.y, z: d0.d.z },
        changed: (v) => { const d = { x: Number(v.x), y: Number(v.y), z: Number(v.z) }; return fin(d.x, d.y, d.z) ? callsFor({ k: "move", d }, c) : null; },
        repeat: (v, now) => { const d = { x: Number(v.x), y: Number(v.y), z: Number(v.z) }; return fin(d.x, d.y, d.z) ? repeatWith(c, now, () => ({ k: "move", d })) : null; } };
      const frameFields = frame ? [{ key: "orient", def: frameField("orient") }, { key: "pivot", def: frameField("pivot") }] : [];
      const frameValues: Record<string, OptionValue> = frame ? { orient: orient0, pivot: pivot0 } : {};
      /** 马后炮里换了朝向、变换中心之后：绕哪一点、哪根轴（换朝向 = 起手时用的那根轴换成新那一套里同名的那一根）。读不出 = null。 */
      const reframe = (v: Readonly<Record<string, OptionValue>>, dir: Pt3 | null): { origin: Pt3; dir: Pt3 | null } | null => {
        if (!frame) return { origin: pivot, dir };
        const F = frameFor(String(v.orient ?? orient0), String(v.pivot ?? pivot0));
        if (!F) return null;
        const n = axisNameOfDir(dir);
        return { origin: F.origin, dir: n ? scale3(F.axes[n.k], n.s) : dir };
      };
      if (d0.k === "rotate") return { title: verb, fields: [{ key: "angle", def: num(uiText("角度", "Angle"), d0.th, -100 * Math.PI, 100 * Math.PI, Math.PI / 180, "angle") }, ...frameFields], values: { angle: d0.th, ...frameValues },
        changed: (v) => { const th = Number(v.angle), F = reframe(v, d0.axis); return fin(th) && F ? callsFor({ k: "rotate", axis: F.dir!, th, c: F.origin }, c) : null; },
        repeat: (v, now) => { const th = Number(v.angle), F = reframe(v, d0.axis), keep = String(v.pivot ?? pivot0) === "custom"; return fin(th) && F ? repeatWith(c, now, (ctr) => ({ k: "rotate", axis: F.dir!, th, c: keep ? F.origin : ctr })) : null; } };
      if (d0.k === "scale") return { title: verb, fields: [{ key: "factor", def: num(uiText("倍数", "Factor"), d0.f, 0.0001, 10000, 0.01, "factor") }, ...frameFields], values: { factor: d0.f, ...frameValues },
        changed: (v) => { const f = Number(v.factor), F = reframe(v, d0.ax), Fp = reframe(v, d0.pn); return f > 0 && F && Fp ? callsFor({ k: "scale", ax: F.dir, pn: Fp.dir, f, c: F.origin }, c) : null; },
        repeat: (v, now) => { const f = Number(v.factor), F = reframe(v, d0.ax), Fp = reframe(v, d0.pn), keep = String(v.pivot ?? pivot0) === "custom"; return f > 0 && F && Fp ? repeatWith(c, now, (ctr) => ({ k: "scale", ax: F.dir, pn: Fp.dir, f, c: keep ? F.origin : ctr })) : null; } };
      return { title: uiText("沿边滑", "Edge slide"), fields: [{ key: "t", def: num(uiText("比例", "Ratio"), d0.t, 0, 1, 0.01) }], values: { t: d0.t },
        changed: (v) => { const t = Number(v.t), calls = fin(t) ? rails?.at(Math.max(0, Math.min(1, t))) : null; return calls ? [...adopt, ...calls] : null; } };
    };
    const g: ToolGesture = {
      label: rails && ctx.config.options.slide === true ? uiText("沿边滑", "Edge slide") : verb,
      shift: uiText("微调", "Fine control"),   // 移动、缩放量的是虚光标（fine-cursor.ts），旋转的角乘 1/30：屏幕上的 Shift 钮写这一句
      ...(duplicate ? { keys: [{ keys: uiText("右键", "Right click"), does: uiText("叠在原处留下（接着按 G 挪开）", "Keep copy in place (G to move)") }] } : kind === "rotate" ? { keys: [{ keys: uiText("按住 Shift", "Hold Shift"), does: uiText("微调", "Fine control") }] } : kind === "move" && rails ? { keys: [{ keys: "G", does: uiText("这一下沿边滑", "Slide along edge") }] } : {}),
      ...(duplicate ? {
        secondary() { done = { k: "move" as const, d: { x: 0, y: 0, z: 0 } }; return [...adopt, dupCall(0)]; },   // 右键 = 叠在原处留下（Blender Shift+D 然后右键）
        settled() { return done && done.k === "move" && len3(done.d) <= 1e-9 ? `原地复制了 ${what}（叠在原来的位置上，抄出来的在选区里）：按 G 挪开` : (englishUI ? `Copied ${what}` : `复制了 ${what}`); },
      } : {}),
      frame(c, s) {
        last = s; if (slideOn(c)) return slideRun(c, { ...s, ...fine.at(s) }, null);
        const calls = run(c, s, null);
        return duplicate && !keyboard && done?.k === "move" && len3(done.d) <= 1e-9 ? null : calls;   // 左栏的复制没拖出去 = 不复制（Shift+D 进来的照 Blender 留着）
      },
      said: (_c, cm) => sayRefused(cm),
      lastStepEdit,
      typed(c, text) {
        const slide = slideOn(c), v = parseQuantity(text, { q: slide ? "factor" : kind === "move" ? "length" : kind === "rotate" ? "angle" : "factor" });
        if (slide) { if (typeof v !== "number") { c.hint(`打的数读不懂：${v.error}`); return slideRun(c, last, null); } return slideRun(c, last, v); }
        if (typeof v !== "number") { const r = run(c, last, null); c.hint(`打的数读不懂：${v.error}`); return r; }
        return run(c, last, v);
      },
    };
    // ---- 阵列（打数里的份数）：N 次「复制一份、把抄出来的那一份再走一段」----
    let arr: TypedRepeat | null = null;
    /** 一段（t = 1 是打的 / 拖的那一整下）。缩放按乘方，倍数 ≤ 0 = null。 */
    const stepOf = (d: Xf, t: number): Xf | null => (d.k === "move" ? { k: "move", d: scale3(d.d, t) } : d.k === "rotate" ? { ...d, th: d.th * t } : d.f > 0 ? { ...d, f: pow(d.f, t) } : null);
    const arrayCalls = (d: Xf, r: TypedRepeat): readonly ApiCall[] | { readonly blocked: string } | null => {
      const step = stepOf(d, r.op === "/" ? 1 / r.n : 1);
      if (!step) return null;
      const e = emit(step);
      if ("blocked" in e) return e;
      const out: ApiCall[] = [...adopt];
      for (let i = 0; i < r.n; i++) out.push(dupCall(i), ...e);
      return out;
    };
    /** 这一下按阵列交：先照量（打的或鼠标）量一遍定下 done，再换成阵列的那一串。 */
    const arrayRun = (c: ToolCtx, calls: readonly ApiCall[] | null): readonly ApiCall[] | null => {
      if (!arr || !done || done.k === "slide") return calls;
      const out = arrayCalls(done, arr);
      if (!out) { c.hint(`${verb}：倍数要大于 0 才能复制成份`); return null; }
      if ("blocked" in out) { c.hint(out.blocked); return null; }
      c.hint(`${verb}${repeatSay(arr, "份")}（原来的留在原处，最后一份在选区里）`);
      return out;
    };
    return {
      ...(kind === "rotate" ? { ctrlSnap: { snapToGrid: true } } : {}),   // 按住 Ctrl 临时开吸附时取整也开（user 2026-12-03）
      ...g,
      frame(c, s) { arr = null; return g.frame(c, s); },
      typedRepeats: true,   // 认「量 /N」「量 *N」（提示行照这一项说）
      typed(c, text, s) {
        const sp = splitTypedRepeat(text);
        if ("error" in sp) { arr = null; const r = g.frame(c, s); c.hint(sp.error); return r; }
        if (!sp.repeat) { arr = null; return g.typed!(c, text, s); }
        if (slideOn(c)) { arr = null; const r = sp.amount === null ? g.frame(c, s) : g.typed!(c, sp.amount, s); c.hint("沿边滑不认份数（*N、/N），照没打份数做"); return r; }
        if (direct) { arr = null; const r = sp.amount === null ? g.frame(c, s) : g.typed!(c, sp.amount, s); c.hint("挪没选着的东西不认份数（*N、/N）：先选上它"); return r; }
        arr = sp.repeat;
        return arrayRun(c, sp.amount === null ? g.frame(c, s) : g.typed!(c, sp.amount, s));
      },
      settled(c, cm) { return arr ? `${verb}了 ${what}${repeatSay(arr, "份")}` : g.settled?.(c, cm); },
      lastStepEdit(c) {
        const base = g.lastStepEdit!(c);
        if (!arr || !base || !done || done.k === "slide") return base;
        const r0a = arr, d0 = done, { repeat: _noRepeat, ...rest } = base;   // 打了份数的那一步不交「再做一次」
        void _noRepeat;
        return {
          ...rest,
          title: `${verb}（${r0a.op === "/" ? "平分" : "重复"}复制）`,
          fields: [...base.fields, { key: "copies", def: { kind: "number", label: r0a.op === "/" ? "份数（平分）" : "份数", def: r0a.n, min: 1, max: 1000, step: 1, scope: "session", pinned: "bar" } as OptionDef }],
          values: { ...base.values, copies: r0a.n },
          changed(v) {
            const n = Math.round(Number(v.copies));
            if (!(n >= 1 && n <= 1000)) return null;
            const d: Xf | null = d0.k === "move" ? { k: "move", d: { x: Number(v.x), y: Number(v.y), z: Number(v.z) } } : d0.k === "rotate" ? { ...d0, th: Number(v.angle) } : { ...d0, f: Number(v.factor) };
            if ((d.k === "move" && ![d.d.x, d.d.y, d.d.z].every(Number.isFinite)) || (d.k === "rotate" && !Number.isFinite(d.th)) || (d.k === "scale" && !(d.f > 0))) return null;
            const out = arrayCalls(d, { op: r0a.op, n });
            return out && !("blocked" in out) ? out : null;
          },
        };
      },
    };
  }

  // ---- 六个工具类型 ----
  /** 移动、旋转、缩放、复制的音系：笔轻按是悬停、重按才算点选（输入模块施工单第 14 刀；之前在立场表 PEN_PRESS = grab；复制 2026-12-02 进的，user「也需要和extrude一样有重按的手感」）。变换、挪不写 = 默认（2026-11-30 出表：和「选」一样笔尖碰到就算）。 */
  const PEN_HOVER = { penLight: "hover" } as const;
  /** 移动 / 旋转 / 缩放：只有快捷工具的变体（G / R / S，基于选区的快捷工具）。笔、手指进的出各自那一家把手。 */
  const makeTool = (kind: Kind): ToolClass => ({ id: kind, phonology: PEN_HOVER, shortcut: { kind: "selection-based", movedRows: true, handles: handles(kind), start(ctx, at) { return startXform(kind, ctx, at, true); } } });
  const hover = (ctx: ToolCtx, at: PointerSample): void => { ctx.preselect(preselectHit(ctx, at)); };
  /** 变换：①a 选择和 Gizmos——只认按在把手上的（把手的 op）；别的每一下底座交给默认选择行为。 */
  const TRANSFORM_KEYS: ToolKeys = (() => { const h = [{ keys: uiText("拖手柄", "Drag handle"), does: uiText("挪 / 转 / 缩", "Move / Rotate / Scale") }]; return { point: h, edge: h, face: h, part: h, none: h }; })();
  const TRANSFORM_TOOL: ToolClass = {
    id: "transform",
    mode: { kind: "select-and-gizmos", movedRows: true, keys: TRANSFORM_KEYS, handles: handles("transform"), page: enterPartPage, hover, begin(ctx, at) { const op = ctx.grip?.op; return op ? startXform(op, ctx, at, false) : null; } },
  };
  /** 挪（Tweak；user 2026-11-13）：②b 立即选择指令式，没有把手。按在已选的上面拖 = 挪整块选区；按在没选的上面拖 = 只挪它自己，选区不变；点一下、空白处 = 默认选择行为。 */
  const TWEAK_KEYS: ToolKeys = (() => { const h = [{ keys: uiText("拖", "Drag"), does: uiText("挪它（选着的 = 挪整块选区）；选区不变", "Move item or selection") }]; return { point: h, edge: h, face: h, part: h }; })();
  const TWEAK_TOOL: ToolClass = {
    id: "tweak",
    mode: { kind: "immediate-selection-command", actsOnParts: true, movedRows: true, keys: TWEAK_KEYS, hover, begin(ctx, at) { return startXform("move", ctx, at, false, false, true); } },
  };
  /** 复制：左栏「复制」（②b，有选区就挂着变换那一整家把手：拖箭头 = 复制出一份挪开，拖环 = 复制出一份转，拖小方块 = 复制出一份缩）；Shift+D（基于选区的快捷工具）。 */
  const COPY_KEYS: ToolKeys = (() => { const h = [{ keys: uiText("拖", "Drag"), does: uiText("复制它（选着的 = 复制选区）", "Copy item or selection") }]; return { point: h, edge: h, face: h, part: h }; })();
  const COPY_TOOL: ToolClass = {
    id: "copy",
    phonology: PEN_HOVER,
    mode: { kind: "immediate-selection-command", actsOnParts: true, movedRows: true, keys: COPY_KEYS, hover, handles: handles("transform", "copy"), begin(ctx, at) { return startXform(ctx.grip?.op ?? "move", ctx, at, false, true); } },
    shortcut: { kind: "selection-based", movedRows: true, handles: handles("transform", "copy"), start(ctx, at) { return startXform(ctx.grip?.op ?? "move", ctx, at, true, true); } },
  };
  return Object.freeze([TRANSFORM_TOOL, makeTool("move"), makeTool("rotate"), makeTool("scale"), COPY_TOOL, TWEAK_TOOL]);
}
