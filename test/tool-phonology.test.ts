// 每把工具自己声明音系（ToolClass.phonology）：新程序登记的每把工具，声明盖上默认音系之后，和第 14 刀之前交互内核照立场表答的一样。
// created 2026-12-11 by Claude Opus 5.5（输入模块施工单 ai-docs/20261211-input-module-workorder.md 第 14 刀）。
// 之前：penLight = 立场表 PEN_PRESS 的 freeform 一行里有这把工具 ? "hover" : "press"；longPress = 只有选择工具 "rightClick"。
// 立场表 PEN_PRESS 现在只剩老程序（src/app/main.ts）在读；这里拿它当「改之前」的对照。
import { describe, it, eq } from "./runner.mjs";
import { TOOLS as BASE_TOOLS } from "../src/user-space/tools/index.ts";
import { makeTransformTools } from "../src/user-space/tools/transform.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { DEFAULT_PHONOLOGY } from "../src/user-space/input-abstraction/index.ts";
import { penPressOf } from "../src/controller/stance.ts";
import type { Tool } from "../src/controller/ids.ts";

const tools = [...BASE_TOOLS, ...makeTransformTools(FREEFORM.transformElements), ...FREEFORM.tools];
const phonologyOf = (id: string) => ({ ...DEFAULT_PHONOLOGY, ...tools.find((t) => t.id === id)?.phonology });

describe("每把工具自己声明音系（输入模块第 14 刀）", () => {
  it("笔的轻按：声明了悬停的，正好是改之前立场表里的那几把", () => {
    for (const t of tools) eq(phonologyOf(t.id).penLight, penPressOf("freeform", t.id as Tool) ? "hover" : "press", t.id);
    eq(tools.filter((t) => phonologyOf(t.id).penLight === "hover").map((t) => t.id).sort().join(" "), "copy create knife loop_cut move poly_build rotate scale");
  });
  it("长按 = 右键：只有选择工具", () => {
    eq(tools.filter((t) => phonologyOf(t.id).longPress === "rightClick").map((t) => t.id).join(" "), "select");
  });
  it("没写的格子照默认音系", () => {
    eq(JSON.stringify(phonologyOf("transform")), JSON.stringify(DEFAULT_PHONOLOGY));
    eq(JSON.stringify(phonologyOf("no_such_tool")), JSON.stringify(DEFAULT_PHONOLOGY));
  });
});
