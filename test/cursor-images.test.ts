// 鼠标光标全部自己画的守卫。created 2026-12-10 by Claude Opus 5.5（user 12-10「全量鼠标都我们自己画，就是不会出现系统的光标」）。
// ① 热点表 src/user-space/ui-adapter/cursors.json 里每个光标的图标都在页面的 sprite 里；界面那一套名字都在表里；左栏上有光标的工具的图标都在表里。
// ② styles.css 里不写裸的系统光标关键字（都是 var(--cur-<名字>, 关键字)，名字只能是 UI_CURSORS 那几个）。
// ③ 界面零件库的 workbench-elements.css 里写了光标的选择器，styles.css 都盖了。
// ④ 拼出来的 CSS 值：两张图、热点照表（加上白边那 1.5 格）。
import { describe, it, assert } from "./runner.mjs";
import { UI_CURSORS, badgeLayout, cursorCss, cursorSvg, layoutCss } from "../src/user-space/ui-adapter/cursor-images.ts";
import { TOOL_FACES } from "../src/controller/tool-faces.ts";

const read = async (p: string): Promise<string> => { const fs = await import("node:fs" as string) as { readFileSync(p: string | URL, e: string): string }; return fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8"); };

describe("cursor-images: 光标全部自己画", () => {
  it("热点表里的图标都在 sprite 里；界面那一套、工具的光标都在表里", async () => {
    const table = JSON.parse(await read("src/user-space/ui-adapter/cursors.json")) as Record<string, { icon: string }>;
    const sprite = await read("assets/icons.svg");
    for (const [k, e] of Object.entries(table)) assert(new RegExp(`<symbol[^>]* id="${e.icon}"`).test(sprite), `光标 ${k} 用的图标 ${e.icon} 不在 assets/icons.svg（重跑 extract-icons.py）`);
    for (const n of UI_CURSORS) assert(n in table, `界面的光标 ${n} 不在 cursors.json`);
    // 现在有光标的工具（新程序左栏上、G R S）：图标都要在表里
    for (const id of ["tweak", "copy", "extrude", "shrink", "inset", "bevel", "loop_cut", "knife", "poly_build", "target_weld", "bridge", "erase", "create", "move", "rotate", "scale"]) {
      const icon = TOOL_FACES[id]?.icon;
      assert(icon && icon in table, `工具 ${id} 的图标 ${icon} 在热点表里没有光标`);
    }
  });
  it("styles.css 里没有裸的系统光标关键字", async () => {
    const css = (await read("styles.css")).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/(?:^|[;{\s])cursor:\s*([^;}]+)/g)) {
      const v = m[1].trim().replace(/\s*!important$/, "");
      const ok = /^var\(--cur-([a-z-]+), [a-z-]+\)$/.exec(v);
      assert(ok && (UI_CURSORS as readonly string[]).includes(ok[1]), `styles.css 里的 cursor: ${v}（要写 var(--cur-<名字>, 关键字)，名字在 UI_CURSORS 里）`);
    }
  });
  it("workbench-elements.css 里写了光标的选择器，styles.css 都盖了", async () => {
    const wbe = await read("vendor/internal-css/workbench-elements.css"), css = await read("styles.css");
    for (const m of wbe.matchAll(/([^{}]+)\{[^{}]*cursor:[^{}]*\}/g)) {
      const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
      for (const s of sel.split(",").map((x) => x.trim())) assert(css.includes(s), `workbench-elements.css 的 ${s} 写了光标，styles.css 里没有盖`);
    }
  });
  it("拼出来的值：1x、2x 两张，热点 = 表里的数 + 白边 1.5 格（取整）；带定位记号的热点在记号上", () => {
    const v = cursorCss('<path d="M1 1"/>', { icon: "x", hot: [5, 2.5] }, "default");
    assert(v.startsWith("image-set(") && v.includes(" 1x, ") && v.includes(" 2x) 7 4, default"), v);
    assert(cursorCss('<path d="M1 1"/>', { icon: "x", hot: [12, 12] }, "default", false).endsWith(" 14 14, default"));
    assert(cursorCss('<path d="M1 1"/>', { icon: "x", hot: [12, 12] }, "default", false, 0.85).endsWith(" 11 11, default"));   // 缩小的光标热点跟着缩
    assert(cursorCss('<path d="M1 1"/>', { icon: "x", mark: "plus" }, "default", false).endsWith(" 5 5, default"));   // 记号在左上 (3,3) + 白边
    assert(cursorSvg("", 2).includes('width="54"'));
    assert(layoutCss(badgeLayout('<path d="M1 1"/>', [5, 2.5], '<path d="M2 2" stroke-width="1.1"/>'), "default", false).endsWith(" 7 4, default"));   // 带角标的热点 = 箭头的
    assert(badgeLayout("", [5, 2.5], '<path stroke-width="1.1"/>').inner.includes('stroke-width="2.20"'));   // 角标缩小、线宽放回去
  });
});
