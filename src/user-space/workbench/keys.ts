// src/user-space/workbench/keys.ts —— 工作台登记的键（大刀第三十九刀登记了三个；施工单「第三十九刀」先做的第 2 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。都是 home = file、按编辑器场景分开记（scope = 编辑器场景的 GUID；user 1.717）。
// 第四个 tool_options（工具的选项）和 snap_lock（吸附锁钮）2026-12-02 拆进配置的配置组（UX 表第 35 件，./config-groups.ts）。
// 加键要先报统筹（施工单「停下来问」那一条）。
// 2026-12-10（画风工单第 1 刀）：视图、AppState 的键分进子模块，每个子模块自己的号（文件末尾）。
// 2026-12-10（画风工单第 3 刀，Claude Opus 5.5）：视图多一个子模块 xray（键 xray）。
import type { WorkbenchKey, WorkbenchSubmodule } from "./index.ts";
import { version } from "../../backward-compatibility/index.ts";
import { CONFIG_GROUPS } from "./config-groups.ts";
import { asin, atan2, hypot, tan } from "../../utilities/exact-math/index.ts";
import { isStoredLook, isLookPreset, isPixelPreset, type StoredLook, type LookPreset, type PixelPreset } from "../../look/check.ts";

/** 编辑器相机（user 1.699：是工作台的东西、按编辑器场景各记一份）。长度单位米、角度弧度；target = 看着的那一点，half_h = 那个深度上视野的半高。 */
export interface EditorCamera {
  readonly target: readonly [number, number, number];
  readonly yaw: number;
  readonly pitch: number;
  readonly half_h: number;
  readonly projection: "persp" | "ortho";
  /** 竖直视场角，真相就是这一格。人动了画风的那一刻换成画风推荐的（src/user-space/interaction/look-camera.ts）；打开文件照这里存着的。 */
  readonly fov_y: number;
}
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isCamera = (v: unknown): v is EditorCamera => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const c = v as Record<string, unknown>, t = c.target;
  return Array.isArray(t) && t.length === 3 && t.every(finite) && finite(c.yaw) && finite(c.pitch) && finite(c.half_h) && (c.half_h as number) > 0
    && (c.projection === "persp" || c.projection === "ortho") && finite(c.fov_y) && (c.fov_y as number) > 0 && (c.fov_y as number) < Math.PI;
};
/** 一开始的相机：从 (+x, −y, +z) 那一侧斜看原点（方向、视场角同开发页 scripts/engine-view/main.ts）；Z 朝上。 */
const DIR = { x: 0.9, y: -1.4, z: 1.0 }, FOV = (45 * Math.PI) / 180;
export const EDITOR_CAMERA: WorkbenchKey<EditorCamera> = Object.freeze({
  name: "editor_camera", home: "file",
  initial: Object.freeze({ target: Object.freeze([0, 0, 0]) as readonly [number, number, number], yaw: atan2(DIR.y, DIR.x), pitch: asin(DIR.z / hypot(DIR.x, DIR.y, DIR.z)), half_h: tan(FOV / 2) * 4, projection: "persp", fov_y: FOV }),
  check: isCamera,
});
/** 当前工具（工具的 id；认不认识归底座：底座不认识的 id，装配的那一处不递过去）。 */
export const TOOL: WorkbenchKey<string> = Object.freeze({
  name: "tool", home: "file", initial: "select",
  check: (v: unknown): v is string => typeof v === "string" && v.length > 0,
});
/** 编辑模式：工具栏照它挑格子、工具选项照它露不露（when.mode）。freeform = 自由建模；paint = 绘制（绘制工单第 22 刀，2026-12-12；mode 子模块 1.1.0）。 */
export type EditMode = "freeform" | "paint";
export const EDIT_MODES: readonly EditMode[] = Object.freeze(["freeform", "paint"]);
export const MODE: WorkbenchKey<EditMode> = Object.freeze({
  name: "mode", home: "file", initial: "freeform",
  check: (v: unknown): v is EditMode => (EDIT_MODES as readonly unknown[]).includes(v),
});
/** 现在在哪一层（上岸表第 125 件，user 2026-12-01：进工作台的【视图】）：从根下来的一串部件的 guid，[] = 根这一层。按编辑器场景各记一份。
 *  不在工件里、不走核心撤销；路可以断（撤销把那一层撤没了）：存着的不改，读的只有一处 = src/user-space/interaction/active-path.ts
 *  （存着的路上走得通的最长一段；2026-12-14 起，别处不读这一格的值）。 */
export const ACTIVE_PATH: WorkbenchKey<readonly string[]> = Object.freeze({
  name: "active_path", home: "file", initial: Object.freeze([]) as readonly string[],
  check: (v: unknown): v is readonly string[] => Array.isArray(v) && v.every((x) => typeof x === "string" && x !== ""),
});
/** 层级窗口里展开着哪些行（行的 id：一份部件 = "p:" + 从根下来的部件 GUID 用 / 连，根 = "p:"；合起来的几份 = "x:" + 父亲的路径 + "|" + 定义的 GUID）。按编辑器场景各记一份。
 *  user 2026-12-07：跟着文件走、存进工作台的视图（「可以，顺便这种数据版本错误丢了就丢了，不敏感」）；路可以断（那一份删掉了）：存着的不改，排行的时候用不上就不用。 */
export const HIERARCHY_EXPANDED: WorkbenchKey<readonly string[]> = Object.freeze({
  name: "hierarchy_expanded", home: "file", initial: Object.freeze(["p:"]) as readonly string[],
  check: (v: unknown): v is readonly string[] => Array.isArray(v) && v.every((x) => typeof x === "string"),
});
/** 层级窗口里同一个定义摆了几份要不要合成一行（×N）。按编辑器场景各记一份。user 2026-12-07 同上。 */
export const HIERARCHY_MERGED: WorkbenchKey<boolean> = Object.freeze({
  name: "hierarchy_merged", home: "file", initial: true,
  check: (v: unknown): v is boolean => typeof v === "boolean",
});
/** 一扇浮窗现在的样子（大纲窗、物件设置窗口、参考窗）。left / top / width / height = CSS 像素、视口坐标；没有 = 没摆过（开的时候照默认的位置）。
 *  own = 这扇窗自己的几样，名字和意思归这扇窗：大纲窗 = 开着哪一页（page）；参考窗 = 收没收成小图标（minimized）、打码的档位（low_res）和样子（low_res_mode）。 */
export interface FloatWindowState {
  readonly open: boolean;
  readonly left?: number;
  readonly top?: number;
  readonly width?: number;
  readonly height?: number;
  readonly own?: Readonly<Record<string, string | number | boolean>>;
}
const isFloatWindowState = (v: unknown): v is FloatWindowState => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some((k) => !["open", "left", "top", "width", "height", "own"].includes(k))) return false;
  if (typeof o.open !== "boolean") return false;
  if ((["left", "top", "width", "height"] as const).some((k) => k in o && !finite(o[k]))) return false;
  if ("own" in o) {
    const own = o.own;
    if (own === null || typeof own !== "object" || Array.isArray(own)) return false;
    if (Object.values(own).some((x) => typeof x !== "string" && typeof x !== "boolean" && !finite(x))) return false;
  }
  return true;
};
/** 浮窗开没开、摆在哪（2026-12-09，Claude Opus 5.5；user 12-09：「weebpaint是怎么样的，也许跟文件，然后我们的库本来就需要有自动放回视口的功能」，
 *  统筹照 WeebPaint「一个作品就是一张桌面」定成跟文件走、住视图）。按窗各记一份：scope = 那扇窗开关的动作名（window.hierarchy、window.object、window.reference）。
 *  只有交互内核写：存的是眼前的样子（小屏打开被钳回视口之后又存 = 存钳过的）。打开文件时照它灌回去，不算改过。 */
export const FLOAT_WINDOW: WorkbenchKey<FloatWindowState> = Object.freeze({
  name: "float_window", home: "file", initial: Object.freeze({ open: false }),
  check: isFloatWindowState,
});
/** 画风（画风工单第 2 刀，2026-12-10；设计 = ai-docs/20261209-look-axes-design.md 第三节）：七条轴的值，按编辑器场景各记一份（像编辑器相机；Blender 里画风也是每个视口各一份）。
 *  文件里只存轴的值，不存画风的名字、不记来自入口树的哪片叶子（user 12-09「数据上不存大类，只存几条轴」）。一开始 = 线稿。
 *  2026-12-10 起存的是 StoredLook（src/look/stored.ts）：多一个设备的名字，设备填的七块不写 = 跟设备（user 12-10「我们存的就是这个设备的名字」）；
 *  总接线每帧照设备表填满（resolvedLook）再交给渲染引擎，引擎只认轴。
 *  2026-12-14 起画风模板也存名字（preset），模板填的几格不写 = 跟模板（user 12-14「如果你选了某个模板…是会跟着更新一起动的」）；一开始 = 跟「线稿」这个模板。 */
export const LOOK: WorkbenchKey<StoredLook> = Object.freeze({
  name: "look", home: "file", initial: Object.freeze({ preset: "sketch" }) as StoredLook,
  check: isStoredLook,
});
/** 用户存的画风（名字 + 一份轴的值），整份文件一份、不按编辑器场景分（user 12-09「用户可以存preset，先跟着文件吧」）。按存的先后排；界面按名字排。 */
export const LOOK_PRESETS: WorkbenchKey<readonly LookPreset[]> = Object.freeze({
  name: "look_presets", home: "file", initial: Object.freeze([]) as readonly LookPreset[],
  check: (v: unknown): v is readonly LookPreset[] => Array.isArray(v) && v.every(isLookPreset),
});
/** 用户存的分辨率（名字 + 像素那一块），整份文件一份，和「我存的画风」同一种存法（user 12-15「分辨率应该也能自己设置和保存预设（参考画风预设保存的格式）」）。按存的先后排。 */
export const PIXEL_PRESETS: WorkbenchKey<readonly PixelPreset[]> = Object.freeze({
  name: "pixel_presets", home: "file", initial: Object.freeze([]) as readonly PixelPreset[],
  check: (v: unknown): v is readonly PixelPreset[] => Array.isArray(v) && v.every(isPixelPreset),
});
/** X 光（画风工单第 3 刀，2026-12-10）：开着 = 被挡住的边也画出来（淡的）。和画风正交（user 12-09「x ray又是一个正交的」），所以不在画风的值里、自己一个子模块。
 *  按编辑器场景各记一份（像编辑器相机）；跟着文件走。开关 = 右上角的 X 光钮、Alt+Z（动作 view.xray）。 */
/** 全屏（2026-12-14，user：「所有的屏幕全屏的时候都要有框。然后全屏和屏幕画风正交，就是不会破坏预设」）：开着 = 模拟屏幕铺满窗口（一个画面像素照屏幕自己的大小），
 *  窗口四边一圈框照这块屏自己的壳；关着 = 屏幕模板写的固定分辨率。不进画风（换它画风那一格不变成「自定义」）；按编辑器场景各记一份，跟着文件走。 */
/** 叠加层（Overlays，名字照 Blender 视口右上那颗钮；Unity 叫 Gizmos）（2026-12-14，user：「我建议是显示编辑线和轴之类的先做同一个开关，正交，放渲染里面，这样预览效果方便」
 *  「编辑的线框选区gizmos都可以关，类似Unity和blender的那个开关，名字也取得一样」）：关 = 编辑线、点、选中的标记、把手（gizmo）、吸附的标记、网格和三色轴都不画，只看画风画出来的样子
 *  （画风自己的线照画）；= 只看成品的那一颗。它和模式、X 光各管哪几族 = src/user-space/interaction/edit-aids.ts 的表。按编辑器场景各记一份，跟着文件走。 */
export const SHOW_OVERLAYS: WorkbenchKey<boolean> = Object.freeze({
  name: "overlays", home: "file", initial: true,
  check: (v: unknown): v is boolean => typeof v === "boolean",
});
/** 编辑辅助的两组在像素化的画面里照哪一档画（接口工单第 9 刀，2026-12-16；user「然后就是分像素化和不像素化，然后像素化里面分量化和不量化」）：把手（连同吸附点、锁轴线）一格，点线面（编辑线、点、选中的、预选和拾取、外框）一格。
 *  auto = 照这块屏定（规矩在画风的函数 src/look/ux/answer.ts）。哪个词归哪一组 = src/user-space/interaction/edit-aids.ts。按编辑器场景各记一份，跟着文件走。 */
export type EditAidTier = "auto" | "unpixelated" | "pixelated" | "pixelated_quantized";
const isTier = (v: unknown): v is EditAidTier => v === "auto" || v === "unpixelated" || v === "pixelated" || v === "pixelated_quantized";
export const GIZMO_TIER: WorkbenchKey<EditAidTier> = Object.freeze({ name: "gizmo_tier", home: "file", initial: "auto", check: isTier });
export const ELEMENT_TIER: WorkbenchKey<EditAidTier> = Object.freeze({ name: "element_tier", home: "file", initial: "auto", check: isTier });
/** 网格和坐标轴与面一样深（贴着面）时谁画在前面（user 2026-12-16「优先面遮挡网格，如果深度一样的话。其实我是想这个可以配置」）。真的在面后面的照旧被挡住。 */
export type GridCoplanar = "faces" | "grid";
export const GRID_COPLANAR: WorkbenchKey<GridCoplanar> = Object.freeze({ name: "grid_coplanar", home: "file", initial: "faces", check: (v: unknown): v is GridCoplanar => v === "faces" || v === "grid" });
export const SCREEN_FILL: WorkbenchKey<boolean> = Object.freeze({
  name: "screen_fill", home: "file", initial: false,
  check: (v: unknown): v is boolean => typeof v === "boolean",
});
/** 色阶量化曲线（2026-12-15 从画风里搬出来，屏幕和画风工单第 56 件；user 12-15「色阶量化曲线 我说了这个不进画风，是和内容有关的调整」）：
 *  量化之前对亮度做的伽马（1 = 不动）；"auto"（每一帧照画面挑）2026-12-16 退役（第 85 件；user：「那么先不要自动」），存着它的这一格照默认；和全屏一样是视图里和画风正交的一格，按编辑器场景各记一份、跟着文件走。 */
export const QUANT_CURVE: WorkbenchKey<number> = Object.freeze({
  name: "quant_curve", home: "file", initial: 1,
  check: (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0,
});
export const XRAY: WorkbenchKey<boolean> = Object.freeze({
  name: "xray", home: "file", initial: false,
  check: (v: unknown): v is boolean => typeof v === "boolean",
});
/** paint target（绘制工单第 22 刀，2026-12-12；名字 = 用语规范 B14，user 12-12 定）：画笔这一下写进的那一个 image_mapping 的项，按项的名字指（项里换了 image，target 不变）。
 *  按编辑器场景各记一份（像「现在在哪一层」）；跟着文件走。一开始 = color（第一期唯一的语义）。这一层的定义里没有这一项 = 存着的不改，顶栏照「没有这一项」说。
 *  名字的规矩照 image_mapping 的项：不空的字符串（项的名字里能写什么归绘制系统，这里不多查）。 */
export const PAINT_TARGET: WorkbenchKey<string> = Object.freeze({
  name: "paint_target", home: "file", initial: "color",
  check: (v: unknown): v is string => typeof v === "string" && v !== "",
});
/** 点着的图层（绘制工单第 33 刀，2026-12-14）：画笔落在 paint target 那张 image 的哪一个图层 = 那个图层的 GUID（存进文件的身份，画画内核发的）；null = 最上面的那一个。
 *  按编辑器场景各记一份，和 paint target 同一个子模块；跟着文件走、不进撤销。撤销、脚本挪了图层，点着的还是原来那一层。
 *  这张画里没有这个图层（删了、换了一张画）= 照最上面的那一个，存着的不改（它回来了又是它）。点了哪一行、新建、删之后点着哪一层，归大纲窗的图层页（interaction/lists/paint-layers.ts）。
 *  层次控件工单第 3 刀（2026-12-17，Claude Opus 5.5）之前存的是位置（键 paint_layer，退役了、不读、不转换）。 */
export const PAINT_LAYER_GUID: WorkbenchKey<string | null> = Object.freeze({
  name: "paint_layer_guid", home: "file", initial: null,
  check: (v: unknown): v is string | null => v === null || (typeof v === "string" && v !== ""),
});
/** 大纲窗的图层页里收着哪几张画（image 的 GUID；一张 image 只归一个定义，所以不用另记是哪个物体的）。没写着的 = 展开着，新的画一开始就展开。
 *  按编辑器场景各记一份，跟着文件走、不进撤销，同层级窗口的「展开着哪些行」。画没了 = 存着的不改，用不上就不用。图层组（层次控件工单第 4 刀）折没折也记在这里（组的 GUID）。
 *  2026-12-17，Claude Opus 5.5，层次控件工单第 2 刀。 */
export const PAINT_LAYERS_COLLAPSED: WorkbenchKey<readonly string[]> = Object.freeze({
  name: "paint_layers_collapsed", home: "file", initial: Object.freeze([]) as readonly string[],
  check: (v: unknown): v is readonly string[] => Array.isArray(v) && v.every((x) => typeof x === "string" && x !== ""),
});
/** 视图的子模块（画风工单第 1 刀，2026-12-10，Claude Fable 5.2）：一组一起升号的键，每个子模块自己的号。
 *  往视图加键 = 加进一个子模块、升那个子模块的 minor；互不相干、会各自变样子的东西各开一个子模块（一个子模块的版本不对只拒读这一个）。 */
const VIEW_SUBMODULES: readonly WorkbenchSubmodule[] = Object.freeze([
  { name: "camera", version: version(2, 0, 0), keys: [EDITOR_CAMERA] },   // 2.0.0（2026-12-11，改名施工）：里面的名字照用语规范换过，没有转换（user 12-11 批的 major）：half_h、fov_y
  { name: "active_path", version: version(1, 0, 0), keys: [ACTIVE_PATH] },
  { name: "hierarchy", version: version(1, 0, 0), keys: [HIERARCHY_EXPANDED, HIERARCHY_MERGED] },   // 层级窗口：展开着哪些、合不合成一行
  { name: "float_windows", version: version(2, 0, 0), keys: [FLOAT_WINDOW] },   // 2.0.0（2026-12-11，改名施工）：里面的名字照用语规范换过，没有转换（user 12-11 批的 major）：参考窗自己的 low_res、low_res_mode
  { name: "look", version: version(2, 24, 0), keys: [LOOK, LOOK_PRESETS, PIXEL_PRESETS] },   // 2.24.0（2026-12-17，渲染精确性第八节）：摄像机那一格的 fov_y 改名 fov_y_recommendation（推荐的；真相是 camera 子模块的 fov_y）。它在一格值的里面，改名表够不到：老名字的那一格不理、说一句。 2.23.0（2026-12-16，屏幕和画风工单第 99、100 件）：多一格摄像机 camera（fov_y 竖直视场角，弧度）；不写 = 照屏幕推荐的。 2.22.0（2026-12-16，接口工单第 6 刀）：选中的那一套 marks 的 faces（涂 / 染 / 只亮边）退役，改由画风的函数答（src/look/ux/answer.ts）；老文件里写着的不理。 2.21.0（2026-12-16，屏幕和画风工单第 85 件）：屏幕的色板 palette 带影子表（{ colors, shadows }）；2.20.0 存的一串颜色照读 = 没有影子表。 2.20.0（2026-12-16，屏幕和画风工单第 82 件）：lighting 拆成 light（光源，环境预设填）和 shading（面的着色，渲染策略填），多 render_strategy（渲染策略的名字；写了它 = shading、line 不写就跟它）；2.19.0 存的 lighting 读的时候不理、存的时候不写，说一句。 2.19.0（2026-12-15，屏幕和画风工单第 74 件）：色板从画风的 color 搬到屏幕填的一块 palette（老文件 color 里的 palette 读的时候不理、存的时候不写，说一句）；多 theme_preset（主题色预设；不写 = 选中的那一套跟环境推荐的，2.18.0 的程序就是这样）。 2.18.0（2026-12-15）：多一个键 pixel_presets（我存的分辨率）。2.17.0（2026-12-15）：屏幕多一块四角暗 vignette（屏自己的压暗）；带背光液晶、辉光里的那一格退役（读的时候不理）。2.16.0（2026-12-15，平滑工单第 6 刀）：像素描边的 crease_deg（结构线的角度）退役，结构线只看 evaluated sharp_edge；老文件里写着的不理。 2.15.0（2026-12-15，屏幕和画风工单第 50 件）：有画风模板或环境预设时，光照、表面、环境、线、选中的那一套、颜色这几格只写改了的参数，叠在跟的那一份上（种类不同 = 整格）；2.14.0 存的整格照样读（整格也是一种「改了的参数」）。2.14.0（2026-12-15，屏幕和画风工单第 58 件）：线稿多一格 color（线的颜色；不写 = #2a2a2a，2.13.0 的程序画的就是它）。2.13.0（2026-12-15，屏幕和画风工单第 56 件）：颜色那一格的 curve（色阶量化曲线）退役，搬到视图的子模块 quant_curve（不进画风，user：「是和内容有关的调整」）；2.12.0 存的 curve 读的时候不理、存的时候不写。2.12.0（2026-12-15，屏幕和画风工单第 54 件）：一份画风多 environment_preset（环境预设的名字）；写了它 = 光照、环境、选中的那一套不写就跟它（src/look/environments.ts）。2.11.0 存的没有这一格 = 那三格照原样读。2.11.0（2026-12-15，屏幕和画风工单第 53 件）：环境多一格 grid（网格线的颜色；不写 = 引擎照画风推，2.10.0 的程序就是推的）。2.10.0（2026-12-14，屏幕和画风工单第 46 件）：面板「带背光的液晶」多一格 tint（背光白点的偏色；不写 = #ffffff，2.9.0 的程序不偏色）。2.9.0（2026-12-14，屏幕和画风工单第 27 件）：像素多一种 ratio（只定比例：aspect，原生像素）；壳多 corner（圆角）、cutouts（屏上盖着的几块；都不写 = 方的、什么都不盖，2.8.0 的壳就是这个样子）。2.8.0（2026-12-14，绘制工单第 53 刀）：像素描边多 crease_deg（结构线的角度；不写 = 15，2.7.0 的程序照 15° 描）。2.7.0（2026-12-14）：颜色（画风自己那一半）多一格 curve = 色阶量化曲线（伽马或者 "auto"；不写 = 1）。2.6.0（2026-12-14）：固定屏多 pixel_aspect（不写 = 1，方的）；面板 crt_pc 多 line_doubling（不写 = 不画两遍）、多一种面板 crt_rgb。2.5.0（2026-12-14，绘制工单第 51 刀）：画风的线从三个开关（edge_style / outline / glow）收成两格 edges（画哪些边）× edge_style（怎么画，一个枚举）；2.4.0 以前存的线读不懂 = 整份画风不读、说一句（user：「看法丢东西不疼，不应该major」）。2.4.0（2026-12-14）：面板「带背光的液晶」多三格 saturation / black / vignette；2.3.0 存的没有 = 那时写死的 0.92 / 0.025 / 0.1（src/look/stored.ts 的 BACKLIT_2_3）。2.3.0（2026-12-14）：一份画风多 preset（画风模板的名字），写了它 = 模板填的几格可以不写、跟模板；2.2.0 存的（每一格都写着、没有 preset）照原样读。2.2.0（2026-12-14，绘制工单第 49 刀）：表面多一格 bevel（倒角；2.1.0 存的没有 = 0）。2.1.0（2026-12-14，绘制工单第 34 刀）：表面多一格 show_textures（显示贴图；2.0.0 存的没有 = 开着）、marks.faces 多一个值 tint。2.0.0 的程序读到 tint = 那一格过不了检查、照默认。上一条：2.0.0（2026-12-11，改名施工）：键和取值照用语规范换过（headlight / quantized / standard、metallic、bloom、bezel、edge_style……），没有转换。上一条：   // 画风（画风工单第 2 刀）；1.2.0（2026-12-10）：存的画风带设备的名字、设备填的七块可以不写；屏幕拆成面板、像素形状、辉光、残影、壳。1.0.0、1.1.0 存的那一格过不了检查、不读（没有转换）
  { name: "xray", version: version(1, 0, 0), keys: [XRAY] },
  { name: "screen_fill", version: version(1, 0, 0), keys: [SCREEN_FILL] },
  { name: "quant_curve", version: version(1, 1, 0), keys: [QUANT_CURVE] },   // 1.1.0（2026-12-16，第 85 件）：不再有 "auto"，1.0.0 存着它的照默认 1、说一句。 2026-12-15：色阶量化曲线从画风（look 的 color.curve）搬到这里
  { name: "overlays", version: version(1, 1, 0), keys: [SHOW_OVERLAYS, GIZMO_TIER, ELEMENT_TIER, GRID_COPLANAR] },   // 1.1.0（2026-12-16，接口工单第 9 刀）：多三格——把手、点线面照哪一档画，网格贴着面时谁在前
    // 叠加层（Overlays）：和画风、模式都正交   // 全屏：和画风正交，所以不住 look 子模块   // X 光（画风工单第 3 刀）
  { name: "paint_target", version: version(1, 2, 0), keys: [PAINT_TARGET, PAINT_LAYER_GUID] },   // paint target（绘制工单第 22 刀）：和「现在在哪一层」互不相干、各自变样子，所以自己一个子模块。1.1.0（2026-12-14，绘制工单第 33 刀）：多一个键 paint_layer（点着的图层）。1.2.0（2026-12-17，层次控件工单第 3 刀）：paint_layer 退役，换成 paint_layer_guid（图层的 GUID）
  { name: "paint_layers", version: version(1, 0, 0), keys: [PAINT_LAYERS_COLLAPSED] },   // 大纲窗的图层页：收着哪几张画（层次控件工单第 2 刀）；点着哪一层在 paint_target 里
]);
/** AppState 的子模块。 */
const APP_STATE_SUBMODULES: readonly WorkbenchSubmodule[] = Object.freeze([
  { name: "tool", version: version(2, 0, 0), keys: [TOOL] },   // 2.0.0（2026-12-11，改名施工）：里面的名字照用语规范换过，没有转换（user 12-11 批的 major）：工具的 id（extrude、inset、loop_cut……）
  { name: "mode", version: version(1, 1, 0), keys: [MODE] },   // 1.1.0（2026-12-12，绘制工单第 22 刀）：多一个值 paint。1.0.0 的程序读到 paint = 这一格过不了检查、照默认（自由建模）
]);
/** 工作台的三个顶层对象各登记什么（user 2026-12-01）：配置 = settings 语义的；视图 = 相机、现在在哪一层、层级窗口展开着哪些、合不合成一行、浮窗、画风和存的画风、X 光、paint target 和点着的图层；AppState = 手上的工具、模式。 */
export const WORKBENCH_KEYS = Object.freeze({
  config: CONFIG_GROUPS,   // 配置组（UX 表第 35 件）：工具的选项（每把工具一组、共用的各一组）+ 吸附锁钮；原来的 tool_options、snap_lock 两个键拆进去了
  view: VIEW_SUBMODULES,
  appState: APP_STATE_SUBMODULES,
});
