// src/systems/paint/index.ts —— 绘制系统的入口（绘制工单 ai-docs/20261209-paint-workorder.md）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单第 4 刀）。
// 绘制系统管「像素」，定义 image_mapping、color_settings 这两个 property。这一刀只有：
//   · PAINT_REGISTRATION —— 两个 property 的定义（名字 → 号）：放进文档的登记单。
//   · PAINT_IMAGE_MAPPING —— 给显示的读法之一：一个定义的 image_mapping 读成一行一行。总接线递给「交给显示的三角形和线」（src/app/geometry-readings.ts）。
//   · openPaintImagePixels —— 给显示的读法之二：一份文档里每张图现在合成好的像素和「哪几张要重拿」的账。总接线递给显示入口。
// 第 11 刀（2026-12-10，Claude Fable 5.2）加的：
//   · PAINT_API —— 命令的登记（前缀 paint.：paint.add_image、paint.stroke；./commands.ts）。命令要读的两样派生数据（每一格归谁、最后那一份的表面）
//     从命令的上下文里拿（ctx.derivedData；2026-12-10 晚改的，头一版是总接线每份文档递一份读法 paintApi(reads)）。
//   · readyPaintImage —— 把一张图解开（异步）：重开文件之后要接着画的人叫（脚本、以后的画笔工具）。
// 第 16 刀（2026-12-12，Claude Opus 5.5）加的：uv 变了画跟着走——paint.remap、paint.pack_remap、paint.unwrap_pack_remap（./remap.ts）；paint.stroke、paint.add_image 清 texel 改成对照这个 UV map 画的每张图都清（同一个函数）。
// 第 23 刀（2026-12-12，Claude Fable 5.2）加的：
//   · openStrokeFeel —— 一笔的手感（给画笔工具，不是命令）：屏幕上的输入点进，paint.stroke 的笔尖出，分「新定型的」和「还会变的尾巴」两截（./stroke-feel.ts）。
//   · 一笔的笔尖可以分几条 paint.stroke 给（绘制返工工单第 2 刀起前面几条写 unfinished；./commands.ts 文件头）。
// 第 29 刀（2026-12-13，Claude Opus 5.5）加的：paint.repack —— 全部重排压紧、画跟着走、画布裁小（./remap.ts）；人点的「重排」叫它。
// 第 25 刀（2026-12-13，Claude Opus 5.5）加的：paintTargetState、surfaceTexelAt、sampleImageColor —— 给画笔、吸管的读法（./brush-reads.ts）。
// 第 30 刀（2026-12-13，Claude Fable 5.2）加的：paint.faces_arrived —— face 到了另一个定义之后画跟过去（./arrive.ts）；这个模块在 API 的登记处声明它（PAINT_API.facesArrived），
//   统筹的系统照声明叫。arrivalNewImages、arrivalLayerDifferences —— 给用户态数新 image 的 GUID、做之前问一句用的读法。
// 第 32 刀（2026-12-14，Claude Fable 5.2）加的：一张 image 里的图层——paint.add_layer、paint.remove_layer、paint.set_layer、paint.move_layer，读法 paintLayers（./layers.ts）；
//   paint.stroke 多一个可以省的 layer = 这一笔落在哪个图层（不给 = 最上面的一个）。
// 第 65 刀（2026-12-15，Claude Opus 5.5）加的：paint.fill —— 把一批 face 的 texel 在一个图层上填成一个颜色（./fill.ts）。
// 第 63 刀（2026-12-15，Claude Opus 5.5）加的：paint.hue_saturation、paint.color_balance —— 调一个图层的颜色（./adjust.ts）。
// 第 76 刀（2026-12-15，Claude Opus 5.5）加的：paint.curves、paint.gradient_map —— 调一个图层的颜色的第二批（./adjust.ts）。
// 第 61 刀（2026-12-15，Claude Fable 5.2）加的：画的背景——paint.set_background，读法 paintBackground（./layers.ts）；paint.add_image 新建的画带背景的初值（白、显示着）。
// 第 64 刀（2026-12-15，Claude Opus 5.5）加的：paint.split_layer_by_color —— 把一个图层按颜色拆成几个，读法 paintLayerColors（./split.ts）。
// 第 88 刀（2026-12-17，Claude Opus 5.5）加的：图层的复制、清空、向下合并、合并全部为新层、混合模式（./layers.ts）。
// 层次控件工单第 5 刀（2026-12-17，Claude Opus 5.5）加的：图层组的五条命令，读法 paintLayerTree、paintLayerPath（./layers.ts）。
// 绘制返工工单第 4 刀（2026-12-16，Claude Opus 5.5）加的：configureStrokeCoverage —— 总接线递「圆笔的笔迹缓冲由谁开」（显卡的那一份 = strokeCoverageGraphics，./base/stroke-coverage-graphics.ts，第 14 刀从 app 壳搬来；不递 = CPU 的）。
// 第 15 刀（2026-12-16，Claude Opus 5.5）加的：prepareToPaint —— 用户态说「接下来要画这张图」，第一笔要用的先开好；不是命令。第 17 刀起连「每一格归谁」也先算好（替财政部暂放）。
// 接口的全貌 = ai-docs/20261209-paint-kernel-architecture-proposal.md 第二节（一笔的手感和它不一样的地方写在 ./stroke-feel.ts 文件头）。
// 这一家不碰浏览器，不 import 用户态，不认识显示、渲染引擎、UV 系统是怎么铺的、修改器、材质。
export { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, IMAGE_MAPPING_VERSION, MAPPING_ROW, PAINT_IMAGE_MAPPING, PAINT_REGISTRATION, COLOR_SETTINGS, COLOR_SETTINGS_VERSION, isReadableColor, readImageMapping, readColorSettings, type ImageMappingRow, type ColorSettings } from "./properties.ts";
export { openPaintImagePixels, type ImagePixels, type ImageOnGraphics, type PaintImagePixels } from "./image-pixels.ts";
export { PAINT_COMMANDS } from "./commands.ts";
export { configureStrokeCoverage, prepareToPaint, type StrokeCoverageMaker } from "./base/stroke-coverage.ts";
export { strokeCoverageGraphics } from "./base/stroke-coverage-graphics.ts";
export { FILL_COMMANDS } from "./fill.ts";
export { FLOOD_FILL_COMMANDS } from "./flood-fill.ts";
export { ADJUST_COMMANDS } from "./adjust.ts";
export { SPLIT_COMMANDS, paintLayerColors, type PaintLayerColor } from "./split.ts";
export { paintImageForOthers, readyPaintImage } from "./image-pixels.ts";
export { openStrokeFeel, type StrokeFeel, type StrokeFeelPath, type StrokeFeelPlacer, type StrokeFeelSample, type KernelBrushPreset } from "./stroke-feel.ts";
export { REMAP_COMMANDS, RESAMPLE_FILTERS, RESAMPLE_MOST_TEXELS } from "./remap.ts";
export { pairLayers, type LayerPairing, type LayerPairingHow, type LayerPairingRow, type PairingLayer } from "./layer-pairing.ts";
export { ARRIVE_COMMANDS, arrivalImages, arrivalLayerDifferences, arrivalNewImages, arrivalPairs, type ArrivalPair } from "./arrive.ts";
export { paintTargetState, sampleImageColor, surfaceTexelAt, surfaceTexelLength, uvMapCanvas, type PaintTargetState } from "./brush-reads.ts";
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { PAINT_COMMANDS } from "./commands.ts";
import { REMAP_COMMANDS } from "./remap.ts";
import { ARRIVE_COMMANDS } from "./arrive.ts";
import { FACES_CHANGED_COMMANDS } from "./faces-changed.ts";
import { FILL_COMMANDS } from "./fill.ts";
import { FLOOD_FILL_COMMANDS } from "./flood-fill.ts";
import { ADJUST_COMMANDS } from "./adjust.ts";
import { SPLIT_COMMANDS } from "./split.ts";
import { LAYER_COMMANDS } from "./layers.ts";
export { GROUP_BLEND_MODES, LAYER_BLEND_MODES, LAYER_COMMANDS, layerCount, layerPath, MAX_LAYERS, NEW_IMAGE_BACKGROUND, paintBackground, paintLayerPath, paintLayers, paintLayerState, paintLayerTree, paintReferenceLayer, paintUnreadableNodes, type PaintBackground, type PaintLayer, type PaintLayerNode, type PaintUnreadableNode } from "./layers.ts";

const ALL = [...PAINT_COMMANDS, ...REMAP_COMMANDS, ...ARRIVE_COMMANDS, ...FACES_CHANGED_COMMANDS, ...LAYER_COMMANDS, ...FILL_COMMANDS, ...FLOOD_FILL_COMMANDS, ...ADJUST_COMMANDS, ...SPLIT_COMMANDS] as const;
/** paint 这个模块。号从 1.0.0 起：paint.add_image、paint.stroke。2.1.0（2026-12-12，绘制工单第 16 刀）：多 paint.remap、paint.pack_remap、paint.unwrap_pack_remap（./remap.ts）。2.2.0（2026-12-12，绘制工单第 23 刀）：paint.stroke 的行为变了——同一步里同一张图、同一支笔的几条续成一笔（./commands.ts 文件头）。2.3.0（2026-12-13，绘制工单第 29 刀）：多 paint.repack。 2.5.0（2026-12-14，绘制工单第 32 刀）：多 paint.add_layer、paint.remove_layer、paint.set_layer、paint.move_layer，paint.stroke 多可以省的 layer。2.6.0（2026-12-15，绘制工单第 65 刀）：多 paint.fill。2.7.0（2026-12-15，绘制工单第 63 刀）：多 paint.hue_saturation、paint.color_balance。2.8.0（2026-12-15，绘制工单第 61 刀）：多 paint.set_background；paint.add_image 新建的画带背景的初值。2.9.0（2026-12-15，绘制工单第 64 刀）：多 paint.split_layer_by_color。 2.10.0（2026-12-15，绘制工单第 76 刀）：多 paint.curves、paint.gradient_map（./adjust.ts）。
 *  3.0.0（2026-12-16，绘制返工工单第 2 刀，user 批）：paint.stroke 一条就是完整的一笔（同一步里的几条不再自己续成一笔）；笔尖分几次给 = 写 unfinished、可以带 tail。 3.1.0（2026-12-16，绘制返工工单第 10 刀）：paint.stroke 收笔时把自己铺过、最后没画到的 face 的 uv 删掉。 3.2.0（2026-12-16，texel 的映射第 6 刀）：paint.stroke 的 brush 多可以省的 pixel_size（像素笔几格宽）。 3.3.0（2026-12-16，绘制返工工单第 4 刀，user 批）：paint.stroke 的 cells 只在收笔那一条交；写了 unfinished 的交空的。 3.4.0（2026-12-17，绘制工单第 88 刀）：多 paint.duplicate_layer、paint.clear_layer、paint.merge_layer_down、paint.merge_all_to_new_layer，paint.set_layer 多可以省的 mode。 3.5.0（2026-12-17，绘制工单第 89 刀）：多 paint.resample、paint.scale_atlas（改分辨率）。 3.6.0（2026-12-17，绘制工单第 90 刀）：paint.set_layer 多可以省的 clipping_mask、lock_alpha；锁着不透明度的图层上 paint.stroke、paint.fill 不替没有位置的面铺 uv。 */
export const PAINT_API: ApiModule<CommandNamesOf<typeof ALL>> = Object.freeze({ prefix: "paint", version: version(3, 15, 0), layer: "system", commands: ALL, facesArrived: "paint.faces_arrived", facesChanged: "paint.faces_changed" });   // 3.15.0（2026-12-28 Claude Code）：多 paint.faces_changed（同一个定义里并面、复制、应用镜像之后画跟上）、paint.delete_uv_map。 3.14.0（2026-12-18，三维导入工单第一期第 1 刀 = 绘制工单第 93 刀）：paint.add_layer 多可以省的 pixels、rect（新图层的像素照给的位图）。3.11.0（2026-12-17，层次控件工单第 5 刀）：图层组——多 paint.add_group、paint.ungroup、paint.merge_group、paint.move_into_group、paint.move_out_of_group；paint.add_layer 的 above、paint.remove_layer、paint.set_layer、paint.move_layer、paint.duplicate_layer 也收组的 id，paint.move_layer 多可以省的 into_group、to_outermost。3.10.0（2026-12-17，绘制返工工单第 26 刀）：paint.fill 多可以省的 erase（清成空白），color 因此可以省；照同一个 UV map 画的别的图层上有一笔开着时也说 strokeOpen。3.9.0（2026-12-17，绘制返工工单第 20 刀）：调色四条交回 { changed }（以前 { texels }）；空白的图层 = 不做、说 layerBlank。3.8.0（2026-12-17，绘制返工工单第 18 刀）：空白的图层向下合并 = 不做、说 cannotMergeDown:blank（以前 = 删掉它），和画画软件一样。3.7.0（2026-12-17，绘制工单第 66 刀）：多 paint.set_texel_density_scale；paint.resample、paint.scale_atlas 多可以省的 allow_large_canvas 3.12.0（2026-12-17，绘制工单第 72、73、94 刀）：多 paint.flood_fill、paint.set_reference_layer。 3.13.0（同日）：paint.flood_fill 多可以省的 expand。
