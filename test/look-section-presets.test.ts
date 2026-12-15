// 屏幕和画风工单第 74 件：每一格只有一个预设能填它，链条只有一条：文件里写的 → 这一节的预设 → 画风点名用哪个预设；画风不越过子预设直接填子树里的格。
// created 2026-12-15 by Claude Opus 5.5（user 12-15「同意」）。
import { describe, it, eq, assert } from "./runner.mjs";
/** 数组、对象比 JSON（runner 的 eq 是 ===）。 */
const same = (a: unknown, b: unknown, msg?: string): void => eq(JSON.stringify(a), JSON.stringify(b), msg);
import { lookLeaves } from "../src/look/tree.ts";
import { DEVICE_BLOCKS, fillTemplate, lookGaps, minimizeLook, resolveLook, type StoredLook } from "../src/look/stored.ts";
import { isStoredLook } from "../src/look/check.ts";
import { environmentFill } from "../src/look/environments.ts";
import { themeMarks } from "../src/look/themes.ts";

describe("各节的预设（屏幕和画风工单第 74 件）", () => {
  it("画风模板只点名子预设、只自己填表面、线、抖动：不写屏幕的块、配色、选中的那一套、光照、环境", () => {
    const allowed = new Set(["surface", "line", "color", "device", "environment_preset", "theme_preset"]);
    for (const l of lookLeaves()) {
      const bad = Object.keys(l.look).filter((k) => !allowed.has(k));
      same(bad, [], `画风「${l.name}」越过子预设写了 ${bad.join("、")}`);
      same(Object.keys((l.look.color ?? {}) as object), l.look.color ? ["dither"] : [], `画风「${l.name}」的 color 只许有抖动`);
    }
  });
  it("像素描边换一块模拟屏幕 = 那块屏真的分辨率（以前被画风写死的 ×3 盖住）", () => {
    const p = resolveLook({ preset: "pixel-outline", device: "gba" }).look.pixel;
    assert(p.mode === "fixed" && p.width === 240 && p.height === 160, JSON.stringify(p));
  });
  it("1-bit 跟着模板 = 墨和米白纸两色、×3（从屏幕预设「1-bit 纸」来）；换成 GB = 色板跟着屏幕走", () => {
    const own = resolveLook({ preset: "one-bit" }).look;
    same(own.color.palette, ["#111111", "#f4f1e8"]);
    assert(own.pixel.mode === "fill" && own.pixel.pixel_size === 3, JSON.stringify(own.pixel));
    same(resolveLook({ preset: "one-bit", device: "gb" }).look.color.palette, null);
  });
  it("选中的那一套：没点名主题色 = 跟环境推荐的；点了名 = 主题色；文件写的盖在最上面", () => {
    same(fillTemplate({ preset: "sketch" }).filled.marks, environmentFill("paper")!.marks);
    same(fillTemplate({ preset: "sketch", theme_preset: "red" }).filled.marks, themeMarks("red"));
    const s: StoredLook = { preset: "sketch", theme_preset: "red", marks: { face_selected: "#000000" } as never };
    eq(fillTemplate(s).filled.marks.face_selected, "#000000");
    eq(minimizeLook({ preset: "sketch", theme_preset: "red", marks: themeMarks("red")! }).marks, undefined, "和主题色一样的选中色不写");
  });
  it("老文件里画风那一格的色板：合法、不读、说一句，存的时候不写", () => {
    const old = { preset: "sketch", color: { palette: ["#000000", "#ffffff"], dither: "none" } } as unknown as StoredLook;
    assert(isStoredLook(old));
    eq(resolveLook(old).look.color.palette, null);
    assert(lookGaps(old).some((n) => n.includes("色板")), "要说一句");
    eq(Object.keys(minimizeLook(old).color ?? {}).includes("palette"), false);
  });
  it("屏幕填的块里有色板", () => { assert((DEVICE_BLOCKS as readonly string[]).includes("palette")); });
});
