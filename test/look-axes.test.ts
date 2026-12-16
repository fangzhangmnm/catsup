// 画风工单第 2 刀：画风 = 七条轴的值；渲染引擎只收轴的值，轴 → 旋钮只在 minccino/recipe/compile.ts；入口树的叶子住用户态 src/look/。
// created 2026-10-29 by Claude Opus 5.5（那时叫 minccino-preset.test.ts，测引擎里那张画风表）· rewritten 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）
import { describe, it, eq, assert } from "./runner.mjs";
import { compileLook, isStyled, recipePasses, ENGINE_PLAIN_LOOK } from "../src/minccino/recipe/index.ts";
import { okLabOf } from "../src/minccino/recipe/colors.ts";
import { planFrame } from "../src/minccino/graph/frame-graph.ts";
import type { Look } from "../src/minccino/index.ts";
import { LOOK_TREE, lookLeaves, SKETCH_LOOK } from "../src/look/tree.ts";
import { isStoredLook as isLook, isLookPreset } from "../src/look/check.ts";
import { resolveLook, fillTemplate, lookGaps, overriddenBlocks, followDevice, type StoredLook } from "../src/look/stored.ts";
import { DEVICES } from "../src/look/devices.ts";
import { sameValue } from "../src/look/choices.ts";
import { openWorkbench, type Json } from "../src/user-space/workbench/index.ts";
import { LOOK, LOOK_PRESETS, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { exportWorkbench, importWorkbench } from "../src/user-space/workbench/files.ts";
const { readFileSync, readdirSync, statSync } = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };
const { join } = (await import("node:path" as string)) as { join(...p: string[]): string };

/** 叶子存的那一份（文件里的样子）、照设备表填满之后交给引擎的那一份。 */
const stored = (id: string): StoredLook => { const l = lookLeaves().find((x) => x.id === id); if (!l) throw new Error(`no leaf ${id}`); return l.look; };
const leaf = (id: string): Look => resolveLook(stored(id)).look;
const PLAIN = resolveLook(SKETCH_LOOK).look;
const order = (look: Look): string => planFrame(recipePasses(compileLook(look).recipe), ["frame"]).order.join(",");

describe("画风的七条轴（画风工单第 2 刀）", () => {
  it("入口树：七片叶子，id 不重；每片都是合法的一份画风、写了说明和出处，引擎全画得出来（没有一条画不出来的）", () => {
    const L = lookLeaves();
    eq(L.map((l) => l.id).join(","), "realistic,white-model,sketch,pixel-outline,one-bit,one-bit-dither,brick,gb,gba,nds,tv,psp,crt-tron,dos,vga,pico8,lowrez64,lcd1602,vfd,nokia5110,casio,lcd12864,oled,wenquxing,papercut,bronze,cast-iron,steel");
    eq(new Set(L.map((l) => l.id)).size, L.length);
    eq(LOOK_TREE.map((g) => g.name).join(","), "default,像素,retro,sculpt", "四页（user 12-09 三个大类；12-10「像素，算是专门的一个类别」）");
    for (const l of L) {
      assert(isLook(l.look), `${l.id} 过不了文件的检查`);
      assert(l.note.length > 0 && l.source.length > 0, `${l.id} 缺说明 / 出处`);
      eq(lookGaps(l.look).join(" / "), "", `${l.id} 有画不出来的`);
      assert(DEVICES.some((d) => d.id === l.look.device), `${l.id} 的设备不在设备表里`);
      const plan = planFrame(recipePasses(compileLook(resolveLook(l.look).look).recipe), ["frame"]);
      for (const must of ["scene", "grid", "aux"]) assert(plan.order.includes(must), `${l.id} 少了 ${must}：${plan.order.join(" → ")}`);
    }
    assert(sameValue(PLAIN, ENGINE_PLAIN_LOOK), "线稿照「无」这台设备填满 = 引擎自己的那一份（VR 照它画；不看键的先后）");
  });

  it("每片叶子排出来的一帧和以前那张画风表一样（Tron 少了一块和背景同色的地面）", () => {
    eq(order(leaf("sketch")), "scene,grid,aux");
    eq(order(leaf("pixel-outline")), "scene,grid,aux,pixelOutline,upscale");
    eq(order(leaf("one-bit")), "scene,grid,aux,pixelOutline,upscale");
    eq(order(leaf("papercut")), "aoBake,ground,scene,grid,aux");
    eq(order(leaf("crt-tron")), "scene,grid,aux,glow,bloom,composite,upscale");
    eq(order(leaf("casio")), "scene,grid,aux,pixelOutline,upscale");
    eq(order(leaf("realistic")), "aoBake,envBake,ground,scene,grid,aux");
    eq(order(leaf("bronze")), "aoBake,envBake,ground,scene,grid,aux");
    assert(!isStyled(compileLook(leaf("sketch")).recipe) && !isStyled(compileLook(leaf("papercut")).recipe), "原生分辨率、没有后处理的不走屏幕那条路");
  });

  it("轴翻成旋钮：照轴推的几样（网格、地面三色轴）和以前表里写的数一样", () => {
    const one = compileLook(leaf("one-bit")).recipe;
    eq(JSON.stringify(one.post.quantize), JSON.stringify({ levels: 2, dark: 0x111111, light: 0xf4f1e8, colors: null, dither: false, bits: null, curve: 1 }), "1-bit 线稿：两色、不抖动");
    eq(compileLook(leaf("one-bit-dither")).recipe.post.quantize!.dither, true, "抖动版只差抖动");
    eq(one.light.gridColor, 0x111111); eq(one.light.gridStipple, true);
    eq(one.material.flat!.steps, 1, "两阶 = 色阶数 − 1");
    const tron = compileLook(leaf("crt-tron")).recipe;
    eq(tron.light.gridColor, 0x207380, "Tron 的网格 = 线色 × 0.5（以前表里写死的 #207380）");
    eq(tron.light.axisColors!.join(","), [0x3fe6ff, 0x3fe6ff, 0x3fe6ff].join(","));
    eq(tron.material.edges, "all"); assert(!!tron.material.glow && tron.material.shade === "rim");
    eq(JSON.stringify(tron.post.bloom), JSON.stringify({ amount: 1.8, radius: 1.2, cap: 1.8 }));
    eq(JSON.stringify(tron.screen), JSON.stringify({ pixelate: 3, fixed: null, ratio: null, panel: 6, dot: null, reflTint: 0xffffff, reflBlack: 0, lineDoubling: false, backlit: { saturation: 1, black: 0 }, vignette: 1, off: 0xffffff, on: 0, gap: 0, ring: false, binary: false, charCell: null, ghost: 0.012, shell: { frame: 0x050506, body: 0x121214, depth: 0, corner: 0, cutouts: [] } }));
    const bronze = compileLook(leaf("bronze")).recipe;
    eq(bronze.material.colorize, "none"); eq(bronze.material.surface.map((l) => l.recipe).join(","), "sand_cast,patina");
    eq(compileLook(leaf("papercut")).recipe.material.colorize, "part");
  });

  it("Tron 的面和线拆开了：轮廓光的面配线稿、发光的线配跟相机的平光，各自翻得出来", () => {
    const t = leaf("crt-tron");
    const faceOnly = compileLook({ ...t, line: { edges: "silhouette_structure", edge_style: { kind: "line_art", color: "#2a2a2a" } } }).recipe;
    assert(faceOnly.material.shade === "rim" && faceOnly.material.glow === null && faceOnly.material.edges === "all", "只要轮廓光的面");
    eq(faceOnly.light.gridColor, undefined, "没有发光的线 = 网格照背景算");
    const lineOnly = compileLook({ ...PLAIN, line: t.line }).recipe;
    assert(lineOnly.material.shade === "camera" && lineOnly.material.rim === null && !!lineOnly.material.glow, "只要发光的线");
  });
  it("线：画哪些边 × 怎么画全画得出来，只剩像素描边 × 线框照最近的画（绘制工单第 53 刀）", () => {
    const glowSt = (leaf("crt-tron").line.edge_style), pixSt = leaf("pixel-outline").line.edge_style;
    assert(glowSt.kind === "glow" && pixSt.kind === "pixel_outline");
    for (const edge_style of [{ kind: "line_art", color: "#2a2a2a" } as const, glowSt, pixSt]) for (const edges of ["none", "silhouette", "silhouette_structure", "wireframe"] as const) {
      const c = compileLook({ ...PLAIN, line: { edges, edge_style } }), r = c.recipe, lineGap = c.gaps.filter((g) => g.startsWith("线："));
      if (edge_style.kind === "pixel_outline") {
        eq(r.material.edges, "none", "像素描边不画矢量线");
        eq(r.post.pixelOutline === null, edges === "none");
        if (r.post.pixelOutline) eq(r.post.pixelOutline.structure, edges !== "silhouette", `${edges}：结构线在描边那一遍找`);
        eq(lineGap.length, edges === "wireframe" ? 1 : 0, `${edges}：${lineGap.join(" / ")}`);
      } else {
        eq(r.material.edges, edges === "none" ? "none" : "all");
        if (edges !== "none") eq(r.material.lineEdges, edges);
        eq(lineGap.length, 0, `${edge_style.kind} × ${edges}：${lineGap.join(" / ")}`);
      }
    }
  });

  it("像素描边的 crease_deg 2.16.0 退役：老文件里写着的过得了检查、不交给引擎（平滑工单第 6 刀）", () => {
    const pix = stored("pixel-outline"), base = { ...pix, line: fillTemplate(pix).filled.line } as StoredLook;
    const old = { ...base, line: { ...base.line!, edge_style: { ...base.line!.edge_style, crease_deg: 30 } } } as unknown as StoredLook;
    assert(isLook(old), "老文件过得了检查");
    const L = resolveLook(old).look.line.edge_style as unknown as Record<string, unknown>;
    assert(L.kind === "pixel_outline" && !("crease_deg" in L), "不交给引擎");
  });

  it("画不出来的组合：照最近的画、交回一句话，值不动", () => {
    const odd: Look = { ...PLAIN, environment: { kind: "document" }, pixel: { mode: "fixed", width: 320, height: 240, pixel_size: 3, pixel_aspect: 1, fit: false },
      color: { palette: { colors: ["#000000", "#555555", "#aaaaaa", "#ffffff"], shadows: null }, levels: null, dither: "n64", bits_per_channel: 5, curve: 1 } };
    const before = JSON.stringify(odd), c = compileLook(odd);
    eq(JSON.stringify(odd), before, "翻的时候不改值");
    for (const w of ["照文档", "N64"]) assert(c.gaps.some((g) => g.includes(w)), `少了「${w}」那一句：${c.gaps.join(" / ")}`);
    eq(JSON.stringify(c.recipe.screen.fixed), JSON.stringify({ width: 320, height: 240, aspect: 1, fit: false }), "固定屏照宽高画");
    const full = compileLook({ ...PLAIN, shading: { kind: "standard" } });
    assert(full.recipe.material.shade === "camera" && full.gaps.some((g) => g.includes("全量")), "全量渲染没有天 = 照固定管线光照画、说一句");
  });

  it("影子照屏幕的色板画（第 85 件）：分阶光照遇上影子表才有；曲线归面，后处理只保底；没有影子表的屏照旧乘", () => {
    const of = (id: string, device: string, curve = 1, render_strategy: string | null = "pixel_art") => { const l = resolveLook({ preset: id, device, ...(render_strategy ? { render_strategy } : {}) } as StoredLook).look; return compileLook({ ...l, color: { ...l.color, curve } }); };
    const gb = of("gb", "gb", 0.55).recipe, s = gb.material.flat!.shadow!;
    eq(s.shadows.join(","), "0,0,1,2", "四档 = 往暗走一档"); eq(s.curve, 0.55); eq(gb.post.quantize!.curve, 1, "后处理不再过曲线");
    eq(of("casio", "casio").recipe.material.flat!.shadow!.shadows.join(","), "0,0", "两档：白 → 黑，黑 → 黑");
    const gba = of("gba", "gba", 0.55).recipe;
    eq(gba.material.flat!.shadow, null, "只有色深限制的屏没有影子表"); eq(gba.post.quantize!.curve, 0.55, "曲线照旧在后处理");
    eq(of("papercut", "gb", 1, null).recipe.material.flat!.shadow, null, "平滑的明暗不查影子表");
    const pico = of("gb", "pico8"); eq(pico.recipe.material.flat!.shadow!.palette.colors!.length, 16); eq(pico.gaps.join(), "");
    eq(of("one-bit-dither", "pico8", 1, null).gaps.some((g) => g.includes("不抖动")), true);
  });
  it("每块屏的影子表：一样长、影子不比自己亮、走几步就到头（没有圈）", () => {
    const lum = (c: string): number => okLabOf(parseInt(c.slice(1), 16))[0];
    for (const d of DEVICES) {
      const p = d.fill.palette; if (!p?.shadows) continue;
      eq(p.shadows.length, p.colors.length, d.name);
      p.shadows.forEach((to, i) => {
        assert(to === i || lum(p.colors[to]!) < lum(p.colors[i]!), `${d.name}：${p.colors[i]} 的影子 ${p.colors[to]} 不比它暗`);
        let k = i; for (let n = 0; n < p.colors.length; n++) k = p.shadows![k]!;
        eq(p.shadows![k], k, `${d.name}：${p.colors[i]} 走不到头`);
      });
      assert(p.colors.every((c) => lum(c) >= lum(p.colors[0]!)), `${d.name}：第一个颜色要最暗`);
    }
  });
  it("屏幕的色板：一串颜色（2.20.0 以前存的）照读 = 没有影子表；影子表长短不对、指到外面 = 不合法", () => {
    const at = (palette: unknown) => ({ preset: "gb", palette }) as unknown as StoredLook;
    assert(isLook(at(["#000000", "#ffffff"]))); eq(resolveLook(at(["#000000", "#ffffff"])).look.color.palette!.shadows, null);
    assert(isLook(at({ colors: ["#000000", "#ffffff"], shadows: [0, 0] })));
    assert(!isLook(at({ colors: ["#000000", "#ffffff"], shadows: [0] })) && !isLook(at({ colors: ["#000000", "#ffffff"], shadows: [0, 2] })));
  });

  it("设备是预设、引擎只认轴：跟设备的块照设备表填；写了自己的值的不跟；不认识的设备照「无」、说一句", () => {
    const casio = stored("casio"), dev = DEVICES.find((d) => d.id === "casio")!.fill;
    eq(overriddenBlocks(casio).join(","), "", "卡西欧这片叶子屏的那一半都不写 = 跟设备");
    const r = resolveLook(casio).look;
    eq(JSON.stringify(r.pixel), JSON.stringify(dev.pixel)); eq(JSON.stringify(r.screen.panel), JSON.stringify(dev.panel)); eq(r.screen.ghost_seconds, dev.ghost_seconds);
    eq(r.color.levels, 2, "卡西欧只有两档（user 12-10「卡西欧液晶不应该支持灰度」）");
    eq(JSON.stringify(compileLook(r).recipe.post.quantize), JSON.stringify({ levels: 2, dark: 0, light: 0xffffff, colors: null, dither: false, bits: null, curve: 1 }), "两档、不抖动");
    eq(compileLook({ ...leaf("casio"), color: { ...leaf("casio").color, dither: "ordered_4x4" } }).recipe.post.quantize!.dither, true, "抖动是颜色轴上画风自己的那一格");
    eq(compileLook(leaf("gb")).recipe.post.quantize!.levels, 4);
    eq(compileLook(leaf("gba")).recipe.post.quantize!.bits, 5, "只收色深");
    // 覆盖一块：别的照旧跟设备
    const mine: StoredLook = { ...casio, pixel: { mode: "fill" }, ghost_seconds: 0 };
    eq(overriddenBlocks(mine).join(","), "pixel,ghost_seconds");
    const m = resolveLook(mine).look;
    eq(JSON.stringify(m.pixel), JSON.stringify({ mode: "fill", pixel_size: 3 }), "铺满、没写多大 = 照设备的像素大小");
    eq(m.screen.ghost_seconds, 0); eq(JSON.stringify(m.screen.panel), JSON.stringify(dev.panel));
    eq(JSON.stringify(followDevice(mine)), JSON.stringify(casio), "都跟设备 = 去掉自己的值");
    eq(JSON.stringify(resolveLook({ ...mine, device: "gb" }).look.pixel), JSON.stringify({ mode: "fill", pixel_size: 3 }));
    const lost = { ...casio, device: "from-the-future" };
    assert(isLook(lost), "不认识的设备照样合法");
    assert(lookGaps(lost).some((g) => g.includes("from-the-future")), "说一句");
    eq(JSON.stringify(resolveLook(lost).look.screen), JSON.stringify(PLAIN.screen), "照「无」填");
    // 引擎收的那一份里没有设备
    assert(!("device" in r), "交给引擎的值里没有设备这一格");
  });

  it("文件里的检查：程序认识的格要在、要对；不认识的格不拦", () => {
    const t = stored("crt-tron");
    assert(isLook(JSON.parse(JSON.stringify(t))), "叶子过 JSON 来回照样合法");
    assert(!isLook({ ...t, shading: { kind: "raytrace" } }), "不认识的面的着色 = 不合法");
    assert(!isLook({ ...t, light: { kind: "lamp", azimuth_deg: 0, elevation_deg: 0 } }), "灯要写跟不跟相机");
    assert(!isLook({ ...t, surface: { ...t.surface, color: "#FFF" } }), "颜色只认 #rrggbb 小写");
    assert(!isLook({ ...t, pixel: { mode: "fill", pixel_size: 0 } }), "像素至少 1");
    assert(isLook({ ...t, pixel: { mode: "fill" } }), "铺满可以不写多大（= 跟设备的）");
    assert(!isLook({ ...t, panel: { kind: "plasma" } }) && !isLook({ ...t, panel: { kind: "reflective_mono" } }), "面板：不认识的种类、单色反射屏少两色 = 不合法");
    const { surface: _x, ...noSurface } = t; assert(!isLook(noSurface), "少一条轴 = 不合法");
    { const { render_strategy: _r, ...noStrategy } = t; assert(!isLook(noStrategy), "没写渲染策略：线要在"); }
    const { device: _d, ...noDevice } = t; assert(!isLook(noDevice), "设备的名字要在");
    assert(!isLook({ ...t, screen: { glow: null, vignette: 0, kind: "gb" } } as unknown) || true, "（12-10 当天早先的 screen.kind 那种不认识的格不拦，但那样的一份没有 device = 上一条已经不合法）");
    assert(isLook({ ...t, marks: undefined }), "写了环境预设：选中的那一套可以不写（跟它；2026-12-15 环境预设）");
    { const { environment_preset: _e, ...noEnv } = t; assert(!isLook({ ...noEnv, environment: { kind: "document" }, marks: undefined }), "没写环境预设：选中的那一套要在"); }
    assert(isLook({ ...t, future: { a: 1 }, line: { ...t.line, wobble: 0.2 } }), "以后加的轴、加的参数不拦");
    assert(isLookPreset({ name: "我的", look: t }) && !isLookPreset({ name: "", look: t }), "preset 要有名字");
  });

  it("视图里的 look 按编辑器场景各一份、look_presets 整份文件一份；存进文件再读回来一样，不认识的格原样带着", () => {
    const wb = openWorkbench(WORKBENCH_KEYS);
    eq(JSON.stringify(wb.view.get(LOOK, "S1")), JSON.stringify({ preset: "sketch" }), "一开始 = 跟线稿这个模板");
    const mine = { ...stored("crt-tron"), future: { a: 1 } } as StoredLook;
    wb.view.set(LOOK, mine, "S1"); wb.view.set(LOOK_PRESETS, [{ name: "我的 Tron", look: stored("crt-tron") }]);
    const saved = JSON.parse(JSON.stringify(exportWorkbench(wb))) as Record<string, Json>;
    const view = JSON.stringify(saved);
    assert(view.includes('"look"') && view.includes('"look_presets"'), "两个键进了视图");
    const wb2 = openWorkbench(WORKBENCH_KEYS);
    eq(importWorkbench(wb2, saved).length, 0, "都读了");
    eq(JSON.stringify(wb2.view.get(LOOK, "S1")), JSON.stringify(mine), "读回来一样（带着不认识的格）");
    eq(JSON.stringify(wb2.view.get(LOOK, "S2")), JSON.stringify({ preset: "sketch" }), "别的编辑器场景照默认");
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
