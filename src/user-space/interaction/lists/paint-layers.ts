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
// 排法：一张 image 一行（第 0 层），它的图层排在下面（第 1 层），最上面的图层排在最前（照画画软件的图层面板）。图层不分组（第一期不露图层组）。
import type { AssetDoc, AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import { IMAGE_MAPPING, LAYER_BLEND_MODES, MAX_LAYERS, NEW_IMAGE_BACKGROUND, paintBackground, paintLayerColors, paintLayers, paintLayerState, paintUnreadableNodes, readImageMapping, readyPaintImage, type PaintLayer } from "../../../systems/paint/index.ts";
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
  /** 收着哪几张画（工作台的视图；image 的 GUID）。 */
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
const TITLE = "图层";
const HELP = "每张画最下面一行「背景」= 这张画自己的底：眼睛开着，没画的地方是背景色；关着，没画的地方是洞。点「背景」= 展开它的颜色。\n只在绘制模式里有这一页。现在这一层的定义里的每张画（image_mapping 的每一项）和它的图层；上面的图层盖在下面的上面。\n点一个图层 = 之后的笔画在这一层；再点一次 = 在它下面展开设置（混合模式、不透明度），再点收起。点一张画 = 画笔写进这一张；前面的小三角 = 收起、展开它的图层。眼睛 = 合成的时候露不露（按住往上下划 = 一次改几个；Alt+点 = 只显示这一层）；拖着换先后；一行的「…」（右键也是它）= 换先后、改名、复制、合并、调色、按颜色拆分、清空。";
const ADD = "paint_layers.add", REMOVE = "paint_layers.remove", CREATE = "paint_layers.create_canvas";
/** 页头的「向下合并」；Ctrl+E 也走它（窗开没开都行）。 */
export const PAINT_LAYERS_MERGE_DOWN = "paint_layers.merge_down";
/** 「…」里的几项的 id。 */
const M_DRAWER = "drawer", M_REMOVE = "remove", M_DUPLICATE = "duplicate", M_CLEAR = "clear", M_MERGE_DOWN = "merge_down", M_MERGE_ALL = "merge_all";
/** 调色的几项：M_ADJUST + 那一种的 id。 */
const M_ADJUST = "adjust:", M_SPLIT = "split";
const BG_COLOR: ColorOption = { kind: "color", label: "背景色", def: NEW_IMAGE_BACKGROUND.color, scope: "session" };
const BG_COLOR_KEY = "background_color", M_BG_COLOR = "background_color";
const OPACITY: NumberOption = { kind: "number", label: "不透明度", def: 1, min: 0, max: 1, step: 0.01, scope: "session", control: { name: "slider" } };
/** 混合模式给人看的名字，照画画软件。哪几种、什么先后 = 绘制系统的 LAYER_BLEND_MODES（这里没写到的露它自己的词）。 */
const MODE_LABEL: Readonly<Record<string, string>> = { "source-over": "正常", multiply: "正片叠底", screen: "滤色", overlay: "叠加", darken: "变暗", lighten: "变亮", "color-dodge": "颜色减淡", "color-burn": "颜色加深",
  "hard-light": "强光", "soft-light": "柔光", difference: "差值", exclusion: "排除" };
const modeLabel = (mode: string): string => MODE_LABEL[mode] ?? mode;
const MODE: EnumOption = { kind: "enum", label: "混合模式", def: "source-over", scope: "session", values: LAYER_BLEND_MODES.map((id) => ({ id, label: modeLabel(id) })) };
/** 一行上的短字里混合模式写几个字母，照画画软件的图层面板。 */
const MODE_INITIAL: Readonly<Record<string, string>> = { multiply: "M", screen: "S", overlay: "O", darken: "Da", lighten: "Li", "color-dodge": "CD", "color-burn": "CB", "hard-light": "HL", "soft-light": "SL", difference: "Df", exclusion: "Ex" };
/** 名字后面的短字：混合模式、不透明度，缺省的那一样不写；两样都是缺省 = 没有。 */
function layerTag(l: PaintLayer): ListRow["tag"] {
  const percent = `${Math.round(l.opacity * 100)}%`, text = [l.mode === "source-over" ? "" : MODE_INITIAL[l.mode] ?? l.mode, l.opacity === 1 ? "" : percent].filter((x) => x).join(" ");
  return text ? { text, label: `混合模式：${modeLabel(l.mode)}；不透明度 ${percent}` } : undefined;
}
/** 眼睛。开 = 藏起那一边（公共层的约定）。 */
const EYE: HierarchySwitch = { id: "eye", icon: ["visibility-hide", "visibility-show"], step: ["藏起来", "显示"], did: ["藏起了", "显示了"], solo: true, mode: { icon: "visibility-show", label: "点状态 = 显示 / 藏起（Alt+点 = 只显示这一层）" } };
/** 抽屉里的两个开关：字段的 key（= 命令的参数）、图层上的哪一格、声明。 */
const SWITCHES: readonly { readonly key: "clipping_mask" | "lock_alpha"; readonly of: "clippingMask" | "lockAlpha"; readonly def: BoolOption }[] = [
  { key: "clipping_mask", of: "clippingMask", def: { kind: "bool", label: "剪贴蒙版", def: false, scope: "session" } },
  { key: "lock_alpha", of: "lockAlpha", def: { kind: "bool", label: "锁定不透明度", def: false, scope: "session" } },
];
const MERGE_DOWN_WHY = { bottom: "下面没有图层了", belowNotLayer: "正下方不是图层", belowClipped: "下面的图层开着剪贴蒙版", blank: "这个图层是空白的" } as const;
const imageRow = (semantic: string): string => `i:${semantic}`;
const backgroundRow = (semantic: string): string => `b:${semantic}`;
const layerRow = (semantic: string, layer: number): string => `l:${layer}:${semantic}`;
const unreadableRow = (semantic: string, guid: string): string => `u:${guid}:${semantic}`;
/** 一行说的是谁。layers = 这张画的图层，从最底下到最上面；layer = 这一行是其中哪一个。 */
interface LayerRef { readonly kind: "layer"; readonly asset: Guid; readonly semantic: string; readonly layers: readonly PaintLayer[]; readonly layer: PaintLayer }
type RowRef = LayerRef | { readonly kind: "image" | "background" | "unreadable"; readonly asset: Guid; readonly semantic: string };
/** 新图层的名字：「图层 N」里没用过的最小的 N（从现有个数 + 1 起）。名字是人看的、可以改，程序不靠它认图层。 */
function newName(layers: readonly PaintLayer[], word = "图层"): string {
  const used = new Set(layers.map((l) => l.name));
  let n = layers.length + 1;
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
  /** 一张画下面的行：图层（最上面的在最前）、读不了的节点插在它们中间、最后是背景。 */
  function childrenOf(asset: Guid, semantic: string, layers: readonly PaintLayer[], here: string | null, open: HierarchyOpenRows): HierarchyNode<RowRef>[] {
    const out: HierarchyNode<RowRef>[] = [], unreadable = paintUnreadableNodes(reader, asset, semantic) ?? [], count = layers.length;
    const unreadableAt = (above: number): void => { for (let u = unreadable.length - 1; u >= 0; u--) if (unreadable[u].above === above) {   // 同一个位置上的几个：上面的在前
      const n = unreadable[u], id = unreadableRow(semantic, n.guid);
      out.push({ id, ref: { kind: "unreadable", asset, semantic }, thing: id, row: { label: `读不了的节点（${n.name || n.tag || "没有名字"}）`, icon: "help" }, marks: ["hidden"], hasChildren: false, children: () => [], rename: false, drag: false,
        place: { index: count - above, count }, reorder: false, menu: [] });   // 拖到它前面 = 排在它下面的图层的上面（内核挪图层只在图层之间换位置，和读不了的节点谁上谁下由内核定）
    } };
    unreadableAt(count);
    for (let i = count - 1; i >= 0; i--) { out.push(layerNode(asset, semantic, layers, i, here, open)); unreadableAt(i); }
    const bg = paintBackground(reader, asset, semantic);
    if (bg) {   // 背景那一行：这张画自己的背景（不是图层）
      const id = backgroundRow(semantic), on = bg.visible && bg.color !== null;
      out.push({ id, ref: { kind: "background", asset, semantic }, thing: id, row: { label: "背景" }, marks: on ? [] : ["hidden"], hasChildren: false, children: () => [], rename: false, drag: false, place: null, reorder: false, solo: false,
        status: { icon: on ? "visibility-show" : "visibility-hide", ...(on ? {} : { dim: true }), badges: [], now: on ? "显示着：没画的地方是背景色" : "关着：没画的地方是洞" },
        menu: [{ id: M_BG_COLOR, label: open.drawers.has(id) ? "收起颜色" : "颜色…", icon: "settings" }],
        drawer: () => [{ group: LIST_GROUP, key: BG_COLOR_KEY, def: BG_COLOR, value: bg.color ?? NEW_IMAGE_BACKGROUND.color }] });
    }
    return out;
  }
  function layerNode(asset: Guid, semantic: string, layers: readonly PaintLayer[], i: number, here: string | null, open: HierarchyOpenRows): HierarchyNode<RowRef> {
    const l = layers[i], id = layerRow(semantic, l.id), state = paintLayerState(reader, asset, semantic, l.id), tag = layerTag(l), marks: Exclude<ListMark, "fresh">[] = [];
    const full = layers.length >= MAX_LAYERS ? `一张画最多 ${MAX_LAYERS} 个图层` : null;
    if (id === here) marks.push("selected");
    if (!l.visible) marks.push("hidden");
    return { id, ref: { kind: "layer", asset, semantic, layers, layer: l }, thing: l.guid, row: { label: l.name, ...(tag ? { tag } : {}) }, marks, hasChildren: false, children: () => [], rename: true, drag: true,
      place: { index: layers.length - 1 - i, count: layers.length }, reorder: true,
      status: { icon: l.visible ? "visibility-show" : "visibility-hide", ...(l.visible ? {} : { dim: true }),
        badges: [...(l.clippingMask ? [{ icon: "badge-clip", corner: "bottom-left" as const }] : []), ...(l.lockAlpha ? [{ icon: "badge-lock", corner: "bottom-right" as const }] : [])],
        now: `${l.clippingMask ? "剪贴到下面第一个没开剪贴、显示着、不是空白的图层；" : ""}${l.lockAlpha ? "锁着不透明度（画笔只改已有像素的颜色，橡皮照擦）；" : ""}${l.visible ? "显示着" : "藏着（合成时不露）"}` },
      menuTop: [
        { id: M_DUPLICATE, label: "复制图层", icon: "copy", ...(full ? { disabled: full } : {}) },
        { id: M_DRAWER, label: open.drawers.has(id) ? "收起设置" : "设置（混合模式、剪贴蒙版…）", icon: "settings" },
      ],
      menu: [
        ...LAYER_ADJUSTMENTS.map((a, k) => ({ id: M_ADJUST + a.id, label: `${a.title}…`, ...(state?.blank ? { disabled: "这个图层是空白的" } : {}), ...(k === 0 ? { icon: "sliders", sectionBefore: "" } : {}) })),
        { id: M_MERGE_DOWN, label: "向下合并", icon: "merge-layer-down", sectionBefore: "", ...(state?.mergeDown ? { disabled: MERGE_DOWN_WHY[state.mergeDown] } : {}) },
        { id: M_MERGE_ALL, label: "合并全部为新层", icon: "merge-layers", ...(full ? { disabled: full } : {}) },
        { id: M_SPLIT, label: "按颜色拆分…", icon: "separate-colors", ...(full ? { disabled: full } : {}) },
        { id: M_CLEAR, label: "清空内容", icon: "clear-document", ...(state?.blank ? { disabled: "这个图层是空白的" } : {}) },
        { id: M_REMOVE, label: "删掉", icon: "trash-can", ...(layers.length <= 1 ? { disabled: "一张画至少留一个图层" } : {}) },
      ],
      drawer: (): readonly InteractionField[] => [{ group: LIST_GROUP, key: "mode", def: MODE, value: l.mode }, { group: LIST_GROUP, key: "opacity", def: OPACITY, value: l.opacity }, ...SWITCHES.map((w) => ({ group: LIST_GROUP, key: w.key, def: w.def, value: l[w.of] }))] };   // 抽屉：这个图层自己的设置
  }
  /** 没有行时的话、页头的命令钮。 */
  function head(): { readonly empty: string | null; readonly commands: readonly InteractionActionItem[] } {
    const asset = d.layerAsset();
    if (asset === null) return { empty: NO_SCENE, commands: [] };
    if (!mappingOf(asset).length) return { empty: d.canvas()?.why ?? "这一层还没有画布", commands: createCommand() };
    const target = d.target(), pointed = pointedNow(asset), noPainting = pointed === null ? `「${target}」这一项没有能改的画` : null;
    if (noPainting) { const c = createCommand(); if (c.length) return { empty: null, commands: c }; }   // paint target 那一项还没有画布：只放「创建画布…」
    const state = pointed && paintLayerState(reader, asset, target, pointed.layer.id), noDown = state?.mergeDown ? MERGE_DOWN_WHY[state.mergeDown] : null;
    const lone = pointed !== null && pointed.layers.length <= 1 ? state : null;   // 只剩一个图层：「删掉」变成「清空」（照画画软件）
    return { empty: null, commands: [
      { id: ADD, label: "新建图层", hint: "在点着的图层上面加一个空的图层", ...(noPainting ? { disabled: noPainting } : pointed!.layers.length >= MAX_LAYERS ? { disabled: `一张画最多 ${MAX_LAYERS} 个图层` } : {}) },
      { id: PAINT_LAYERS_MERGE_DOWN, label: "向下合并", hint: "点着的图层合进它下面那一个（Ctrl+E）", ...(noPainting ? { disabled: noPainting } : noDown ? { disabled: noDown } : {}) },
      lone ? { id: REMOVE, label: "清空", hint: "只剩一个图层：清空它的内容，图层留着", ...(lone.blank ? { disabled: "这个图层是空白的" } : {}) }
        : { id: REMOVE, label: "删掉", hint: "删掉点着的图层（连同画在上面的）", ...(noPainting ? { disabled: noPainting } : {}) },
    ] };
  }

  /** 点着这一个图层（不给 = 不动）。 */
  function point(l: PaintLayer | undefined): void { if (l && l.guid !== d.pointedGuid()) d.setPointed(l.guid); }
  /** 跑一步；之后点着的那一个图层还在 = 还点着它。没点过的（照最上面的）换了先后、上面多了一个之后「最上面」是另一个，这时才写明。 */
  function step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean {
    const asset = d.layerAsset(), before = asset === null ? null : pointedNow(asset)?.layer.guid ?? null;
    if (!d.step(calls, label, o)) return false;
    const now = asset === null || before === null ? null : pointedNow(asset);
    if (now && now.layer.guid !== before) point(now.layers.find((l) => l.guid === before));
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
    d.say(`画笔以后画在「${r.layer.name}」这一层`);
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
    if (id === ADD) {
      const name = newName(p.layers), had = new Set(p.layers.map((l) => l.id));
      if (!d.step([{ name: "paint.add_layer", args: { asset, semantic, name, above: p.layer.id } }], "新建图层", { done: `新建了图层「${name}」` })) return;
      point((paintLayers(reader, asset, semantic) ?? []).find((l) => !had.has(l.id)));   // 点着新的那一个
      return;
    }
    if (id === PAINT_LAYERS_MERGE_DOWN) {
      const no = paintLayerState(reader, asset, semantic, p.layer.id)?.mergeDown;
      if (no) d.refuse(MERGE_DOWN_WHY[no]); else mergeDown({ kind: "layer", asset, semantic, layers: p.layers, layer: p.layer });
      return;
    }
    if (id !== REMOVE) return;
    const r: LayerRef = { kind: "layer", asset, semantic, layers: p.layers, layer: p.layer };
    if (p.layers.length <= 1) clearLayer(r); else removeLayer(r);
  }
  /** 删掉一个图层：一步。删的是点着的那一个 = 点着它下面那一个（删的是最底下 = 新的最底下）；不是 = 点着的跟着原来那一层。 */
  function removeLayer(r: LayerRef): void {
    const pointed = r.semantic === d.target() && pointedNow(r.asset)?.layer.id === r.layer.id, i = r.layers.indexOf(r.layer);
    if (!step([{ name: "paint.remove_layer", args: { asset: r.asset, semantic: r.semantic, layer: r.layer.id } }], "删掉图层", { done: `删掉了图层「${r.layer.name}」` }) || !pointed) return;
    const left = paintLayers(reader, r.asset, r.semantic) ?? [];
    if (!left.some((l) => l.id === r.layer.id)) point(left[Math.max(0, i - 1)]);   // 还在 = 命令自己说了做不了
  }
  /** 跑一条会让图层多出来、少掉的命令：一步。pick = 做成之后点着谁（它的 id；null = 照旧点着原来那一层）。 */
  function stepPointing(asset: Guid, semantic: string, call: ApiCall, label: string, done: string, pick: (had: readonly PaintLayer[], now: readonly PaintLayer[], pointedId: number | null) => number | null): void {
    const had = paintLayers(reader, asset, semantic) ?? [], before = semantic === d.target() ? pointedNow(asset)?.layer.id ?? null : null;
    if (!d.step([call], label, { done }) || semantic !== d.target()) return;
    const now = paintLayers(reader, asset, semantic) ?? [], want = pick(had, now, before) ?? before;
    point(now.find((l) => l.id === want));
  }
  const ofLayer = (r: LayerRef) => ({ asset: r.asset, semantic: r.semantic, layer: r.layer.id });
  function duplicateLayer(r: LayerRef): void {
    stepPointing(r.asset, r.semantic, { name: "paint.duplicate_layer", args: ofLayer(r) }, "复制图层", `复制了图层「${r.layer.name}」`,
      (had, now) => now.find((l) => !had.some((x) => x.id === l.id))?.id ?? null);
  }
  function clearLayer(r: LayerRef): void {
    if (paintLayerState(reader, r.asset, r.semantic, r.layer.id)?.blank) { d.refuse("这个图层是空白的"); return; }
    d.step([{ name: "paint.clear_layer", args: ofLayer(r) }], "清空图层", { done: `清空了图层「${r.layer.name}」` });
  }
  function mergeDown(r: LayerRef): void {
    const under = r.layers[r.layers.indexOf(r.layer) - 1];
    if (!under) return;
    stepPointing(r.asset, r.semantic, { name: "paint.merge_layer_down", args: ofLayer(r) }, "向下合并", `图层「${r.layer.name}」合进了「${under.name}」`, (_had, _now, pointed) => (pointed === r.layer.id ? under.id : null));
  }
  function mergeAll(r: LayerRef): void {
    const name = newName(r.layers, "合并");
    stepPointing(r.asset, r.semantic, { name: "paint.merge_all_to_new_layer", args: { asset: r.asset, semantic: r.semantic, name } }, "合并全部为新层", "已合并全部为新层（其他图层已隐藏）", (had, now) => now.find((l) => !had.some((x) => x.id === l.id))?.id ?? null);
  }
  /** 按颜色拆分一个图层：开弹窗。确定之后点着的跟着：拆的就是点着的那一个 = 拆出来的最上面一个；不是 = 还是原来那一层。 */
  function splitLayer(r: LayerRef): void {
    const { asset, semantic, layers: had } = r, layer = r.layer.id, layerName = r.layer.name, at = had.indexOf(r.layer);
    const edit = layerSplitEdit({ asset, semantic, layer, layerName, room: MAX_LAYERS - had.length + 1, colorsOf: (n) => paintLayerColors(reader, asset, semantic, layer, n) ?? [], naming: d.colorNaming, choices: splitChoices });
    if (typeof edit === "string") { d.refuse(edit); return; }
    const pointed = semantic === d.target() ? pointedNow(asset) : null;
    d.openDialog(edit, () => {
      if (!pointed) return;
      const now = paintLayers(reader, asset, semantic) ?? [];
      if (pointed.index !== at) { point(now.find((l) => l.guid === pointed.layer.guid)); return; }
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
    const change = (args: { readonly mode?: string; readonly opacity?: number; readonly clipping_mask?: boolean; readonly lock_alpha?: boolean }, label: string, done: string): void => { d.step([{ name: "paint.set_layer", args: { asset, semantic: d.target(), layer: layer.id, ...args } }], label, { done }); };
    const sw = SWITCHES.find((w) => w.key === key);
    if (key === "mode" && typeof value === "string" && value !== layer.mode) change({ mode: value }, "改图层的混合模式", `图层「${layer.name}」的混合模式：${modeLabel(value)}`);
    else if (sw && typeof value === "boolean" && value !== layer[sw.of]) {
      const word = value ? "开" : "关";
      change(sw.key === "clipping_mask" ? { clipping_mask: value } : { lock_alpha: value }, `${word}图层的${sw.def.label}`, `图层「${layer.name}」${word}了${sw.def.label}`);
    }
    else if (key === "opacity" && typeof value === "number") {
      const v = Math.max(0, Math.min(1, value));
      if (v !== layer.opacity) change({ opacity: v }, "改图层的不透明度", `图层「${layer.name}」的不透明度 ${Math.round(v * 100)}%`);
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
  return openHierarchyControl<RowRef>({
    frame: () => ({ title: TITLE, minDragDepth: 1, options: [], help: HELP, search: null, ...head() }),
    top: nodes,
    changed: () => true,   // 图层改了不经 JSON 的变动，订阅不到；一页只有几张画、几十个图层，每次现排
    close() {},
    expansion: {   // 视图里记的是收着哪几张画，公共层要的是展开着哪些行：在这里换
      read() { const shut = new Set(d.collapsed()); return mappingOf(d.layerAsset()).filter((m) => m.image === null || !shut.has(m.image)).map((m) => imageRow(m.name)); },
      write(rows) {
        const images = mappingOf(d.layerAsset()).filter((m) => m.image !== null), here = new Set<string>(images.map((m) => m.image as string));
        d.setCollapsed([...d.collapsed().filter((x) => !here.has(x)), ...images.filter((m) => !rows.includes(imageRow(m.name))).map((m) => m.image as string)]);
      },
    },
    /** 换了定义、有一张画刚解开 = 整页的行都是新的，不闪。 */
    subject() { const asset = d.layerAsset(); return JSON.stringify([asset, asset === null ? [] : mappingOf(asset).filter((m) => m.image !== null && layersOf(asset, m) === null).map((m) => m.image)]); },
    everyRow() {
      const asset = d.layerAsset(), all = new Map<string, string | null>();
      if (asset === null) return null;
      for (const m of mappingOf(asset)) { all.set(imageRow(m.name), null); for (const l of layersOf(asset, m) ?? []) all.set(layerRow(m.name, l.id), imageRow(m.name)); }
      return all;
    },
    words: { noun: (r) => (r.kind === "layer" ? "图层" : ""), one: "这一层" },
    switches: [EYE],
    isOn: isHidden,
    switchCalls: (refs, _id, hide) => refs.flatMap((r) => hideCalls(r, hide)),
    follows: (first, r) => first.kind === "layer" && r.kind === "layer",   // 从背景起手只开关背景；从图层起手不带上背景
    switched: (r, _id, hide) => (r.kind === "background" ? (hide ? "：没画的地方是洞" : "：没画的地方是背景色") : ""),
    others: (r) => (r.kind === "layer" ? r.layers.filter((l) => l !== r.layer).map((layer) => ({ ...r, layer })) : []),
    renameCalls: (r, name) => (r.kind === "layer" ? [{ name: "paint.set_layer", args: { ...ofLayer(r), name } }] : []),
    moveCalls: (r, to) => (r.kind === "layer" ? [{ name: "paint.move_layer", args: { ...ofLayer(r), to: r.layers.length - 1 - to } }] : []),   // 公共层从上往下数，命令从最底下数
    refuseDrop: (r, onto) => (onto.kind === "image" && onto.semantic === r.semantic ? null : "图层只能在自己那张画里换先后"),
    reparent() {},   // 还没有图层组（第 4 刀）：refuseDrop 只放行自己那张画
    tap: (r, how, open) => tap(r, how.clicks, open),
    menu, command, set,
    step, say: d.say, refuse: d.refuse,
  });
}
