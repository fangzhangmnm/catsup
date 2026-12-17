// test/paint-rework-3-brush.test.ts —— 真的画笔工具经工具的底座画一笔（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 3 刀）。
// created 2026-12-16 by Claude Opus 5.5。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是算出来的：
//   · 每一帧一条 paint.stroke，写明后面还有；不回到记号；收尾的那一条不写；落进去的 = 一条命令交整份笔尖。
//   · 抬笔、回车、Esc；没收尾就落定 = 整个取消并且说出来。
//   · 显示那一头：一笔当中每一帧只经发布的第二栏知道哪张图要重拿。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { ApiCall, ApiGesture, ApiCommandMap } from "../src/systems/api/registry.ts";
import { APIRegistry, commandsThroughApi } from "../src/systems/api/index.ts";
import { openPaintImagePixels, surfaceTexelAt, surfaceTexelLength } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { finalSurfaceHit } from "../src/derived-data/final-surface-hit/index.ts";
import { derivedAttributesOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { openSnapCache } from "../src/systems/snap/cache.ts";
import { openToolBase } from "../src/user-space/tools/base.ts";
import { PAINT_ERASER, PAINT_PEN, PAINT_TOOLS } from "../src/user-space/tools/paint/brush.ts";
import { openToolChannel, type RawKind } from "../src/user-space/input-abstraction/index.ts";
import type { RawPointerSample, ToolClass } from "../src/user-space/tools/tool.ts";
import { defaultRow } from "../src/controller/tool-options.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { historyLength, sameNumbers as same } from "./step-participant-contract.ts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics(), VP = { w: 800, h: 600 };
type Stroke = ApiCommandMap["paint.stroke"];

function rig(options: Readonly<Record<string, string | number | boolean>> = {}, more: readonly ToolClass[] = [], levels = 0) {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 32 } }, { name: "paint.set_background", args: { asset: ROOT, visible: false } }]);
  if (levels) api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "subdivision", new_modifier: gid(8), params: { levels } } }]);
  const strokes: Stroke[] = [], doc = commandsThroughApi(d, api);
  let rollbacks = 0;
  // 底座拿到的文档：原样转手，顺手记下画一笔的命令和回到记号的次数
  const seen = new Proxy(doc, { get(t, k) {
    const v = Reflect.get(t, k, t) as unknown;
    if (typeof v !== "function") return v;
    if (k === "beginGesture") return (label: string): ApiGesture => {
      const g = doc.beginGesture(label);
      return { get open() { return g.open; }, appendCommand: g.appendCommand, insertMark: g.insertMark, publishFrame: g.publishFrame, commit: g.commit, cancel: g.cancel,
        appendCall: (c) => { if (c.name === "paint.stroke") strokes.push(c.args as Stroke); return g.appendCall(c); }, rollbackToMark: (m) => { rollbacks++; g.rollbackToMark(m); } };
    };
    return (v as (...a: unknown[]) => unknown).bind(t);
  } });
  const cam = new OrbitCamera(); cam.projection = "persp"; cam.target = { x: 0, y: 0, z: 0.5 }; cam.halfH = Math.tan(cam.fovY / 2) * 3; cam.yaw = -0.8; cam.pitch = 0.5;
  const base = openToolBase({ doc: seen, scene: SCENE, layerPath: () => [], setLayerPath: () => {}, snap: openSnapCache(d, "Snap"), tools: [...PAINT_TOOLS, ...more], snapLock: () => true,
    options: (t) => ({ ...defaultRow(t), ...options }), surfaceHit: (asset, ray, column) => { const h = finalSurfaceHit(d, asset, ray); return h && column !== undefined ? { ...h, texel: surfaceTexelAt(d, asset, column, h), texelLength: surfaceTexelLength(d, asset, column, h) } : h; } });
  base.setTool(PAINT_PEN);
  const ch = openToolChannel<RawPointerSample>({ phonology: () => ({ penLight: "press" }), sink: (e) => base.pointer(e) });
  let t = 0, live = false;   // live = 每一下交同一个会原地变的相机（对照用）；平时照输入模块的样子，每一下各带一份快照
  const P = (kind: RawKind, x: number, y: number): void => ch.feed(kind, { x, y, pf: live ? cam : cam.snapshot(), vp: VP, device: "mouse", pressure: 0.5, t: (t += 16), mods: { shift: false, ctrl: false, alt: false } });
  const picture = (): Uint8Array => (d.reader.blob(IMAGE) as Painting).picture()!.rgba.slice();
  return { live: () => { live = true; }, d, api, base, cam, P, strokes, rollbacks: () => rollbacks, picture };
}
const drag = (r: ReturnType<typeof rig>, n = 14): void => { r.P("down", 340, 290); for (let i = 1; i <= n; i++) r.P("move", 340 + i * 9, 290 + 12 * Math.sin(i / 2)); };
const END: readonly [number, number] = [340 + 14 * 9, 290 + 12 * Math.sin(7)];
const blank = (px: Uint8Array): boolean => px.every((v) => v === 0);
const joined = (parts: readonly Stroke["tips"][]): Float64Array => Float64Array.from(parts.flatMap((p) => [...p]));

describe("画笔经底座画一笔", () => {
  for (const [name, options] of [["平涂", { brush: "default-brush-fill", opacity: 0.6 }], ["铅笔", {}], ["像素笔", { brush: "default-brush-pixel", pixelSize: 3 }]] as const)
    it(`${name}：每帧一条、后面还有；不回到记号；收尾一条；落进去的 = 一条交整份笔尖`, () => {
      const r = rig(options), steps = historyLength(r.d), before = r.picture();
      drag(r);
      assert(r.strokes.length > 5 && r.strokes.every((s) => s.unfinished === true && s.tail !== undefined), "手势当中每条写明后面还有、带尾巴");
      assert(!blank(r.picture()), "手势当中看得见"); eq(r.d.gestureOpen, true);
      r.P("up", ...END);
      eq(r.base.state.gesture, null); eq(r.d.gestureOpen, false); eq(r.rollbacks(), 0, "一次都没回到记号");
      eq(r.strokes.filter((s) => s.unfinished !== true).length, 1); const last = r.strokes[r.strokes.length - 1];
      assert(last.unfinished === undefined && last.tail === undefined, "最后一条是收尾"); eq(historyLength(r.d), steps + 1, "一步");
      const one = rig(options), { unfinished: _u, tail: _t, ...rest } = last;
      one.api.runGesture([{ name: "paint.stroke", args: { ...rest, tips: joined(r.strokes.map((s) => s.tips)) } }]);
      same(r.picture(), one.picture(), "整份笔尖一条交");
      r.d.undo(); same(r.picture(), before, "撤一步");
    });
  it("1 格的像素笔拖着画：细分之后 texel 比密度说的短，线照样不漏格（texel 的映射第 6 刀）", () => {
    for (const levels of [0, 2]) for (const [x0, y0, x1, y1] of [[330, 270, 460, 320], [345, 250, 440, 225], [320, 330, 390, 370], [420, 370, 470, 280], [350, 300, 395, 225], [330, 350, 470, 340]]) {
      const r = rig({ brush: "default-brush-pixel", pixelSize: 1 }, [], levels), line = (q: number): [number, number] => [x0 + (x1 - x0) * q, y0 + (y1 - y0) * q], N = 5200;
      assert(finalSurfaceHit(r.d, ROOT, ((q) => ({ origin: [q.origin.x, q.origin.y, q.origin.z], dir: [q.dir.x, q.dir.y, q.dir.z] }))(r.cam.ray(x0, y0, VP))) !== null, "起点在模型上");
      r.P("down", ...line(0)); for (let i = 1; i < 130; i++) r.P("move", ...line(i / 130)); r.P("up", ...line(1));
      const pic = (r.d.reader.blob(IMAGE) as Painting).picture()!;
      // 线在每一格里走过多长（格）：沿线密密地取，uv 的差加起来
      const uv = (c: number, h: { corners: readonly number[]; weights: readonly number[] }, col: ArrayLike<number>): number => h.corners.reduce((a, x, i) => a + h.weights[i] * col[2 * x + c], 0), col = derivedAttributesOf(r.d).get(ROOT).final.column("corner", "UVMap") as ArrayLike<number>;
      const walked = new Map<string, number>(); let had: { key: string; u: number; v: number } | null = null, cells = 0, longest = 0;
      for (let i = 0; i <= N; i++) {
        const ray = r.cam.ray(...line(i / N), VP), h = finalSurfaceHit(r.d, ROOT, { origin: [ray.origin.x, ray.origin.y, ray.origin.z], dir: [ray.dir.x, ray.dir.y, ray.dir.z] }); if (!h) { had = null; continue; }
        const key = surfaceTexelAt(r.d, ROOT, "UVMap", h)!.join(), u = uv(0, h, col), v = uv(1, h, col);
        if (had && had.key === key) walked.set(key, (walked.get(key) ?? 0) + Math.hypot(u - had.u, v - had.v));
        had = { key, u, v };
      }
      for (const [key, long] of walked) { cells++; const [x, y] = key.split(",").map(Number); if (!pic.rgba[4 * (y * pic.width + x) + 3]) longest = Math.max(longest, long); }
      assert(cells > 10, `线走过 ${cells} 格`); assert(longest < 0.5, `细分 ${levels} 级：漏了一格，线在里面走过 ${longest.toFixed(2)} 格`);
    }
  });
  it("一笔当中转视角：转了之后的落点照新的视角（输入模块施工单第 31 刀：每一下带着自己那一刻的相机）", () => {
    const tips = (how: "live" | "each" | "still"): Float64Array => {
      const r = rig(); if (how === "live") r.live();
      r.P("down", 340, 290); for (let i = 1; i <= 7; i++) r.P("move", 340 + i * 9, 290);
      if (how !== "still") r.cam.yaw -= 0.15;
      for (let i = 8; i <= 14; i++) r.P("move", 340 + i * 9, 290);
      r.P("up", 340 + 14 * 9, 290);
      return joined(r.strokes.map((s) => s.tips));
    };
    const each = tips("each"); same(each, tips("live"), "和现看相机一样");
    const still = tips("still"); assert(each.length !== still.length || each.some((v, i) => v !== still[i]), "转了和没转不一样");
  });
  it("回车 = 在最后的位置收尾落定；之后抬手不再起一笔", () => {
    const r = rig(), steps = historyLength(r.d);
    drag(r); r.base.confirm(); const px = r.picture(); r.P("up", ...END);
    eq(historyLength(r.d), steps + 1); same(r.picture(), px, "抬手"); assert(!blank(px), "画上了");
  });
  it("Esc = 零痕迹；不问收尾", () => {
    const r = rig(), steps = historyLength(r.d), before = r.picture();
    drag(r); r.base.cancel(); r.P("up", ...END);
    same(r.picture(), before, "取消"); eq(historyLength(r.d), steps); assert(r.strokes.every((s) => s.unfinished === true), "没有收尾的那一条");
  });
  it("橡皮：擦掉一部分，一步", () => {
    const r = rig({ brush: "default-brush-fill", size: 60 }); drag(r); r.P("up", ...END);
    const painted = r.picture(), steps = historyLength(r.d);
    r.base.setTool(PAINT_ERASER); drag(r, 6); r.P("up", 394, 290);
    eq(historyLength(r.d), steps + 1); assert(r.picture().some((v, i) => (i & 3) === 3 && v < painted[i]), "有的格淡了");
  });
  it("没收尾就落定 = 整个取消，提示行说出来，底座还能接着用", () => {
    const LEAKY: ToolClass = { id: "test.leaky", mode: { kind: "no-selection-command", begin: () => ({ label: "漏", frame: () => null,
      leavesOpen: { frame: () => [{ name: "paint.stroke", args: { asset: ROOT, tips: Float64Array.of(0, 0, 1, 0.3, 1), unfinished: true, brush: { color: [1, 0, 0], hardness: 1, accumulate: "max" } } }], finish: () => [] } }) } };
    const r = rig({}, [LEAKY]), steps = historyLength(r.d), before = r.picture();
    r.base.setTool("test.leaky"); drag(r, 3); assert(!blank(r.picture()), "开着时看得见"); r.P("up", 367, 290);
    eq(r.base.state.gesture, null); eq(r.d.gestureOpen, false); eq(historyLength(r.d), steps); same(r.picture(), before, "取消");
    assert(r.base.state.hint.includes("整个取消了"), r.base.state.hint);
    r.base.setTool(PAINT_PEN); drag(r); r.P("up", ...END); eq(historyLength(r.d), steps + 1);
  });
  it("写了 leavesOpen 又写别的落定的口 = 开手势时抛", () => {
    const BOTH: ToolClass = { id: "test.both", mode: { kind: "no-selection-command", begin: () => ({ label: "两样", frame: () => null, lift: () => false, leavesOpen: { frame: () => null, finish: () => [] } }) } };
    const r = rig({}, [BOTH]); r.base.setTool("test.both");
    let said = ""; try { drag(r, 3); } catch (e) { said = (e as Error).message; }
    assert(said.includes("leavesOpen") && said.includes("lift"), said); eq(r.d.gestureOpen, false);
  });
});

describe("显示听发布的第二栏", () => {
  it("一笔当中每一帧：真相那一栏是空的，图的账报这张图要重拿，重拿到的 = 盖着一笔的样子；取消也报", () => {
    const r = rig({ brush: "default-brush-fill" }), images = openPaintImagePixels(r.d, (m) => { throw new Error(m); }), book = images.subscribe(), writes = r.d.subscribeChanges({ json: true, tables: true, blob: true });
    images.pixels(IMAGE); book.take(); writes.take();
    r.P("down", 340, 290); r.P("move", 350, 290);
    for (let i = 2; i < 8; i++) {
      book.take(); r.P("move", 340 + i * 10, 290);
      eq(book.take().join(), IMAGE, `第 ${i} 帧`); const px = images.pixels(IMAGE); assert(!!px && "rgba" in px, "字节"); same((px as { rgba: Uint8Array }).rgba, r.picture(), "样子");
    }
    eq(writes.take(), null, "文档一格没写");
    r.base.cancel(); eq(book.take().join(), IMAGE, "取消"); eq(book.take().length, 0, "报过不再报");
    images.close(); writes.close();
  });
});

// 2026-12-17（屏外的输入，Claude Opus 5.5；ai-docs/20261216-render-correctness-and-precision.md 第六节）：一笔的起点没有特权
describe("从空处起笔", () => {
  for (const [name, options] of [["平涂", { brush: "default-brush-fill" }], ["铅笔", {}], ["像素笔", { brush: "default-brush-pixel", pixelSize: 3 }]] as const)
    it(`${name}：从空处划进模型 = 画上，一步；大小照第一次打中的那一点`, () => {
      const r = rig(options), steps = historyLength(r.d);
      r.P("down", 20, 300); r.P("move", 60, 300); eq(r.strokes.length, 0, "没打中之前不交命令"); assert(r.d.gestureOpen, "手势开着");
      for (let x = 80; x <= 400; x += 8) r.P("move", x, 300); r.P("up", 408, 300);
      assert(!blank(r.picture()), "画上了"); eq(historyLength(r.d), steps + 1); eq(r.strokes.filter((s) => s.unfinished !== true).length, 1);
      const tips = joined(r.strokes.map((s) => s.tips)); assert(tips.length >= 10 && tips.every(Number.isFinite));
      // 大小：和从模型的边上起笔的那一笔一样（那里一个屏幕像素在空间里一样长）
      const hits = (x: number): boolean => { const q = r.cam.ray(x, 300, VP); return finalSurfaceHit(r.d, ROOT, { origin: [q.origin.x, q.origin.y, q.origin.z], dir: [q.dir.x, q.dir.y, q.dir.z] }) !== null; };
      let edge = 20; while (!hits(edge)) edge++;
      const o = rig(options); o.P("down", edge, 300); for (let x = edge + 8; x <= 400; x += 8) o.P("move", x, 300); o.P("up", 408, 300);
      const widest = (t: Float64Array): number => { let m = 0; for (let i = 3; i < t.length; i += 5) m = Math.max(m, t[i]); return m; }, A = widest(tips), B = widest(joined(o.strokes.map((s) => s.tips)));
      assert(Math.abs(A / B - 1) < 0.03, `半径 ${A}，从边上起笔 ${B}`);
    });
  it("快速一划横穿模型、两个输入点都在空处：中间的线照样画上", () => {
    const r = rig({ brush: "default-brush-fill" }), steps = historyLength(r.d);
    r.P("down", 20, 300); r.P("move", 780, 300); r.P("up", 780, 300);
    assert(!blank(r.picture())); eq(historyLength(r.d), steps + 1);
  });
  it("整笔没打中 = 什么都没画、历史不多一步，底座接着能用", () => {
    const r = rig(), steps = historyLength(r.d), before = r.picture();
    r.P("down", 20, 20); for (let x = 30; x < 200; x += 10) r.P("move", x, 20); r.P("up", 200, 20);
    eq(r.strokes.length, 0); eq(historyLength(r.d), steps); same(r.picture(), before, "没画"); eq(r.d.gestureOpen, false); eq(r.base.state.gesture, null);
    drag(r); r.P("up", ...END); eq(historyLength(r.d), steps + 1);
  });
});
