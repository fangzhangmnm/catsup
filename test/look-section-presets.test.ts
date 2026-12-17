// 屏幕和画风工单第 74 件：每一格只有一个预设能填它，链条只有一条：文件里写的 → 这一节的预设 → 画风点名用哪个预设；画风不越过子预设直接填子树里的格。
// created 2026-12-15 by Claude Opus 5.5（user 12-15「同意」）。
import { describe, it, eq, assert } from "./runner.mjs";
/** 数组、对象比 JSON（runner 的 eq 是 ===）。 */
const same = (a: unknown, b: unknown, msg?: string): void => eq(JSON.stringify(a), JSON.stringify(b), msg);
import { lookLeaves } from "../src/look/tree.ts";
import { DEVICE_BLOCKS, fillTemplate, lookFovYRecommendation, lookGaps, minimizeLook, overriddenSlots, resolveLook, type StoredLook } from "../src/look/stored.ts";
import { isStoredLook } from "../src/look/check.ts";
import { environmentFill } from "../src/look/environments.ts";
import { RENDER_STRATEGIES, renderFill } from "../src/look/render-strategies.ts";
import { compileLook } from "../src/minccino/recipe/index.ts";
import { openViewSettings } from "../src/user-space/interaction/view-settings.ts";
import { VIEW_SETTINGS_FOLD, VIEW_SETTINGS_GROUP, VIEW_SETTINGS_WINDOW } from "../src/user-space/interaction/ui-interface.ts";
import { cameraFollowsLook } from "../src/user-space/interaction/look-camera.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { EDITOR_CAMERA, LOOK, LOOK_PRESETS, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { themeMarks } from "../src/look/themes.ts";

describe("各节的预设（屏幕和画风工单第 74 件）", () => {
  it("画风模板只点名子预设、只自己填表面、抖动：不写屏幕的块、配色、选中的那一套、光源、环境、面的着色、线", () => {
    const allowed = new Set(["surface", "color", "device", "environment_preset", "render_strategy", "theme_preset"]);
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
    same(own.color.palette, { colors: ["#111111", "#f4f1e8"], shadows: [0, 0] });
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

describe("渲染策略（屏幕和画风工单第 82 件）", () => {
  it("每片画风都点名了一个表里有的渲染策略；每个渲染策略放到线稿上都画得出来", () => {
    for (const l of lookLeaves()) assert(renderFill(l.look.render_strategy ?? "") !== null, `画风「${l.name}」点名的渲染策略不在表里：${l.look.render_strategy}`);
    for (const r of RENDER_STRATEGIES) {
      const s: StoredLook = { preset: "sketch", render_strategy: r.id };
      assert(isStoredLook(s)); same(fillTemplate(s).filled.shading, r.fill.shading, r.name); same(fillTemplate(s).filled.line, r.fill.line, r.name);
    }
    for (const id of ["full", "pixel_art", "prerendered_sprite"]) assert(renderFill(id) !== null, `user 定的渲染策略 ${id} 要在`);
  });
  it("换环境只换光源和背景，不换面的着色；换渲染策略不换光源", () => {
    const sketch = resolveLook({ preset: "sketch" }).look, envChanged = resolveLook({ preset: "sketch", environment_preset: "white_four_tone" }).look, stratChanged = resolveLook({ preset: "sketch", render_strategy: "pixel_art" }).look;
    same(envChanged.shading, sketch.shading); same(envChanged.light, environmentFill("white_four_tone")!.light);
    same(stratChanged.light, sketch.light); same(stratChanged.environment, sketch.environment); same(stratChanged.shading, renderFill("pixel_art")!.shading);
  });
  it("分阶光照是真的分阶（不掺平滑）；固定管线光照是平滑的；无明暗在哪种表面上都是强度 0", () => {
    const q = compileLook(resolveLook({ preset: "gb", render_strategy: "pixel_art" }).look).recipe.material.flat!;
    eq(q.ramp, 0); eq(q.steps, 1, "二阶 = 阶数 − 1");
    eq(compileLook(resolveLook({ preset: "gb", render_strategy: "smooth_outline" }).look).recipe.material.flat!.ramp, 1);
    eq(compileLook(resolveLook({ preset: "casio", render_strategy: "black_outline" }).look).recipe.material.flat!.contrast, 0);
    eq(compileLook(resolveLook({ preset: "pixel-outline" }).look).recipe.material.shade, "none");
  });
  it("光源：天里的太阳钉在世界里、方向照天写的；没有天 = 照跟相机的平光、说一句；像素天不当光照", () => {
    same(compileLook(resolveLook({ preset: "gb", environment_preset: "sea_sky" }).look).recipe.light.key, { followCamera: false, az: 35, el: 45 });
    const noSky = compileLook({ ...resolveLook({ preset: "sketch" }).look, light: { kind: "sun" } });
    eq(noSky.recipe.light.key.followCamera, true); assert(noSky.gaps.some((g) => g.includes("光源")));
    const pix = compileLook(resolveLook({ preset: "realistic", environment_preset: "pixel_meadow_2d" }).look);
    eq(pix.recipe.material.shade, "camera"); assert(pix.gaps.some((g) => g.includes("像素天只当背景")));
  });
  it("不认识的渲染策略照「线稿」、说一句；和渲染策略一样的值不写进文件、改过的只写改了的参数", () => {
    const lost = resolveLook({ preset: "gb", render_strategy: "from-the-future" });
    same(lost.look.shading, renderFill("line_art")!.shading); assert(lost.notes.some((n) => n.includes("from-the-future")));
    const f = fillTemplate({ preset: "gb" }).filled;
    same(minimizeLook({ preset: "gb", shading: f.shading, line: f.line }), { preset: "gb" });
    same(minimizeLook({ preset: "gb", shading: { ...f.shading, contrast: 0.5 } as never }).shading, { contrast: 0.5 });
  });
  it("老文件的光照那一格：合法、不读、说一句，存的时候不写；没有模板的老画风没有新的两格 = 照引擎自己的那一份", () => {
    const old = { preset: "sketch", lighting: { kind: "standard" } } as unknown as StoredLook;
    assert(isStoredLook(old)); same(resolveLook(old).look, resolveLook({ preset: "sketch" }).look);
    assert(lookGaps(old).some((n) => n.includes("光照")), "要说一句"); same(minimizeLook(old), { preset: "sketch" });
    const f = fillTemplate({ preset: "bronze" }).filled;
    const bare = { lighting: { kind: "standard" }, surface: f.surface, environment: f.environment, line: f.line, marks: f.marks, color: f.color, device: "none" } as unknown as StoredLook;
    assert(isStoredLook(bare)); same(resolveLook(bare).look.shading, resolveLook({ preset: "sketch" }).look.shading);
    const saved = minimizeLook(bare); assert(!("lighting" in saved) && isStoredLook(saved), "存了再开照样合法");
  });
  it("视图设置：渲染那一节标题行右边选得到渲染策略；选了写名字、去掉自己的值，跟画风 = 名字去掉；面的着色有真的分阶光照那一档", () => {
    const wb = openWorkbench(WORKBENCH_KEYS), v = openViewSettings({ wb, scene: "S", say: () => {} });
    v.act(VIEW_SETTINGS_WINDOW); v.act(VIEW_SETTINGS_FOLD + "render");
    const render = () => v.display().window!.sections.find((x) => x.id === "render")!;
    const ids = render().picker!.tree.map((n) => n.id);
    for (const r of RENDER_STRATEGIES) assert(ids.includes(`render.pick:${r.id}`), r.name);
    v.act("render.pick:pixel_art"); same(wb.view.get(LOOK, "S"), { preset: "sketch", render_strategy: "pixel_art" }); eq(render().picker!.value, "像素画三渲二");
    const shading = render().fields.find((f) => f.key === "axis:shading")!, def = shading.def as unknown as { values: { id: string; label: string }[] };
    assert(def.values.find((x) => x.id === shading.value)!.label.startsWith("分阶光照 2 阶"));
    v.set(VIEW_SETTINGS_GROUP, "axis:shading", def.values.find((x) => x.label.startsWith("无明暗"))!.id);
    same(wb.view.get(LOOK, "S").shading, { kind: "shadeless" }); eq(render().picker!.value, "自定义");
    v.act("render.follow"); same(wb.view.get(LOOK, "S"), { preset: "sketch" });
  });
  it("视图设置：画风页没有编辑器专用的几格，编辑视图页没有画风的几节；换画风时编辑视图页的行不多不少", () => {
    const wb = openWorkbench(WORKBENCH_KEYS), v = openViewSettings({ wb, scene: "S", say: () => {} });
    v.act(VIEW_SETTINGS_WINDOW);
    const sections = () => v.display().window!.sections, keys = () => sections().flatMap((s) => [s.id, ...s.fields.map((f) => f.key)]).join(",");
    const look = keys();
    v.set(VIEW_SETTINGS_GROUP, "page", "edit-view"); const edit = keys();
    eq(edit, "edit-show,overlays,xray,edit-grid,gridCoplanar,theme,selection_color,edit-tiers,gizmoTier,elementTier");
    for (const k of ["overlays", "xray", "gridCoplanar", "gizmoTier", "elementTier", "selection_color", "theme"]) assert(!look.split(",").includes(k), k);
    for (const id of ["gb", "bronze"]) { v.act(`look.leaf:${id}`); eq(keys(), edit); }
  });
  it("摄像机：视场角写进画风、相机跟着动；存成我的一起存；换屏 = 照新屏推荐的；老名字的推荐不读、说一句（屏幕和画风工单第 100 件、渲染精确性第八节）", () => {
    const wb = openWorkbench(WORKBENCH_KEYS), v = openViewSettings({ wb, scene: "S", say: () => {} });
    const cam = () => Math.round((wb.view.get(EDITOR_CAMERA, "S").fov_y * 180) / Math.PI), section = () => v.display().window!.sections.find((x) => x.id === "camera")!;
    v.act(VIEW_SETTINGS_WINDOW); v.act(VIEW_SETTINGS_FOLD + "camera");
    v.act("device.pick:gb"); eq(cam(), 30, "GB 推荐的");
    v.act("fov.pick:wide"); eq(cam(), 60); eq(section().picker!.value, "广角 60°");
    v.set(VIEW_SETTINGS_GROUP, "fovY", 52); eq(cam(), 52); eq(section().picker!.value, "自定义"); eq(section().fields[0]!.value, 52);
    assert(isStoredLook(wb.view.get(LOOK, "S"))); eq(v.display().window!.sections[0]!.picker!.value, "自定义", "画风变自定义");
    v.act("look.savePreset"); v.act("look.leaf:sketch"); eq(cam(), 45);
    assert(wb.view.get(LOOK_PRESETS)[0]!.look.camera !== undefined); v.act("look.preset:0"); eq(cam(), 52, "模板里存着视场角");
    v.act("device.pick:dos"); eq(cam(), 74, "换屏 = 新屏推荐的"); v.act("fov.pick:tele"); v.act("fov.follow"); eq(cam(), 74);
    wb.view.set(LOOK, { preset: "sketch", camera: { fov_y_recommendation: 1 } }, "S"); cameraFollowsLook(wb, "S"); eq(wb.view.get(EDITOR_CAMERA, "S").fov_y, 1);
    assert(!isStoredLook({ preset: "sketch", camera: { fov_y_recommendation: 0 } }));
    const old = { preset: "sketch", camera: { fov_y: 1 } } as unknown as StoredLook;
    assert(isStoredLook(old), "老名字的那一格不连累整份画风"); eq(lookFovYRecommendation(old), lookFovYRecommendation({ preset: "sketch" } as StoredLook), "跟屏幕推荐的");
    assert(lookGaps(old).some((x) => x.includes("推荐的视场角"))); eq(overriddenSlots(old).length, 0); assert(!("camera" in minimizeLook(old)), "存的时候不写");
    eq(lookFovYRecommendation(LOOK.initial), EDITOR_CAMERA.initial.fov_y, "新文档一开始相机就是推荐的（打开时不再对齐）");
  });
});
