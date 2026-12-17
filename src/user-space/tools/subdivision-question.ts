// src/user-space/tools/subdivision-question.ts —— 细分到这一级估计面很多 = 做之前问一句（绘制工单第 66 刀顺带换的，2026-12-17；user：「细分换」）。
// created 2026-12-17 by Claude Opus 5.5。以前是「把这一格再改成同一个数一次 = 照做」。物件设置窗口的级数那一格、右键「加细分」的马后炮共用这一份。
// 过多少面才问 = src/controller/modifier-options.ts 的 SUBDIVISION_ASK_FACES；面数由修改器自己估（modifierOutputRows）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { modifierOutputRows } from "../../systems/modifiers/index.ts";
import { SUBDIVISION_ASK_FACES } from "../../controller/modifier-options.ts";
import type { YesNoQuestion } from "./tool.ts";

/** 不用问 = null。 */
export function subdivisionQuestion(reader: AssetReader, asset: Guid, title: string, params: Parameters<typeof modifierOutputRows>[3]): YesNoQuestion | null {
  const faces = modifierOutputRows(reader, asset, "subdivision", params)?.face ?? 0;
  return faces > SUBDIVISION_ASK_FACES ? { title, text: `细分到 ${String((params as { readonly levels?: unknown }).levels)} 级估计有 ${Math.round(faces / 10000)} 万张面以上（照存着的几何估的，每一级四倍），会很慢。要继续吗？`, yes: "继续" } : null;
}
