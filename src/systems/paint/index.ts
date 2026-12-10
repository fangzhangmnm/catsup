// src/systems/paint/index.ts —— 绘制系统的入口（绘制工单 ai-docs/20261209-paint-workorder.md）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单第 4 刀）。
// 绘制系统管「像素」，定义 image_mapping、pixel_format 这两个 property。这一刀只有：
//   · PAINT_REGISTRATION —— 两个 property 的定义（名字 → 号）：放进文档的登记单。
//   · PAINT_IMAGE_MAPPING —— 给显示的读法之一：一个定义的 image_mapping 读成一行一行。总接线递给「交给显示的三角形和线」（src/app/geometry-readings.ts）。
//   · openPaintImagePixels —— 给显示的读法之二：一份文档里每张图现在合成好的像素和「哪几张要重拿」的账。总接线递给显示入口。
// 命令（paint.addImage、paint.stroke）、一笔的手感是第 11 刀。接口的全貌 = ai-docs/20261209-paint-kernel-architecture-proposal.md 第二节。
// 这一家不碰浏览器，不 import 用户态，不认识显示、渲染引擎、UV 系统是怎么铺的、修改器、材质。
export { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, IMAGE_MAPPING_VERSION, MAPPING_ROW, PAINT_IMAGE_MAPPING, PAINT_REGISTRATION, PIXEL_FORMAT, PIXEL_FORMAT_VERSION, isReadableColor, readImageMapping, readPixelFormat, type ImageMappingRow, type PixelFormat } from "./properties.ts";
export { openPaintImagePixels, type ImagePixels, type PaintImagePixels } from "./image-pixels.ts";
