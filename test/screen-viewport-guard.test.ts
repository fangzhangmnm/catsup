// 屏是 3D 的唯一视口的守卫（created 2026-12-16 by Claude Opus 5.5）。
// user 12-16：「catsup 窗口大小不得进入任何3d。屏的大小是唯一真相」「包括gizmos，拾取，手感」「换一个设备屏效果不一样的事情我不会再容忍第二次了」「然后写守卫」。
//   ① 算数：屏幕表里每一块固定屏、只定比例的屏，换窗口、换设备像素比，视口（手感像素）、画面几格、看到的角度、把手占几格一个数都不变。
//   ② 放大永远是整数倍，画面整个落在整数个设备像素上，放得下就不裁（「不要给我来一个像素裁到一半的情况」）。
//   ③ 页面 ↔ 屏的换算来回对得上；裁下来的一条（1602、VFD）照正常的屏算。
//   ④ 源码：圈的只有 3D（渲染引擎、相机、拾取和吸附、工具、手感表、画风）——不读页面的尺寸。二维界面的排版本来就要用窗口，不圈（user 同日：「ui2d肯定得用到窗口的啊」）。
//   ⑤ 页面 ↔ 屏的换算只有一进一出：进 = 输入设备，出 = 交互内核（user 同日：「如果需要好几个convention之间换算好几趟是red flag」）。
import { describe, it, assert, eq } from "./runner.mjs";
import { FEEL_PIXELS_HIGH, layoutScreen, onPage, viewportOf, type ScreenSpec } from "../src/minccino/screen-layout.ts";
import { compileLook } from "../src/minccino/recipe/compile.ts";
import { DEVICES } from "../src/look/devices.ts";
import { lookFovYRecommendation, resolveLook, withScreenFill } from "../src/look/stored.ts";
import { LOOK_TREE, lookLeaves } from "../src/look/tree.ts";
import { REF_VP_H, XG_RING_PX } from "../src/controller/feel.ts";
import { EDITOR_CAMERA } from "../src/user-space/workbench/keys.ts";
import { OrbitCamera, worldPerPx } from "../src/view/camera.ts";
const fs = (await import("node:fs" as string)) as { existsSync(u: URL): boolean; readFileSync(u: URL, e: string): string };

const read = (rel: string): string => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const ROOT = decodeURIComponent(new URL("../", import.meta.url).pathname);
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
function reachable(entry: string): string[] {
  const seen = new Set<string>(), todo = [entry];
  while (todo.length) {
    const f = todo.pop()!; if (seen.has(f)) continue; seen.add(f);
    for (const m of code(read(f)).matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+\.ts)"/g)) {
      const to = decodeURIComponent(new URL(m[1]!, new URL(`../${f}`, import.meta.url)).pathname).slice(ROOT.length);
      if (fs.existsSync(new URL(`../${to}`, import.meta.url))) todo.push(to);
    }
  }
  return [...seen];
}

/** 窗口（CSS 宽 × 高 @ 设备像素比）：1080p、2K、iPad 横竖、iPad mini、GPD、又扁又宽的、手动拉小的。 */
const WINDOWS = [[1920, 1080, 1], [2560, 1440, 1], [1366, 1024, 2], [1024, 1366, 2], [1133, 744, 2], [1280, 800, 1.5], [2400, 700, 1], [900, 640, 1.25]] as const;
const base = lookLeaves(LOOK_TREE)[0]!.look;
const specOf = (device: string, full: boolean): ScreenSpec => {
  const { pixel: _own, ...stored } = base as typeof base & { pixel?: unknown }, s = compileLook(withScreenFill(resolveLook({ ...stored, device } as typeof base).look, full)).recipe.screen;
  return { pixelate: s.pixelate, fixed: s.fixed, ratio: s.ratio, shell: !!s.shell };
};
const SCREENS = DEVICES.flatMap((d) => [false, true].map((full) => ({ id: `${d.id}${full ? "（全屏）" : ""}`, spec: specOf(d.id, full) }))).filter((s) => s.spec.fixed || s.spec.ratio);
const at = (spec: ScreenSpec, [w, h, dpr]: readonly [number, number, number]) => { const W = Math.floor(w * dpr), H = Math.floor(h * dpr); return { l: layoutScreen(spec, W, H, dpr), W, H, dpr }; };

describe("屏是 3D 的唯一视口", () => {
  it("手感像素的标定只有一个数", () => eq(FEEL_PIXELS_HIGH, REF_VP_H));

  it("同一块屏换窗口、换设备像素比：视口、几格、看到的角度、把手占几格、点按容差都不变", () => {
    assert(SCREENS.length > 40, `屏都读出来了（${SCREENS.length}）`);
    for (const { id, spec } of SCREENS) {
      const seen = new Set(WINDOWS.map((win) => {
        const { l } = at(spec, win), v = { ...l.viewport }, cam = new OrbitCamera(); cam.projection = "persp";
        const corner = cam.ray(0, 0, v).dir, ring = (2 * XG_RING_PX) / (v.h / l.rows);
        return JSON.stringify({ v, corner, gizmo: worldPerPx(cam, v, cam.target), ...(spec.fixed ? { cols: l.cols, rows: l.rows, ring } : {}) });
      }));
      eq(seen.size, 1, `${id}：换了窗口，屏里的东西变了 ${[...seen].join("  |  ")}`);
    }
  });

  it("放大是整数倍，画面整个落在整数个设备像素上；放得下就不裁", () => {
    for (const { id, spec } of SCREENS) for (const win of WINDOWS) {
      const { l, W, H } = at(spec, win), who = `${id} @ ${win.join("×")}`;
      for (const n of [l.kx, l.ky, l.x, l.y, l.w, l.h, l.cols, l.rows]) assert(Number.isInteger(n), `${who}：${JSON.stringify(l)}`);
      eq(l.w, l.cols * l.kx, who); eq(l.h, l.rows * l.ky, who);
      if (!spec.fixed || (W >= l.cols + 60 * win[2] && H >= l.rows * Math.max(1, Math.round(spec.fixed.aspect)) + 60 * win[2])) assert(l.x >= 0 && l.y >= 0 && l.x + l.w <= W && l.y + l.h <= H, `${who}：画面伸出了画布 ${JSON.stringify(l)}`);
    }
  });

  it("全屏：壳的框更窄，放大不会比平常小", () => {
    for (const d of DEVICES) { const a = specOf(d.id, false), b = specOf(d.id, true); if (a.fixed) for (const win of WINDOWS) assert(at(b, win).l.kx >= at(a, win).l.kx, `${d.id} @ ${win.join("×")}`); }
  });

  it("裁下来的一条：只有 1602 和 VFD；宽和 16:9 的屏一样、看到的横向角度一样；改到不比 16:9 扁 = 不裁", () => {
    eq(DEVICES.filter((d) => d.fill.cropped_from !== undefined).map((d) => d.id).join(","), "lcd1602,vfd");
    const wide = viewportOf(16 / 9), v = at(specOf("lcd1602", false), WINDOWS[0]).l.viewport, cam = new OrbitCamera(); cam.projection = "persp";
    assert(Math.abs(v.w - wide.w) < 1e-9 && v.h < 300 && v.full === 800, JSON.stringify(v));
    const a = cam.ray(0, v.h / 2, { ...v }).dir, b = cam.ray(0, wide.h / 2, { ...wide }).dir;
    assert(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9, "横向看到的角度");
    const c = { x: 0.3, y: -0.2, z: 0.1 }, q = cam.project(c, { ...v })!, r = cam.ray(q.x, q.y, { ...v }), t = (c.x - r.origin.x) * r.dir.x + (c.y - r.origin.y) * r.dir.y + (c.z - r.origin.z) * r.dir.z;
    assert(Math.hypot(r.origin.x + r.dir.x * t - c.x, r.origin.y + r.dir.y * t - c.y, r.origin.z + r.dir.z * t - c.z) < 1e-9, "投影和射线互逆");
    eq(viewportOf(1.15, 16 / 9).h, 800); eq(viewportOf(16 / 9, 16 / 9).h, 800);
    // 自己改了几字几行：属性还在
    const own = compileLook(resolveLook({ ...base, device: "lcd1602", pixel: { mode: "fixed", width: 119, height: 35, pixel_aspect: 7 / 6 } } as typeof base).look).recipe.screen.fixed!;
    eq(own.cropped_from, 16 / 9, "改了宽高，裁下来的属性丢了");
  });

  it("画风推荐的视场角：不写 = 屏幕推荐的，写了 = 自己的；「不模拟」= 新文档那台相机的", () => {
    for (const d of DEVICES) {
      eq(lookFovYRecommendation({ ...base, device: d.id } as typeof base), d.fill.fov_y_recommendation, d.id);
      assert(d.fill.fov_y_recommendation > 0.2 && d.fill.fov_y_recommendation < 1.5, d.id);
      eq(lookFovYRecommendation({ ...base, device: d.id, camera: { fov_y_recommendation: 1 } } as typeof base), 1, d.id);
    }
    eq(lookFovYRecommendation({ ...base, device: "none" } as typeof base), EDITOR_CAMERA.initial.fov_y);
  });

  it("页面 ↔ 屏来回对得上；屏的左上角 = (0, 0)", () => {
    const { l, H, dpr } = at(specOf("psp", false), WINDOWS[4]), s = onPage(l, H, dpr), p = s.toCanvas(100, 200), q = s.toScreen(p.x, p.y);
    assert(Math.abs(q.x - 100) < 1e-9 && Math.abs(q.y - 200) < 1e-9, "来回");
    eq(JSON.stringify(s.toScreen(s.left, s.top)), JSON.stringify({ x: 0, y: 0 }));
    assert(Math.abs(s.cssPerFeelPixel() * 800 - s.height) < 1e-9, "长度");
  });

  it("鼠标位置的子像素：一个渲染像素横竖各分成正整数份；写了的屏一份大约 2 到 4 个手感像素", () => {
    const withN = DEVICES.filter((d) => d.fill.pointer_subpixels !== undefined);
    eq(withN.map((d) => d.id).sort().join(","), "brick,casio,lcd12864,lcd1602,lowrez64,nokia5110,oled,vfd");
    for (const d of DEVICES) {
      const n = d.fill.pointer_subpixels ?? 1, { l, H, dpr } = at(specOf(d.id, false), WINDOWS[0]), s = onPage(l, H, dpr), px = l.viewport.h / l.rows / n;
      assert(Number.isInteger(n) && n >= 1 && l.pointerSubpixels === n, d.id);
      if (d.fill.pointer_subpixels !== undefined) assert(px >= 2 && px <= 4, `${d.id}：${px.toFixed(2)} 个手感像素`);
      // 指着的那一格 ÷ n 往下取整 = 看见的那一格：先指再看 = 直接看；取两遍 = 取一遍
      for (let i = 0; i < 400; i++) {
        const x = (i * 37.31) % l.viewport.w, y = (i * 19.7) % l.viewport.h, c = s.viewport.cells, { pointerSubpixelCenter: p, renderPixelCenter: r } = c.cellAt(x, y)!;
        eq(JSON.stringify(c.cellAt(p.x, p.y)), JSON.stringify({ pointerSubpixelCenter: p, renderPixelCenter: r }), d.id); eq(JSON.stringify(c.cellAt(r.x, r.y)!.renderPixelCenter), JSON.stringify(r), d.id);
        if (n === 1) eq(JSON.stringify(p), JSON.stringify(r), d.id);
      }
    }
  });

  it("格只在屏里面：左上的边算屏里、右下的边不算；外面一个都没有（2026-12-17，渲染精确性那一页第六节）", () => {
    for (const { id, spec } of SCREENS) for (const win of WINDOWS) {
      const { l, H, dpr } = at(spec, win), s = onPage(l, H, dpr), v = l.viewport, has = (x: number, y: number): boolean => s.viewport.cells.cellAt(x, y) !== null, e = 1e-6;
      // 屏的四条边照设备像素算出来的那条线问（指针正好压在上面）
      const a = s.toScreen(l.x / dpr, (H - l.y - l.h) / dpr), b = s.toScreen((l.x + l.w) / dpr, (H - l.y) / dpr), who = `${id} @ ${win.join("×")}`;
      assert(has(a.x, a.y) && has(b.x - e, b.y - e) && has(v.w / 2, v.h / 2), `${who}：屏里`);
      for (const [x, y] of [[a.x - e, v.h / 2], [v.w / 2, a.y - e], [b.x, v.h / 2], [v.w / 2, b.y], [-300, -300], [v.w + 300, v.h / 2], [NaN, 1]] as const) assert(!has(x, y), `${who}：屏外 ${x}, ${y}`);
    }
  });

  it("源码：取格只在该取的地方——指着哪归拾取基座，看见的那一格归绘制的 seenRayOf；在不在屏里只在 screen-layout 判", () => {
    const files = reachable("src/app/boot.ts"), who = (re: RegExp): string => files.filter((f) => re.test(code(read(f)).replace(/^import[^\n]*$/gm, ""))).sort().join("、");
    eq(who(/\?\.pointerSubpixelCenter\b/), "src/systems/pointer-frame/aim.ts", "取到鼠标位置的子像素只在拾取基座");
    eq(who(/\?\.renderPixelCenter\b/), "src/user-space/tools/paint/brush.ts", "取到渲染像素的正中只在 seenRayOf 那个文件");
    eq(who(/\.cellAt\(/), ["src/systems/pointer-frame/aim.ts", "src/user-space/tools/paint/brush.ts"].join("、"), "问格只有这两个文件；别处用 aimAt、onScreen、pointedSample");
    const COMPARES = /[<>]=?\s*[\w.()]*\b(vp|viewport|v)(\(\))?\.(w|h|full)\b|\b(vp|viewport|v)(\(\))?\.(w|h|full)\s*[<>]/, IN_OR_OUT = /^src\/(user-space\/(input-devices|input-abstraction|tools|interaction)|systems|freeform)\//;
    eq(files.filter((f) => IN_OR_OUT.test(f) && COMPARES.test(code(read(f)))).join("、"), "", "这几个文件自己拿视口的宽高比大小：在不在屏里问 onScreen（屏的边界只有 screen-layout 知道）");
    eq(who(/\baimAt\(vp, cx, cy\)/), ["src/systems/pick/index.ts", "src/systems/snap/freeform.ts", "src/user-space/tools/handles.ts"].join("、"), "点选、吸附、把手的命中自己取");
    eq(who(/\bpointedSample\(/), ["src/freeform/tools/create.ts", "src/freeform/tools/knife.ts", "src/freeform/tools/poly-build.ts", "src/freeform/tools/target-weld.ts", "src/user-space/tools/area-select.ts", "src/user-space/tools/default-selection.ts"].join("、"),
      "自己拿光标算落点的只有这几处（框选、选成环的射线、创建的落点、刀点、环切找边、焊接和补面找点）。拖着挪、转、缩是连续的量，不取格；新写一把工具先用 ctx.pick、ctx.snapFreeform");
    const all = files.map((f) => [f, code(read(f))] as const);
    for (const [f, t] of all) if (!["src/minccino/screen-layout.ts", "src/systems/pointer-frame/index.ts", "src/systems/pointer-frame/aim.ts", "src/user-space/tools/paint/brush.ts"].includes(f)) assert(!/(pointer|render)PixelCenter|\bcellAt\b/.test(t), `${f} 自己取格了`);
  });

  it("源码：3D 这边不读页面、窗口、画布的尺寸，也没有「先取整窗再裁」", () => {
    const PAGE = /\b(innerWidth|innerHeight|outerWidth|outerHeight|clientWidth|clientHeight|offsetWidth|offsetHeight|getBoundingClientRect|visualViewport|devicePixelRatio|ResizeObserver)\b/;
    const IS_3D = /^src\/(minccino|view|look|controller|systems|freeform|workpiece-view|derived-data|modifiers|utilities)\/|^src\/user-space\/(tools|camera|interaction)\//;
    const files = reachable("src/app/boot.ts").filter((f) => IS_3D.test(f));
    for (const f of ["src/minccino/providers/three/render3.ts", "src/view/camera.ts", "src/user-space/tools/handles.ts", "src/systems/pick/index.ts"]) assert(files.includes(f), `圈到了 ${f}`);
    eq(files.filter((f) => PAGE.test(code(read(f)))).join("、"), "", "这几个文件读了页面的尺寸：改成问屏");
    eq(files.filter((f) => /setViewOffset/.test(code(read(f)))).join("、"), "", "相机的视口就是屏，不裁");
    const dom = code(read("src/user-space/input-devices/dom.ts"));
    eq([...dom.matchAll(/client[XY] - r\.(left|top)/g)].length, 2, "指针换成屏上的坐标只有 local 一处");
    const CONVERT = /\b(toScreen|toCanvas|cssPerFeelPixel)\(/;
    eq(reachable("src/app/boot.ts").filter((f) => CONVERT.test(code(read(f)))).sort().join("、"), ["src/app/boot.ts", "src/minccino/screen-layout.ts", "src/systems/pointer-frame/index.ts", "src/user-space/input-abstraction/index.ts", "src/user-space/input-devices/dom.ts", "src/user-space/interaction/kernel.ts"].join("、"), "页面 ↔ 屏的换算多了一处：先想它是不是该用现成的那个单位");
    assert(!/\b(unitPx|epsScale)\b/.test(reachable("src/app/boot.ts").map((f) => code(read(f))).join("\n")), "视口已经是手感像素，用的时候不再乘比例");
    const boot = code(read("src/app/boot.ts"));
    assert(!/\bvp\.(w|h|full)\s*=[^=]/.test(boot) && /Object\.assign\(vp, s\.viewport\)/.test(boot), "视口只从渲染引擎的 screenOnPage 抄");
    const r3 = code(read("src/minccino/providers/three/render3.ts"));
    for (const fn of ["worldPerPx", "atScreen", "syncCamera", "pixelSkyDensity"]) {
      const i = r3.indexOf(`private ${fn}(`), body = r3.slice(i, r3.indexOf("\n  }\n", i));
      assert(i > 0 && !/flatRes|domElement|this\.dpr/.test(body), `render3 的 ${fn} 拿了画布的大小`);
    }
  });
});
