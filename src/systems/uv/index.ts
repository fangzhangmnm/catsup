// src/systems/uv/index.ts —— UV 系统：系统层的一家，对外只交命令的登记（一个 ApiModule，前缀 uv.）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 5 刀）。
// user 12-09：「paint和uv分开来同意」。
// 这一家知道：面在画布上的位置（角上的一列，一格两个数，单位 = 格）；一张面怎么摊平（./flatten.ts）；什么叫没有位置（有角是 NaN）。
// 这一家不知道：像素、图、image_mapping、笔、谁叫它、哪一列是谁的 UV（列的名字是叫的人给的）。
// 怎么给一块一块找空地是小库 src/utilities/uv-packing 的事（它不认识面）。
// 登记：总接线 src/app/boot.ts 的 API_MODULES、scripts/gen-commands.mts 的 PRODUCT_API_MODULES 各一行。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule } from "../api/registry.ts";
import { UV_COMMANDS } from "./commands.ts";

/** uv 这个模块。号从 1.0.0 起：uv.layout、uv.snap。 */
export const UV_API: ApiModule = Object.freeze({ prefix: "uv", version: version(1, 0, 0), layer: "system", commands: UV_COMMANDS });
