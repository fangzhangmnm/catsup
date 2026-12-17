import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { PART_COMMANDS } from "./commands.ts";
export { makeUniqueCall } from "./make-unique-call.ts";
/** part 这个模块。号从 1.0.0 起（第 2 刀起算；part.makeUnique 从元婴搬过来，名字、参数、行为不变，所以不升）；第 3 刀加了三条命令 = minor；第 7 刀加 part.addChild = minor；第 8 刀加 part.setOrigin = minor；第 9 刀 part.duplicate 加可以省的 dest、route = minor；第 10 刀加 part.explode、part.createParent 加可以省的 geometryType = minor；第 10 刀留下的「合并进这一个」加 part.mergeInto = minor；加 part.resetOrigin、part.applyScale = minor；part.explode、part.mergeInto 加可以省的 weld（自动焊接，2026-12-07）= minor；加 part.setPlacement（把摆放写成给的数，物件设置窗口用，2026-12-07）= minor；2.3.0 = 加 part.replace_parent（顶替父物体，2026-12-17）。 */
export declare const PARTS_API: ApiModule<CommandNamesOf<typeof PART_COMMANDS>>;
