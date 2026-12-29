// src/user-space/command-shelf.ts —— 命令的上架登记：每条命令从哪个不靠键盘的入口叫得到（UX 表第 5 件，含原上岸表第 119 件）。
// created 2026-11-30 by Claude Opus 5.5。
// user 11-30（手势基座讨论第九、十、十二轮）：「小白模式争取可以不用键盘可以做全量操作」「做成一条能机械查的规矩 红了不拦」「我们现在可以先默认所有命令全部下架，然后先做选择，然后再做transform，然后。。。」。
// 这里是用户态的知识（命令挂在界面的哪里），不进元婴：命令的登记册（src/document-model/command-registry）不知道有没有上架。
// 「上不上架」的记号放在哪 user 没定（讨论收束第 10 条）；这一版放在这里（OFF_SHELF_GROUPS），user 改口就搬。
// 用法：scripts/gen-command-shelf.mts 照命令登记册的 list() 和下面几张表生成 api/command-shelf.md（上架清单），只给人看，不是测试、红了不拦。
//   · 每一项写着入口是哪一类（surface）、在界面上怎么找到（path）、哪个文件交出这条命令（file）；生成时核一遍那个文件里写着这条命令的名字，对不上 = 清单里标出来。
//   · 自由建模右键菜单那几项不在这一张表里：由 src/freeform/tools/context-menu.ts 的 FREEFORM_MENU_SHELF 交（菜单就是照它生成的，不会和界面对不上）。
//   · 键盘入口不登记：清单只管不靠键盘的那一路。

/** 不靠键盘的入口有哪几类（手势基座讨论第九轮 AI 列的五样 + 工具条；搜索框还没做）。 */
export type ShelfSurface = "工具栏" | "工具条" | "右键胶囊" | "胶囊「…」" | "右键菜单" | "马后炮" | "搜索" | "层级窗口" | "大纲窗" | "物件设置窗口";

export interface ShelfEntry {
  /** 命令的名字（登记册里的）。 */
  readonly command: string;
  readonly surface: ShelfSurface;
  /** 人在界面上怎么找到（「工具栏 › 挤出」「右键 › 合并 › 到中心」）。 */
  readonly path: string;
  /** 交出这条命令的源文件（仓根起的相对路径）：生成清单时核这个文件里写着命令的名字。 */
  readonly file: string;
}

/** 不上架的命令组：只给程序和指令接口（MCP）用，不算缺入口。底层命令（asset.*）照工件写的面一一对应，人不直接叫。 */
export const OFF_SHELF_GROUPS: readonly string[] = ["asset"];

const T = (command: string, tool: string, file: string, how = ""): ShelfEntry => ({ command, surface: "工具栏", path: `工具栏 › ${tool}${how}`, file });
const SEL = "src/user-space/tools/default-selection.ts";

/** 现有界面上已经有的入口（2026-11-30 照代码盘的；工具栏的格子见 src/controller/placement.ts RAIL_GROUPED 的 freeform 那一行）。 */
export const SHELF_ENTRIES: readonly ShelfEntry[] = [
  T("mesh.add_primitive", "创建", "src/freeform/tools/create.ts"),
  T("mesh.extrude_region", "挤出", "src/freeform/tools/extrude.ts"),
  { command: "mesh.extrude_faces", surface: "工具条", path: "工具栏 › 挤出 › 工具条的挤法「各自的面」", file: "src/freeform/tools/extrude.ts" },
  T("selection.transform", "变换", "src/user-space/tools/transform.ts"),
  T("selection.duplicate", "复制", "src/user-space/tools/transform.ts"),
  { command: "mesh.transform_points", surface: "工具栏", path: "工具栏 › 挪（按在没选着的点、边、面上拖）；这一层被不均匀地缩过时的变换", file: "src/freeform/tools/transform-elements.ts" },
  { command: "part.transform", surface: "工具栏", path: "工具栏 › 挪（按在没选着的部件上拖）", file: "src/user-space/tools/transform.ts" },
  // 右键「层次编辑」一栏（部件引擎工单第 7、8 刀；项在 src/user-space/tools/hierarchy-items.ts）
  { command: "part.add_child", surface: "右键菜单", path: "右键点在空处、点在点边面上 › 层次编辑 › 新建子物体", file: "src/user-space/tools/hierarchy-items.ts" },
  { command: "selection.create_parent", surface: "右键菜单", path: "右键点在部件上、点在点边面上 › 层次编辑 › 创建父物体 / 做成组件", file: "src/user-space/tools/hierarchy-items.ts" },   // 第 10 刀：原来这一行是 part.createParent，现在经 selection.createParent 叫它
  { command: "selection.create_parent", surface: "右键菜单", path: "右键点在点边面上（不在最外面一层）› 层次编辑 › 分离成同级（P）", file: "src/user-space/tools/hierarchy-items.ts" },   // 2026-12-07：同一条命令给 dest
  { command: "selection.create_parent", surface: "右键菜单", path: "在最外面一层、什么都没选着，右键点在空处 › 父子和原点 › 创建父物体（给根包一层）", file: "src/user-space/tools/hierarchy-items.ts" },   // 顶替父物体工单第 2 刀
  { command: "selection.replace_parent", surface: "右键菜单", path: "只选着一个部件，右键点在它上（大纲窗里那一行的「…」同样）› 父子和原点 › 顶替父物体", file: "src/user-space/tools/hierarchy-items.ts" },   // 顶替父物体工单第 1 刀
  { command: "selection.explode", surface: "右键菜单", path: "右键点在部件上 › 层次编辑 › 炸开", file: "src/user-space/tools/hierarchy-items.ts" },
  { command: "part.join", surface: "右键菜单", path: "选着几个部件，右键点在其中一个上 › 层次编辑 › 合并进这个", file: "src/user-space/tools/hierarchy-items.ts" },
  { command: "part.make_unique", surface: "右键菜单", path: "右键点在部件上 › 层次编辑 › 做成唯一", file: "src/user-space/tools/hierarchy-items.ts" },
  { command: "modifier.add", surface: "右键菜单", path: "右键点在一个部件上、点在点边面上、空处（那个定义还没有对称 / 细分）› 层次编辑 › 加对称（轴在马后炮里改）、加细分（级数在马后炮里改）", file: "src/user-space/tools/hierarchy-items.ts" },   // 修改器工单第 2 刀
  { command: "modifier.set", surface: "物件设置窗口", path: "物件设置窗口 › 修改器那一页 › 一个条目的「开着」和参数的格子", file: "src/user-space/interaction/object-sections/modifiers.ts" },
  { command: "modifier.apply", surface: "物件设置窗口", path: "物件设置窗口 › 修改器那一页 › 一个条目的「应用」；右键 › 层次编辑 › 应用修改器", file: "src/user-space/interaction/object-sections/modifiers.ts" },
  { command: "modifier.move", surface: "物件设置窗口", path: "物件设置窗口 › 修改器那一页 › 一个条目的「上移」「下移」", file: "src/user-space/interaction/object-sections/modifiers.ts" },   // 修改器工单第 6 刀
  { command: "paint.hue_saturation", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 色相 / 饱和度 / 亮度…", file: "src/user-space/interaction/lists/layer-adjust.ts" },   // 绘制工单第 63 刀
  { command: "paint.color_balance", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 色彩平衡…", file: "src/user-space/interaction/lists/layer-adjust.ts" },
  { command: "paint.curves", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 曲线…", file: "src/user-space/interaction/lists/layer-adjust.ts" },   // 绘制工单第 76 刀
  { command: "paint.gradient_map", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 渐变映射…", file: "src/user-space/interaction/lists/layer-adjust.ts" },
  { command: "paint.split_layer_by_color", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 按颜色拆分…", file: "src/user-space/interaction/lists/layer-split.ts" },   // 绘制工单第 64 刀
  { command: "paint.duplicate_layer", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 复制图层", file: "src/user-space/interaction/lists/paint-layers.ts" },   // 绘制工单第 88 刀
  { command: "paint.merge_layer_down", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 向下合并", file: "src/user-space/interaction/lists/paint-layers.ts" },
  { command: "paint.merge_all_to_new_layer", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 合并全部为新层", file: "src/user-space/interaction/lists/paint-layers.ts" },
  { command: "paint.clear_layer", surface: "大纲窗", path: "大纲窗 › 图层页 › 一个图层的「…」› 清空内容", file: "src/user-space/interaction/lists/paint-layers.ts" },
  T("paint.flood_fill", "油漆桶", "src/user-space/tools/paint/bucket.ts", "（绘制模式）"),   // 绘制工单第 65 刀；第 72、73 刀起叫 paint.flood_fill
  { command: "paint.repack", surface: "物件设置窗口", path: "物件设置窗口 › 绘制那一页 › 自动的 UV map 那一节的「重排」", file: "src/user-space/interaction/object-sections/paint.ts" },   // 绘制工单第 29 刀
  { command: "paint.resample", surface: "物件设置窗口", path: "物件设置窗口 › 绘制那一页 › 自动的 UV map 那一节的「改分辨率…」", file: "src/user-space/interaction/object-sections/resample.ts" },   // 绘制工单第 89 刀
  { command: "paint.delete_uv_map", surface: "物件设置窗口", path: "物件设置窗口 › 绘制那一页 › 一个 UV map 那一节的「删除」", file: "src/user-space/interaction/object-sections/paint.ts" },   // 2026-12-28
  { command: "paint.set_texel_density_scale", surface: "右键菜单", path: "自由建模里选着面右键（这一层有自己的画布）› 编辑 › 贴图密度 ›（×2、÷2、还原；任意倍数、取样在马后炮里改）", file: "src/user-space/tools/paint/density-items.ts" },   // 绘制工单第 66 刀
  { command: "paint.scale_atlas", surface: "物件设置窗口", path: "物件设置窗口 › 绘制那一页 › 手动的 UV map 那一节的「改分辨率…」", file: "src/user-space/interaction/object-sections/resample.ts" },
  { command: "modifier.remove", surface: "右键菜单", path: "右键点在一个部件上、点在点边面上、空处（那个定义有修改器）› 层次编辑 › 拿掉修改器", file: "src/user-space/tools/hierarchy-items.ts" },
  { command: "part.set_origin", surface: "右键菜单", path: "进到一个部件里 › 右键 › 层次编辑 › 设置原点", file: "src/user-space/tools/hierarchy-items.ts" },
  { command: "part.reset_origin", surface: "右键菜单", path: "只选着一个部件（位置不是 0），右键点在它上 › 层次编辑 › 原点复位", file: "src/user-space/tools/hierarchy-items.ts" },   // 2026-12-06
  { command: "part.apply_scale", surface: "右键菜单", path: "只选着一个部件（缩放不是 1），右键点在它上 › 层次编辑 › 应用缩放", file: "src/user-space/tools/hierarchy-items.ts" },   // 2026-12-06
  // 层级窗口（2026-12-06；行上的动作落成命令的地方 = src/user-space/interaction/lists/hierarchy.ts）
  { command: "part.set_parent", surface: "层级窗口", path: "左上「层级」› 把一行拖到别的行上（换父亲，世界里不动）", file: "src/user-space/interaction/lists/hierarchy.ts" },
  { command: "document.part.reorder", surface: "层级窗口", path: "左上「层级」› 在同一个父亲底下把一行拖到两行之间（排序）", file: "src/user-space/interaction/lists/hierarchy.ts" },
  { command: "mesh.move_points", surface: "工具条", path: "工具栏 › 变换 › 工具条的「软选择」", file: "src/freeform/tools/transform-elements.ts" },
  T("mesh.knife", "刀", "src/freeform/tools/knife.ts"),
  T("mesh.delete_elements", "橡皮", "src/freeform/tools/erase.ts"),
  T("mesh.inset_faces", "插入", "src/freeform/tools/inset.ts"),
  { command: "mesh.select_less", surface: "右键胶囊", path: "「选」里右键 › 胶囊的 −", file: SEL },
  { command: "mesh.select_more", surface: "右键胶囊", path: "「选」里右键 › 胶囊的 +", file: SEL },
  { command: "mesh.select_linked", surface: "右键胶囊", path: "「选」里右键点在图元上 › 连着的一整块", file: SEL },
  { command: "mesh.select_loop", surface: "右键胶囊", path: "「选」里右键点在图元上 › 一圈 / 一环", file: SEL },
  { command: "mesh.select_similar", surface: "胶囊「…」", path: "「选」里右键点在图元上 › … › 选相似的", file: "src/user-space/tools/select-extra.ts" },
  { command: "mesh.select_nth", surface: "胶囊「…」", path: "「选」里右键点在图元上 › … › 隔一个取消", file: SEL },
  { command: "mesh.select_sharp_edges", surface: "胶囊「…」", path: "「选」里右键 › … › 尖锐边", file: SEL },
  { command: "mesh.select_non_manifold", surface: "胶囊「…」", path: "「选」里右键 › … › 非流形", file: SEL },
  { command: "mesh.select_mirror", surface: "胶囊「…」", path: "「选」里右键 › … › 镜像（X）", file: SEL },
  { command: "mesh.select_random", surface: "胶囊「…」", path: "「选」里右键 › … › 随机选一半", file: SEL },
];
