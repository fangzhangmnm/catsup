// src/user-space/tools/hierarchy-items.ts —— 右键「层次编辑」那一栏的项：新建子物体（选新建的类型）、创建父物体 / 做成组件、做成唯一、设置原点（第 8 刀，2026-12-06 Claude Fable 5.2）、
//   炸开，和选着点、边、面时的做成组件（第 10 刀，2026-12-06 Claude Fable 5.2）；原点复位、应用缩放和 G、Ctrl+G、Ctrl+Shift+G、Ctrl+J 四个键交的项（2026-12-06 Claude Opus 5.5）。
// created 2026-12-06 by Claude Opus 5.5（部件引擎工单第 7 刀；工单 ai-docs/20261204-part-engine-workorder.md 第四节、第十一节）。
// user 2026-12-06：「右键新建子物体这里做，可以选择新建的类型，这个不是shift a，不是自由建模的命令，而是共有的部件一层的命令，和层次编辑，创建父物体在一组」。
// 这几项不分引擎（部件一层的事），交出去的调用只有部件引擎的 part.add_child / part.make_unique / part.set_origin / part.join（合并进这个，2026-12-06）/ part.reset_origin / part.apply_scale（原点复位、应用缩放，2026-12-06），和对 Selection 的 selection.create_parent / selection.explode
//   （图元归哪一家、选区怎么改都在 selection-broadcasting 里；第 10 刀起创建父物体 / 做成组件从 part.createParent 换成 selection.createParent：选着的点、边、面也收得进去）。
// 每样知识的主人：
//   · 能新建哪几种类型（几何类型的名字、界面上叫什么、图标）= 叫的人递进来（总接线：空物体 + 装着的引擎各交一种；现在只有自由建模的网格）。这里不认识任何一家引擎。
//   · 新父亲默认摆在哪（一个 = 孩子的原点和轴，缩放留在孩子身上；几个 = 包围盒的底面中心、轴照这一层）= 这里；量包围盒的点 = parts-cloud.ts（和变换这一族共用）。
//     新父亲摆好之后孩子在世界里不动 = 部件引擎（part.create_parent 换算孩子的摆放）。
//   · 设置原点挪到哪（选区中间 / 这一层的东西的包围盒中间 / 底面中间，都在这一层的定义自己的坐标里量）= 这里；选着的点、边、面带着哪些点 = 管这一层的图元的那一家
//     （叫的人递进来的 elementPoints，和变换这一族用的是同一份）；挪了原点之后世界里不动 = 部件引擎（part.set_origin）。
//   · 排在哪一栏、什么图标 = 中心表 context-menu.ts。
// 交不交一项 = 这一刻能不能做（user 12-02「灰色的可以不要」）。项在弹出之前建好，弹出之前可能先跑一步「只选点中的那一个」（ContextPopup.first），
//   所以这里照「弹出之后选着的是哪几个」判交不交；真跑的时候从文档现读 Selection。
import { uiText } from "../../controller/ui-language.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { AssetDoc } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { ApiCall, ApiCommandMap } from "../../systems/api/index.ts";
import { partsOf, type PartItem } from "../../document-model/expansion/index.ts";
import { TRANSFORM, parseTransform, placementValue } from "../../document-model/expansion/placement.ts";
import { replacePartsCalls, selectionAt, type LayerSelection } from "../../systems/select/index.ts";
import type { PlacementArg } from "../../systems/api/transform-schema.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { BoolOption, EnumOption, NumberOption } from "../../controller/tool-options.ts";
import { makeUniqueCall } from "../../systems/parts/index.ts";   // 做成唯一的调用只有那一份（绘制工单第 9 刀）
import { subdivisionQuestion } from "./subdivision-question.ts";
import { partsCloud } from "./parts-cloud.ts";
import { PAINT_LAYERS_VALUES, autoWeldLastStepEdit, type PaintLayersHow } from "./auto-weld.ts";
import { arrivalImages, arrivalLayerDifferences, arrivalNewImages } from "../../systems/paint/index.ts";   // 绘制工单第 30 刀：画跟着 face 走要的 GUID 的个数、做之前问一句用的读法
import { MODIFIERS, MODIFIER_REGISTRY, modifierOutputRows, readModifiers, type ModifierSlot } from "../../systems/modifiers/index.ts";   // 修改器工单第 2 刀：最小的入口（加对称、拿掉修改器）
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import { MIRROR_CLEAR, MODIFIER_FACES, MIRROR_KEEP, SHADING_CHOICES, addModifierCalls } from "../../controller/modifier-options.ts";
import { keyTextOf } from "../../controller/keymap.ts";   // 格子上给人看的键从键表查，不手抄
import type { ContextPopup, LastStepEdit, PointerSample, SelectionWindowItem, ToolCtx } from "./tool.ts";
import type { TransformElements } from "./transform-elements.ts";
import { asOriginHorizontal, asOriginVertical, originBy, originHorizontalOption, originVerticalOption, type OriginHorizontal, type OriginVertical } from "./origin-rule.ts";

/** 选着的点、边、面带着哪些点（这份几何自己的坐标）：管这一层的图元的那一家交的那一个口（TransformElements.points）。 */
export type ElementPoints = TransformElements["points"];

/** 能新建的一种：几何类型的名字（写进新定义的 geometry_type）、界面上叫什么、图标（共享图标库的名字）。
 *  seed = 这一种新物体生来带着什么：交回的几条调用接在 part.add_child 后面、同一步里写（平滑工单第 4 刀：网格明写一条「按角度平滑 30°」）；
 *  给的是新定义的 GUID，要铸的 GUID 它自己铸（一格菜单项建好时叫一次，马后炮重跑用同一份）。写什么由总接线递（src/app/new-object-template.ts），这里不认识。 */
export interface NewChildType { readonly geometryType: string; readonly label: string; readonly icon?: string; readonly seed?: (asset: Guid) => readonly ApiCall[] }
/** 空物体：没有几何、只挂孩子（几何类型 empty，元婴的名单里就有）。 */
export const EMPTY_CHILD: NewChildType = Object.freeze({ geometryType: "empty", label: uiText("空物体", "Empty"), icon: "axes" });

type Origin = "part" | "bottom" | "center" | "layer";
const ORIGIN_VALUES: Record<Origin, { label: string; icon: string }> = {
  part: { label: uiText("孩子的原点和轴", "Child origin and axes"), icon: "pivot-object" },
  bottom: { label: uiText("底面中间", "Bottom center"), icon: "pivot-bottom" },
  center: { label: uiText("中间", "Center"), icon: "pivot-center" },
  layer: { label: uiText("这一层的原点和轴", "Local origin and axes"), icon: "axes" },
};

/** 一个部件现在用的那一块摆放读出来（它自己的覆盖，没有 = 它摆的那个定义自己的）；读不懂 = null。 */
function placementOfPart(ctx: ToolCtx, it: PartItem): PlacementArg | null {   // 交回的是一份摆放（给 part.create_parent 的 placement 用）
  const own = (ctx.reader.find(it.asset.ref, []) as AssetDoc | undefined)?.[TRANSFORM];
  const block = placementValue(it.override, own);
  if (block === undefined) return {};
  const t = parseTransform(block);
  return t ? { ...(t.position ? { position: t.position } : {}), ...(t.rotation ? { rotation: t.rotation } : {}) } : null;
}

/** 3 × 4 行优先的逆（这一层摆在世界里的矩阵；不可逆 = null）。 */
function inverse34(m: ArrayLike<number>): number[] | null {
  const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = Array.from(m);
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (!det) return null;
  const r = [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((x) => x / det);
  return [r[0], r[1], r[2], -(r[0] * tx + r[1] * ty + r[2] * tz), r[3], r[4], r[5], -(r[3] * tx + r[4] * ty + r[5] * tz), r[6], r[7], r[8], -(r[6] * tx + r[7] * ty + r[8] * tz)];
}
const apply = (m: ArrayLike<number>, p: Pt3): [number, number, number] => [m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11]];

/** 新父亲摆在哪的几档（主人的坐标里）：每一档算得出才在里面。 */
function originChoices(ctx: ToolCtx, owner: Guid, parts: readonly string[], elements: readonly (readonly number[])[] = []): Partial<Record<Origin, PlacementArg>> {
  const out: Partial<Record<Origin, PlacementArg>> = { layer: {} };
  if (parts.length === 1 && !elements.length) {
    const L = partsOf(ctx.reader, owner), it = L === "unreadable" ? undefined : L.find((x) => x.guid === parts[0]), pl = it ? placementOfPart(ctx, it) : null;
    if (pl) out.part = pl;
  }
  const M = ctx.activeMatrix() ?? (ctx.layerPath.length === 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : null), Minv = M ? inverse34(M) : null;
  const pts: (readonly number[])[] = [...elements, ...(Minv ? partsCloud(ctx, parts).flatMap((p) => p.points.map((q) => apply(Minv, q))) : [])];   // 选着的图元的点本来就在这一层的坐标里
  if (pts.length) {   // 底面中间、中间 = 原点的规则（./origin-rule.ts）里「水平居中 + 竖直底 / 中」，朝上 = z
    out.bottom = { position: originBy(pts, 2, "center", "bottom") };
    out.center = { position: originBy(pts, 2, "center", "middle") };
  }
  return out;
}

/** 弹出之后这一层选着的直接部件：点在没选着的孩子上 = 弹之前先只选它（ContextPopup.first），所以只有它；别的 = 现在选着的。 */
function partsAfterFirst(ctx: ToolCtx, at: PointerSample, pop: ContextPopup): readonly string[] {
  if (pop.on !== "child") return ctx.selection.parts;
  if (pop.where !== "unselected") return ctx.selection.parts;
  const hit = ctx.pick(at), lp = ctx.layerPath;
  return hit && hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x) ? [hit.path[lp.length]] : [];
}

/** 这几个部件摆的都是同一个定义、别处还有人摆着（或者指着）它 = 那个定义；不是 = null（已经是唯一的了，做成唯一没有意义）。 */
function sharedAsset(ctx: ToolCtx, owner: Guid, parts: readonly string[]): Guid | null {
  const L = partsOf(ctx.reader, owner);
  if (L === "unreadable" || !parts.length) return null;
  const assets = new Set(parts.map((g) => L.find((x) => x.guid === g)?.asset.ref));
  if (assets.size !== 1) return null;
  const a = [...assets][0];
  if (!a) return null;
  const refs = ctx.dependency.usedBy(a).reduce((n, r) => n + r.count, 0);
  return refs > parts.length ? a : null;
}

/** 「层次编辑」那一栏的项。types = 能新建哪几种（总接线递）；elementPoints = 选着的图元带着哪些点（总接线递）。 */
export function hierarchyItems(ctx: ToolCtx, at: PointerSample, pop: ContextPopup, types: readonly NewChildType[], elementPoints: ElementPoints): SelectionWindowItem[] {
  const owner = ctx.layer, scene = ctx.sceneGuid;
  const out: SelectionWindowItem[] = [];
  if (pop.on === "self" && types.length) out.push(newChildItem(ctx, owner, types));
  if (pop.on === "self" && ctx.layerPath.length === 0 && !ctx.selection.parts.length && !heldElements(ctx)) out.push(rootParentItem(scene));
  if (pop.on === "child") {
    const parts = partsAfterFirst(ctx, at, pop);
    if (parts.length) out.push(createParentItem(ctx, scene, owner, parts.length === 1 && !heldElements(ctx), elementPoints));
    if (parts.length === 1) out.push(replaceParentItem(ctx, scene));
    if (sharedAsset(ctx, owner, parts)) out.push(makeUniqueItem(ctx, owner));
    if (parts.length) out.push(explodeItem(ctx, scene, owner));
    const hit = parts.length >= 2 ? ctx.pick(at) : null, lp = ctx.layerPath, into = hit && hit.path.length > lp.length ? hit.path[lp.length] : null;
    if (into !== null && parts.includes(into)) out.push(mergeIntoItem(ctx, scene, owner, into));
    if (parts.length === 1) { const it = originMenuItem(ctx, scene, { owner, part: parts[0], path: [...ctx.layerPath, parts[0]] }, elementPoints, false); if (it) out.push(it); }
  }
  // 点在这一层自己的点、边、面上：选中的东西做成组件（第 10 刀）；新建子物体建在点中的那一点（照老程序 11-13 的做法：落在点中的那一点）
  if (pop.on === "element") {
    out.push(createParentItem(ctx, scene, owner, false, elementPoints));
    if (ctx.layerPath.length > 0 && heldElements(ctx)) out.push(separateSiblingItem(ctx, scene, elementPoints));
    const hit = types.length ? ctx.pick(at) : null;
    const M = ctx.activeMatrix() ?? (ctx.layerPath.length === 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : null), Minv = M ? inverse34(M) : null;
    if (hit && Minv) out.push(newChildItem(ctx, owner, types, { position: apply(Minv, hit.at) }));
  }
  // 修改器的最小的入口（修改器工单第 2 刀）：点在一个部件上 = 它摆的那个定义；点在这一层的图元上、空处 = 这一层的定义
  out.push(...modifierItems(ctx, pop.on === "child" ? onePartAsset(ctx, owner, partsAfterFirst(ctx, at, pop)) : owner, clickedIn(ctx, at, pop.on === "child")));
  // 原点 ›（点在空处、这一层的图元上 = 这一层自己；点在一个部件上 = 那一个，上面）：这一层是被部件摆着的（不是场景的根：根没有摆放，挪原点世界会动，命令会拒）
  if (pop.on !== "child" && ctx.layerPath.length > 0) {
    const lp = ctx.layerPath, up = selectionAt(ctx.reader, scene, lp.slice(0, -1));
    const it = up ? originMenuItem(ctx, scene, { owner: up.owner, part: lp[lp.length - 1], path: [...lp] }, elementPoints, true) : null;
    if (it) out.push(it);
  }
  return out;
}

/** 右键格子上写的键（同一个动作的键；keyTextOf 不写被自由建模层盖住的全局键）。 */
const KEY = { make: keyTextOf("component.make"), explode: keyTextOf("component.explode"), mergeInto: keyTextOf("component.mergeInto"), separate: keyTextOf("component.separate") };

/** 键表认出的层次编辑的键（2026-12-06，Claude Opus 5.5；user 12-06「G、Ctrl+G、Ctrl+Shift+G、Ctrl+J 四个键……改成调用做成组件、炸开、合并进这个」）：
 *  交回和右键「层次编辑」那一栏同一份的项（一项）；做不了 = 一项 disabled、hint 写为什么（交互的动作门照它说「做不了」）；不是这几个动作 = null。
 *  和右键不一样的只有一处：键没有「弹之前先只选点中的那一个」，照现在的选区判；合并进这个的「这个」= 光标下的那一份（老程序 Ctrl+J 的 mergeUnderCursor）。 */
export const HIERARCHY_KEYS = { "component.make": uiText("做成组件", "Make component"), "component.explode": uiText("炸开", "Explode"), "component.mergeInto": uiText("合并进这个", "Merge into this"), "component.separate": uiText("分离成同级", "Separate as sibling") } as const;
type HierarchyKey = keyof typeof HIERARCHY_KEYS;
const isHierarchyKey = (a: string): a is HierarchyKey => Object.prototype.hasOwnProperty.call(HIERARCHY_KEYS, a);
export function hierarchyKeyItems(ctx: ToolCtx, at: PointerSample | null, action: string, elementPoints: ElementPoints): SelectionWindowItem[] | null {
  if (!isHierarchyKey(action)) return null;
  const name = HIERARCHY_KEYS[action], no = (why: string): SelectionWindowItem[] => [{ id: action, label: name, disabled: true, hint: `${name}：没做，${why}` }];
  const owner = ctx.layer, scene = ctx.sceneGuid;
  const parts = ctx.selection.parts;
  if (action === "component.make") return parts.length || heldElements(ctx) ? [createParentItem(ctx, scene, owner, parts.length === 1 && !heldElements(ctx), elementPoints)] : no("先选几个部件或者点、边、面");
  if (action === "component.explode") return parts.length ? [explodeItem(ctx, scene, owner)] : no("先选几个部件");
  if (action === "component.separate") return !heldElements(ctx) ? no("先选几个点、边、面") : ctx.layerPath.length === 0 ? no("最外面这一层没有同级（用做成组件）") : [separateSiblingItem(ctx, scene, elementPoints)];
  if (parts.length < 2) return no("先选两个以上的部件，再把光标放在要留下的那一个上");
  const into = at ? underCursor(ctx, at) : null;
  if (into === null || !parts.includes(into)) return no(at ? "光标下不是选着的部件（光标放在要留下的那一个上）" : "先把光标放在要留下的那一个上");
  return [mergeIntoItem(ctx, scene, owner, into)];
}
/** 光标下这一层的直接部件（拾取打中的东西在这一层下面的那一份）；没有 = null。 */
function underCursor(ctx: ToolCtx, at: PointerSample): string | null {
  const hit = ctx.pick(at), lp = ctx.layerPath;
  return hit && hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x) ? hit.path[lp.length] : null;
}

/** 新建子物体 ›：每种一格。建在这一层：点在空处 = 这一层的原点，点在图元上 = 点中的那一点（at，这一层的坐标）；建完进到它里面（写视图，不是命令；照老程序 11-13 的做法）。 */
function newChildItem(ctx: ToolCtx, owner: Guid, types: readonly NewChildType[], at?: PlacementArg): SelectionWindowItem {
  const children = types.map((t): SelectionWindowItem => {
    const asset = crypto.randomUUID(), part = crypto.randomUUID(), lp = [...ctx.layerPath], seed = t.seed?.(asset) ?? [];
    return {
      id: `newChild:${t.geometryType}`, label: t.label, ...(t.icon ? { icon: t.icon } : {}),
      calls: () => [{ name: "part.add_child", args: { owner, geometry_type: t.geometryType, new_asset: asset, new_part: part, name: t.label, ...(at ? { placement: at } : {}) } }, ...seed],
      afterDone: () => {
        const L = partsOf(ctx.reader, owner);
        if (L === "unreadable" || !L.some((x) => x.guid === part)) return;   // 命令说了做不了：不进去
        ctx.setLayerPath([...lp, part]);   // 提示行说的是这一步的名字（交互的动作门说）；这里不另说：底座的提示要到下一次刷新才露出来，会和眼前的对不上
      },
    };
  });
  return { id: "newChild", label: uiText("新建子物体", "New child"), children };
}

/** 这一层现在选着点、边、面没有。 */
const heldElements = (ctx: ToolCtx): boolean => { const s = ctx.selection; return s.point.length + s.edge.length + s.face.length > 0; };
const anyElements = (sel: LayerSelection): boolean => sel.point.length + sel.edge.length + sel.face.length > 0;

/** 修改器跟着分出来的几何走（2026-12-11，user：「分出去的时候修改器抄，blender也是这样的」）：这一层的定义的修改器清单有几格就铸几个新 guid，交给 selection.create_parent 的 arrival_options 里 modifier 那一份（separateArrival）。
 *  没有修改器 = 不给；清单读不懂 = 不给（不抄，命令不会因此整条不做）。一项的 guid 在第一次交调用时铸好，马后炮重做交同一批。 */
function modifierGuids(ctx: ToolCtx, owner: Guid): string[] | null {
  const slots = readModifiers((ctx.reader.find(owner, []) as AssetDoc | undefined)?.[MODIFIERS]);
  return slots === "unreadable" || !slots.length ? null : slots.map(() => crypto.randomUUID());
}

/** 分出来的 face 到了新的定义之后，挂在 face 上的东西跟着走要的参数（selection.create_parent 的 arrival_options；绘制工单第 30 刀，2026-12-13）：
 *  修改器 = 上面那一批新 guid；画 = 新的定义里要新建的 image 的 guid（个数问绘制系统；这一层的定义没画过 = 不给）。都没有 = undefined。
 *  这里只照模块的前缀装参数，不知道各家拿它做什么。 */
function separateArrival(ctx: ToolCtx, owner: Guid): Json | undefined {
  const mods = modifierGuids(ctx, owner), images = arrivalNewImages(ctx.reader, owner, null);
  const out: { [k: string]: Json } = {};
  if (mods) out.modifier = { new_modifiers: mods };
  if (images) out.paint = { new_images: Array.from({ length: images }, () => crypto.randomUUID()) };
  return Object.keys(out).length ? out : undefined;
}
/** 炸开、合并进这个：每一份的几何抄进 dest 那个定义（pairs = 从哪个定义到哪个定义）。交回 arrival_options 里画的那一份要的 GUID 的个数（上限），
 *  和并进现成的 image 时配上了而设置不一样的图层的名字（做之前问一句用；没有两边都画过的 = 空，painted = 有没有一对两边都画过）。 */
function paintArrival(ctx: ToolCtx, pairs: readonly { readonly from: Guid; readonly dest: Guid }[]): { readonly images: number; readonly differing: readonly string[]; readonly painted: boolean; /** 要用到的每一张画：先解开（项的 images）。 */ readonly uses: readonly Guid[] } {
  let images = 0, painted = false;
  const uses = new Set<Guid>();
  const differing: string[] = [];
  for (const p of pairs) {
    for (const g of arrivalImages(ctx.reader, p.from, p.dest)) uses.add(g);
    const all = arrivalNewImages(ctx.reader, p.from, null);
    images += all;   // 上限：dest 放不下几何时装进新建的子物体，那里每个语义都要新建
    if (all > arrivalNewImages(ctx.reader, p.from, p.dest)) painted = true;
    for (const n of arrivalLayerDifferences(ctx.reader, p.from, p.dest)) if (!differing.includes(n)) differing.push(n);
  }
  return { images, differing, painted, uses: [...uses] };
}
const paintOptions = (images: readonly string[], layers: PaintLayersHow): { readonly arrival_options?: Json } =>
  images.length ? { arrival_options: { paint: { new_images: [...images], ...(layers === "all_new" ? { layers } : {}) } } } : layers === "all_new" ? { arrival_options: { paint: { layers } } } : {};
/** 做之前问一句的弹窗（user 12-13：配上了而混合模式、不透明度不一样「需要问一句 yes no」）：确定 = 做，取消 = 不做；里面一格可以改成全部新建图层。 */
function layersDialog(label: string, differing: readonly string[], callsOf: (layers: PaintLayersHow) => readonly ApiCall[]): LastStepEdit {
  const names = differing.slice(0, 3).map((n) => `「${n}」`).join("") + (differing.length > 3 ? `等 ${differing.length} 层` : "");
  return { title: `${label}：图层${names}两边的混合模式、不透明度或剪贴蒙版不一样，照留下的那一边的设置合并？`,
    fields: [{ key: "layers", def: { kind: "enum", label: uiText("图层", "Layers"), values: PAINT_LAYERS_VALUES, def: "by_name", scope: "session" } }], values: { layers: "by_name" },
    changed: (v) => callsOf(v.layers === "all_new" ? "all_new" : "by_name") };
}

/** 分出来的那一块（做成组件、分离成同级）新物体的原点的马后炮：一格「新物体的原点」，照 choices 里算得出的几档。 */
function originLastStepEdit(title: string, label: string, choices: Partial<Record<Origin, PlacementArg>>, origin: Origin, labels: Partial<Record<Origin, string>>, callsOf: (t: PlacementArg) => readonly ApiCall[]): LastStepEdit | null {
  const ids = (Object.keys(ORIGIN_VALUES) as Origin[]).filter((k) => choices[k]);
  if (ids.length < 2) return null;
  const def: EnumOption = { kind: "enum", label, control: { name: "icon_select" }, values: ids.map((k) => ({ id: k, ...ORIGIN_VALUES[k], ...(labels[k] ? { label: labels[k]! } : {}) })), def: origin, scope: "session", pinned: "bar" };
  return { title, fields: [{ key: "origin", def }], values: { origin },
    changed: (v) => { const t = choices[String(v.origin) as Origin]; return t ? callsOf(t) : null; } };
}

/** 创建父物体（只选着一个部件）/ 做成组件（别的：几个部件、点边面、混着）：同一条 selection.create_parent，默认摆放不一样；马后炮里换新父亲摆在哪。
 *  部件挪进去、图元抄进去再删掉原来的、做完选上新的那一份，都是那条命令的事；这里只定新的那一份默认摆在哪。
 *  默认摆在哪（2026-12-11 改，user：「都默认不动原点，安全」）：选着点、边、面 = 这一层的原点和轴（新物体的坐标和原来的一样，镜像面、修改器的参数照旧对得上；
 *  以前是底面中间，再加一次镜像会切在那块几何中间）；只选着部件 = 照旧（一个 = 孩子的原点和轴，几个 = 底面中间）。选着点、边、面时修改器跟着抄过去。 */
function createParentItem(ctx: ToolCtx, scene: Guid, owner: Guid, one: boolean, elementPoints: ElementPoints): SelectionWindowItem {
  const label = one ? uiText("创建父物体", "Create parent") : uiText("做成组件", "Make component");
  const asset = crypto.randomUUID(), part = crypto.randomUUID(), lp = [...ctx.layerPath];
  let ran: { choices: Partial<Record<Origin, PlacementArg>>; origin: Origin; arrival: Json | undefined } | null = null;
  const callsOf = (t: PlacementArg): readonly ApiCall[] => {
    // 不挪不转不缩 = 不给 placement（摆在这一层的原点）
    return [{ name: "selection.create_parent", args: { scene, active_path: lp, new_asset: asset, new_part: part, ...(t.position || t.rotation || t.scale ? { placement: t } : {}), ...(ran?.arrival !== undefined ? { arrival_options: ran.arrival } : {}) } }];
  };
  return {
    id: one ? "createParent" : "makeComponent", label, ...(KEY.make ? { hint: KEY.make } : {}),
    calls: () => {
      const sel = selectionAt(ctx.reader, scene, lp);   // 从文档现读（弹之前可能先只选了点中的那一个）
      if (!sel || (!sel.parts.length && !anyElements(sel))) return [];
      const e = anyElements(sel) ? elementPoints(ctx, owner, sel) : null;
      const choices = originChoices(ctx, owner, sel.parts, e ? e.local.map((p) => [p.x, p.y, p.z]) : []);
      const origin: Origin = e ? "layer" : choices.part ? "part" : choices.bottom ? "bottom" : "layer";
      ran = { choices, origin, arrival: e ? separateArrival(ctx, owner) : undefined };
      return callsOf(choices[origin] ?? {});
    },
    lastStepEdit: (): LastStepEdit | null => {
      if (!ran) return null;
      return originLastStepEdit(label, "新父亲摆在", ran.choices, ran.origin, {}, callsOf);
    },
  };
}

/** 创建父物体，对着场景的根（顶替父物体工单第 2 刀，2026-12-17 Claude Opus 5.5）：在根这一层、什么都没选着时点空处，根外面包一层空的定义，原来的根是它里面的一个部件。
 *  选着东西时点空处出的是上面那一项（收选着的）。没有量，不出马后炮；不写键（G 要先选着东西）。做完之后人站在新的根这一层，视图不用写。 */
function rootParentItem(scene: Guid): SelectionWindowItem {
  const asset = crypto.randomUUID(), part = crypto.randomUUID();
  return { id: "createParent", label: uiText("创建父物体", "Create parent"), calls: () => [{ name: "selection.create_parent", args: { scene, active_path: [], new_asset: asset, new_part: part } }] };
}

/** 顶替父物体（顶替父物体工单第 1 刀，2026-12-17 Claude Opus 5.5）：选着的那一个部件和这一层的定义换位置，这一层变成它的孩子；这一层是场景的根也行（它成了新的根）。
 *  没有量，不出马后炮。做完之后人站在外面一层（不是根时）或者新的根这一层：现在在哪一层照 active-path.ts 的读法自己跟上，这里不写视图。 */
function replaceParentItem(ctx: ToolCtx, scene: Guid): SelectionWindowItem {
  const lp = [...ctx.layerPath], fresh = crypto.randomUUID();
  return { id: "replaceParent", label: uiText("顶替父物体", "Replace parent"), calls: () => [{ name: "selection.replace_parent", args: { scene, active_path: lp, ...(lp.length ? {} : { new_part: fresh }) } }] };
}

/** 分离成同级（2026-12-07 Claude Fable 5.2；user：「separate to sibling object」「就是做组件，但是放在同层次而不是儿子」；Blender 编辑模式的 P = Separate）：
 *  这一层选着的点、边、面做成一个新的物体，放在这一层的主人那一层、排在这一层自己那一份的后面，世界里不动。同一条 selection.create_parent，多给一个 dest。
 *  只在这一层不是场景的根（根没有同级）、选着点、边、面时交。做完人还在这一层里，新的那一份在外面那一层选着。
 *  新物体的原点（2026-12-11，user：「都默认不动原点，安全」）：默认 = 跟原来的物体（原点、轴、缩放都一样，同 Blender 的 Separate）；修改器跟着抄过去。
 *  马后炮里是原点的两格（水平：跟原来的物体 / 居中；竖直：跟原来的物体 / 底 / 中；只挪位置，轴照旧；规则 = ./origin-rule.ts，导入工单第一期第 4 刀，2026-12-18 由一格三档改成两格）。 */
function separateSiblingItem(ctx: ToolCtx, scene: Guid, elementPoints: ElementPoints): SelectionWindowItem {
  const asset = crypto.randomUUID(), part = crypto.randomUUID(), lp = [...ctx.layerPath], dest = lp.slice(0, -1);
  let ran: { points: readonly (readonly number[])[]; base: ApiCommandMap["selection.create_parent"] } | null = null;
  /** 原点两格（./origin-rule.ts）：照原来的 = 跟原来的物体（不给 placement）；别的 = 只挪位置，轴照旧。 */
  const callsOf = (h: OriginHorizontal, v: OriginVertical): readonly ApiCall[] => {
    if (!ran) return [];
    const at = originBy(ran.points, 2, h, v), moved = at.some((x) => x !== 0);
    return [{ name: "selection.create_parent", args: { ...ran.base, ...(moved ? { placement: { position: at } } : {}) } }];
  };
  return { id: "separateSibling", label: uiText("分离成同级", "Separate as sibling"), ...(KEY.separate ? { hint: KEY.separate } : {}), calls: () => {
    const sel = selectionAt(ctx.reader, scene, lp), up = selectionAt(ctx.reader, scene, dest);
    if (!sel || !up || !anyElements(sel)) return [];
    const L = partsOf(ctx.reader, up.owner);
    if (L === "unreadable") return [];
    const next = L[L.findIndex((x) => x.guid === lp[lp.length - 1]) + 1]?.guid;
    const e = elementPoints(ctx, sel.owner, sel);
    const arrival = separateArrival(ctx, sel.owner);
    ran = { points: (e?.local ?? []).map((p) => [p.x, p.y, p.z]), base: { scene, active_path: lp, new_asset: asset, new_part: part, dest_path: dest, ...(next !== undefined ? { before: next } : {}), ...(arrival !== undefined ? { arrival_options: arrival } : {}) } };
    return callsOf("keep", "keep");
  },
  lastStepEdit: (): LastStepEdit | null => {
    if (!ran || !ran.points.length) return null;
    return { title: uiText("分离成同级", "Separate as sibling"), fields: [{ key: "origin_h", def: originHorizontalOption("keep", "跟原来的物体") }, { key: "origin_v", def: originVerticalOption("keep", "跟原来的物体") }],
      values: { origin_h: "keep", origin_v: "keep" }, changed: (v) => callsOf(asOriginHorizontal(v.origin_h), asOriginVertical(v.origin_v)) };
  } };
}

/** 炸开：选着的每一份部件摆着的定义里的东西放到这一层、这一份删掉（selection.explode）。出来的部件、放不下几何时装几何的新子物体的 GUID 在这里铸。 */
function explodeItem(ctx: ToolCtx, scene: Guid, owner: Guid): SelectionWindowItem {
  const lp = [...ctx.layerPath];
  /** 跑的那一刻交的参数（马后炮照它起头：同一批 GUID，只开关焊接、换图层怎么配）。 */
  let ran: { args: ApiCommandMap["selection.explode"]; images: string[]; painted: boolean } | null = null;
  const callsOf = (r: NonNullable<typeof ran>, weld: number | null, layers: PaintLayersHow): readonly ApiCall[] => [{ name: "selection.explode", args: { ...r.args, ...(weld !== null ? { weld } : {}), ...paintOptions(r.images, layers) } }];
  /** 现读选区、铸 GUID；交回这一次要用的那一份和「配上了而设置不一样的图层」。没东西可炸 = null。 */
  const prepare = (): { r: NonNullable<typeof ran>; differing: readonly string[]; uses: readonly Guid[] } | null => {
    const parts = selectionAt(ctx.reader, scene, lp)?.parts ?? [], L = partsOf(ctx.reader, owner);
    if (!parts.length || L === "unreadable") return null;
    let out = 0;
    const pairs: { from: Guid; dest: Guid }[] = [];
    for (const g of parts) {
      const it = L.find((x) => x.guid === g), inner = it ? partsOf(ctx.reader, it.asset.ref) : "unreadable";
      if (inner === "unreadable") return null;
      out += inner.length;
      pairs.push({ from: it!.asset.ref as Guid, dest: owner });
    }
    const ids = (n: number): string[] => Array.from({ length: n }, () => crypto.randomUUID());
    const paint = paintArrival(ctx, pairs);
    return { r: { args: { scene, active_path: lp, new_parts: ids(out), new_child_assets: ids(parts.length), new_child_parts: ids(parts.length) }, images: ids(paint.images), painted: paint.painted }, differing: paint.differing, uses: paint.uses };
  };
  return { id: "explode", label: uiText("炸开", "Explode"), ...(KEY.explode ? { hint: KEY.explode } : {}), images: () => prepare()?.uses ?? [], calls: () => {
    const p = prepare();
    if (!p) return [];
    ran = p.r;
    return callsOf(p.r, null, "by_name");
  },
  // 画并进现成的 image、图层配上了而设置不一样 = 做之前问一句（弹窗；绘制工单第 30 刀）
  dialog: (): LastStepEdit | null => {
    const p = prepare();
    if (!p || !p.differing.length) return null;
    const r = p.r;
    return layersDialog(uiText("炸开", "Explode"), p.differing, (layers) => callsOf(r, null, layers));
  },
  // 马后炮：自动焊接（共用的那一份 auto-weld.ts；焊在 part.explode 里）；两边都画过 = 多一格图层怎么配
  lastStepEdit: (): LastStepEdit | null => { const r = ran; return r ? autoWeldLastStepEdit(uiText("炸开", "Explode"), (weld, layers) => callsOf(r, weld, layers), r.painted ? "by_name" : undefined) : null; } };
}

/** 合并进这个（「把其余的合并进这个」，照老程序：右键点的那个留下）：这一层选着的别的部件合并进 into 这一份摆的定义（part.join），做完只选着 into。
 *  只在选着两个以上、点在其中一个上时交（弹之前点中的已经成为 Active；点在没选着的上面 = 先只选它，就只剩一个）。炸开出来的部件、装几何的新子物体的 GUID 在这里铸。 */
function mergeIntoItem(ctx: ToolCtx, scene: Guid, owner: Guid, into: string): SelectionWindowItem {
  const lp = [...ctx.layerPath];
  /** 跑的那一刻交的 part.join 的参数（马后炮照它起头：同一批 GUID，只开关焊接、换图层怎么配）。 */
  let ran: { args: ApiCommandMap["part.join"]; images: string[]; painted: boolean } | null = null;
  const callsOf = (r: NonNullable<typeof ran>, weld: number | null, layers: PaintLayersHow): readonly ApiCall[] =>
    [{ name: "part.join", args: { ...r.args, ...(weld !== null ? { weld } : {}), ...paintOptions(r.images, layers) } }, ...replacePartsCalls(ctx.reader, scene, lp, [into], into)];
  const prepare = (): { r: NonNullable<typeof ran>; differing: readonly string[]; uses: readonly Guid[] } | null => {
    const rest = (selectionAt(ctx.reader, scene, lp)?.parts ?? []).filter((g) => g !== into), L = partsOf(ctx.reader, owner);
    if (!rest.length || L === "unreadable") return null;
    const stay = L.find((x) => x.guid === into);
    if (!stay) return null;
    let out = 0;
    const pairs: { from: Guid; dest: Guid }[] = [];
    for (const g of rest) {
      const it = L.find((x) => x.guid === g), inner = it ? partsOf(ctx.reader, it.asset.ref) : "unreadable";
      if (inner === "unreadable") return null;
      out += inner.length;
      pairs.push({ from: it!.asset.ref as Guid, dest: stay.asset.ref as Guid });
    }
    const ids = (n: number): string[] => Array.from({ length: n }, () => crypto.randomUUID());
    const paint = paintArrival(ctx, pairs);
    return { r: { args: { owner, into, parts: rest, new_parts: ids(out), new_child_assets: ids(rest.length), new_child_parts: ids(rest.length) }, images: ids(paint.images), painted: paint.painted }, differing: paint.differing, uses: paint.uses };
  };
  return { id: "mergeInto", label: uiText("合并进这个", "Merge into this"), ...(KEY.mergeInto ? { hint: KEY.mergeInto } : {}), images: () => prepare()?.uses ?? [], calls: () => {
    const p = prepare();
    if (!p) return [];
    ran = p.r;
    return callsOf(p.r, null, "by_name");
  },
  // 两边都画过、图层配上了而设置不一样 = 做之前问一句（弹窗；绘制工单第 30 刀）
  dialog: (): LastStepEdit | null => {
    const p = prepare();
    if (!p || !p.differing.length) return null;
    const r = p.r;
    return layersDialog(uiText("合并进这个", "Merge into this"), p.differing, (layers) => callsOf(r, null, layers));
  },
  // 马后炮：自动焊接（2026-12-07；和炸开同一份 auto-weld.ts）——并进来的几何焊到留下的那一份的几何上；两边都画过 = 多一格图层怎么配
  lastStepEdit: (): LastStepEdit | null => { const r = ran; return r ? autoWeldLastStepEdit(uiText("合并进这个", "Merge into this"), (weld, layers) => callsOf(r, weld, layers), r.painted ? "by_name" : undefined) : null; } };
}

/** 做成唯一：选着的部件摆的那个定义抄一份新的，这几个部件改摆新的那一份。 */
function makeUniqueItem(ctx: ToolCtx, owner: Guid): SelectionWindowItem {
  const lp = [...ctx.layerPath];
  // 新的 GUID 在建这一项时铸好（定义自己的、它归属的每样东西各一个；绘制工单第 9 刀），calls 问几次交的都是同一批
  let minted: ReturnType<typeof makeUniqueCall> | null = null;
  return { id: "makeUnique", label: uiText("做成唯一", "Make unique"), calls: () => {
    const parts = selectionAt(ctx.reader, ctx.sceneGuid, lp)?.parts ?? [];
    const asset = parts.length ? sharedAsset(ctx, owner, parts) : null;
    if (asset === null) return [];
    minted ??= makeUniqueCall(ctx.dependency, owner, parts, asset, () => crypto.randomUUID() as Guid);
    return [{ name: minted.name, args: { ...minted.args, parts: [...parts] } }];
  } };
}

// ---- 设置原点（部件引擎工单第 8 刀）----
// user 10-26：「我建议是原点挪几何，因为是低频commitment」；10-28：「右键 设置原点到选择中心好了」；11-30：「点名需要底面中心」。
type OriginTo = "selection" | "center" | "bottom";
const ORIGIN_TO: Record<OriginTo, { label: string; icon: string }> = {
  selection: { label: uiText("选区中间", "Selection center"), icon: "pivot-object" },
  center: { label: uiText("中间", "Center"), icon: "pivot-center" },
  bottom: { label: uiText("底面中间", "Bottom center"), icon: "pivot-bottom" },
};
type Box = { lo: number[]; hi: number[] };
const boxOf = (pts: readonly (readonly number[])[]): Box | null => {
  if (!pts.length) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  return { lo, hi };
};
const mid = (b: Box, bottom = false): [number, number, number] => [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, bottom ? b.lo[2] : (b.lo[2] + b.hi[2]) / 2];

/** 一个物体（摆在 path 的那一份部件）的原点能挪到的几处，在它摆的定义自己的坐标里：center、bottom = 它里面全部东西的包围盒；
 *  selection = 选着的东西的包围盒中间（只在 own = 对着的是现在这一层时有：选区是这一层的）。量不出 = 没有那一处。 */
function originTargets(ctx: ToolCtx, scene: Guid, path: readonly string[], own: boolean, elementPoints: ElementPoints): Partial<Record<OriginTo, [number, number, number]>> {
  const m = ctx.matrixAt(path), Minv = m ? inverse34(m) : null;
  if (!Minv) return {};
  const w = ctx.world(), all: number[][] = [];
  for (let k = 0; k < w.count; k++) {
    const p = w.path(k);
    if (p.length < path.length || !path.every((x, i) => p[i] === x)) continue;
    const P = w.shape(k).points, mm = w.matrix(k);
    for (let i = 0; i < P.count; i++) all.push(apply(Minv, { x: mm[0] * P.position[3 * i] + mm[1] * P.position[3 * i + 1] + mm[2] * P.position[3 * i + 2] + mm[3], y: mm[4] * P.position[3 * i] + mm[5] * P.position[3 * i + 1] + mm[6] * P.position[3 * i + 2] + mm[7], z: mm[8] * P.position[3 * i] + mm[9] * P.position[3 * i + 1] + mm[10] * P.position[3 * i + 2] + mm[11] }));
  }
  const whole = boxOf(all), choices: Partial<Record<OriginTo, [number, number, number]>> = {};
  const sel = own ? selectionAt(ctx.reader, scene, path) : null;
  if (sel) {
    const e = sel.point.length + sel.edge.length + sel.face.length ? elementPoints(ctx, sel.owner, sel) : null;
    const held: number[][] = e ? e.local.map((p) => [p.x, p.y, p.z]) : [];
    for (const pc of partsCloud(ctx, sel.parts)) for (const q of pc.points) held.push(apply(Minv, q));
    const b = boxOf(held);
    if (b) choices.selection = mid(b);
  }
  if (whole) { choices.center = mid(whole); choices.bottom = mid(whole, true); }
  return choices;
}

/** 原点 ›（2026-12-11 并成一格；user 12-11：「轴对齐，xyz all复位，应用缩放大概这么几个选项，xyz单独复位只在工具的小窗里面有」「不喜欢blender的ctrl a分的这么细，也不喜欢这个快捷键」）：
 *  对着一个物体（摆在 who.path 的那一份部件，在 who.owner 的清单里）。下一层：原点挪到选区中间 / 中间 / 底面中间（part.set_origin）、轴对齐（part.align_axes）、
 *  原点复位（part.reset_origin，三格一起）、应用缩放（part.apply_scale），每样这一刻做得到才给；最后一格「用把手调…」拿起原点工具。没有键。
 *  own = 对着的是现在这一层（选区中间只在这时有）。一样都没有 = null。 */
function originMenuItem(ctx: ToolCtx, scene: Guid, who: { readonly owner: Guid; readonly part: string; readonly path: readonly string[] }, elementPoints: ElementPoints, own: boolean): SelectionWindowItem | null {
  const L = partsOf(ctx.reader, who.owner), it = L === "unreadable" ? undefined : L.find((x) => x.guid === who.part);
  if (!it) return null;
  const asset = it.asset.ref, children: SelectionWindowItem[] = [];
  const choices = originTargets(ctx, scene, who.path, own, elementPoints);
  for (const k of ["selection", "center", "bottom"] as const) {
    const o = choices[k];
    if (o) children.push({ id: `origin.${k}`, label: `原点到${ORIGIN_TO[k].label}`, icon: ORIGIN_TO[k].icon, calls: () => [{ name: "part.set_origin", args: { asset, origin: [o[0], o[1], o[2]] } }] });
  }
  const own0 = (ctx.reader.find(asset, []) as AssetDoc | undefined)?.[TRANSFORM], block = placementValue(it.override, own0), t = block === undefined ? {} : parseTransform(block);
  if (t) {
    if (t.rotation && t.rotation.angle !== 0) children.push({ id: "origin.alignAxes", label: uiText("轴对齐", "Align axes"), icon: "orient-world", calls: () => [{ name: "part.align_axes", args: { owner: who.owner, part: who.part } }] });
    if (t.position && t.position.some((x) => x !== 0)) children.push({ id: "origin.reset", label: uiText("原点复位", "Reset origin"), icon: "origin-reset", calls: () => [{ name: "part.reset_origin", args: { owner: who.owner, part: who.part } }] });
    if (t.scale && t.scale.some((x) => x !== 1)) children.push({ id: "origin.applyScale", label: uiText("应用缩放", "Apply scale"), icon: "scale-uniform", calls: () => [{ name: "part.apply_scale", args: { owner: who.owner, part: who.part } }] });
  }
  children.push({ id: "origin.tool", label: uiText("用把手调…", "Adjust with gizmo…"), icon: "pivot-object", action: "tool:origin" });
  return { id: "origin", label: uiText("原点", "Origin"), children };
}

// ---- 修改器的最小的入口（修改器工单第 2 刀，2026-12-07 Claude Fable 5.2）----
// 正式的界面（修改器的清单：先后、开关、参数）是工单第 7 刀，设计归 user。这里只有两格：
//   · 加对称：这个定义的清单里还没有对称时出。点了用默认的轴做完，轴在马后炮里改。
//   · 加细分（工单第 6 刀，2026-12-08）：清单里还没有细分时出。点了分一级，级数在马后炮里改。
//   · 拿掉修改器：清单里有条目时出。拿掉最后一个。
//   · 应用修改器（工单第 5 刀，2026-12-08）：清单里有这一刻算的条目时出。应用最后一个算的 = 算的全部写进几何、从清单里拿掉。
// 能不能加（这种几何类型有没有修改器吃）问登记册；写只交 modifier.add / modifier.remove / modifier.apply。
/** 镜像面那一格的声明：和物件设置窗口的修改器那一页同一份（src/controller/modifier-options.ts）。 */
const MIRROR_AXIS = MODIFIER_FACES.mirror.fields.axis as EnumOption;
const SUBDIVISION_LEVELS = MODIFIER_FACES.subdivision.fields.levels as NumberOption;
const SMOOTH_ANGLE = MODIFIER_FACES.smooth_by_angle.fields.angle as NumberOption;
/** 着色 ›（平滑工单第 5 刀，2026-12-15；user 12-14「入口两处、同一个条目」）：平直 / 平滑 / 按角度 = 把这个定义的「按角度平滑」的角度设成 0° / 180° / 30°。
 *  清单里有这一条 = modifier.set（关着的顺手打开）；没有 = modifier.add（排在最后由修改器系统管）。点一下做完，角度在马后炮里改。
 *  和物件设置窗口修改器页里那一块是同一个条目：这里不另存「着色模式」。 */
function shadingItem(asset: Guid, slot: ModifierSlot | undefined): SelectionWindowItem {
  const have = slot && "item" in slot ? slot.item : null, guid = have ? have.guid : crypto.randomUUID();
  const callsOf = (angle: number): readonly ApiCall[] => have
    ? [{ name: "modifier.set", args: { asset, modifier: guid, params: { angle }, ...(have.enabled ? {} : { enabled: true }) } }]
    : addModifierCalls(asset, "smooth_by_angle", guid, { angle });
  const children = SHADING_CHOICES.map((c): SelectionWindowItem => {
    let ran = false;
    return {
      id: `shading.${c.id}`, label: c.label, icon: c.icon,
      calls: () => { ran = true; return callsOf(c.angle); },
      lastStepEdit: (): LastStepEdit | null => (ran ? { title: `着色：${c.label}`, fields: [{ key: "angle", def: { ...SMOOTH_ANGLE, def: c.angle } }], values: { angle: c.angle },
        changed: (v) => (typeof v.angle === "number" && Number.isFinite(v.angle) && v.angle >= 0 && v.angle <= 180 ? callsOf(v.angle) : null) } : null),
    };
  });
  return { id: "shading", label: uiText("着色", "Shading"), children };
}
/** 只选着一个部件 = 它摆的那个定义；别的 = null。 */
function onePartAsset(ctx: ToolCtx, owner: Guid, parts: readonly string[]): Guid | null {
  if (parts.length !== 1) return null;
  const L = partsOf(ctx.reader, owner), it = L === "unreadable" ? undefined : L.find((x) => x.guid === parts[0]);
  return it ? it.asset.ref : null;
}
/** 点下去的那一点在那个定义自己的坐标里（点在部件上 = 那一份部件摆的定义的坐标；别的 = 这一层的坐标）。没点中东西 = null。 */
function clickedIn(ctx: ToolCtx, at: PointerSample, child: boolean): Pt3 | null {
  const hit = ctx.pick(at), lp = ctx.layerPath;
  if (!hit) return null;
  const M = child ? (hit.path.length > lp.length ? ctx.matrixAt(hit.path.slice(0, lp.length + 1)) : null) : ctx.activeMatrix() ?? (lp.length === 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : null);
  const Minv = M ? inverse34(M) : null;
  if (!Minv) return null;
  const [x, y, z] = apply(Minv, hit.at);
  return { x, y, z };
}
/** clicked = 右键点下去的那一点（那个定义自己的坐标）：「加对称」留它在的那一半（user 11-14：「在要留的那一半上点一下」）；没点中东西 = 坐标是正的那一半。 */
function modifierItems(ctx: ToolCtx, asset: Guid | null, clicked: Pt3 | null): SelectionWindowItem[] {
  if (!asset || !ctx.reader.has(asset)) return [];
  const slots = readModifiers((ctx.reader.find(asset, []) as AssetDoc | undefined)?.[MODIFIERS]);
  if (slots === "unreadable") return [];
  const type = geometryTypeName(ctx.reader, asset), out: SelectionWindowItem[] = [];
  const has = (t: string): boolean => slots.some((x) => "item" in x && x.item.type === t);
  const eats = (t: string): boolean => { const m = MODIFIER_REGISTRY.get(t); return !!m && type !== null && m.geometryTypes.includes(type); };
  if (!has("mirror") && eats("mirror")) {
    const guid = crypto.randomUUID(), first = String((MODIFIER_REGISTRY.get("mirror")!.params.defaults as { readonly axis?: unknown }).axis ?? "x");
    // 这一下 = 存着的几何沿镜像面切开、清掉不留的那一半，再加修改器（addModifierCalls）。留哪一半 = 点下去的那一点在哪一侧；马后炮里能换轴、换留哪一半。
    const sideOf = (axis: string): "positive" | "negative" => (clicked && (axis === "x" ? clicked.x : axis === "y" ? clicked.y : clicked.z) < 0 ? "negative" : "positive");
    // 马后炮多一格「清掉另一半」（2026-12-09，试行）：默认开着；关了 = 只切开、不清
    const callsOf = (axis: string, keep: "positive" | "negative", clear: boolean): readonly ApiCall[] => addModifierCalls(asset, "mirror", guid, { axis }, keep, clear);
    let ran = false;
    out.push({
      id: "addMirror", label: uiText("加对称", "Add mirror"),
      calls: () => { ran = true; return callsOf(first, sideOf(first), true); },
      lastStepEdit: (): LastStepEdit | null => {
        if (!ran) return null;
        const def: EnumOption = { ...MIRROR_AXIS, def: first }, keepDef: EnumOption = { ...(MIRROR_KEEP as EnumOption), def: sideOf(first) };
        return { title: uiText("加对称", "Add mirror"), fields: [{ key: "axis", def }, { key: "keep", def: keepDef }, { key: "clear", def: MIRROR_CLEAR as BoolOption }], values: { axis: first, keep: sideOf(first), clear: true },
          changed: (v) => (MIRROR_AXIS.values.some((a) => a.id === String(v.axis)) && (v.keep === "positive" || v.keep === "negative") && typeof v.clear === "boolean" ? callsOf(String(v.axis), v.keep, v.clear) : null) };
      },
    });
  }
  if (!has("subdivision") && eats("subdivision")) {
    // 加细分（工单第 6 刀）：点了分一级做完，级数在马后炮里改；改到估计的面数很大的那一级 = 先问一句（./subdivision-question.ts）。
    const guid = crypto.randomUUID();
    const callsOf = (levels: number): readonly ApiCall[] => addModifierCalls(asset, "subdivision", guid, { levels });
    let ran = false;
    out.push({
      id: "addSubdivision", label: uiText("加细分", "Add subdivision"),
      calls: () => { ran = true; return callsOf(1); },
      lastStepEdit: (): LastStepEdit | null => (ran ? { title: uiText("加细分", "Add subdivision"), fields: [{ key: "levels", def: SUBDIVISION_LEVELS }], values: { levels: 1 },
        changed: (v) => (typeof v.levels === "number" && Number.isInteger(v.levels) && v.levels >= 1 ? callsOf(v.levels) : null),
        askFirst: (v) => subdivisionQuestion(ctx.reader, asset, uiText("加细分", "Add subdivision"), { levels: Number(v.levels) }) } : null),
    });
  }
  if (eats("smooth_by_angle")) out.push(shadingItem(asset, slots.find((x) => "item" in x && x.item.type === "smooth_by_angle")));
  if (slots.length) {
    const last = slots[slots.length - 1], guid = "item" in last ? last.item.guid : last.guid;
    // 应用：最后一个这一刻算的条目（= 清单里算的全部写进几何；工单第 5 刀）。没有算的 = 不出
    const runs = slots.filter((x) => MODIFIER_REGISTRY.standing(x, type).kind === "run"), lastRun = runs.length ? runs[runs.length - 1] : null;
    if (lastRun && "item" in lastRun) out.push({ id: "applyModifier", label: uiText("应用修改器", "Apply modifier"), calls: () => [{ name: "modifier.apply", args: { asset, modifier: lastRun.item.guid } }] });
    if (guid !== null) out.push({ id: "removeModifier", label: uiText("拿掉修改器", "Remove modifier"), calls: () => [{ name: "modifier.remove", args: { asset, modifier: guid } }] });
  }
  return out;
}
