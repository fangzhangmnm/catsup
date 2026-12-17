// src/systems/parts/index.ts —— 部件引擎：系统层的一家，对外只交命令的登记（一个 ApiModule，前缀 part.）。
// created 2026-12-05 by Claude Opus 5.5（部件引擎工单第 3 刀；工单 ai-docs/20261204-part-engine-workorder.md）。
// 建在文件模型 API 上面：部件清单的七条（document.part.*）只有文件模型 API 里那一份，这里不再包一遍；这里放的是糖和算法。
// 登记：总接线 src/app/boot.ts 的 API_MODULES、scripts/gen-commands.mts 的 PRODUCT_API_MODULES 各一行。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { PART_COMMANDS } from "./commands.ts";
export { makeUniqueCall } from "./make-unique-call.ts";

/** part 这个模块。号从 1.0.0 起（第 2 刀起算；part.makeUnique 从元婴搬过来，名字、参数、行为不变，所以不升）；第 3 刀加了三条命令 = minor；第 7 刀加 part.addChild = minor；第 8 刀加 part.setOrigin = minor；第 9 刀 part.duplicate 加可以省的 dest、route = minor；第 10 刀加 part.explode、part.createParent 加可以省的 geometryType = minor；第 10 刀留下的「合并进这一个」加 part.mergeInto = minor；加 part.resetOrigin、part.applyScale = minor；part.explode、part.mergeInto 加可以省的 weld（自动焊接，2026-12-07）= minor；加 part.setPlacement（把摆放写成给的数，物件设置窗口用，2026-12-07）= minor；2.3.0 = 加 part.replace_parent（顶替父物体，2026-12-17）。 */
export const PARTS_API: ApiModule<CommandNamesOf<typeof PART_COMMANDS>> = Object.freeze({ prefix: "part", version: version(2, 3, 0), layer: "system", commands: PART_COMMANDS });
