// src/systems/auto-uv/index.ts —— auto uv：系统层的一家，夹在绘制系统和 UV 系统中间。对外交命令的登记（前缀 auto_uv.）和 uv_policy 的定义。
// created 2026-12-13 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 26 刀；设计 = 工单第四节「第 26–31 刀的设计」）。
// user 12-13：「自动uv应该是一个专门的系统，不是uv系统。我们就做一个官方词汇，就叫【auto uv】吧，简单一点，不用smart或者magic」。
// 这一家知道：uv_policy 这个 property 的样子和号（./property.ts）；一个 UV map 归不归它管、什么时候铺、照什么方法和密度铺、margin 留多少（./commands.ts）。
// 这一家不知道：像素、图、image_mapping、笔、谁叫它；一张 face 怎么摊平、chart 怎么找空地（UV 系统的原子，照名字叫）。
// 对外交的：AUTO_UV_API（命令的登记）、AUTO_UV_REGISTRATION（uv_policy 的定义，放进文档的登记单）、uv_policy 的读法和写法（物件设置窗口、模式栏、画笔工具读条目用）。
// 登记：总接线 src/app/boot.ts 的 API_MODULES、scripts/gen-commands.mts 的 PRODUCT_API_MODULES 各一行。
// 往这一家加一个口 = ./commands.ts 里加一条命令；UV 系统的原子不为它读政策。
// 第 29 刀（2026-12-13，Claude Opus 5.5）：收下带着 uv 来的 chart = auto_uv.receive；全部重排压紧 = auto_uv.pack 不点名 face（没另立命令）。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { AUTO_UV_COMMANDS } from "./commands.ts";

export { AUTO_UV_REGISTRATION, DEFAULT_PACK_MARGIN, PACK_KEY, POLICY_GROUP, UNWRAP_KEY, UNWRAP_METHOD, UV_POLICY, UV_POLICY_ITEMS, UV_POLICY_VERSION, readUvPolicyEntry, uvPolicyWrites } from "./property.ts";
export { TEXEL_DENSITY_SCALE, texelDensityScaleOf } from "./density-scale.ts";
export type { UvPolicyEntry } from "./property.ts";
export { AUTO_UV_COMMANDS } from "./commands.ts";

/** auto_uv 这个模块。1.0.0（2026-12-13，绘制工单第 26 刀）：auto_uv.unwrap_pack、auto_uv.pack。1.1.0（2026-12-13，绘制工单第 29 刀）：多 auto_uv.receive。1.2.0（2026-12-13，绘制工单第 30 刀）：auto_uv.receive 多可以省的 from。1.3.0（2026-12-16，绘制返工工单第 10 刀）：多 auto_uv.delete_uvs。1.4.0（2026-12-16，texel 的映射第 8 刀）：auto_uv.pack、auto_uv.receive 交回的多 shifts（每张挪了的面平移几格）。1.5.0（2026-12-17，绘制工单第 66 刀）：多 auto_uv.set_texel_density_scale、auto_uv.faces_arrived，auto_uv.unwrap_pack 多可以省的 times。 1.6.0（2026-12-28 Claude Code）：多 auto_uv.delete_policy。 */
export const AUTO_UV_API: ApiModule<CommandNamesOf<typeof AUTO_UV_COMMANDS>> = Object.freeze({ prefix: "auto_uv", version: version(1, 6, 0), layer: "system", commands: AUTO_UV_COMMANDS, facesArrived: "auto_uv.faces_arrived" });
