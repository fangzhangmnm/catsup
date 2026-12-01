// 交互内核和界面之间的抽象接口的守卫（UX 表第 33 件）。created 2026-12-01 by Claude Fable 5.2。
// ① 接口上的三种东西和 display 只有普通数据，没有函数；函数只在接口本身和账上。② 右键弹出的零件只认识接口，不 import 文档、工作台、系统层、底座。
// ③ 壳里「界面零件」那几个零件（左栏、撤销钮、提示行、藏窗）不碰文档、工作台、底座。
import { describe, it, assert } from "./runner.mjs";

const read = async (p: string): Promise<string> => { const fs = await import("node:fs" as string) as { readFileSync(p: string | URL, e: string): string }; return fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8"); };
const body = (src: string, name: string): string => { const m = new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`).exec(src); if (!m) throw new Error(`no interface ${name}`); return m[1].replace(/\/\*\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""); };

describe("interaction-ui-interface: 交互内核和界面之间的抽象接口", () => {
  it("接口上过的东西只有数据，没有函数", async () => {
    const src = await read("src/interface/interaction/ui-interface.ts");
    for (const n of ["UserConfigField", "InteractionActionItem", "InteractionTooltipText", "RailGroup", "InteractionPopup", "InteractionDisplay"]) assert(!/[(]|=>/.test(body(src, n)), `${n} 里有函数`);
    const members = [...body(src, "InteractionUiInterface").matchAll(/^\s*(?:readonly )?(\w+)/gm)].map((m) => m[1]);
    assert(members.join(",") === "display,cursor,set,act", `接口是四个成员 display / cursor / set / act，现在是 ${members.join(",")}（改形状要先报 user）`);
  });
  it("右键弹出的零件只认识接口", async () => {
    const src = await read("src/app/context-popup.ts");
    const from = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    for (const f of from) assert(f === "../interface/interaction/ui-interface.ts" || f.startsWith("./"), `context-popup.ts 不该 import ${f}`);
  });
  it("壳里的界面零件只用 ui", async () => {
    const src = await read("src/app/boot.ts");
    for (const part of ["toolbarPart", "undoButtonsPart", "chromePart", "hintPart"]) {
      const m = new RegExp(`function ${part}\\(\\)[\\s\\S]*?\\n\\}\\n`).exec(src);
      if (!m) throw new Error(`boot.ts 里没有 ${part}`);
      const code = m[0].replace(/\/\/.*$/gm, "");
      assert(!/\b(doc|wb|base|kernel)\./.test(code), `${part} 里碰了文档、工作台、底座或者交互内核的内部`);
    }
  });
});
