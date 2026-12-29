// src/user-space/interaction/lists/paint-layers.ts —— 大纲窗的「图层」页：现在这一层的定义的每张 image 和它的图层；点着哪一层就画哪一层（绘制工单第 33 刀）。
// created 2026-12-14 by Claude Opus 5.5（user：「CatsUp 绘制33 大纲窗多一页「图层」：点着哪一层就画哪一层」）。
// 同一天（Claude Opus 5.5；user：「图层这个tab有时候不应该显示」→「A，然后如果没有画的时候可以插一个同样的创建画布的引导按钮吗」）：页签只在绘制模式露（交互内核的 listPages）；
//   没有画布 = 放画笔前提给的那一颗「创建画布…」（同一个弹窗，交互内核照工具护栏那一颗的路走）；还收着的画这一页自己叫解开。
// 每样知识的主人：
//   · 一个定义有哪几张 image = 绘制系统的 image_mapping（readImageMapping）；一张 image 里有哪几个图层 = 绘制系统的读法 paintLayers。这里只读。
//   · 改图层（藏起、改名、换先后、新建、删、不透明度）= 绘制系统的命令 paint.add_layer / remove_layer / set_layer / move_layer / duplicate_layer / clear_layer / merge_layer_down / merge_all_to_new_layer，一下 = 一步、进撤销。
//   · paint target（画笔写进哪一张）、点着的图层（画在哪一层）= 工作台的视图（PAINT_TARGET、PAINT_LAYER_GUID；不是命令、不进撤销）。点一行 = 写这两格。
//     视图里存的是图层的 GUID（层次控件工单第 3 刀），GUID → 图层只在 ../pointed-layer.ts 换；画笔问同一个函数。
//   · 这一页自己做的：新建 = 点着新的那一个；删 = 点着它下面那一个。换先后、撤销、脚本挪了图层，点着的还是原来那一层；点着的那一层不在了 = 照最上面的。
//   · 图层组（层次控件工单第 5 刀，2026-12-17，Claude Opus 5.5）：和图层同一种行，孩子排在它下面，可以折（收着哪几个组和收着哪几张画记在同一格，存组的 GUID）。点着组 = 画笔不画（前提说一句），
//     新建图层、新建组放在它的正上面。拖到缝里 = paint.move_layer 带落点；拖到组那一行上和「…」的移入组是同一条，移入组、移出组落在哪一头由画画定（user 2026-12-17：「和画画软件学」）。组没有锁定不透明度，混合模式多一个「穿透」。外面的组藏着 = 里面的行也画淡。
//   · 交互（折叠、划眼睛和只显示这一层、改名、上移下移、拖的落点、「…」怎么排、右键 = 「…」、新出来的行闪、抽屉开在哪几行下面）= 公共层 ./hierarchy-control.ts（2026-12-17，Claude Opus 5.5，层次控件工单第 2 刀）；
//     这里只交图层自己的：有哪些行、每个动作落成哪条命令、点一行做什么、「…」里特有的项。收着哪几张画住视图（PAINT_LAYERS_COLLAPSED，存 image 的 GUID）。
//   · 抽屉（同一天第二轮；user：「不透明度之类的东西能不能是点开图层之后的抽屉」）：再点一次点着的那一个图层 = 在它下面展开这个图层自己的设置（混合模式、不透明度、
//     剪贴蒙版、锁定不透明度），再点收起；点着别的、换了一张画 = 收起。开没开只在这扇窗里记着。抽屉里的一格 = 行的 drawer 里的字段，改了走 set(LIST_GROUP, …)。
//   · 行尾只留「状态」（眼睛）和「…」（2026-12-14 tentative，和层级页同一套）：点眼睛 = 显示 / 藏起；按住划过几行 = 一步改完；Alt+点 = 只显示这一层（同一张画的别的都藏起，再 Alt+点 = 都显示）。
//     「…」（每一行都有，界面零件库 0.9.1；user 12-14「ipad右键不方便」）= 改名、上移、下移、移到最上、移到最下、设置（抽屉）、删掉，都对着那一行——不拖也能排先后。
//   · 读不了的节点（绘制工单第 58 刀，2026-12-15，Claude Fable 5.2）：图层栈里这一版的画画内核读不了的东西（画画仓 ORA 4：别的程序、更新的版本写的图层）。
//     照它在图层栈里的位置排一行、画淡，不是图层：点了只说一句，不能点着、不能画、不能改名、不能拖、没有眼睛和「…」；存的时候内核原样写回。别的图层照常能越过它换先后。
//   · 调色（绘制工单第 63 刀，2026-12-15，Claude Opus 5.5）：「…」里的「色相 / 饱和度 / 亮度…」「色彩平衡…」= 对着那一行开弹窗；有哪几种、哪几格 = ./layer-adjust.ts。
//   · 按颜色拆分（绘制工单第 64 刀，2026-12-15，Claude Opus 5.5）：「…」里的「按颜色拆分…」= 对着那一行开弹窗（./layer-split.ts）；拆的是点着的那一个 = 之后点着拆出来的最上面一个。
//   · 收着时一行上看得见的设置（绘制工单第 91 刀，2026-12-17，Claude Opus 5.5）：剪贴蒙版、锁定不透明度 = 眼睛下角的两个角标（和层级页的锁、锁定选择同一个位置）；
//     混合模式、不透明度 = 名字后面的短字，不是「正常」「100%」才写，字母照画画软件。都只是显示，改在抽屉里。
//   · 复制、清空、向下合并、合并全部为新层（绘制工单第 88 刀，2026-12-17，Claude Opus 5.5）：都在「…」里，一下 = 一步；点着的跟着：复制 = 点着抄出来的那一个，
//     
//     向下合并 = 合没了的是点着的那一个就点着留下的那一个，合并全部为新层 = 点着新的那一个。能不能做问绘制系统（paintLayerState），这里只把原因写成给人看的话。混合模式 = 抽屉里的一格。
//   · 背景那一行（绘制工单第 61 刀，2026-12-15，Claude Fable 5.2）：每张画的图层下面最后一行「背景」= 这张画自己的背景（一个颜色、一个眼睛；住画里，读法 paintBackground、
//     改 = paint.set_background，一下 = 一步）。它不是图层：不能点着、不能画、不能改名、不能拖。眼睛开着 = 没画的地方是这个颜色；关着 = 没画的地方是洞。
//     点这一行（或者它的「…」› 颜色）= 在它下面展开抽屉，里面一格颜色（色块点了 = 取色面板指着它）。这之前存的画没有背景色：第一次点开眼睛时这里明写白色一起交。
//     取色面板上每改一下是一步（并成一步 = 取色面板那一头的欠账，绘制工单第 24 刀「没做的」）。
// 排法：一张 image 一行（第 0 层），它的图层和图层组排在下面（第 1 层），组里的再往下缩；最上面的图层排在最前（照画画软件的图层面板）。
import { uiText } from "../../../controller/ui-language.ts";
import type { AssetDoc, AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import { GROUP_BLEND_MODES, IMAGE_MAPPING, LAYER_BLEND_MODES, layerCount, layerPath, MAX_LAYERS, NEW_IMAGE_BACKGROUND, paintBackground, paintLayerColors, paintLayers, paintLayerState, paintReferenceLayer, paintLayerTree, paintUnreadableNodes, readImageMapping, readyPaintImage, type PaintLayer, type PaintLayerNode, type PaintUnreadableNode } from "../../../systems/paint/index.ts";
import { Painting } from "../../../paint-blob/painting.ts";
import type { BoolOption, ColorOption, EnumOption, NumberOption, OptionValue } from "../../../controller/tool-options.ts";
import { LIST_GROUP, type InteractionActionItem, type InteractionField, type ListMark, type ListRow } from "../ui-interface.ts";
import { pointedLayer } from "../pointed-layer.ts";
import { NO_SCENE } from "../../tools/base.ts";
import type { InteractionList } from "./list.ts";
import { openHierarchyControl, type HierarchyNode, type HierarchyOpenRows, type HierarchySwitch } from "./hierarchy-control.ts";
import type { LastStepEdit } from "../../tools/tool.ts";
import { LAYER_ADJUSTMENTS, layerAdjustEdit } from "./layer-adjust.ts";
import { layerSplitEdit, type ColorNaming, type SplitChoices } from "./layer-split.ts";

export interface PaintLayersDeps {
  readonly reader: AssetReader;
  /** 现在在的这一层摆的定义；编辑器场景读不出来 = null。 */
  layerAsset(): Guid | null;
  /** paint target（工作台的视图）。 */
  target(): string;
  setTarget(semantic: string): void;
  /** 点着的图层的 GUID（工作台的视图；null = 最上面）。 */
  pointedGuid(): string | null;
  setPointed(guid: string): void;
  /** 收着哪几张画、哪几个图层组（工作台的视图；image 的、组的 GUID）。 */
  collapsed(): readonly string[];
  setCollapsed(guids: readonly string[]): void;
  /** 画笔这一刻能不能画（画笔的前提）：能 = null；不能 = 为什么 + 可以有的一颗 consent 钮（没有画布 =「创建画布…」）。 */
  canvas(): { readonly why: string; readonly consent: { readonly label: string; readonly icon?: string } | null } | null;
  /** 点了那颗 consent 钮：照画笔的前提做（开创建画布的弹窗）。 */
  runCreateCanvas(): void;
  /** 开一扇弹窗：先填参数，确定了才算一步。afterDone = 确定并且真的落定了一步之后叫一次。 */
  openDialog(edit: LastStepEdit, afterDone?: () => void): void;
  /** 给颜色起名（按颜色拆分）；不给 = 名字写 #rrggbb。 */
  readonly colorNaming?: ColorNaming;
  /** 这一页叫解开的一张画解开好了（或者解不开）：要重排。 */
  unfolded(): void;
  /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。 */
  step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean;
  say(text: string): void;
  refuse(text: string): void;
}
const TITLE = uiText("图层", "Layers");
const HELP = "每张画最下面一行「背景」= 这张画自己的底：眼睛开着，没画的地方是背景色；关着，没画的地方是洞。点「背景」= 展开它的颜色。\n只在绘制模式里有这一页。现在这一层的定义里的每张画（image_mapping 的每一项）和它的图层；上面的图层盖在下面的上面。\n点一个图层 = 之后的笔画在这一层；再点一次 = 在它下面展开设置（混合模式、不透明度），再点收起。点一张画 = 画笔写进这一张；前面的小三角 = 收起、展开它的图层。眼睛 = 合成的时候露不露（按住往上下划 = 一次改几个；Alt+点 = 只显示这一层）；拖着换先后、拖进图层组；一行的「…」（右键也是它）= 换先后、改名、复制、合并、移入组、调色、按颜色拆分、清空。\n图层组 = 里面的图层先合成一张，再和下面的混；组的不透明度、混合模式、剪贴蒙版对整个组算。点着组的时候不能画。";
const ADD = "paint_layers.add", ADD_GROUP = "paint_layers.add_group", REMOVE = "paint_layers.remove", CREATE = "paint_layers.create_canvas";
/** 页头的「向下合并」；Ctrl+E 也走它（窗开没开都行）。 */
export const PAINT_LAYERS_MERGE_DOWN = "paint_layers.merge_down";
/** 「…」里的几项的 id。 */
const M_DRAWER = "drawer", M_REMOVE = "remove", M_DUPLICATE = "duplicate", M_CLEAR = "clear", M_MERGE_DOWN = "merge_down", M_MERGE_ALL = "merge_all", M_UNGROUP = "ungroup", M_MERGE_GROUP = "merge_group", M_MOVE_IN = "move_in", M_MOVE_OUT = "move_out";
/** 「移入组 ▸」里的一项：M_INTO + 那个组的 id。 */
const M_INTO = "into:";
/** 调色的几项：M_ADJUST + 那一种的 id。 */
const M_ADJUST = "adjust:", M_SPLIT = "split";
const BG_COLOR: ColorOption = { kind: "color", label: uiText("背景色", "Background"), def: NEW_IMAGE_BACKGROUND.color, scope: "session" };
const BG_COLOR_KEY = "background_color", M_BG_COLOR = "background_color";
const OPACITY: NumberOption = { kind: "number", label: uiText("不透明度", "Opacity"), def: 1, min: 0, max: 1, step: 0.01, scope: "session", control: { name: "slider" } };
/** 混合模式给人看的名字，照画画软件。哪几种、什么先后 = 绘制系统的 LAYER_BLEND_MODES（这里没写到的露它自己的词）。 */
const MODE_LABEL: Readonly<Record<string, string>> = { "source-over": "正常", multiply: "正片叠底", screen: "滤色", overlay: "叠加", darken: "变暗", lighten: "变亮", "color-dodge": "颜色减淡", "color-burn": "颜色加深",
  "pass-through": "穿透", "hard-light": "强光", "soft-light": "柔光", difference: "差值", exclusion: "排除" };
const modeLabel = (mode: string): string => MODE_LABEL[mode] ?? mode;
const GROUP_MODE: EnumOption = { kind: "enum", label: uiText("混合模式", "Blend mode"), def: "source-over", scope: "session", values: GROUP_BLEND_MODES.map((id) => ({ id, label: modeLabel(id) })) };
const MODE: EnumOption = { kind: "enum", label: uiText("混合模式", "Blend mode"), def: "source-over", scope: "session", values: LAYER_BLEND_MODES.map((id) => ({ id, label: modeLabel(id) })) };
/** 一行上的短字里混合模式写几个字母，照画画软件的图层面板。 */
const MODE_INITIAL: Readonly<Record<string, string>> = { "pass-through": "P", multiply: "M", screen: "S", overlay: "O", darken: "Da", lighten: "Li", "color-dodge": "CD", "color-burn": "CB", "hard-light": "HL", "soft-light": "SL", difference: "Df", exclusion: "Ex" };
/** 名字后面的短字：混合模式、不透明度，缺省的那一样不写；两样都是缺省 = 没有。 */
function layerTag(l: PaintLayer, reference: boolean): ListRow["tag"] {
  const percent = `${Math.round(l.opacity * 100)}%`, text = [reference ? "参考" : "", l.mode === "source-over" ? "" : MODE_INITIAL[l.mode] ?? l.mode, l.opacity === 1 ? "" : percent].filter((x) => x).join(" ");
  return text ? { text, label: `混合模式：${modeLabel(l.mode)}；不透明度 ${percent}${reference ? "；参考层：油漆桶照这一层的线停" : ""}` } : undefined;
}
/** 眼睛。开 = 藏起那一边（公共层的约定）。 */
const EYE: HierarchySwitch = { id: "eye", icon: ["visibility-hide", "visibility-show"], step: [uiText("藏起来", "Hide"), uiText("显示", "Show")], did: ["藏起了", "显示了"], solo: true, mode: { icon: "visibility-show", label: "点状态 = 显示 / 藏起（Alt+点 = 只显示这一层）" } };
/** 抽屉里的两个开关：字段的 key（= 命令的参数）、图层上的哪一格、声明。 */
const SWITCHES: readonly { readonly key: "clipping_mask" | "lock_alpha"; readonly of: "clippingMask" | "lockAlpha"; readonly def: BoolOption }[] = [
  { key: "clipping_mask", of: "clippingMask", def: { kind: "bool", label: "剪贴蒙版", def: false, scope: "session" } },
  { key: "lock_alpha", of: "lockAlpha", def: { kind: "bool", label: uiText("锁定不透明度", "Lock alpha"), def: false, scope: "session" } },
];
/** 抽屉里的「参考层」：不是图层自己的一格，是整张画指着哪一层（绘制工单第 94 刀）。 */
const REFERENCE_KEY = "reference", REFERENCE: BoolOption = { kind: "bool", label: "参考层", def: false, scope: "session" };
const MERGE_DOWN_WHY = { ok: null, bottom: "下面没有图层了", belowNotLayer: "正下方不是图层", belowClipped: "下面的图层开着剪贴蒙版", blank: "这个图层是空白的" } as const;
const GROUP_NO_DOWN = "点着的是图层组：把组合成一层在它的「…」里";
const imageRow = (semantic: string): string => `i:${semantic}`;
const backgroundRow = (semantic: string): string => `b:${semantic}`;
const layerRow = (semantic: string, layer: number): string => `l:${layer}:${semantic}`;
const unreadableRow = (semantic: string, guid: string): string => `u:${guid}:${semantic}`;
/** 一行说的是谁。layers = 这张画的图层（压平的，不含组），从最底下到最上面；layer = 这一行是哪个图层，或者哪个图层组（有 children）；siblings = 和它同一级的，从最底下到最上面；groups = 它外面的组，最外面的在前。 */
interface LayerRef { readonly kind: "layer"; readonly asset: Guid; readonly semantic: string; readonly layers: readonly PaintLayer[]; readonly layer: PaintLayerNode; readonly siblings: readonly PaintLayerNode[]; readonly groups: readonly PaintLayerNode[] }
const nounOf = (l: PaintLayerNode): string => (l.children ? "图层组" : uiText("图层", "Layers"));
/** 树里每一个节点：自己在前，再是里面的。 */
const eachNode = (tree: readonly PaintLayerNode[]): PaintLayerNode[] => tree.flatMap((n) => [n, ...eachNode(n.children ?? [])]);
/** 一个节点里最上面的那个图层（图层自己 = 它）；空的组 = undefined。 */
function topLayerIn(n: PaintLayerNode): PaintLayerNode | undefined {
  if (!n.children) return n;
  for (let i = n.children.length - 1; i >= 0; i--) { const l = topLayerIn(n.children[i]); if (l) return l; }
  return undefined;
}
/** path 最后那一个没了之后点着谁：同一级里它下面最近的图层，没有 = 上面最近的；这一级一个图层都不剩 = 到外面那一级接着找。照没之前的树找；一个都没有 = undefined。 */
function nextLayer(tree: readonly PaintLayerNode[], path: readonly PaintLayerNode[]): PaintLayerNode | undefined {
  for (let k = path.length - 1; k >= 0; k--) {
    const level = k ? path[k - 1].children! : tree, i = level.indexOf(path[k]);
    for (const n of [...level.slice(0, i).reverse(), ...level.slice(i + 1)]) { const l = topLayerIn(n); if (l) return l; }
  }
  return undefined;
}
type RowRef = LayerRef | { readonly kind: "image" | "background" | "unreadable"; readonly asset: Guid; readonly semantic: string };
const GROUP_WORD = "图层组";
/** 新图层（组）的名字：「图层 N」里没用过的最小的 N（从现有个数 + 1 起）。名字是人看的、可以改，程序不靠它认图层。 */
function newName(tree: readonly PaintLayerNode[], word = uiText("图层", "Layers")): string {
  const all = eachNode(tree), used = new Set(all.map((l) => l.name));
  let n = (word === GROUP_WORD ? all.filter((l) => l.children) : all.filter((l) => !l.children)).length + 1;
  while (used.has(`${word} ${n}`)) n++;
  return `${word} ${n}`;
}

export function openPaintLayersList(d: PaintLayersDeps): InteractionList {
  const { reader } = d;
  const splitChoices: SplitChoices = { count: 4, set: null };
  /** paint target 那一张的点着的图层（没有画 = null）。 */
  const pointedNow = (asset: Guid) => pointedLayer(reader, asset, d.target(), d.pointedGuid());
  /** 这一页叫过解开的画（一份字节一次）；解不开的记着，不再试，直到这张图的字节换过。 */
  const unfolding = new WeakSet<Painting>(), failed = new WeakSet<Painting>();
  /** 一张画还收着 = 这一页自己叫它解开（以前只有显示问到才解开，显示没画它的时候这一页一直停在「还在解开」）。交回这一行后面写什么。 */
  function unfoldNote(image: Guid): string {
    const blob = reader.has(image) ? reader.blob(image) : undefined;
    if (!(blob instanceof Painting)) return "（读不了这张画）";
    if (failed.has(blob)) return "（解不开）";
    if (blob.state !== "folded" && blob.state !== "unfolding") return "（读不了这张画）";
    if (!unfolding.has(blob)) {
      unfolding.add(blob);
      readyPaintImage(reader, image).then(() => d.unfolded(), (e: unknown) => { failed.add(blob); d.refuse(`图「${image}」解不开（${e instanceof Error ? e.message : String(e)}）`); d.unfolded(); });
    }
    return "（正在解开）";
  }
  /** 「创建画布…」那一颗（画笔的前提给了 consent 才有）。 */
  const createCommand = (): InteractionActionItem[] => {
    const c = d.canvas()?.consent;
    return c ? [{ id: CREATE, label: c.label, ...(c.icon ? { icon: c.icon } : {}), hint: "给这一层建一张画布（铺的方法、贴图密度），和画笔起手时那一颗一样" }] : [];
  };

  /** 现在这一层的定义的每一项 image_mapping（没有定义 = 空）。 */
  const mappingOf = (asset: Guid | null) => (asset === null ? [] : readImageMapping((reader.find(asset, []) as AssetDoc | undefined)?.[IMAGE_MAPPING]));
  const layersOf = (asset: Guid, m: ReturnType<typeof mappingOf>[number]): readonly PaintLayer[] | null => (m.image === null ? null : paintLayers(reader, asset, m.name));

  function nodes(open: HierarchyOpenRows): readonly HierarchyNode<RowRef>[] {
    const asset = d.layerAsset();
    if (asset === null) return [];
    const target = d.target(), pointed = pointedNow(asset), here = pointed ? layerRow(target, pointed.layer.id) : null;
    for (const row of [...open.drawers]) if (row.startsWith("l:") && row !== here) open.drawers.delete(row);   // 图层的抽屉只开在点着的那一层下面：换了一层（怎么换的都算）= 收起
    return mappingOf(asset).map((m): HierarchyNode<RowRef> => {
      const layers = layersOf(asset, m), note = m.image === null ? "（图由材质带来）" : layers === null ? unfoldNote(m.image as Guid) : "";
      return { id: imageRow(m.name), ref: { kind: "image", asset, semantic: m.name }, thing: imageRow(m.name), row: { label: m.name + note, icon: "image" }, marks: [...(m.name === target ? ["here" as const] : []), ...(m.image === null ? ["hidden" as const] : [])],
        hasChildren: layers !== null, children: () => (layers ? childrenOf(asset, m.name, layers, here, open) : []), rename: false, drag: false, place: null, reorder: false, menu: [] };
    });
  }
  /** 一张画下面的行：图层和组（最上面的在最前）、读不了的节点插在它们中间、最后是背景。 */
  function childrenOf(asset: Guid, semantic: string, layers: readonly PaintLayer[], here: string | null, open: HierarchyOpenRows): HierarchyNode<RowRef>[] {
    const tree = paintLayerTree(reader, asset, semantic) ?? [];
    const out = levelOf({ asset, semantic, layers, tree, unreadable: paintUnreadableNodes(reader, asset, semantic) ?? [], here, open }, tree, []);
    const bg = paintBackground(reader, asset, semantic);
    if (bg) {   // 背景那一行：这张画自己的背景（不是图层）
      const id = backgroundRow(semantic), on = bg.visible && bg.color !== null;
      out.push({ id, ref: { kind: "background", asset, semantic }, thing: id, row: { label: uiText("背景", "Background") }, marks: on ? [] : ["hidden"], hasChildren: false, children: () => [], rename: false, drag: false, place: null, reorder: false, solo: false,
        status: { icon: on ? "visibility-show" : "visibility-hide", ...(on ? {} : { dim: true }), badges: [], now: on ? "显示着：没画的地方是背景色" : "关着：没画的地方是洞" },
        menu: [{ id: M_BG_COLOR, label: open.drawers.has(id) ? "收起颜色" : "颜色…", icon: "settings" }],
        drawer: () => [{ group: LIST_GROUP, key: BG_COLOR_KEY, def: BG_COLOR, value: bg.color ?? NEW_IMAGE_BACKGROUND.color }] });
    }
    return out;
  }
  interface Picture { readonly asset: Guid; readonly semantic: string; readonly layers: readonly PaintLayer[]; readonly tree: readonly PaintLayerNode[]; readonly unreadable: readonly PaintUnreadableNode[]; readonly here: string | null; readonly open: HierarchyOpenRows }
  /** 图层树的一级：siblings 从最底下到最上面，groups = 它们外面的组。 */
  function levelOf(p: Picture, siblings: readonly PaintLayerNode[], groups: readonly PaintLayerNode[]): HierarchyNode<RowRef>[] {
    const out: HierarchyNode<RowRef>[] = [], count = siblings.length, group = groups.at(-1)?.id ?? null, unreadable = p.unreadable.filter((n) => n.group === group);
    const unreadableAt = (at: number): void => { for (let u = unreadable.length - 1; u >= 0; u--) if (unreadable[u].at === at) {   // 同一个位置上的几个：上面的在前
      const n = unreadable[u], id = unreadableRow(p.semantic, n.guid);
      out.push({ id, ref: { kind: "unreadable", asset: p.asset, semantic: p.semantic }, thing: id, row: { label: `读不了的节点（${n.name || n.tag || "没有名字"}）`, icon: "help" }, marks: ["hidden"], hasChildren: false, children: () => [], rename: false, drag: false,
        place: { index: count - at, count }, reorder: false, menu: [] });   // 拖到它前面 = 排在它下面的图层的上面（内核挪图层只在图层之间换位置，和读不了的节点谁上谁下由内核定）
    } };
    unreadableAt(count);
    for (let i = count - 1; i >= 0; i--) { out.push(layerNode(p, siblings, i, groups)); unreadableAt(i); }
    return out;
  }
  /** 「移入组 ▸」里的几项：别的组，除了它现在在的那个、它自己和它里面的。组套着组 = 写整条路。 */
  function intoItems(p: Picture, l: PaintLayerNode, groups: readonly PaintLayerNode[]): InteractionActionItem[] {
    const out: InteractionActionItem[] = [], walk = (ns: readonly PaintLayerNode[], path: string): void => { for (let i = ns.length - 1; i >= 0; i--) {
      const n = ns[i];
      if (!n.children || n.id === l.id) continue;
      if (n.id !== groups.at(-1)?.id) out.push({ id: M_INTO + n.id, label: path + n.name, icon: "folder" });
      walk(n.children, `${path}${n.name} / `);
    } };
    walk(p.tree, "");
    return out;
  }
  function layerNode(p: Picture, siblings: readonly PaintLayerNode[], i: number, groups: readonly PaintLayerNode[]): HierarchyNode<RowRef> {
    const { asset, semantic, layers, here, open } = p, l = siblings[i], inside = l.children, noun = nounOf(l);
    const id = layerRow(semantic, l.id), state = inside ? null : paintLayerState(reader, asset, semantic, l.id), tag = layerTag(l, !inside && paintReferenceLayer(reader, asset, semantic) === l.id), marks: Exclude<ListMark, "fresh">[] = [];
    const room = MAX_LAYERS - layers.length, tooMany = `一张画最多 ${MAX_LAYERS} 个图层`, full = room < 1 ? tooMany : null, covered = groups.find((g) => !g.visible), into = intoItems(p, l, groups);
    const eye = `${l.visible ? uiText("显示着", "Visible") : "藏着（合成时不露）"}${covered ? `；外面的图层组「${covered.name}」藏着` : ""}`;
    const moveItems: InteractionActionItem[] = [...(into.length ? [{ id: M_MOVE_IN, label: "移入组", icon: "move-to-folder", children: into, sectionBefore: "" }] : []),
      ...(groups.length ? [{ id: M_MOVE_OUT, label: "移出组", icon: "move-out-folder", ...(into.length ? {} : { sectionBefore: "" }) }] : [])];
    if (id === here) marks.push("selected");
    if (!l.visible || covered) marks.push("hidden");
    return { id, ref: { kind: "layer", asset, semantic, layers, layer: l, siblings, groups }, thing: l.guid, row: { label: l.name, ...(inside ? { icon: "folder" } : {}), ...(tag ? { tag } : {}) }, marks,
      hasChildren: !!inside && (inside.length > 0 || p.unreadable.some((n) => n.group === l.id)), children: () => (inside ? levelOf(p, inside, [...groups, l]) : []), rename: true, drag: true,
      place: { index: siblings.length - 1 - i, count: siblings.length }, reorder: true,
      status: { icon: l.visible ? "visibility-show" : "visibility-hide", ...(l.visible ? {} : { dim: true }),
        badges: [...(l.clippingMask ? [{ icon: "badge-clip", corner: "bottom-left" as const }] : []), ...(l.lockAlpha ? [{ icon: "badge-lock", corner: "bottom-right" as const }] : [])],
        now: `${l.clippingMask ? "剪贴到下面第一个没开剪贴、显示着、不是空白的图层；" : ""}${l.lockAlpha ? "锁着不透明度（画笔只改已有像素的颜色，橡皮照擦）；" : ""}${eye}` },
      menuTop: [
        { id: M_DUPLICATE, label: `复制${noun}`, icon: "copy", ...(layerCount(l) > room ? { disabled: tooMany } : {}) },
        { id: M_DRAWER, label: open.drawers.has(id) ? "收起设置" : "设置（混合模式、剪贴蒙版、参考层…）", icon: "settings" },
      ],
      menu: inside ? [
        ...moveItems,
        { id: M_UNGROUP, label: "解组", icon: "explode-folder", sectionBefore: "" },
        { id: M_MERGE_GROUP, label: "组合成一层", icon: "merge-layers", ...(layerCount(l) === 0 && full ? { disabled: full } : {}) },
        { id: M_REMOVE, label: "删掉（连同里面的）", icon: "trash-can" },
      ] : [
        ...moveItems,
        ...LAYER_ADJUSTMENTS.map((a, k) => ({ id: M_ADJUST + a.id, label: `${a.title}…`, ...(state?.blank ? { disabled: "这个图层是空白的" } : {}), ...(k === 0 ? { icon: "sliders", sectionBefore: "" } : {}) })),
        { id: M_MERGE_DOWN, label: "向下合并", icon: "merge-layer-down", sectionBefore: "", ...(state?.mergeDown ? { disabled: MERGE_DOWN_WHY[state.mergeDown] } : {}) },
        { id: M_MERGE_ALL, label: "合并全部为新层", icon: "merge-layers", ...(full ? { disabled: full } : {}) },
        { id: M_SPLIT, label: "按颜色拆分…", icon: "separate-colors", ...(full ? { disabled: full } : {}) },
        { id: M_CLEAR, label: "清空内容", icon: "clear-document", ...(state?.blank ? { disabled: "这个图层是空白的" } : {}) },
        { id: M_REMOVE, label: "删掉", icon: "trash-can", ...(layers.length <= 1 ? { disabled: "一张画至少留一个图层" } : {}) },
      ],
      drawer: (): readonly InteractionField[] => [{ group: LIST_GROUP, key: "mode", def: inside ? GROUP_MODE : MODE, value: l.mode }, { group: LIST_GROUP, key: "opacity", def: OPACITY, value: l.opacity }, ...SWITCHES.filter((w) => !inside || w.key !== "lock_alpha").map((w) => ({ group: LIST_GROUP, key: w.key, def: w.def, value: l[w.of] })), ...(inside ? [] : [{ group: LIST_GROUP, key: REFERENCE_KEY, def: REFERENCE, value: paintReferenceLayer(reader, asset, semantic) === l.id }])] };   // 抽屉：这个图层自己的设置
  }
  /** 没有行时的话、页头的命令钮。 */
  function head(): { readonly empty: string | null; readonly commands: readonly InteractionActionItem[] } {
    const asset = d.layerAsset();
    if (asset === null) return { empty: NO_SCENE, commands: [] };
    if (!mappingOf(asset).length) return { empty: d.canvas()?.why ?? "这一层还没有画布", commands: createCommand() };
    const target = d.target(), pointed = pointedNow(asset), noPainting = pointed === null ? `「${target}」这一项没有能改的画` : null;
    if (noPainting) { const c = createCommand(); if (c.length) return { empty: null, commands: c }; }   // paint target 那一项还没有画布：只放「创建画布…」
    const group = pointed?.layer.children !== undefined, state = pointed && !group ? paintLayerState(reader, asset, target, pointed.layer.id) : null, noDown = group ? GROUP_NO_DOWN : state?.mergeDown ? MERGE_DOWN_WHY[state.mergeDown] : null;
    const lone = pointed !== null && !group && pointed.layers.length <= 1 ? state : null;   // 只剩一个图层：「删掉」变成「清空」（照画画软件）
    return { empty: null, commands: [
      { id: ADD, label: uiText("新建图层", "New layer"), hint: "在点着的图层上面加一个空的图层", ...(noPainting ? { disabled: noPainting } : pointed!.layers.length >= MAX_LAYERS ? { disabled: `一张画最多 ${MAX_LAYERS} 个图层` } : {}) },
      { id: ADD_GROUP, label: "新建组", hint: "在点着的图层上面加一个空的图层组；把图层拖进去，或者用一行的「…」› 移入组", ...(noPainting ? { disabled: noPainting } : {}) },
      { id: PAINT_LAYERS_MERGE_DOWN, label: "向下合并", hint: "点着的图层合进它下面那一个（Ctrl+E）", ...(noPainting ? { disabled: noPainting } : noDown ? { disabled: noDown } : {}) },
      lone ? { id: REMOVE, label: uiText("清空", "Clear"), hint: "只剩一个图层：清空它的内容，图层留着", ...(lone.blank ? { disabled: "这个图层是空白的" } : {}) }
        : { id: REMOVE, label: "删掉", hint: group ? "删掉点着的图层组（连同里面的）" : "删掉点着的图层（连同画在上面的）", ...(noPainting ? { disabled: noPainting } : {}) },
    ] };
  }

  /** 点着这一个图层或者组（不给 = 不动）。 */
  function point(l: PaintLayerNode | undefined): void { if (l && l.guid !== d.pointedGuid()) d.setPointed(l.guid); }
  const nodeIn = (tree: readonly PaintLayerNode[] | null, is: (n: PaintLayerNode) => boolean): PaintLayerNode | undefined => (tree ? layerPath(tree, is)?.at(-1) : undefined);
  const treeOf = (asset: Guid, semantic: string): readonly PaintLayerNode[] => paintLayerTree(reader, asset, semantic) ?? [];
  /** 跑一步；之后点着的那一个图层还在 = 还点着它。没点过的（照最上面的）换了先后、上面多了一个之后「最上面」是另一个，这时才写明。 */
  function step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean {
    const asset = d.layerAsset(), before = asset === null ? null : pointedNow(asset)?.layer.guid ?? null;
    if (!d.step(calls, label, o)) return false;
    const now = asset === null || before === null ? null : pointedNow(asset);
    if (now && now.layer.guid !== before) point(nodeIn(now.tree, (l) => l.guid === before));
    return true;
  }
  function tap(r: RowRef, clicks: number, open: HierarchyOpenRows): void {
    if (r.kind === "unreadable") { d.say("这个节点是这一版读不了的：不合成、不能画、不能改；存的时候原样写回文件"); return; }
    if (r.kind === "background") { if (clicks === 1) toggleBackgroundDrawer(r.semantic, open); return; }   // 背景不是图层：不点着它，只展开 / 收起它的抽屉（颜色）
    const was = r.semantic === d.target() ? pointedNow(r.asset)?.layer.id : undefined;
    if (r.semantic !== d.target()) d.setTarget(r.semantic);
    if (r.kind !== "layer") { d.say(`画笔以后写进「${r.semantic}」这一张`); return; }
    if (was === r.layer.id) { if (clicks === 1) toggleDrawer(layerRow(r.semantic, r.layer.id), open); return; }   // 再点一次点着的那一个 = 展开 / 收起它的抽屉；连点的第二下不算（不然双击 = 开了又关）
    point(r.layer);
    d.say(r.layer.children ? `点着图层组「${r.layer.name}」：不能画在组上，要画点里面的图层` : `画笔以后画在「${r.layer.name}」这一层`);
  }
  function toggleDrawer(row: string, open: HierarchyOpenRows): void { if (!open.drawers.delete(row)) open.drawers.add(row); }
  /** 背景的抽屉一次只开一张画的（改颜色时照它认是哪一张）。 */
  function toggleBackgroundDrawer(semantic: string, open: HierarchyOpenRows): void {
    const row = backgroundRow(semantic);
    for (const x of [...open.drawers]) if (x.startsWith("b:") && x !== row) open.drawers.delete(x);
    toggleDrawer(row, open);
  }
  function command(id: string): void {
    if (id === CREATE) { d.runCreateCanvas(); return; }
    const asset = d.layerAsset(), p = asset === null ? null : pointedNow(asset);
    if (asset === null || !p) return;
    const semantic = d.target();
    if (id === ADD || id === ADD_GROUP) {
      const group = id === ADD_GROUP, noun = group ? GROUP_WORD : uiText("图层", "Layers"), name = newName(p.tree, noun), had = new Set(eachNode(p.tree).map((l) => l.id)), args = { asset, semantic, name, above: p.layer.id };
      if (!d.step([group ? { name: "paint.add_group", args } : { name: "paint.add_layer", args }], `新建${noun}`, { done: `新建了${noun}「${name}」` })) return;
      point(nodeIn(treeOf(asset, semantic), (l) => !had.has(l.id)));   // 点着新的那一个
      return;
    }
    const groups = p.groups, r: LayerRef = { kind: "layer", asset, semantic, layers: p.layers, layer: p.layer, groups, siblings: groups.at(-1)?.children ?? p.tree };
    if (id === PAINT_LAYERS_MERGE_DOWN) {
      const no = p.layer.children ? GROUP_NO_DOWN : MERGE_DOWN_WHY[paintLayerState(reader, asset, semantic, p.layer.id)?.mergeDown ?? "ok"];
      if (no) d.refuse(no); else mergeDown(r);
      return;
    }
    if (id !== REMOVE) return;
    if (!p.layer.children && p.layers.length <= 1) clearLayer(r); else removeLayer(r);
  }
  /** 点着的是不是它，或者在它里面（组）。 */
  const pointedWithin = (r: LayerRef): boolean => { const id = r.semantic === d.target() ? pointedNow(r.asset)?.layer.id : undefined; return id !== undefined && layerPath([r.layer], (n) => n.id === id) !== null; };
  /** 删掉一个图层、一个组（连里面的）：一步。删掉的里面有点着的那一个 = 点着同一级里它下面那一个（没有 = 上面那一个）；不是 = 点着的跟着原来那一层。 */
  function removeLayer(r: LayerRef): void {
    const within = pointedWithin(r), next = nextLayer(treeOf(r.asset, r.semantic), [...r.groups, r.layer]), noun = nounOf(r.layer);
    if (!step([{ name: "paint.remove_layer", args: ofLayer(r) }], `删掉${noun}`, { done: `删掉了${noun}「${r.layer.name}」` }) || !within) return;
    const left = treeOf(r.asset, r.semantic);
    if (!nodeIn(left, (l) => l.id === r.layer.id)) point(next ?? eachNode(left).find((l) => !l.children));   // 还在 = 命令自己说了做不了
  }
  /** 跑一条会让图层多出来、少掉的命令：一步。pick = 做成之后点着谁（null = 照旧点着原来那一个）。 */
  function stepPointing(asset: Guid, semantic: string, call: ApiCall, label: string, done: string, pick: (fresh: PaintLayerNode | undefined, now: readonly PaintLayerNode[], pointedId: number | null) => PaintLayerNode | null | undefined): void {
    const had = new Set(eachNode(treeOf(asset, semantic)).map((l) => l.id)), before = semantic === d.target() ? pointedNow(asset)?.layer.id ?? null : null;
    if (!d.step([call], label, { done }) || semantic !== d.target()) return;
    const now = treeOf(asset, semantic);
    point(pick(nodeIn(now, (l) => !had.has(l.id)), now, before) ?? nodeIn(now, (l) => l.id === before));
  }
  /** 解组：里面的提到组原来的位置。点着的就是这个组 = 点着原来在里面最上面的那个图层。 */
  function ungroup(r: LayerRef): void {
    const next = topLayerIn(r.layer) ?? nextLayer(treeOf(r.asset, r.semantic), [...r.groups, r.layer]);
    stepPointing(r.asset, r.semantic, { name: "paint.ungroup", args: ofGroup(r) }, "解组", `解散了图层组「${r.layer.name}」`, (_f, now, pointed) => (pointed === r.layer.id && next ? nodeIn(now, (l) => l.id === next.id) : null));
  }
  function mergeGroup(r: LayerRef): void {
    const within = pointedWithin(r);
    stepPointing(r.asset, r.semantic, { name: "paint.merge_group", args: ofGroup(r) }, "组合成一层", `图层组「${r.layer.name}」合成了一层`, (fresh) => (within ? fresh : null));
  }
  /** 展开一个组（移进去的东西看得见）。 */
  function unfold(guid: string): void { if (d.collapsed().includes(guid)) d.setCollapsed(d.collapsed().filter((g) => g !== guid)); }
  function moveInto(r: LayerRef, id: number): void {
    const group = nodeIn(treeOf(r.asset, r.semantic), (n) => n.id === id);
    if (group && step([{ name: "paint.move_into_group", args: { ...ofLayer(r), group: id } }], "移入组", { done: `${nounOf(r.layer)}「${r.layer.name}」移进了「${group.name}」` })) unfold(group.guid);
  }
  function moveOut(r: LayerRef): void {
    const from = r.groups.at(-1);
    if (from) step([{ name: "paint.move_out_of_group", args: ofLayer(r) }], "移出组", { done: `${nounOf(r.layer)}「${r.layer.name}」移出了「${from.name}」` });
  }
  /** 拖到别的一级：放进 onto（画那一行 = 最外面一级），排到从上往下数的第 before 个前面（null = 最下面）。 */
  function reparent(r: RowRef, onto: RowRef, before: number | null): void {
    if (r.kind !== "layer") return;
    const group = onto.kind === "layer" ? onto.layer : null, level = group ? group.children! : treeOf(r.asset, r.semantic), name = `${nounOf(r.layer)}「${r.layer.name}」`;
    const args = { ...ofLayer(r), to: before === null ? 0 : level.length - before, ...(group ? { into_group: group.id } : { to_outermost: true }) };
    step([{ name: "paint.move_layer", args }], group ? "移入组" : "移出组", { done: group ? `${name}移进了「${group.name}」` : `${name}移到了最外面一级` });
  }
  const ofLayer = (r: LayerRef) => ({ asset: r.asset, semantic: r.semantic, layer: r.layer.id });
  const ofGroup = (r: LayerRef) => ({ asset: r.asset, semantic: r.semantic, group: r.layer.id });
  function duplicateLayer(r: LayerRef): void {
    stepPointing(r.asset, r.semantic, { name: "paint.duplicate_layer", args: ofLayer(r) }, `复制${nounOf(r.layer)}`, `复制了${nounOf(r.layer)}「${r.layer.name}」`, (fresh) => fresh);
  }
  function clearLayer(r: LayerRef): void {
    if (paintLayerState(reader, r.asset, r.semantic, r.layer.id)?.blank) { d.refuse("这个图层是空白的"); return; }
    d.step([{ name: "paint.clear_layer", args: ofLayer(r) }], "清空图层", { done: `清空了图层「${r.layer.name}」` });
  }
  function mergeDown(r: LayerRef): void {
    const under = r.siblings[r.siblings.indexOf(r.layer) - 1];
    if (!under) return;
    stepPointing(r.asset, r.semantic, { name: "paint.merge_layer_down", args: ofLayer(r) }, "向下合并", `图层「${r.layer.name}」合进了「${under.name}」`, (_f, now, pointed) => (pointed === r.layer.id ? nodeIn(now, (l) => l.id === under.id) : null));
  }
  function mergeAll(r: LayerRef): void {
    const name = newName(treeOf(r.asset, r.semantic), uiText("合并", "Merge"));
    stepPointing(r.asset, r.semantic, { name: "paint.merge_all_to_new_layer", args: { asset: r.asset, semantic: r.semantic, name } }, "合并全部为新层", "已合并全部为新层（其他图层已隐藏）", (fresh) => fresh);
  }
  /** 按颜色拆分一个图层：开弹窗。确定之后点着的跟着：拆的就是点着的那一个 = 拆出来的最上面一个；不是 = 还是原来那一层。 */
  function splitLayer(r: LayerRef): void {
    const { asset, semantic, layers: had } = r, layer = r.layer.id, layerName = r.layer.name, at = had.findIndex((l) => l.id === r.layer.id);
    const edit = layerSplitEdit({ asset, semantic, layer, layerName, room: MAX_LAYERS - had.length + 1, colorsOf: (n) => paintLayerColors(reader, asset, semantic, layer, n) ?? [], naming: d.colorNaming, choices: splitChoices });
    if (typeof edit === "string") { d.refuse(edit); return; }
    const pointed = semantic === d.target() ? pointedNow(asset) : null;
    d.openDialog(edit, () => {
      if (!pointed) return;
      const now = paintLayers(reader, asset, semantic) ?? [];
      if (pointed.layer.id !== layer) { point(nodeIn(treeOf(asset, semantic), (l) => l.guid === pointed.layer.guid)); return; }
      point(now[at + now.length - had.length]);   // 拆出来的排在原来那一个的位置上，多出来几个就往上数几个
    });
  }
  function menu(r: RowRef, item: string, row: string, open: HierarchyOpenRows): void {
    if (r.kind === "background") { if (item === M_BG_COLOR) toggleBackgroundDrawer(r.semantic, open); return; }
    if (r.kind !== "layer") return;
    if (item === M_DRAWER) {   // 设置：这一行没点着 = 先点着它、展开它的抽屉；点着的 = 展开 / 收起
      if (r.semantic === d.target() && pointedNow(r.asset)?.layer.id === r.layer.id) { toggleDrawer(row, open); return; }
      if (r.semantic !== d.target()) d.setTarget(r.semantic);
      point(r.layer); open.drawers.add(row);
    }
    else if (item === M_DUPLICATE) duplicateLayer(r);
    else if (item === M_MERGE_DOWN) mergeDown(r);
    else if (item === M_MERGE_ALL) mergeAll(r);
    else if (item === M_CLEAR) clearLayer(r);
    else if (item === M_SPLIT) splitLayer(r);
    else if (item === M_REMOVE) removeLayer(r);
    else if (item === M_UNGROUP) ungroup(r);
    else if (item === M_MERGE_GROUP) mergeGroup(r);
    else if (item === M_MOVE_OUT) moveOut(r);
    else if (item.startsWith(M_INTO)) moveInto(r, Number(item.slice(M_INTO.length)));
    else if (item.startsWith(M_ADJUST)) {
      const kind = LAYER_ADJUSTMENTS.find((x) => M_ADJUST + x.id === item);
      if (kind) d.openDialog(layerAdjustEdit(kind, ofLayer(r), r.layer.name));
    }
  }
  /** 抽屉里改了一格：背景色 = 开着抽屉的那一张画；别的 = 点着的那个图层（图层的抽屉只开在它下面）。 */
  function set(key: string, value: OptionValue, open: HierarchyOpenRows): void {
    const asset = d.layerAsset();
    if (asset === null) return;
    if (key === BG_COLOR_KEY) {
      const row = [...open.drawers].find((x) => x.startsWith("b:")), semantic = row?.slice(2), bg = semantic === undefined ? null : paintBackground(reader, asset, semantic);
      if (!bg || typeof value !== "string" || value === bg.color) return;
      d.step([{ name: "paint.set_background", args: { asset, semantic: semantic!, color: value } }], "改背景色", { done: `背景色 ${value}` });
      return;
    }
    const layer = pointedNow(asset)?.layer;
    if (!layer) return;
    const noun = nounOf(layer);
    const change = (args: { readonly mode?: string; readonly opacity?: number; readonly clipping_mask?: boolean; readonly lock_alpha?: boolean }, label: string, done: string): void => { d.step([{ name: "paint.set_layer", args: { asset, semantic: d.target(), layer: layer.id, ...args } }], label, { done }); };
    if (key === REFERENCE_KEY && typeof value === "boolean" && !layer.children) {
      d.step([{ name: "paint.set_reference_layer", args: { asset, semantic: d.target(), ...(value ? { layer: layer.id } : {}) } }], value ? "设参考层" : "取消参考层", { done: value ? `「${layer.name}」是参考层了：油漆桶照这一层的线停` : "没有参考层了：油漆桶照点着的那一层停" });
      return;
    }
    const sw = SWITCHES.find((w) => w.key === key);
    if (key === "mode" && typeof value === "string" && value !== layer.mode) change({ mode: value }, `改${noun}的混合模式`, `${noun}「${layer.name}」的混合模式：${modeLabel(value)}`);
    else if (sw && typeof value === "boolean" && value !== layer[sw.of]) {
      const word = value ? uiText("开", "On") : uiText("关", "Off");
      change(sw.key === "clipping_mask" ? { clipping_mask: value } : { lock_alpha: value }, `${word}${noun}的${sw.def.label}`, `${noun}「${layer.name}」${word}了${sw.def.label}`);
    }
    else if (key === "opacity" && typeof value === "number") {
      const v = Math.max(0, Math.min(1, value));
      if (v !== layer.opacity) change({ opacity: v }, `改${noun}的不透明度`, `${noun}「${layer.name}」的不透明度 ${Math.round(v * 100)}%`);
    }
  }

  /** 藏着没有；背景还没有颜色（这之前存的画）也算藏着。 */
  const isHidden = (r: RowRef): boolean => {
    if (r.kind === "layer") return !r.layer.visible;
    const bg = r.kind === "background" ? paintBackground(reader, r.asset, r.semantic) : null;
    return bg !== null && !(bg.visible && bg.color !== null);
  };
  function hideCalls(r: RowRef, hide: boolean): readonly ApiCall[] {
    if (isHidden(r) === hide) return [];
    if (r.kind === "layer") return [{ name: "paint.set_layer", args: { ...ofLayer(r), visible: !hide } }];
    const bg = r.kind === "background" ? paintBackground(reader, r.asset, r.semantic) : null;
    return bg ? [{ name: "paint.set_background", args: { asset: r.asset, semantic: r.semantic, visible: !hide, ...(!hide && bg.color === null ? { color: NEW_IMAGE_BACKGROUND.color } : {}) } }] : [];   // 没有颜色的点开时明写白色一起交
  }
  /** 折得起来的每一行和它在视图里记的 GUID：每张画（图由材质带来的没有）、每个图层组。 */
  const foldable = (): { readonly row: string; readonly guid: string | null }[] => {
    const asset = d.layerAsset();
    return mappingOf(asset).flatMap((m) => [{ row: imageRow(m.name), guid: m.image }, ...(m.image === null ? [] : eachNode(treeOf(asset!, m.name)).filter((n) => n.children).map((n) => ({ row: layerRow(m.name, n.id), guid: n.guid })))]);
  };
  return openHierarchyControl<RowRef>({
    frame: () => ({ title: TITLE, minDragDepth: 1, options: [], help: HELP, search: null, ...head() }),
    top: nodes,
    changed: () => true,   // 图层改了不经 JSON 的变动，订阅不到；一页只有几张画、几十个图层，每次现排
    close() {},
    expansion: {   // 视图里记的是收着哪几张画、哪几个组（GUID），公共层要的是展开着哪些行：在这里换
      read() { const shut = new Set(d.collapsed()); return foldable().filter((x) => x.guid === null || !shut.has(x.guid)).map((x) => x.row); },
      write(rows) {
        const all = foldable().filter((x) => x.guid !== null), here = new Set(all.map((x) => x.guid)), shown = new Set(rows);
        d.setCollapsed([...d.collapsed().filter((x) => !here.has(x)), ...all.filter((x) => !shown.has(x.row)).map((x) => x.guid!)]);
      },
    },
    /** 换了定义、有一张画刚解开 = 整页的行都是新的，不闪。 */
    subject() { const asset = d.layerAsset(); return JSON.stringify([asset, asset === null ? [] : mappingOf(asset).filter((m) => m.image !== null && layersOf(asset, m) === null).map((m) => m.image)]); },
    everyRow() {
      const asset = d.layerAsset(), all = new Map<string, string | null>();
      if (asset === null) return null;
      for (const m of mappingOf(asset)) {
        const under = (ns: readonly PaintLayerNode[], up: string): void => { for (const n of ns) { const row = layerRow(m.name, n.id); all.set(row, up); under(n.children ?? [], row); } };
        all.set(imageRow(m.name), null);
        if (m.image !== null) under(treeOf(asset, m.name), imageRow(m.name));
      }
      return all;
    },
    words: { noun: (r) => (r.kind === "layer" ? nounOf(r.layer) : ""), one: uiText("这一层", "Current level") },
    switches: [EYE],
    isOn: isHidden,
    switchCalls: (refs, _id, hide) => refs.flatMap((r) => hideCalls(r, hide)),
    follows: (first, r) => first.kind === "layer" && r.kind === "layer",   // 从背景起手只开关背景；从图层起手不带上背景
    switched: (r, _id, hide) => (r.kind === "background" ? (hide ? "：没画的地方是洞" : "：没画的地方是背景色") : ""),
    others: (r) => (r.kind === "layer" ? r.siblings.filter((l) => l !== r.layer).map((layer) => ({ ...r, layer })) : []),
    renameCalls: (r, name) => (r.kind === "layer" ? [{ name: "paint.set_layer", args: { ...ofLayer(r), name } }] : []),
    moveCalls: (r, to) => (r.kind === "layer" ? [{ name: "paint.move_layer", args: { ...ofLayer(r), to: r.siblings.length - 1 - to } }] : []),   // 公共层从上往下数，命令从最底下数
    refuseDrop: (r, onto) => (onto.semantic !== r.semantic ? "图层只能在自己那张画里换位置" : onto.kind === "image" || (onto.kind === "layer" && onto.layer.children) ? null : "只有图层组里放得进东西"),
    /** 拖到组那一行上 = 画画的「移入组」（原来在组上面的落在最上，在下面的落在最下）；拖到画那一行上 = 最外面一级的最上面。 */
    dropOnto(r, onto, open) {
      if (r.kind !== "layer") return;
      if (onto.kind !== "layer") { const to = treeOf(r.asset, r.semantic).length - (r.groups.length ? 0 : 1); step([{ name: "paint.move_layer", args: { ...ofLayer(r), to, to_outermost: true } }], uiText("移到最上", "Move to top"), { done: `${nounOf(r.layer)}「${r.layer.name}」移到了最上` }); return; }
      if (r.groups.at(-1)?.id === onto.layer.id) { d.say(`已经在「${onto.layer.name}」里了`); return; }
      moveInto(r, onto.layer.id);
      open.expanded.add(layerRow(onto.semantic, onto.layer.id));
    },
    reparent(r, onto, before, open) { reparent(r, onto, before); if (onto.kind === "layer") open.expanded.add(layerRow(onto.semantic, onto.layer.id)); },
    tap: (r, how, open) => tap(r, how.clicks, open),
    menu, command, set,
    step, say: d.say, refuse: d.refuse,
  });
}
