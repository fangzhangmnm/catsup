// 画风和 UX 之间的接口的守卫（画风和 UX 之间的接口工单第 3 刀，2026-12-16 Claude Fable 5.2；定义 = golden《画风的定义》第六节）。
// user 12-15：「我想画风和UX（比如各种gizmos，叠加层，选择）之间收一个中心化的窄接口」「画风主要是加花，我们这里是把画风的混乱隔离开来」。
// 圈的是新程序（从 src/app/boot.ts 走得到的代码）；老程序的那一圈（src/editor 对 src/look/aux.ts）在 test/aux-look-guard.test.ts，照旧。
//   ① UX 只说词：新程序里 import 了词表的文件（src/look/ux/words.ts）只拿类型，里面不出现颜色值和 GL 量；除了总接线，谁都不 import 画风的函数和翻译。
//   ② 新程序不再经老的那两张表（src/look/aux.ts、src/look/points.ts）。
//   ③ 画风的值长什么样，src/look/ux/ 里只有 facts.ts 读；答案（answer.ts）不认识渲染引擎收的样子，翻译（to-engine.ts）里不写颜色值和像素数。
//   ④ 词表里的每个词函数都答得出来（照 UX 现在会交的图元问一遍，每片画风、每套本机的选中色都不抛）。
import { describe, it, assert, eq } from "./runner.mjs";
import { lookFacts, translateUx, uxLookOf, type UxQuery } from "../src/look/ux/index.ts";
import { editOverlayAux, outsideAux } from "../src/look/edit-overlay.ts";
import { editAids } from "../src/user-space/interaction/edit-aids.ts";
import { LOOK_TREE, lookLeaves, type LookEntry } from "../src/look/tree.ts";
import { resolveLook } from "../src/look/stored.ts";
import { ACCENTS } from "../src/look/choices.ts";
const fs = (await import("node:fs" as string)) as { existsSync(u: URL): boolean; readFileSync(u: URL, e: string): string };

const read = (rel: string): string => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const ROOT = decodeURIComponent(new URL("../", import.meta.url).pathname);
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
/** 从总接线走得到的源文件（只跟相对路径的 import；仓里的相对路径）。 */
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
const NEW = reachable("src/app/boot.ts");
const importsOf = (f: string): { to: string; typeOnly: boolean }[] => [...read(f).matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)"/gm)].map((m) => ({ to: m[2]!, typeOnly: !!m[1] }));

describe("画风和 UX 之间的接口：UX 只说词，画风的函数在一处", () => {
  it("新程序里说词的文件（import 了 src/look/ux/words.ts 的）只拿类型，里面没有颜色值和 GL 量", () => {
    const speakers = NEW.filter((f) => !f.startsWith("src/look/ux/") && importsOf(f).some((i) => /(^|\/)ux\/words\.ts$/.test(i.to)));
    assert(speakers.length >= 5 && speakers.includes("src/look/edit-overlay.ts"), `说词的文件应该至少有交互外围、把手、高亮、外框、编辑叠加层五个，找到 ${speakers.join(", ")}`);
    const GL = /\b(widthPx|sizePx|size_px|dash_px|depthWrite|doubleSide|renderOrder|occluded|nudge)\b|\b(layer|stage|alpha|pull):\s*[\d"]|\b0x[0-9a-fA-F]{6}\b|"#[0-9a-fA-F]{6}"/;
    const bad: string[] = [];
    for (const f of speakers) {
      for (const i of importsOf(f)) if (/(^|\/)ux\/words\.ts$/.test(i.to) && !i.typeOnly) bad.push(`${f}：从词表拿的不是类型`);
      code(read(f)).split("\n").forEach((l, n) => { if (GL.test(l)) bad.push(`${f}:${n + 1}: ${l.trim().slice(0, 110)}`); });
    }
    eq(bad.join("\n"), "", "颜色值、像素数、深度怎么比、叠放次序写进画风的函数 src/look/ux/answer.ts");
  });
  it("画风的函数和翻译（src/look/ux/ 里除了词表的那几个文件）只有总接线 import；新程序不经老的两张表", () => {
    const bad: string[] = [];
    for (const f of NEW) {
      if (f.startsWith("src/look/ux/")) continue;
      for (const i of importsOf(f)) {
        if (/(^|\/)ux\/(index|facts|answer|to-engine)\.ts$/.test(i.to) && f !== "src/app/boot.ts") bad.push(`${f} → ${i.to}`);
        if (/look\/(aux|points)\.ts$/.test(i.to)) bad.push(`${f} → ${i.to}（老的表）`);
      }
    }
    eq(bad.join("\n"), "");
  });
  it("src/look/ux/ 里只有 facts.ts 读画风的值；答案不认识引擎收的样子；翻译里没有颜色值和像素数", () => {
    const answer = code(read("src/look/ux/answer.ts")), engine = code(read("src/look/ux/to-engine.ts")), words = code(read("src/look/ux/words.ts"));
    const READS_LOOK = /\.(environment|lighting|surface|line|color|marks|pixel|screen)\b\s*[.?[]/;
    assert(!READS_LOOK.test(answer), "answer.ts 读了画风的值：要的事实加进 facts.ts 的 LookFacts");
    assert(!READS_LOOK.test(engine.replace(/\b(a|it)\.(line|color|pixel|screen)\b/g, "")) && !/\bLook\b/.test(engine.replace(/\b(UxLook|PointLook|SoftEdgeLook|EditLineLook)\b/g, "")), "to-engine.ts 读了画风的值：只有 facts.ts 认识画风的值的样子");
    assert(!/\bLook\b/.test(answer.replace(/\b(UxLook|LookFacts)\b/g, "")), "answer.ts 不拿画风的值的类型");
    assert(!/Overlay|PointLook|MarkAccent|widthPx|sizePx|depthWrite|"through"|"visible"/.test(answer), "answer.ts 里出现了渲染引擎收的样子（翻译在 to-engine.ts）");
    assert(!/\b0x[0-9a-fA-F]{6}\b|"#[0-9a-fA-F]{6}"/.test(engine), "to-engine.ts 里出现了颜色值");
    assert(!/\b(sizePx|widthPx|layer|alpha|pull):\s*\d/.test(engine), "to-engine.ts 里出现了写死的像素数、叠放次序");
    assert(!/\d/.test(words.replace(/\b(12|10|15)-\d+\b/g, "")), "words.ts 里只有类型，不该有数");
    assert(!/^import\s+(?!type\b)/m.test(read("src/look/ux/words.ts")), "words.ts 不 import 值");
  });
  it("渲染引擎的一帧输入上没有编辑叠加层的那四格，引擎里没有点的槽（接口工单第 4 刀）：编辑线、点、软边淡线只从 overlay 进", () => {
    const contract = code(read("src/minccino/contract/render-provider.ts")), engine = code(read("src/minccino/providers/three/render3.ts")), drawer = code(read("src/minccino/providers/three/placement-overlay.ts"));
    assert(!/\b(editOverlay|editLineLook|softEdgeLook|pointLook|PointSlot|PointLook|SoftEdgeLook|EditLineLook)\b/.test(contract + engine), "引擎的契约 / render3.ts 里又出现了编辑线、软边淡线、点的样子的口");
    assert(!/\b0x[0-9a-fA-F]{6}\b(?<!0xffffff)/.test(drawer), "placement-overlay.ts 里出现了颜色值：样子由交的人给");
    assert(/it\.kind === "placement_edges"/.test(code(read("src/minccino/providers/three/render3.ts"))), "render3.ts 没有把照一份摆放画的项交给 placement-overlay.ts");
  });
  it("渲染引擎没有选中色的口，也没有选中的边的标记槽（接口工单第 5 刀）：选中的边只从 overlay 进，面的颜色跟着标记来", () => {
    const contract = code(read("src/minccino/contract/render-provider.ts")), engine = code(read("src/minccino/providers/three/render3.ts")), overlay = code(read("src/minccino/overlay/index.ts")), recipe = code(read("src/minccino/recipe/index.ts"));
    assert(!/\b([sg]etAccent|MarkAccent|MarkColors|LineSlot|ownMarks|facesAsEdges|edge(Selected|Active|Hot|Warn)|point(Selected|Active))\b/.test(contract + engine + overlay + recipe), "引擎里又出现了选中色的口 / 选中的边、点的槽");
  });
  it("选中的边、X 光：某几行的边照函数答的画；X 光开着时线和点的词被挡住的那一段淡淡地画，别的词不变；选中的面照画风答成涂的或者一圈边", () => {
    const at = { pool: "g", id: 3 }, marks = [
      { ...at, domain: "face", rows: [4], active: false }, { ...at, domain: "edge", rows: [1, 2], active: false }, { ...at, domain: "edge", rows: [7], active: true }] as const;
    const leaf = (id: string) => lookFacts(resolveLook(lookLeaves().find((l) => l.id === id)!.look).look), ctx = { lookKey: "k" } as never;
    for (const [id, ring] of [["sketch", false], ["crt-tron", true]] as const) for (const xray of [false, true]) {
      const ux = uxLookOf(leaf(id), { selection: null }, editAids({ mode: "freeform", overlays: true, xray })), items = translateUx(editOverlayAux(at, marks), ctx, ux).filter((i) => i.kind === "placement_edges");
      const named = items.filter((i) => i.rows || i.aroundFaces).map((i) => [i.rows ?? null, i.aroundFaces ?? null, i.color]);
      const want = [[[1, 2], null, ux.answer({ word: "selected", primitive: "line" }).color], [[7], null, ux.answer({ word: "active", primitive: "line" }).color]] as unknown[];
      if (ring) want.unshift([null, [4], ux.answer({ word: "selected", primitive: "line" }).color]);
      eq(JSON.stringify(named), JSON.stringify(want), `${id}：选中的边、一圈边`);
      eq(items.every((i) => (i.occludedAlpha !== undefined) === xray), true, `${id}：被挡住的那一段跟 X 光走`);
      const points = translateUx(editOverlayAux(at, [{ ...at, domain: "point", rows: [2], active: false }, { ...at, domain: "point", rows: [5], active: true }]), ctx, ux).filter((i) => i.kind === "placement_points");
      eq(points.length === 3 && points.every((i) => (i.occludedAlpha !== undefined) === xray), true, `${id}：全部点、选中的点被挡住的也跟 X 光走`); eq(ux.answer({ word: "preselect", primitive: "point" }).occluded, "hide", "预选的点不跟 X 光");
      eq(ux.answer({ word: "preselect", primitive: "line" }).occluded, "hide", "预选不跟 X 光"); eq(ux.answer({ word: "gizmo", primitive: "line", part: "shaft", which: "x" }).occluded, "same", "把手不跟 X 光");
      const faces = translateUx(editOverlayAux(at, marks), ctx, ux).filter((i) => i.kind === "placement_faces");
      eq(JSON.stringify(faces.map((i) => [i.rows, i.color, i.holes, i.layer ?? null])), JSON.stringify(ring ? [] : [[[4], ux.answer({ word: "selected", primitive: "face" }).color, "cover", null]]), `${id}：涂的面，洞里也涂，垫在线底下`);
    }
  });
  it("编辑辅助（接口工单第 7 刀）：模式、叠加层、X 光各管哪几族只在一张表里；叠加层、X 光两格别处只为了拨开关才读", () => {
    const words = ["edit_edge", "edit_point", "soft_edge", "selected", "active", "outside", "selection_box", "preselect", "gizmo", "snap", "area_select"] as const;
    const drawn = (mode: "freeform" | "paint", overlays: boolean, xray = false): string => { const a = editAids({ mode, overlays, xray }); return [...words.filter((w) => a.draws(w)), ...(a.grid ? ["grid"] : [])].join(" "); };
    eq(drawn("freeform", true), [...words, "grid"].join(" "), "自由建模：都画");
    eq(drawn("paint", true), "selection_box preselect gizmo snap area_select grid", "绘制：编辑叠加层、点边面的选区、外面变淡不画，选中的部件的外框照画");
    for (const m of ["freeform", "paint"] as const) for (const x of [false, true]) eq(drawn(m, false, x), "", "叠加层关着 = 只看成品：一样都不画，X 光也不把它们叫回来");
    const on = editAids({ mode: "freeform", overlays: false, xray: true }), off = editAids({ mode: "freeform", overlays: true, xray: false });
    assert(on.occluded_look_lines && on.picks_occluded && !off.occluded_look_lines && !off.picks_occluded && off.reveals_occluded.length === 0, "X 光管内容自己的线和拾取，不跟叠加层走");
    assert(editAids({ mode: "paint", overlays: true, xray: true }) === editAids({ mode: "paint", overlays: true, xray: true }), "同一组开关 = 同一个对象（画风的函数照它认要不要重算）");
    const readers = NEW.filter((f) => f !== "src/user-space/workbench/keys.ts" && /\b(SHOW_OVERLAYS|XRAY|GIZMO_TIER|ELEMENT_TIER|GRID_COPLANAR)\b/.test(code(read(f))));
    eq(readers.sort().join(", "), "src/user-space/interaction/edit-aids.ts, src/user-space/interaction/view-settings.ts");
  });
  it("外面变淡（接口工单第 6 刀）：面和画风自己的线各盖一层背景色，洞不盖；选中的面盖一半", () => {
    const facts = (id: string) => lookFacts(resolveLook(lookLeaves().find((l) => l.id === id)!.look).look), ctx = { lookKey: "k" } as never;
    for (const id of ["sketch", "crt-tron", "casio"]) {
      const f = facts(id), out = translateUx(outsideAux([{ pool: "h", id: 5 }]), ctx, uxLookOf(f, { selection: null }));
      eq(JSON.stringify(out.map((i) => [i.kind, "edges" in i ? i.edges : "holes" in i ? i.holes : "", (i as { color?: number }).color])), JSON.stringify([["placement_faces", "skip", f.background], ["placement_edges", "content", f.background]]), id);
    }
    const a = uxLookOf(facts("sketch"), { selection: null }).answer({ word: "selected", primitive: "face" }).alpha; assert(a! < 1, "面上的画要看得见");
  });
  it("档（接口工单第 9 刀）：自动照固定屏的短边定；把手、点线面各跟各的；外面变淡、框选的圈不分档；不量化的颜色不受屏限制；窄的画面里把手的零件是方块", () => {
    const facts = (id: string) => lookFacts(resolveLook(lookLeaves().find((l) => l.id === id)!.look).look), base = { mode: "freeform", overlays: true, xray: false } as const;
    const look = (id: string, more: object = {}) => uxLookOf(facts(id), { selection: null }, editAids({ ...base, ...more }));
    // 把手看旋转环占几格（手感表里的大小 ÷ 一格多少个 CSS 像素），点线面看屏的总格数
    const auto = (id: string, css: number): string => { const t = look(id).auto_tier(css); return `${t && `${t.gizmo}/${t.element}`}`; };
    eq(auto("sketch", 0.5), "null");
    for (const [id, css, want] of [["gba", 3.5, "pixelated/pixelated"], ["casio", 7, "pixelated/pixelated"], ["casio", 12, "unpixelated/pixelated"], ["lowrez64", 10.5, "unpixelated/pixelated"], ["lowrez64", 4, "pixelated/pixelated"], ["brick", 31, "unpixelated/unpixelated"]] as const) eq(auto(id, css), want, `${id}，一格 ${css}`);
    for (const css of [7, 12]) eq(look("casio").answer({ word: "gizmo", primitive: "line", part: "shaft", which: "x", feel_per_render_pixel: css }).pass, css === 7 ? "after_quantize" : "after_screen", "答的和写给人看的是同一条规矩");
    const edge: UxQuery = { word: "selected", primitive: "line" }, shaft: UxQuery = { word: "gizmo", primitive: "line", part: "shaft", which: "x" }, head: UxQuery = { word: "gizmo", primitive: "solid", part: "arrow_head", which: "x" };
    for (const [tier, pass] of [["unpixelated", "after_screen"], ["pixelated", "after_quantize"], ["pixelated_quantized", "with_content"]] as const) {
      const g = look("gba", { gizmo_tier: tier }), e = look("gba", { element_tier: tier });
      eq([g.answer(shaft).pass, g.answer(edge).pass, e.answer(shaft).pass, e.answer(edge).pass].join(" "), `${pass} after_quantize after_quantize ${pass}`, tier);
      eq([e.answer({ word: "outside", primitive: "face" }).pass, g.answer({ word: "area_select", primitive: "screen_line" }).pass].join(" "), "with_content after_screen");
      const wide = g.answer({ ...head, feel_per_render_pixel: 1 }).shape, narrow = g.answer({ ...head, feel_per_render_pixel: 8 }).shape;
      eq(`${wide} ${narrow}`, tier === "unpixelated" ? "cone cone" : "cone pixel_square");
    }
    const ink = look("casio", { element_tier: "pixelated_quantized" }).answer(edge).color, blue = look("casio").answer(edge).color;
    eq(ink, facts("casio").selection.edge_selected); eq(blue, facts("sketch").selection.edge_selected, "两色屏上不量化的选中色 = 缺省的那一套");
    eq(look("crt-tron").answer(edge).color, facts("crt-tron").selection.edge_selected, "Tron 的橙是画风自己的，不是屏逼的，不换");
    assert(look("gba").key !== look("gba", { gizmo_tier: "unpixelated" }).key, "换了档 = 缓存键要变");
    assert(!/\bstage\b|\bresolution\b/.test(code(read("src/look/ux/answer.ts"))), "answer.ts 只说画在哪一步（pass），引擎的 stage / resolution 归 to-engine.ts");
  });
  it("只有深浅的屏（接口工单第 8 刀）：像素化并量化时，格子多的静止、格子少的闪；别的档、有颜色的屏不归这一套；答的颜色只有最深、最浅两端", () => {
    const facts = (id: string) => lookFacts(resolveLook(lookLeaves().find((l) => l.id === id)!.look).look);
    const look = (id: string, tier: "auto" | "pixelated" | "pixelated_quantized" = "pixelated_quantized") => uxLookOf(facts(id), { selection: null }, editAids({ mode: "freeform", overlays: true, xray: true, gizmo_tier: tier, element_tier: tier }));
    const ask = (id: string, word: UxQuery["word"], primitive: UxQuery["primitive"], phase?: "rest" | "flip") => look(id).answer({ word, primitive, feel_per_render_pixel: 7, ...(phase ? { phase } : {}) });
    for (const id of ["one-bit", "gb"]) {
      assert(!look(id).blinks("selected"), `${id} 静止`);
      eq([ask(id, "selected", "face").shape, ask(id, "selected", "line").rim, ask(id, "selected", "point").shape].join(" "), "dots true hollow_square", id);
    }
    for (const id of ["casio", "nokia5110", "lcd1602", "brick", "vfd", "oled", "lcd12864"]) {
      assert(look(id).blinks("selected") && !look(id).blinks("gizmo") && !look(id).blinks("preselect") && !look(id).blinks("edit_edge"), `${id}：只有选中的闪`);
      eq([ask(id, "selected", "face").shape, ask(id, "selected", "face", "flip").shape].join(" "), "none invert", id);
      const { dark, light } = facts(id).shades!;
      for (const p of ["line", "point"] as const) { eq([ask(id, "selected", p).color, ask(id, "selected", p, "flip").color].join(), [dark, light].join(), `${id} ${p}`); assert(!ask(id, "selected", p).rim, "闪的不镶边：会盖住旁边的东西"); }
    }
    for (const id of ["gba", "pico8", "crt-tron", "sketch"]) assert(facts(id).shades === null && !look(id).blinks("selected"), `${id} 有颜色`);
    for (const t of ["auto", "pixelated"] as const) assert(!look("casio", t).blinks("selected") && look("casio", t).answer({ word: "selected", primitive: "face" }).shape === "fill", "别的档照旧用颜色");
    eq(look("casio").answer({ word: "edit_edge", primitive: "line" }).pass, "with_content", "没选中的照旧跟内容一起量化");
  });
  it("渲染引擎里没有 UX 的词（接口工单第 6 刀）：契约、辅助几何、面的 shader、材质的代码里没有选中、悬停、变淡；一帧输入上没有标记", () => {
    const files = NEW.filter((f) => f.startsWith("src/minccino/") && f !== "src/minccino/contract/look.ts" && f !== "src/minccino/recipe/compile.ts" && f !== "src/minccino/palette.ts");   // 前两个里是画风的值（marks 那一格，退掉 = 屏幕和画风工单第 92 件）；palette.ts = 老程序还在用的底色表
    assert(files.length > 20, "没走到渲染引擎的文件");
    const bad: string[] = [];
    for (const f of files) code(read(f)).split("\n").forEach((l, n) => { if (/select|hover|\bdim(med)?\b(?!\s*[=);:,]|\s*\?)|preselect|highlight(?!Material)|faceMark|uMark\b|FaceSlot|\bMark\b|\bmarks\s*[?:(]|ifdef (SEL|DIM)\b/i.test(l)) bad.push(`${f}:${n + 1}: ${l.trim().slice(0, 110)}`); });
    eq(bad.join("\n"), "", "UX 的词归 src/look/ux/；引擎只认图元和 GL 量");
  });
  it("UX 现在会交的每一种问法，每片画风、每套本机的选中色下函数都答得出来", () => {
    const tones = (whiches: readonly string[]): Partial<UxQuery>[] => whiches.flatMap((which) => [{ which }, { which, state: "hot" }] as Partial<UxQuery>[]);
    const GIZMO = tones(["x", "y", "z", "single", "uniform", "view", "center"]);
    const ASKED: UxQuery[] = [
      ...(["selected", "active"] as const).flatMap((word) => (["face", "line", "point"] as const).map((primitive): UxQuery => ({ word, primitive }))),
      { word: "hover", primitive: "face" }, { word: "outside", primitive: "face" }, { word: "outside", primitive: "line" }, { word: "scrub", primitive: "line" }, { word: "warn", primitive: "line" },
      { word: "edit_edge", primitive: "line" }, { word: "edit_point", primitive: "point" }, { word: "soft_edge", primitive: "line" },
      ...(["preselect", "pick", "remove"] as const).flatMap((word) => (["face", "line", "point"] as const).map((primitive): UxQuery => ({ word, primitive }))),
      ...(["shaft", "ring", "center_mark"] as const).flatMap((part) => GIZMO.map((t): UxQuery => ({ word: "gizmo", primitive: "line", part, ...t }))),
      ...(["arrow_head", "scale_handle", "center", "plane_handle"] as const).flatMap((part) => GIZMO.map((t): UxQuery => ({ word: "gizmo", primitive: "solid", part, ...t }))),
      ...GIZMO.map((t): UxQuery => ({ word: "gizmo", primitive: "face", part: "flat_arrow_head", ...t })),
      ...(["endpoint", "on_edge", "on_face", "inferred"] as const).map((which): UxQuery => ({ word: "snap", primitive: "point", which })),
      ...(["x", "y", "z", undefined] as const).map((which): UxQuery => ({ word: "lock_axis", primitive: "line", ...(which ? { which } : {}) })),
      { word: "selection_box", primitive: "line" }, { word: "layer_box", primitive: "line" }, { word: "area_select", primitive: "screen_line" },
    ];
    type Leaf = Extract<LookEntry, { kind: "leaf" }>;
    const leaves: Leaf[] = [], walk = (es: readonly LookEntry[]): void => { for (const e of es) if (e.kind === "leaf") leaves.push(e); else if (e.kind === "group") walk(e.children); };
    walk(LOOK_TREE);
    assert(leaves.length > 10, "入口树里的画风没走到");
    for (const leaf of leaves) for (const acc of ACCENTS) {
      const n = (h: string): number => parseInt(h.slice(1), 16), m = acc.marks;
      const ux = uxLookOf(lookFacts(resolveLook(leaf.look).look), { selection: m ? { face_selected: n(m.face_selected), face_active: n(m.face_active), face_hover: n(m.face_hover), edge_selected: n(m.edge_selected), edge_active: n(m.edge_active), point_selected: n(m.point_selected), point_active: n(m.point_active) } : null });
      for (const q of ASKED) { const a = ux.answer(q); assert(Number.isInteger(a.color) && a.color >= 0 && a.color <= 0xffffff, `${leaf.name}：「${q.word}」答的颜色不是一个颜色`); }
    }
    // 词表里没有的问法 = 抛（不默默给一个样子）
    let threw = false; try { uxLookOf(lookFacts(resolveLook(leaves[0]!.look).look), { selection: null }).answer({ word: "area_select", primitive: "face" }); } catch { threw = true; }
    assert(threw, "问了一个词不会以它出现的图元，应该抛");
  });
});
