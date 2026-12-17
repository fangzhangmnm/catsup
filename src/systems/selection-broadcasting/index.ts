// src/systems/selection-broadcasting/index.ts —— selection-broadcasting：对 Selection 下指令的那一家。对外只交命令的登记（一个 ApiModule，前缀 selection.）。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 5 刀；提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）。
// user 2026-12-03：「唯一会一起调用的是对selection进行指令，这个可以单独做一个系统，以后对part+brep也用这个系统进行路由」「selection broadcasting应该是系统层吧」。
// 登记：总接线 src/app/boot.ts 的 API_MODULES、scripts/gen-commands.mts 的 PRODUCT_API_MODULES 各一行。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { SELECTION_COMMANDS } from "./commands.ts";

/** selection 这个模块。号从 1.0.0 起；1.2.0 = selection.duplicate 加可以省的 dest、childAsset、childPart（部件引擎工单第 9 刀）；1.3.0 = 加了 selection.createParent、selection.explode（工单第 10 刀）；1.3.1 = selection.createParent 的图元改叫 separateElements（2026-12-06：只选着边、点时不再删掉没选着的面）；1.4.0 = selection.createParent 加可以省的 dest、before（2026-12-07：分离成同级的物体）；1.5.0 = selection.explode 加可以省的 weld（2026-12-07：炸开之后自动焊接）；1.6.0 = 焊接交给 part.explode 做，炸开之前这一层就选着点、边、面也焊（2026-12-07：炸开、合并进这个共用一条）；2.4.0 = 加 selection.replace_parent（顶替父物体，2026-12-17）；2.5.0 = selection.create_parent 在根这一层、什么都没选着时给根包一层（以前是不做，2026-12-17）。 */
export const SELECTION_API: ApiModule<CommandNamesOf<typeof SELECTION_COMMANDS>> = Object.freeze({ prefix: "selection", version: version(2, 5, 0), layer: "system", commands: SELECTION_COMMANDS });
