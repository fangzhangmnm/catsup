// src/controller/tool-faces.ts —— 工具的图标和名字：界面的一张表，和放置表、键表一类（大刀第四十刀开头，统筹 11-26 裁定）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。从 src/app/boot.ts 搬来（那份是从老 src/app/main.ts TOOL_SPEC 原样抄的）。
// 一行一把工具：id、图标（共享图标库的 symbol id）、名字。工具模块自己不带图标和名字（Tool 接口不加这两样）。
// 加一把工具 = 工具模块 + 底座登记 + 这里一行（+ 放置表、键表各一行）；总接线 boot.ts 不用动。
import { uiText } from "./ui-language.ts";
export interface ToolFace { readonly icon: string; readonly label: string }

const ROWS: readonly (readonly [id: string, icon: string, label: string])[] = [
  ["select", "select", uiText("选择", "Select")], ["line", "line", uiText("画线", "Line")], ["rect", "rectangle", uiText("矩形", "Rectangle")], ["center_rectangle", "rectangle", uiText("中心矩形", "Center rectangle")], ["rotated_rectangle", "rotated-rectangle", uiText("旋转矩形", "Rotated rectangle")],
  ["circle", "circle", uiText("圆", "Circle")], ["arc", "arc", uiText("弧", "Arc")], ["move", "move", uiText("移动", "Move")], ["rotate", "rotate", uiText("旋转", "Rotate")], ["scale", "scale-uniform", uiText("缩放", "Scale")], ["transform", "move", uiText("变换", "Transform")],
  ["extrude", "extrude", uiText("推拉", "Push/Pull")], ["inset", "inset", uiText("偏移", "Offset")], ["follow_me", "move-to-folder", uiText("跟随", "Follow Me")], ["paint", "paint-bucket", uiText("油漆桶", "Fill")], ["tweak", "tweak", uiText("挪", "Nudge")], ["erase", "eraser", uiText("橡皮", "Erase")], ["dissolve_erase", "dissolve", uiText("溶解橡皮", "Dissolve")],
  ["weld_erase", "eraser-weld", uiText("焊边橡皮", "Weld")], ["soft_erase", "eraser-soft", uiText("软边橡皮", "Soften")], ["tape", "dimensions", uiText("卷尺", "Tape")], ["axes", "axes", uiText("坐标架", "Axes")], ["origin", "pivot-object", uiText("原点", "Origin")], ["protractor", "protractor", uiText("量角器", "Protractor")],
  ["compass", "compass", uiText("圆规", "Compass")], ["knife", "pen-knife", uiText("切割", "Slice")], ["walk", "walk", uiText("步行", "Walk")], ["create", "new", uiText("拉出", "Pull")], ["shrink", "shrink-fatten", uiText("膨胀", "Inflate")],
  ["paint_pen", "pencil", uiText("画笔", "Brush")], ["paint_eraser", "eraser", uiText("橡皮", "Erase")], ["eyedropper", "eyedropper", uiText("吸管", "Eyedropper")], ["paint_bucket", "paint-bucket", uiText("油漆桶", "Fill")],
  ["brush_grab", "liquify", uiText("抓", "Grab")], ["brush_draw", "brush-inflate", uiText("鼓起", "Bulge")], ["brush_smooth", "blur", uiText("抹平", "Smooth")], ["brush_flatten", "brush-flatten", uiText("压平", "Flatten")],
  // 自由建模左栏的占位格（2026-11-30，工具还没做）：图标（duplicate-3d / poly-build / loop-cut / bevel / edge-mark / bridge / loft）在图标库的待过目层，未过目
  ["copy", "duplicate-3d", uiText("复制", "Copy")], ["poly_build", "poly-build", uiText("面", "Face")], ["target_weld", "target-weld", uiText("焊接", "Weld")], ["loop_cut", "loop-cut", uiText("环切", "Loop Cut")], ["bevel", "bevel", uiText("倒角", "Bevel")], ["edge_mark", "edge-mark", uiText("边标注", "Mark edge")], ["bridge", "bridge", uiText("桥接", "Bridge")], ["loft", "loft", uiText("放样", "Loft")],
];
export const TOOL_FACES: Readonly<Record<string, ToolFace>> = Object.freeze(Object.fromEntries(ROWS.map(([id, icon, label]) => [id, Object.freeze({ icon, label })])));
/** 表里没有的工具：图标用图标库的缺图占位、名字用 id（照共享图标库的规矩：先写名字，缺的用占位顶）。 */
export const toolFace = (id: string): ToolFace => TOOL_FACES[id] ?? { icon: "icon-missing", label: id };
