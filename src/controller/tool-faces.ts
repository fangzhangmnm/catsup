// src/controller/tool-faces.ts —— 工具的图标和名字：界面的一张表，和放置表、键表一类（大刀第四十刀开头，统筹 11-26 裁定）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。从 src/app/boot.ts 搬来（那份是从老 src/app/main.ts TOOL_SPEC 原样抄的）。
// 一行一把工具：id、图标（共享图标库的 symbol id）、名字。工具模块自己不带图标和名字（Tool 接口不加这两样）。
// 加一把工具 = 工具模块 + 底座登记 + 这里一行（+ 放置表、键表各一行）；总接线 boot.ts 不用动。
export interface ToolFace { readonly icon: string; readonly label: string }

const ROWS: readonly (readonly [id: string, icon: string, label: string])[] = [
  ["select", "select", "选择"], ["line", "line", "画线"], ["rect", "rectangle", "矩形"], ["center_rectangle", "rectangle", "中心矩形"], ["rotated_rectangle", "rotated-rectangle", "旋转矩形"],
  ["circle", "circle", "圆"], ["arc", "arc", "弧"], ["move", "move", "移动"], ["rotate", "rotate", "旋转"], ["scale", "scale-uniform", "缩放"], ["transform", "move", "变换"],
  ["extrude", "extrude", "推拉"], ["inset", "inset", "偏移"], ["follow_me", "move-to-folder", "跟随"], ["paint", "paint-bucket", "油漆桶"], ["tweak", "tweak", "挪"], ["erase", "eraser", "橡皮"], ["dissolve_erase", "dissolve", "溶解橡皮"],
  ["weld_erase", "eraser-weld", "焊边橡皮"], ["soft_erase", "eraser-soft", "软边橡皮"], ["tape", "dimensions", "卷尺"], ["axes", "axes", "坐标架"], ["origin", "pivot-object", "原点"], ["protractor", "protractor", "量角器"],
  ["compass", "compass", "圆规"], ["knife", "pen-knife", "切割"], ["walk", "walk", "步行"], ["create", "new", "拉出"], ["shrink", "shrink-fatten", "膨胀"],
  ["paint_pen", "pencil", "画笔"], ["paint_eraser", "eraser", "橡皮"], ["eyedropper", "eyedropper", "吸管"], ["paint_bucket", "paint-bucket", "油漆桶"], ["place_image", "image", "放图片"],
  ["brush_grab", "liquify", "抓"], ["brush_draw", "brush-inflate", "鼓起"], ["brush_smooth", "blur", "抹平"], ["brush_flatten", "brush-flatten", "压平"],
  // 自由建模左栏的占位格（2026-11-30，工具还没做）：图标（duplicate-3d / poly-build / loop-cut / bevel / edge-mark / bridge / loft）在图标库的待过目层，未过目
  ["copy", "duplicate-3d", "复制"], ["poly_build", "poly-build", "面"], ["target_weld", "target-weld", "焊接"], ["loop_cut", "loop-cut", "环切"], ["bevel", "bevel", "倒角"], ["edge_mark", "edge-mark", "边标注"], ["bridge", "bridge", "桥接"], ["loft", "loft", "放样"],
];
export const TOOL_FACES: Readonly<Record<string, ToolFace>> = Object.freeze(Object.fromEntries(ROWS.map(([id, icon, label]) => [id, Object.freeze({ icon, label })])));
/** 表里没有的工具：图标用图标库的缺图占位、名字用 id（照共享图标库的规矩：先写名字，缺的用占位顶）。 */
export const toolFace = (id: string): ToolFace => TOOL_FACES[id] ?? { icon: "icon-missing", label: id };
