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
import { LIST_GROUP, LIST_RENAME, type InteractionActionItem, type ListAction, type ListDisplay, type ListMark, type ListRow } from "../ui-interface.ts";
import { pointedLayer } from "../pointed-layer.ts";
import { NO_SCENE } from "../../tools/base.ts";
import type { InteractionList } from "./list.ts";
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
  /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。 */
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
  step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean;
  say(text: string): void;
  refuse(text: string): void;
}
const TITLE = "图层";
const HELP = "每张画最下面一行「背景」= 这张画自己的底：眼睛开着，没画的地方是背景色；关着，没画的地方是洞。点「背景」= 展开它的颜色。\n只在绘制模式里有这一页。现在这一层的定义里的每张画（image_mapping 的每一项）和它的图层；上面的图层盖在下面的上面。\n点一个图层 = 之后的笔画在这一层；再点一次 = 在它下面展开设置（混合模式、不透明度），再点收起。点一张画 = 画笔写进这一张。眼睛 = 合成的时候露不露（按住往上下划 = 一次改几个；Alt+点 = 只显示这一层）；拖着、或者点着的那一行的「…」= 换先后、改名、复制、合并、调色、按颜色拆分、清空。";
const ADD = "paint_layers.add", REMOVE = "paint_layers.remove", CREATE = "paint_layers.create_canvas";
/** 页头的「向下合并」；Ctrl+E 也走它（窗开没开都行）。 */
export const PAINT_LAYERS_MERGE_DOWN = "paint_layers.merge_down";
/** 「…」里的几项的 id。 */
const M_UP = "up", M_DOWN = "down", M_TOP = "top", M_BOTTOM = "bottom", M_DRAWER = "drawer", M_REMOVE = "remove", M_DUPLICATE = "duplicate", M_CLEAR = "clear", M_MERGE_DOWN = "merge_down", M_MERGE_ALL = "merge_all";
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
/** 抽屉里的两个开关：字段的 key（= 命令的参数）、图层上的哪一格、声明。 */
const SWITCHES: readonly { readonly key: "clipping_mask" | "lock_alpha"; readonly of: "clippingMask" | "lockAlpha"; readonly def: BoolOption }[] = [
  { key: "clipping_mask", of: "clippingMask", def: { kind: "bool", label: "剪贴蒙版", def: false, scope: "session" } },
  { key: "lock_alpha", of: "lockAlpha", def: { kind: "bool", label: "锁定不透明度", def: false, scope: "session" } },
];
const MERGE_DOWN_WHY = { bottom: "下面没有图层了", belowNotLayer: "正下方不是图层", belowClipped: "下面的图层开着剪贴蒙版" } as const;
const imageRow = (semantic: string): string => `i:${semantic}`;
const backgroundRow = (semantic: string): string => `b:${semantic}`;
const layerRow = (semantic: string, layer: number): string => `l:${layer}:${semantic}`;
/** 读不了的节点那一行（parseRow 不认它：对着它的动作都不做）。 */
const UNREADABLE_ROW = "u:";
const unreadableRow = (semantic: string, guid: string): string => `${UNREADABLE_ROW}${guid}:${semantic}`;
type RowRef = { readonly kind: "image"; readonly semantic: string } | { readonly kind: "layer"; readonly semantic: string; readonly layer: number } | { readonly kind: "background"; readonly semantic: string };
function parseRow(id: string): RowRef | null {
  if (id.startsWith("i:")) return { kind: "image", semantic: id.slice(2) };
  if (id.startsWith("b:")) return { kind: "background", semantic: id.slice(2) };
  if (!id.startsWith("l:")) return null;
  const k = id.indexOf(":", 2), layer = Number(id.slice(2, k));
  return k < 0 || !Number.isInteger(layer) ? null : { kind: "layer", semantic: id.slice(k + 1), layer };
}
/** 新图层的名字：「图层 N」里没用过的最小的 N（从现有个数 + 1 起）。名字是人看的、可以改，程序不靠它认图层。 */
function newName(layers: readonly PaintLayer[], word = "图层"): string {
  const used = new Set(layers.map((l) => l.name));
  let n = layers.length + 1;
  while (used.has(`${word} ${n}`)) n++;
  return `${word} ${n}`;
}

export function openPaintLayersList(d: PaintLayersDeps): InteractionList {
  const { reader } = d;
  let open = false, shown: Omit<ListDisplay, "pages"> | null = null, shownJson = "", dirty = true;
  /** 点着的那一行下面的抽屉开没开（只在这扇窗里记着，不进文件）。点着别的图层 = 收起。 */
  let drawerOpen = false;
  /** 哪一张画的背景那一行的抽屉开着（语义的名字；只在这扇窗里记着）。null = 都收着。 */
  let bgDrawer: string | null = null;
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
    return c ? [{ id: CREATE, label: c.label, ...(c.icon ? { icon: c.icon } : {}), hint: "给这一层建一张画布（铺的方法、密度），和画笔起手时那一颗一样" }] : [];
  };

  function build(): Omit<ListDisplay, "pages"> {
    const page = (rows: readonly ListRow[], empty: string | null, commands: readonly InteractionActionItem[] = []): Omit<ListDisplay, "pages"> =>
      ({ title: TITLE, rows, minDragDepth: 1, options: [], help: HELP, search: null, empty, commands, statusModes: null });
    const asset = d.layerAsset();
    if (asset === null) return page([], NO_SCENE);
    const mapping = readImageMapping((reader.find(asset, []) as AssetDoc | undefined)?.[IMAGE_MAPPING]);
    if (!mapping.length) return page([], d.canvas()?.why ?? "这一层还没有画布", createCommand());
    const target = d.target(), pointed = pointedNow(asset), rows: ListRow[] = [];
    for (const m of mapping) {
      const layers = m.image === null ? null : paintLayers(reader, asset, m.name);
      const note = m.image === null ? "（图由材质带来）" : layers === null ? unfoldNote(m.image as Guid) : "";
      const marks: ListMark[] = m.name === target ? ["here"] : [];
      if (m.image === null) marks.push("hidden");
      rows.push({ id: imageRow(m.name), depth: 0, label: m.name + note, icon: "image", caret: null, marks, cells: [], rename: false, drag: false });
      if (!layers) continue;
      const unreadable = paintUnreadableNodes(reader, asset, m.name) ?? [];
      const unreadableAt = (above: number): void => { for (let u = unreadable.length - 1; u >= 0; u--) if (unreadable[u].above === above) {   // 同一个位置上的几个：上面的在前
        const n = unreadable[u];
        rows.push({ id: unreadableRow(m.name, n.guid), depth: 1, label: `读不了的节点（${n.name || n.tag || "没有名字"}）`, icon: "help", caret: null, marks: ["hidden"], cells: [], rename: false, drag: false });
      } };
      const full = layers.length >= MAX_LAYERS ? `一张画最多 ${MAX_LAYERS} 个图层` : null;
      unreadableAt(layers.length);
      for (let i = layers.length - 1; i >= 0; i--) {
        const l = layers[i], lm: ListMark[] = [], here = m.name === target && pointed !== null && pointed.index === i, state = paintLayerState(reader, asset, m.name, l.id);
        if (here) lm.push("selected");
        if (!l.visible) lm.push("hidden");
        const top = i === layers.length - 1, bottom = i === 0, tag = layerTag(l);
        rows.push({ id: layerRow(m.name, l.id), depth: 1, label: l.name, caret: null, marks: lm, rename: true, drag: true, cells: [], ...(tag ? { tag } : {}),
          status: { icon: l.visible ? "visibility-show" : "visibility-hide", ...(l.visible ? {} : { dim: true }),
            badges: [...(l.clippingMask ? [{ icon: "badge-clip", corner: "bottom-left" as const }] : []), ...(l.lockAlpha ? [{ icon: "badge-lock", corner: "bottom-right" as const }] : [])],
            label: `${l.clippingMask ? "剪贴到下面第一个没开剪贴、显示着、不是空白的图层；" : ""}${l.lockAlpha ? "锁着不透明度（画笔只改已有像素的颜色，橡皮照擦）；" : ""}${l.visible ? "显示着；点了 = 藏起来（合成时不露）" : "藏着；点了 = 显示"}；Alt+点 = 只显示这一层；按住往上下划 = 划过的都一样` },
          menu: [
            { id: LIST_RENAME, label: "改名", icon: "rename" },
            { id: M_DUPLICATE, label: "复制图层", icon: "copy", ...(full ? { disabled: full } : {}) },
            { id: M_DRAWER, label: here && drawerOpen ? "收起设置" : "设置（混合模式、剪贴蒙版…）", icon: "settings" },
            { id: M_UP, label: "上移", icon: "chevron-up", sectionBefore: "", ...(top ? { disabled: "已经在最上面" } : {}) },
            { id: M_DOWN, label: "下移", icon: "chevron-down", ...(bottom ? { disabled: "已经在最下面" } : {}) },
            { id: M_TOP, label: "移到最上", ...(top ? { disabled: "已经在最上面" } : {}) },
            { id: M_BOTTOM, label: "移到最下", ...(bottom ? { disabled: "已经在最下面" } : {}) },
            ...LAYER_ADJUSTMENTS.map((a, k) => ({ id: M_ADJUST + a.id, label: `${a.title}…`, ...(k === 0 ? { icon: "sliders", sectionBefore: "" } : {}) })),
            { id: M_MERGE_DOWN, label: "向下合并", icon: "merge-layer-down", sectionBefore: "", ...(state?.mergeDown ? { disabled: MERGE_DOWN_WHY[state.mergeDown] } : {}) },
            { id: M_MERGE_ALL, label: "合并全部为新层", icon: "merge-layers", ...(full ? { disabled: full } : {}) },
            { id: M_SPLIT, label: "按颜色拆分…", icon: "separate-colors", ...(full ? { disabled: full } : {}) },
            { id: M_CLEAR, label: "清空内容", icon: "clear-document", ...(state?.blank ? { disabled: "这个图层是空白的" } : {}) },
            { id: M_REMOVE, label: "删掉", icon: "trash-can", ...(layers.length <= 1 ? { disabled: "一张画至少留一个图层" } : {}) },
          ],
          ...(here && drawerOpen ? { drawer: [{ group: LIST_GROUP, key: "mode", def: MODE, value: l.mode }, { group: LIST_GROUP, key: "opacity", def: OPACITY, value: l.opacity }, ...SWITCHES.map((w) => ({ group: LIST_GROUP, key: w.key, def: w.def, value: l[w.of] }))] } : {}) });   // 抽屉：这个图层自己的设置
        unreadableAt(i);
      }
      // 背景那一行：这张画自己的背景（不是图层）
      const bg = paintBackground(reader, asset, m.name);
      if (bg) {
        const shown = bg.visible && bg.color !== null;
        rows.push({ id: backgroundRow(m.name), depth: 1, label: "背景", caret: null, marks: shown ? [] : ["hidden"], rename: false, drag: false, cells: [],
          status: { icon: shown ? "visibility-show" : "visibility-hide", ...(shown ? {} : { dim: true }), badges: [],
            label: shown ? "显示着：没画的地方是背景色；点了 = 关掉（没画的地方变成洞）" : "关着：没画的地方是洞；点了 = 显示背景色" },
          menu: [{ id: M_BG_COLOR, label: bgDrawer === m.name ? "收起颜色" : "颜色…", icon: "settings" }],
          ...(bgDrawer === m.name ? { drawer: [{ group: LIST_GROUP, key: BG_COLOR_KEY, def: BG_COLOR, value: bg.color ?? NEW_IMAGE_BACKGROUND.color }] } : {}) });
      }
    }
    const noPainting = pointed === null ? `「${target}」这一项没有能改的画` : null;
    if (noPainting) { const c = createCommand(); if (c.length) return page(rows, null, c); }   // paint target 那一项还没有画布：只放「创建画布…」
    const state = pointed && paintLayerState(reader, asset, target, pointed.layer.id), noDown = state?.mergeDown ? MERGE_DOWN_WHY[state.mergeDown] : null;
    const lone = pointed !== null && pointed.layers.length <= 1 ? state : null;   // 只剩一个图层：「删掉」变成「清空」（照画画软件）
    const commands: InteractionActionItem[] = [
      { id: ADD, label: "新建图层", hint: "在点着的图层上面加一个空的图层", ...(noPainting ? { disabled: noPainting } : pointed!.layers.length >= MAX_LAYERS ? { disabled: `一张画最多 ${MAX_LAYERS} 个图层` } : {}) },
      { id: PAINT_LAYERS_MERGE_DOWN, label: "向下合并", hint: "点着的图层合进它下面那一个（Ctrl+E）", ...(noPainting ? { disabled: noPainting } : noDown ? { disabled: noDown } : {}) },
      lone ? { id: REMOVE, label: "清空", hint: "只剩一个图层：清空它的内容，图层留着", ...(lone.blank ? { disabled: "这个图层是空白的" } : {}) }
        : { id: REMOVE, label: "删掉", hint: "删掉点着的图层（连同画在上面的）", ...(noPainting ? { disabled: noPainting } : {}) },
    ];
    return page(rows, null, commands);
  }

  /** 点着这一个图层（不给 = 不动）。 */
  function point(l: PaintLayer | undefined): void { if (l && l.guid !== d.pointedGuid()) d.setPointed(l.guid); }
  /** 跑一步；之后点着的那一个图层还在 = 还点着它。视图里已经是它的 GUID 就不用写；没点过的（照最上面的）这时写明，不然换了先后之后「最上面」是另一个。 */
  function stepKeeping(asset: Guid, calls: readonly ApiCall[], label: string, done: string): boolean {
    const before = pointedNow(asset)?.layer ?? null;
    if (!d.step(calls, label, { done })) return false;
    if (before) point((paintLayers(reader, asset, d.target()) ?? []).find((l) => l.guid === before.guid));
    return true;
  }
  /** 开关一张画的背景的眼睛：一步。背景还没有颜色（这之前存的画）= 点开时明写白色一起交。 */
  function toggleBackground(asset: Guid, semantic: string): void {
    const bg = paintBackground(reader, asset, semantic);
    if (!bg) return;
    const to = !(bg.visible && bg.color !== null);
    d.step([{ name: "paint.set_background", args: { asset, semantic, visible: to, ...(to && bg.color === null ? { color: NEW_IMAGE_BACKGROUND.color } : {}) } }], to ? "显示背景" : "关掉背景",
      { done: to ? "背景显示着：没画的地方是背景色" : "背景关着：没画的地方是洞" });
  }
  function tap(r: RowRef, clicks: number): void {
    const asset = d.layerAsset();
    if (asset === null) return;
    if (r.kind === "background") { if (clicks === 1) bgDrawer = bgDrawer === r.semantic ? null : r.semantic; return; }   // 背景不是图层：不点着它，只展开 / 收起它的抽屉（颜色）
    if (r.semantic !== d.target()) { d.setTarget(r.semantic); drawerOpen = false; }
    if (r.kind === "image") { d.say(`画笔以后写进「${r.semantic}」这一张`); return; }
    const layer = (paintLayers(reader, asset, r.semantic) ?? []).find((l) => l.id === r.layer);
    if (!layer) return;
    if (pointedNow(asset)?.layer.id === r.layer && r.semantic === d.target()) { if (clicks === 1) drawerOpen = !drawerOpen; return; }   // 连点的第二下不算（不然双击 = 开了又关）   // 再点一次点着的那一个 = 展开 / 收起它的抽屉
    drawerOpen = false;
    point(layer);
    d.say(`画笔以后画在「${layer.name}」这一层`);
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
      if (no) d.refuse(MERGE_DOWN_WHY[no]); else mergeDown(asset, { kind: "layer", semantic, layer: p.layer.id }, p.layer.name);
      return;
    }
    if (id === REMOVE && p.layers.length <= 1) { clearLayer(asset, { kind: "layer", semantic, layer: p.layer.id }, p.layer.name); return; }
    if (id === REMOVE) {
      if (!d.step([{ name: "paint.remove_layer", args: { asset, semantic, layer: p.layer.id } }], "删掉图层", { done: `删掉了图层「${p.layer.name}」` })) return;
      const left = paintLayers(reader, asset, semantic) ?? [];
      if (left.some((l) => l.id === p.layer.id)) return;   // 命令自己说了做不了
      point(left[Math.max(0, p.index - 1)]);   // 点着它下面那一个（删的是最底下 = 新的最底下）
    }
  }
  function drop(a: Extract<ListAction, { kind: "drop" }>, r: RowRef): void {
    const onto = parseRow(a.parent), bef = a.before === null ? null : parseRow(a.before), asset = d.layerAsset();
    if (r.kind !== "layer" || asset === null) return;
    if (!onto || onto.kind !== "image" || onto.semantic !== r.semantic || (bef && (bef.kind === "image" || bef.semantic !== r.semantic))) { d.refuse("图层只能在自己那张画里换先后"); return; }
    const layers = paintLayers(reader, asset, r.semantic);
    if (!layers) return;
    // 排的是从上往下（最上面的图层在最前）；命令的 to 从最底下数
    const shownOrder = [...layers].reverse().map((l) => l.id).filter((x) => x !== r.layer);
    // 落在读不了的节点那一行前面 = 排在它下面的图层的上面（内核挪图层只在图层之间换位置，和读不了的节点谁上谁下由内核定）
    const u = a.before !== null && a.before.startsWith(UNREADABLE_ROW) ? (paintUnreadableNodes(reader, asset, r.semantic) ?? []).find((n) => unreadableRow(r.semantic, n.guid) === a.before) : undefined;
    const below = u ? layers.slice(0, u.above).filter((l) => l.id !== r.layer).length : 0;
    const k = u ? shownOrder.length - below : bef && bef.kind === "layer" ? shownOrder.indexOf(bef.layer) : shownOrder.length;
    if (k < 0) return;
    shownOrder.splice(k, 0, r.layer);
    const to = shownOrder.length - 1 - shownOrder.indexOf(r.layer), from = layers.findIndex((l) => l.id === r.layer);
    if (to === from) return;
    moveTo(asset, r, to);
  }
  /** 把一个图层挪到第 to 个（从最底下数）：一步；点着的跟着原来那一层。拖、「…」里的上移下移都走这里。 */
  function moveTo(asset: Guid, r: Extract<RowRef, { kind: "layer" }>, to: number): void {
    const layers = paintLayers(reader, asset, r.semantic) ?? [], from = layers.findIndex((l) => l.id === r.layer);
    if (from < 0 || to < 0 || to >= layers.length || to === from) return;
    const call: ApiCall = { name: "paint.move_layer", args: { asset, semantic: r.semantic, layer: r.layer, to } }, done = `挪了图层「${layers[from].name}」`;
    if (r.semantic !== d.target()) d.step([call], "换图层的先后", { done }); else stepKeeping(asset, [call], "换图层的先后", done);
  }
  /** 删掉一个图层：一步。删的是点着的那一个 = 点着它下面那一个；不是 = 点着的跟着原来那一层。 */
  function removeLayer(asset: Guid, r: Extract<RowRef, { kind: "layer" }>): void {
    const layers = paintLayers(reader, asset, r.semantic) ?? [], i = layers.findIndex((l) => l.id === r.layer);
    if (i < 0) return;
    const call: ApiCall = { name: "paint.remove_layer", args: { asset, semantic: r.semantic, layer: r.layer } }, done = `删掉了图层「${layers[i].name}」`;
    const pointed = r.semantic === d.target() ? pointedNow(asset) : null;
    if (pointed && pointed.layer.id === r.layer) {
      if (!d.step([call], "删掉图层", { done })) return;
      const left = paintLayers(reader, asset, r.semantic) ?? [];
      if (left.some((l) => l.id === r.layer)) return;   // 命令自己说了做不了
      point(left[Math.max(0, i - 1)]); drawerOpen = false;
      return;
    }
    if (r.semantic === d.target()) stepKeeping(asset, [call], "删掉图层", done); else d.step([call], "删掉图层", { done });
  }
  /** 跑一条会让图层多出来、少掉的命令：一步。pick = 做成之后点着谁（它的 id；null = 照旧点着原来那一层）。 */
  function stepPointing(semantic: string, call: ApiCall, label: string, done: string, pick: (had: readonly PaintLayer[], now: readonly PaintLayer[], pointedId: number | null) => number | null): void {
    const asset = d.layerAsset()!, had = paintLayers(reader, asset, semantic) ?? [], before = semantic === d.target() ? pointedNow(asset)?.layer.id ?? null : null;
    if (!d.step([call], label, { done }) || semantic !== d.target()) return;
    const now = paintLayers(reader, asset, semantic) ?? [], want = pick(had, now, before) ?? before;
    if (want !== before) drawerOpen = false;
    point(now.find((l) => l.id === want));
  }
  function duplicateLayer(asset: Guid, r: Extract<RowRef, { kind: "layer" }>, name: string): void {
    stepPointing(r.semantic, { name: "paint.duplicate_layer", args: { asset, semantic: r.semantic, layer: r.layer } }, "复制图层", `复制了图层「${name}」`,
      (had, now) => now.find((l) => !had.some((x) => x.id === l.id))?.id ?? null);
  }
  function clearLayer(asset: Guid, r: Extract<RowRef, { kind: "layer" }>, name: string): void {
    if (paintLayerState(reader, asset, r.semantic, r.layer)?.blank) { d.refuse("这个图层是空白的"); return; }
    d.step([{ name: "paint.clear_layer", args: { asset, semantic: r.semantic, layer: r.layer } }], "清空图层", { done: `清空了图层「${name}」` });
  }
  function mergeDown(asset: Guid, r: Extract<RowRef, { kind: "layer" }>, name: string): void {
    const all = paintLayers(reader, asset, r.semantic) ?? [], under = all[all.findIndex((l) => l.id === r.layer) - 1];
    if (!under) return;
    stepPointing(r.semantic, { name: "paint.merge_layer_down", args: { asset, semantic: r.semantic, layer: r.layer } }, "向下合并", `图层「${name}」合进了「${under.name}」`, (_had, _now, pointed) => (pointed === r.layer ? under.id : null));
  }
  function mergeAll(asset: Guid, semantic: string): void {
    const name = newName(paintLayers(reader, asset, semantic) ?? [], "合并");
    stepPointing(semantic, { name: "paint.merge_all_to_new_layer", args: { asset, semantic, name } }, "合并全部为新层", "已合并全部为新层（其他图层已隐藏）", (had, now) => now.find((l) => !had.some((x) => x.id === l.id))?.id ?? null);
  }
  /** 按颜色拆分一个图层：开弹窗。确定之后点着的跟着：拆的就是点着的那一个 = 拆出来的最上面一个；不是 = 还是原来那一层。 */
  function splitLayer(asset: Guid, r: Extract<RowRef, { kind: "layer" }>, layerName: string): void {
    const { semantic, layer } = r, had = paintLayers(reader, asset, semantic) ?? [], at = had.findIndex((l) => l.id === layer);
    const edit = layerSplitEdit({ asset, semantic, layer, layerName, room: MAX_LAYERS - had.length + 1, colorsOf: (n) => paintLayerColors(reader, asset, semantic, layer, n) ?? [], naming: d.colorNaming, choices: splitChoices });
    if (typeof edit === "string") { d.refuse(edit); return; }
    const pointed = semantic === d.target() ? pointedNow(asset) : null;
    d.openDialog(edit, () => {
      dirty = true;
      if (!pointed) return;
      const now = paintLayers(reader, asset, semantic) ?? [];
      if (pointed.index !== at) { point(now.find((l) => l.guid === pointed.layer.guid)); return; }
      point(now[at + now.length - had.length]); drawerOpen = false;   // 拆出来的排在原来那一个的位置上，多出来几个就往上数几个
    });
  }
  /** 点了眼睛、划过几行的眼睛：都改成和第一行改完一样；Alt+点（单击）= 只显示这一层。一步。 */
  function status(rows: readonly string[], alt: boolean): void {
    const asset = d.layerAsset();
    if (asset === null) return;
    const head = rows.length ? parseRow(rows[0]) : null;
    if (head?.kind === "background") { toggleBackground(asset, head.semantic); return; }   // 从背景那一行起手 = 只开关背景（划过的图层不跟）
    const refs = rows.map(parseRow).filter((r): r is Extract<RowRef, { kind: "layer" }> => r?.kind === "layer");
    const find = (r: Extract<RowRef, { kind: "layer" }>) => (paintLayers(reader, asset, r.semantic) ?? []).find((l) => l.id === r.layer);
    const first = refs[0] && find(refs[0]);
    if (!first) return;
    const setV = (semantic: string, layer: number, visible: boolean): ApiCall => ({ name: "paint.set_layer", args: { asset, semantic, layer, visible } });
    if (alt && refs.length === 1) {   // solo：同一张画的别的图层都藏起；已经是只显示它 = 都显示
      const all = paintLayers(reader, asset, refs[0].semantic) ?? [], others = all.filter((l) => l.id !== first.id);
      if (!others.length) return;
      const solo = first.visible && others.every((l) => !l.visible);
      const calls = solo ? others.map((l) => setV(refs[0].semantic, l.id, true)) : [...others.filter((l) => l.visible).map((l) => setV(refs[0].semantic, l.id, false)), ...(first.visible ? [] : [setV(refs[0].semantic, first.id, true)])];
      if (calls.length) d.step(calls, solo ? "都显示" : "只显示这一层", { done: solo ? "别的图层都显示了" : `只显示图层「${first.name}」（再 Alt+点 = 都显示）` });
      return;
    }
    const to = !first.visible;
    const calls = refs.filter((r) => { const l = find(r); return l && l.visible !== to; }).map((r) => setV(r.semantic, r.layer, to));
    if (calls.length) d.step(calls, to ? "显示图层" : "藏起图层", { done: `${to ? "显示了" : "藏起了"}图层「${first.name}」${refs.length > 1 ? `等 ${refs.length} 个` : ""}` });
  }

  return {
    get open() { return open; },
    setOpen(on) { if (on !== open) { open = on; dirty = true; if (!on) { shown = null; shownJson = ""; } } },
    changed() {
      if (!open) { const c = dirty; dirty = false; return c; }
      const next = build(), json = JSON.stringify(next);   // 一页只有几张画、几十个图层：每次现排、和上次比（图层改了不经 JSON 的变动，订阅不到）
      if (json !== shownJson) { shown = next; shownJson = json; dirty = true; }
      const c = dirty; dirty = false; return c;
    },
    display() { if (!open) return null; if (!shown) { shown = build(); shownJson = JSON.stringify(shown); } return shown; },
    act(a: ListAction) {
      dirty = true;
      if (a.kind === "command") { command(a.command); return; }
      if (a.kind === "option" || a.kind === "page" || a.kind === "statusMode") return;
      if (a.kind === "status") { status(a.rows, a.alt); return; }
      if (a.kind === "tap" && a.row.startsWith(UNREADABLE_ROW)) { d.say("这个节点是这一版读不了的：不合成、不能画、不能改；存的时候原样写回文件"); return; }
      const r = parseRow(a.row), asset = d.layerAsset();
      if (!r || asset === null) return;
      if (a.kind === "tap") { tap(r, a.clicks); return; }
      if (a.kind === "drop") { drop(a, r); return; }
      if (r.kind === "background") { if (a.kind === "menu" && a.item === M_BG_COLOR) bgDrawer = bgDrawer === r.semantic ? null : r.semantic; return; }
      if (r.kind !== "layer") return;
      const layer = (paintLayers(reader, asset, r.semantic) ?? []).find((l) => l.id === r.layer);
      if (!layer) return;
      const set = (args: { readonly name?: string; readonly visible?: boolean }, label: string, done: string): void => {
        d.step([{ name: "paint.set_layer", args: { asset, semantic: r.semantic, layer: r.layer, ...args } }], label, { done });
      };
      if (a.kind === "menu") {
        const all = paintLayers(reader, asset, r.semantic) ?? [], i = all.findIndex((l) => l.id === r.layer);
        if (a.item === M_UP) moveTo(asset, r, i + 1);
        else if (a.item === M_DOWN) moveTo(asset, r, i - 1);
        else if (a.item === M_TOP) moveTo(asset, r, all.length - 1);
        else if (a.item === M_BOTTOM) moveTo(asset, r, 0);
        else if (a.item === M_DRAWER) {   // 设置：这一行没点着 = 先点着它、展开它的抽屉；点着的 = 展开 / 收起
          if (pointedNow(asset)?.layer.id === r.layer && r.semantic === d.target()) drawerOpen = !drawerOpen;
          else { if (r.semantic !== d.target()) d.setTarget(r.semantic); point(layer); drawerOpen = true; }
        }
        else if (a.item === M_DUPLICATE) duplicateLayer(asset, r, layer.name);
        else if (a.item === M_MERGE_DOWN) mergeDown(asset, r, layer.name);
        else if (a.item === M_MERGE_ALL) mergeAll(asset, r.semantic);
        else if (a.item === M_CLEAR) clearLayer(asset, r, layer.name);
        else if (a.item === M_SPLIT) splitLayer(asset, r, layer.name);
        else if (a.item.startsWith(M_ADJUST)) {
          const kind = LAYER_ADJUSTMENTS.find((x) => M_ADJUST + x.id === a.item);
          if (kind) d.openDialog(layerAdjustEdit(kind, { asset, semantic: r.semantic, layer: r.layer }, layer.name));
        }
        else if (a.item === M_REMOVE) removeLayer(asset, r);   // 「…」每一行都有（0.9.1）：删的是这一行的图层
        return;
      }
      if (a.kind === "rename") {
        const to = a.name.trim();
        if (!to) { d.refuse("图层的名字不能是空的"); return; }
        if (to !== layer.name) set({ name: to }, "改图层的名字", `图层改名叫「${to}」`);
      }
    },
    set(key: string, value: OptionValue) {
      dirty = true;
      const asset = d.layerAsset(), p = asset === null ? null : pointedNow(asset);
      if (key === BG_COLOR_KEY) {   // 背景那一行的抽屉里的颜色
        if (asset === null || bgDrawer === null || typeof value !== "string") return;
        const bg = paintBackground(reader, asset, bgDrawer);
        if (!bg || value === bg.color) return;
        d.step([{ name: "paint.set_background", args: { asset, semantic: bgDrawer, color: value } }], "改背景色", { done: `背景色 ${value}` });
        return;
      }
      if (key === "mode") {   // 抽屉里的混合模式
        if (asset === null || !p || typeof value !== "string" || value === p.layer.mode) return;
        d.step([{ name: "paint.set_layer", args: { asset, semantic: d.target(), layer: p.layer.id, mode: value } }], "改图层的混合模式", { done: `图层「${p.layer.name}」的混合模式：${modeLabel(value)}` });
        return;
      }
      const sw = SWITCHES.find((w) => w.key === key);   // 抽屉里的两个开关
      if (sw) {
        if (asset === null || !p || typeof value !== "boolean" || value === p.layer[sw.of]) return;
        const word = value ? "开" : "关";
        d.step([{ name: "paint.set_layer", args: { asset, semantic: d.target(), layer: p.layer.id, ...(sw.key === "clipping_mask" ? { clipping_mask: value } : { lock_alpha: value }) } }], `${word}图层的${sw.def.label}`, { done: `图层「${p.layer.name}」${word}了${sw.def.label}` });
        return;
      }
      if (key !== "opacity" || asset === null || !p || typeof value !== "number") return;
      const v = Math.max(0, Math.min(1, value));
      if (v === p.layer.opacity) return;
      d.step([{ name: "paint.set_layer", args: { asset, semantic: d.target(), layer: p.layer.id, opacity: v } }], "改图层的不透明度", { done: `图层「${p.layer.name}」的不透明度 ${Math.round(v * 100)}%` });
    },
    close() { open = false; shown = null; },
  };
}
