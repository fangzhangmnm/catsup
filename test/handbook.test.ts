// test/handbook.test.ts —— 使用手册（src/app/handbook.ts、help-sheet.ts）的守卫。created 2026-12-28 by Claude Code（首发工单第 3 刀）
import { describe, it, eq, assert } from "./runner.mjs";
import { ALL_LAYERS, LAYER_DOCS } from "../src/controller/keymap.ts";
import { HANDBOOK } from "../src/app/handbook.ts";
import { ACTIONS_EN, LAYERS_EN } from "../src/app/handbook-keys-en.ts";
import { handbookBindings, handbookHtml, handbookKeys } from "../src/app/help-sheet.ts";

describe("使用手册", () => {
  it("键表的每一层都有名字（绘制那一层漏过）", () => {
    eq(ALL_LAYERS.filter((L) => !LAYER_DOCS[L.id]).map((L) => L.id).join(","), "");
  });
  it("露出来的每一层、每一条快捷键都有英文", () => {
    const shown = handbookBindings();
    eq([...new Set(shown.map((x) => x.layer.id))].filter((id) => !LAYERS_EN[id]).join(","), "", "层");
    eq([...new Set(shown.map((x) => x.binding.action))].filter((a) => !ACTIONS_EN[a]).join(","), "", "动作");
    const han = /\p{Script=Han}/u, rows = handbookKeys("en").flatMap((g) => g.rows).filter((r) => han.test(r.keys + r.does));
    eq(rows.map((r) => r.keys).join(","), "", "英文的表里还有中文");
  });
  it("绘制的键在表里；还没做的、现在轮不到的不在表里", () => {
    const zh = handbookKeys("zh"), rows = (id: string): string[] => zh.find((g) => g.id === id)?.rows.map((r) => r.keys) ?? [];
    for (const k of ["B", "E", "[", "]"]) assert(rows("paint").includes(k), `绘制 ${k}`);
    for (const k of ["Space", "Ctrl+X", "Ctrl+C", "X"]) assert(!rows("global").includes(k), `到处都在 ${k}`);
    assert(rows("global").includes("Ctrl+V"), "粘贴图片在");
    assert(rows("workbench:freeform").includes("Ctrl+Shift++"), "加号键本身的和弦不漏");
    assert(rows("typing").length === 1, "打数在");
  });
  it("中文、英文同样几节；画出来没有漏掉的加粗记号", () => {
    eq(HANDBOOK.zh.map((s) => s.id).join(","), HANDBOOK.en.map((s) => s.id).join(","));
    for (const lang of ["zh", "en"] as const) assert(!handbookHtml(lang).includes("*".repeat(2)), lang);
  });
});
