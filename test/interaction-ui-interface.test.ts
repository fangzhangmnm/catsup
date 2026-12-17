// 交互内核和界面之间的抽象接口的守卫（UX 表第 33 件）。created 2026-12-01 by Claude Fable 5.2。
// ① 接口上的三种东西和 display 只有普通数据，没有函数；函数只在接口本身和账上。
// ②（UX 表第 34 件，2026-12-02）适配器 src/user-space/ui-adapter/ 和它用到的界面小部件的 import 只许指向名单里的几处；交互内核不 import 适配器和 app 壳；只有总接线 import 适配器。
import { describe, it, assert } from "./runner.mjs";

const read = async (p: string): Promise<string> => { const fs = await import("node:fs" as string) as { readFileSync(p: string | URL, e: string): string }; return fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8"); };
const body = (src: string, name: string): string => { const m = new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`).exec(src); if (!m) throw new Error(`no interface ${name}`); return m[1].replace(/\/\*\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""); };

describe("interaction-ui-interface: 交互内核和界面之间的抽象接口", () => {
  it("接口上过的东西只有数据，没有函数", async () => {
    const src = await read("src/user-space/interaction/ui-interface.ts");
    for (const n of ["InteractionField", "InteractionSection", "InteractionPicker", "InteractionActionItem", "InteractionTooltipText", "RailGroup", "InteractionPopup", "DragControl", "ViewCube", "ViewNavigationDisplay", "InteractionDisplay", "ListRow", "ListCell", "ListDisplay"]) assert(!/[(]|=>/.test(body(src, n)), `${n} 里有函数`);
    // 绘制工单第 18 刀（2026-12-12）：接口上的字段只有一种类型、「一节」也只有一种。
    for (const n of ["UserConfigField", "LastStepEditField", "ObjectField", "ViewSettingsField", "ObjectSection", "ViewSettingsSection"]) assert(!new RegExp(`\\b(interface|type) ${n}\\b`).test(src), `接口上又多了一种字段 / 一节的类型 ${n}（只留 InteractionField、InteractionSection）`);
    const fieldLike = [...src.matchAll(/export interface (\w+) \{([\s\S]*?)\n\}/g)].filter((m) => /readonly def: /.test(m[2]) && /readonly value: /.test(m[2])).map((m) => m[1]);
    assert(fieldLike.join(",") === "InteractionField", `带声明和值的类型只许 InteractionField 一个，现在是 ${fieldLike.join(",")}`);
    const members = [...body(src, "InteractionUiInterface").matchAll(/^\s*(?:readonly )?(\w+)/gm)].map((m) => m[1]);
    assert(members.join(",") === "display,cursor,set,act,drag,list", `接口是六个成员 display / cursor / set / act / drag / list（drag = user 2026-12-02 定加的；list = 2026-12-06 层级窗口加的，清单里一行上带参数的动作），现在是 ${members.join(",")}（改形状要先报 user）`);
  });
  // UX 表第 34 件（2026-12-02 Claude Fable 5.2）：适配器 src/user-space/ui-adapter/ 和它用到的界面小部件够不着文档、工作台、系统层、数据基座、交互内核的内部。
  it("适配器和它用到的界面小部件只 import 接口的类型文件、界面小部件、手感和配置表的常数、小库", async () => {
    const fs = await import("node:fs" as string) as { readdirSync(p: string | URL): string[]; readFileSync(p: string | URL, e: string): string };
    const path = await import("node:path" as string) as { posix: { join(...p: string[]): string; dirname(p: string): string; normalize(p: string): string } };
    const ADAPTER = "src/user-space/ui-adapter";
    const allowed = (f: string): boolean => f.startsWith(`${ADAPTER}/`) || f === "src/user-space/interaction/ui-interface.ts" || f.startsWith("src/app/ui/") || f === "src/user-space/input-abstraction/index.ts" || f.startsWith("src/controller/") || f.startsWith("src/utilities/");
    /** 这两类文件的 import 都要查：适配器自己的、从适配器够得着的界面小部件（src/app/ui/）。 */
    const checked = (f: string): boolean => f.startsWith(`${ADAPTER}/`) || f.startsWith("src/app/ui/");
    const queue = fs.readdirSync(new URL(`../${ADAPTER}`, import.meta.url)).filter((n) => n.endsWith(".ts")).map((n) => `${ADAPTER}/${n}`), seen = new Set(queue);
    assert(queue.length > 0, "适配器的目录是空的");
    while (queue.length) {
      const file = queue.pop()!, src = await read(file);
      for (const m of src.matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)) {
        const to = path.posix.normalize(path.posix.join(path.posix.dirname(file), m[1]));
        assert(allowed(to), `${file} 不该 import ${to}`);
        if (checked(to) && !seen.has(to)) { seen.add(to); queue.push(to); }
      }
    }
  });
  it("交互内核不 import 适配器和 app 壳；src 里只有总接线 src/app/boot.ts import 适配器", async () => {
    const fs = await import("node:fs" as string) as { readdirSync(p: string | URL, o: { recursive: true }): string[] };
    const all = fs.readdirSync(new URL("../src", import.meta.url), { recursive: true }).map((n) => `src/${String(n).replace(/\\/g, "/")}`).filter((n) => n.endsWith(".ts"));
    for (const file of all) {
      const src = await read(file), from = [...src.matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)].map((m) => m[1]);
      if (file.startsWith("src/user-space/interaction/")) for (const f of from) assert(!f.includes("/ui-adapter/") && !f.includes("/app/"), `${file} 不该 import ${f}`);
      if (!file.startsWith("src/user-space/ui-adapter/") && file !== "src/app/boot.ts") for (const f of from) assert(!f.includes("ui-adapter/"), `${file} 不该 import 适配器（${f}）`);
    }
  });
  // UX 表第 37 件（2026-12-02 Claude Fable 5.2）：交互内核只管规则；翻译这类功能在交互外围，组装单独一个文件；画面上的标记只从 interaction.marks 出去。
  it("交互内核不 import 交互外围和组装；交互外围不 import 交互内核和组装；总接线不读底座、不自己翻标记", async () => {
    const imports = async (f: string) => [...(await read(f)).matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)].map((m) => m[1]);
    for (const f of ["kernel.ts", "actions.ts", "command-say.ts", "ui-interface.ts"]) for (const to of await imports(`src/user-space/interaction/${f}`)) assert(!to.includes("periphery/") && !to.includes("assembly"), `交互内核的 ${f} 不该 import ${to}`);
    for (const to of await imports("src/user-space/interaction/periphery/marks.ts")) assert(!/\/(kernel|actions|command-say|assembly)\.ts$/.test(to), `交互外围不该 import ${to}`);
    const boot = await read("src/app/boot.ts");
    assert(!/openToolBase|openInteractionKernel|\bbase\./.test(boot.replace(/^\s*\/\/.*$/gm, "")), "boot.ts 不直接装底座和交互内核、不读底座（组装在 src/user-space/interaction/assembly.ts）");
    assert(!/handleAux|highlightAux|getElementById\("lasso"\)/.test(boot), "boot.ts 里不翻画面上的标记（翻译在 src/user-space/interaction/periphery/marks.ts）");
    const marks = (await read("src/user-space/interaction/periphery/marks.ts")).replace(/^\s*\/\/.*$/gm, "");
    assert(!/\b0x[0-9a-fA-F]{6}\b|Px\b/.test(marks), "翻译里不出现颜色值和像素数（归画风的函数 src/look/ux/answer.ts）");
  });
  // UX 表第 36 件「键盘只在输入抽象层听」（2026-12-02 Claude Fable 5.2）2026-12-11 并进了 test/input-listen-guard.test.ts（输入模块施工单第 19 刀：从 boot.ts 走得到的代码，输入模块以外不在整页、画布上听输入）。
  it("总接线不直接叫底座收输入的口；输入抽象层交出去的那一个接口是十四个成员（2026-12-02 加 wheel，user「同意」；12-11 输入模块施工单第 15 刀加 confirm、cancel，第 17 刀加 pressAnywhere；12-17 第 28 刀 multiFingerTap 换成 documentKey、加 captured）", async () => {
    const boot = await read("src/app/boot.ts");
    assert(!/\bbase\.(pointer|key|gestureKey|context|keyboardStart|borrow|putBack|gestureWheel)\(/.test(boot), "boot.ts 直接叫了底座收输入的口（输入只进 kernel.input）");
    assert(/attachInput\(/.test(boot) && !/attachGestures|openToolChannel|attachKeyboardInputRouter/.test(boot), "boot.ts 接输入只叫 attachInput 一处");
    const members = [...body(await read("src/user-space/input-abstraction/index.ts"), "InputReceiver").matchAll(/^\s*(?:readonly )?(\w+)/gm)].map((m) => m[1]);
    assert(members.join(",") === "key,documentKey,confirm,cancel,pointer,cursor,pressAnywhere,rightClick,look,wheel,gestureInProgress,captured,phonology,viewport", `InputReceiver 现在是 ${members.join(",")}（加一个成员 = 输入那一侧开口子，先报 user）`);
  });
  // UX 表第 38 件（2026-12-02 Claude Fable 5.2）：默认选择行为只有一份，一下按下归不归它只由底座照工具声明的「和选区的关系」判。
  it("各把工具不 import 默认选择行为、「选」那把工具、框选的手势；src 里 import 默认选择行为的只有底座和交互的组装", async () => {
    const fs = await import("node:fs" as string) as { readdirSync(p: string | URL, o?: { recursive: boolean }): string[] };
    const SELECTION = /from "[^"]*\/(default-selection|select|area-select)\.ts"/;
    const tools = fs.readdirSync(new URL("../src/freeform/tools", import.meta.url)).filter((n) => n.endsWith(".ts"));
    assert(tools.length > 0, "自由建模的工具目录是空的");
    for (const n of tools) assert(!SELECTION.test(await read(`src/freeform/tools/${n}`)), `src/freeform/tools/${n} 里有选的代码（import 了默认选择行为那几个文件）`);
    const users: string[] = [];
    for (const n of fs.readdirSync(new URL("../src", import.meta.url), { recursive: true }).map((x) => String(x).replace(/\\/g, "/"))) {
      if (!n.endsWith(".ts") || /^(editor|kernel|mesh|scene|format|paint|player)\//.test(n)) continue;
      if (/from "[^"]*\/default-selection\.ts"/.test(await read(`src/${n}`))) users.push(n);
    }
    assert(users.sort().join(",") === "user-space/interaction/assembly.ts,user-space/tools/base.ts", `import 默认选择行为的是 ${users.join(",")}`);
    assert(!/selecting\??: true/.test(await read("src/user-space/tools/tool.ts")), "手势上又有 selecting 标记了（归不归默认选择行为由底座记，工具不说）");
  });
  // 部件引擎工单第 6 刀（2026-12-05 Claude Fable 5.2）：变换这一族住用户态，对 Selection 下指令；图元那一半由管那种几何的引擎照接口交、总接线递进来。
  it("变换这一族（src/user-space/tools/transform.ts）不 import 任何一家引擎；交出去的命令只有 selection.* 和「挪」直接叫的 part.transform", async () => {
    const src = await read("src/user-space/tools/transform.ts"), iface = await read("src/user-space/tools/transform-elements.ts");
    for (const [name, text] of [["transform.ts", src], ["transform-elements.ts", iface]] as const) {
      assert(!/from "[^"]*\/freeform\//.test(text), `${name} import 了自由建模`);
      assert(!/from "[^"]*\/systems\/(parts|selection-broadcasting)\//.test(text), `${name} import 了部件引擎 / selection-broadcasting（只照名字叫命令）`);
    }
    const names = [...new Set([...src.matchAll(/name: "([a-zA-Z.]+)"/g)].map((m) => m[1]))].sort();
    assert(names.join(",") === "part.transform,selection.duplicate,selection.transform", `变换这一族写着的命令名是 ${names.join(",")}（只有一家有的做法由那一家照 TransformElements 交，不在这里写它的命令名）`);
    assert(!/from "\.\/tools\/transform\.ts"/.test(await read("src/freeform/index.ts")), "自由建模又交变换这一族的工具了");
  });
  it("壳里不再有界面零件：boot.ts 不 import 界面小部件里画零件的那几样", async () => {
    const src = await read("src/app/boot.ts");
    for (const w of ["popup-menu", "icon-grid", "ui/icon"]) assert(!new RegExp(`from "[^"]*${w}\\.ts"`).test(src), `boot.ts 不该再 import ${w}（界面零件在 src/user-space/ui-adapter/）`);
    assert(/mountUiAdapter\(/.test(src), "boot.ts 里没有 mountUiAdapter");
  });
});
