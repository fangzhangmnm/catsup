// 画风工单第 2 刀：画风 = 七条轴的值；渲染引擎只收轴的值，轴 → 旋钮只在 minccino/recipe/compile.ts；入口树的叶子住用户态 src/look/。
// created 2026-10-29 by Claude Opus 5.5（那时叫 minccino-preset.test.ts，测引擎里那张画风表）· rewritten 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）
import { describe, it, eq, assert } from "./runner.mjs";
import { compileLook, isStyled, recipePasses, ENGINE_PLAIN_LOOK } from "../src/minccino/recipe/index.ts";
import { planFrame } from "../src/minccino/graph/frame-graph.ts";
import type { Look } from "../src/minccino/index.ts";
import { LOOK_TREE, lookLeaves, SKETCH_LOOK } from "../src/look/tree.ts";
import { isLook, isLookPreset } from "../src/look/check.ts";
import { openWorkbench, type Json } from "../src/user-space/workbench/index.ts";
import { LOOK, LOOK_PRESETS, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { exportWorkbench, importWorkbench } from "../src/user-space/workbench/files.ts";
const { readFileSync, readdirSync, statSync } = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };
const { join } = (await import("node:path" as string)) as { join(...p: string[]): string };

const leaf = (id: string): Look => { const l = lookLeaves().find((x) => x.id === id); if (!l) throw new Error(`no leaf ${id}`); return l.look; };
const order = (look: Look): string => planFrame(recipePasses(compileLook(look).recipe), ["frame"]).order.join(",");

describe("画风的七条轴（画风工单第 2 刀）", () => {
  it("入口树：七片叶子，id 不重；每片都是合法的一份画风、写了说明和出处，引擎全画得出来（没有一条画不出来的）", () => {
    const L = lookLeaves();
    eq(L.map((l) => l.id).join(","), "realistic,sketch,pixel-outline,one-bit,crt-tron,papercut,bronze");
    eq(new Set(L.map((l) => l.id)).size, L.length);
    eq(LOOK_TREE.map((g) => g.name).join(","), "default,retro,sculpt", "三个大类（user 12-09）");
    for (const l of L) {
      assert(isLook(l.look), `${l.id} 过不了文件的检查`);
      assert(l.note.length > 0 && l.source.length > 0, `${l.id} 缺说明 / 出处`);
      eq(compileLook(l.look).gaps.join(" / "), "", `${l.id} 有画不出来的`);
      const plan = planFrame(recipePasses(compileLook(l.look).recipe), ["frame"]);
      for (const must of ["scene", "grid", "aux"]) assert(plan.order.includes(must), `${l.id} 少了 ${must}：${plan.order.join(" → ")}`);
    }
    eq(JSON.stringify(SKETCH_LOOK), JSON.stringify(ENGINE_PLAIN_LOOK), "线稿 = 引擎自己的那一份（VR、缩略图照它画）");
  });

  it("每片叶子排出来的一帧和以前那张画风表一样（Tron 少了一块和背景同色的地面）", () => {
    eq(order(leaf("sketch")), "scene,grid,aux");
    eq(order(leaf("pixel-outline")), "scene,grid,aux,pixelOutline,upscale");
    eq(order(leaf("one-bit")), "scene,grid,aux,pixelOutline,upscale");
    eq(order(leaf("papercut")), "aoBake,ground,scene,grid,aux");
    eq(order(leaf("crt-tron")), "scene,grid,aux,glow,bloom,composite,upscale");
    eq(order(leaf("realistic")), "aoBake,envBake,ground,scene,grid,aux");
    eq(order(leaf("bronze")), "aoBake,envBake,ground,scene,grid,aux");
    assert(!isStyled(compileLook(leaf("sketch")).recipe) && !isStyled(compileLook(leaf("papercut")).recipe), "原生分辨率、没有后处理的不走屏幕那条路");
  });

  it("轴翻成旋钮：照轴推的几样（网格、地面三色轴、Tron 的选中）和以前表里写的数一样", () => {
    const one = compileLook(leaf("one-bit")).recipe;
    eq(JSON.stringify(one.post.dither), JSON.stringify({ dark: 0x111111, light: 0xf4f1e8 }));
    eq(one.light.gridColor, 0x111111); eq(one.light.gridStipple, true); eq(one.ownMarks, true);
    eq(one.material.flat!.steps, 1, "两阶 = 色阶数 − 1");
    const tron = compileLook(leaf("crt-tron")).recipe;
    eq(tron.light.gridColor, 0x207380, "Tron 的网格 = 线色 × 0.5（以前表里写死的 #207380）");
    eq(tron.light.axisColors!.join(","), [0x3fe6ff, 0x3fe6ff, 0x3fe6ff].join(","));
    eq(tron.material.rim!.select, 0xff9a2e, "选中的面拉向选中的边的颜色（Clu 橙）");
    eq(tron.material.edges, "all"); assert(!!tron.material.glow && tron.material.shade === "rim");
    eq(JSON.stringify(tron.post.bloom), JSON.stringify({ amount: 1.8, radius: 1.2, cap: 1.8, vignette: 0.55 }));
    eq(JSON.stringify(tron.screen), JSON.stringify({ pixelate: 3, fixed: null, kind: "crt-tv" }));
    const bronze = compileLook(leaf("bronze")).recipe;
    eq(bronze.material.colorize, "none"); eq(bronze.material.surface.map((l) => l.recipe).join(","), "sand-cast,patina");
    eq(compileLook(leaf("papercut")).recipe.material.colorize, "part");
  });

  it("Tron 的面和线拆开了：轮廓光的面配线稿、发光的线配跟相机的平光，各自翻得出来", () => {
    const t = leaf("crt-tron");
    const faceOnly = compileLook({ ...t, line: { sketch: true, outline: null, glow: null } }).recipe;
    assert(faceOnly.material.shade === "rim" && faceOnly.material.glow === null && faceOnly.material.edges === "all", "只要轮廓光的面");
    eq(faceOnly.light.gridColor, undefined, "没有发光的线 = 网格照背景算");
    const lineOnly = compileLook({ ...SKETCH_LOOK, line: t.line }).recipe;
    assert(lineOnly.material.shade === "camera" && lineOnly.material.rim === null && !!lineOnly.material.glow, "只要发光的线");
  });

  it("画不出来的组合：照最近的画、交回一句话，值不动", () => {
    const odd: Look = { ...SKETCH_LOOK, environment: { kind: "document" }, pixel: { mode: "fixed", width: 320, height: 240 },
      color: { ...SKETCH_LOOK.color, palette: ["#000000", "#555555", "#aaaaaa", "#ffffff"], dither: "n64", bitsPerChannel: 5 } };
    const before = JSON.stringify(odd), c = compileLook(odd);
    eq(JSON.stringify(odd), before, "翻的时候不改值");
    for (const w of ["照文档", "色板", "N64", "色深"]) assert(c.gaps.some((g) => g.includes(w)), `少了「${w}」那一句：${c.gaps.join(" / ")}`);
    eq(JSON.stringify(c.recipe.screen.fixed), JSON.stringify({ width: 320, height: 240 }), "固定屏照宽高画");
    assert(!c.gaps.some((g) => g.includes("固定屏")), "固定屏接上了、不再说没照着画");
    assert(compileLook({ ...SKETCH_LOOK, screen: leaf("crt-tron").screen }).gaps.some((g) => g.includes("辉光")), "平光的面不知道自己哪里发光：说一句");
    const full = compileLook({ ...SKETCH_LOOK, lighting: { kind: "full" } });
    assert(full.recipe.material.shade === "camera" && full.gaps.some((g) => g.includes("全量")), "全量没有天 = 照平光画、说一句");
  });

  it("文件里的检查：程序认识的格要在、要对；不认识的格不拦", () => {
    const t = leaf("crt-tron");
    assert(isLook(JSON.parse(JSON.stringify(t))), "叶子过 JSON 来回照样合法");
    assert(!isLook({ ...t, lighting: { kind: "raytrace" } }), "不认识的光照 = 不合法");
    assert(!isLook({ ...t, surface: { ...t.surface, base: "#FFF" } }), "颜色只认 #rrggbb 小写");
    assert(!isLook({ ...t, pixel: { mode: "fill", sizePx: 0 } }), "像素至少 1");
    const { screen: _x, ...noScreen } = t; assert(!isLook(noScreen), "少一条轴 = 不合法");
    assert(!isLook({ ...t, marks: undefined }), "选中的那一套要在");
    assert(isLook({ ...t, future: { a: 1 }, screen: { ...t.screen, curvature: 0.2 } }), "以后加的轴、加的参数不拦");
    assert(isLookPreset({ name: "我的", look: t }) && !isLookPreset({ name: "", look: t }), "preset 要有名字");
  });

  it("视图里的 look 按编辑器场景各一份、look_presets 整份文件一份；存进文件再读回来一样，不认识的格原样带着", () => {
    const wb = openWorkbench(WORKBENCH_KEYS);
    eq(JSON.stringify(wb.view.get(LOOK, "S1")), JSON.stringify(SKETCH_LOOK), "一开始 = 线稿");
    const mine = { ...leaf("crt-tron"), future: { a: 1 } } as Look;
    wb.view.set(LOOK, mine, "S1"); wb.view.set(LOOK_PRESETS, [{ name: "我的 Tron", look: leaf("crt-tron") }]);
    const stored = JSON.parse(JSON.stringify(exportWorkbench(wb))) as Record<string, Json>;
    const view = JSON.stringify(stored);
    assert(view.includes('"look"') && view.includes('"look_presets"'), "两个键进了视图");
    const wb2 = openWorkbench(WORKBENCH_KEYS);
    eq(importWorkbench(wb2, stored).length, 0, "都读了");
    eq(JSON.stringify(wb2.view.get(LOOK, "S1")), JSON.stringify(mine), "读回来一样（带着不认识的格）");
    eq(JSON.stringify(wb2.view.get(LOOK, "S2")), JSON.stringify(SKETCH_LOOK), "别的编辑器场景照默认");
    eq(wb2.view.get(LOOK_PRESETS)[0]!.name, "我的 Tron");
  });

  it("渲染引擎不认识画风的名字：src/minccino 里没有叶子的 id、不 import src/look", () => {
    const files: string[] = [];
    const walk = (d: string): void => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".ts")) files.push(p); } };
    walk("src/minccino");
    // minccino/material/ 里「小学四管线」那张表（GRADE_SCHOOL_READS）按 10-29 的画风名字写着管线名，渲染不用它（只有它自己的测试），这一刀没动：记在画风工单第 2 刀做出来的样子里
    files.splice(files.indexOf(join("src/minccino/material/index.ts")), 1);
    const ids = lookLeaves().map((l) => l.id);
    for (const f of files) {
      const t = readFileSync(f, "utf8");
      assert(!/from\s+"[^"]*\/look\//.test(t), `${f} import 了用户态的画风`);
      for (const id of ids) assert(!t.includes(`"${id}"`), `${f} 写着画风的名字 "${id}"`);
    }
  });
});
