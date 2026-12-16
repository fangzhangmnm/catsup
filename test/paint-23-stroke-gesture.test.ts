// test/paint-23-stroke-gesture.test.ts —— 绘制工单第 23 刀的验收：同一步里的几条 paint.stroke 续成一笔。
// created 2026-12-12 by Claude Fable 5.2。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是算出来的：
//   · 一个手势里分几次追加 paint.stroke，和一条 paint.stroke 交整份笔尖：合成好的图逐字节一样（max、over 各一条）。
//   · 手势当中合成好的图（开着的一笔只盖在显示上）= 落定之后的图。
//   · 半透明的笔在同一个手势里来回涂同一处，和只涂一次一样；分成两步涂 = 变深（对照）。
//   · 取消（Esc）= 回到开头、历史里不多一步；落定 = 历史里一步，撤一次回到开头，重做逐字节一样。
//   · 退回记号 = 只剩记号之前的那几段；接着画 = 和从头照剩下的笔尖画一样。
//   · 一笔当中碰到没有 uv 的 face：画布长大、新面落到的 texel 清成空白，都不打断这一笔。
//   · 一笔的手感：每次交的 keep 接起来 = 抬笔之后整份笔尖的单子，逐位一样；照「keep 留下、tail 下一帧退掉重交」画出来的图 = 一条命令交整份笔尖。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall, ApiCommandMap } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { TIP_STRIDE } from "../src/utilities/tip-coverage/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { openStrokeFeel, type KernelBrushPreset, type StrokeFeelPath, type StrokeFeelPlacer, type StrokeFeelSample } from "../src/systems/paint/index.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap", DENSITY = 48;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
type Brush = ApiCommandMap["paint.stroke"]["brush"];
const MAX: Brush = { color: [0.9, 0.35, 0.2], hardness: 0.3, accumulate: "max" };
const OVER: Brush = { ...MAX, accumulate: "over" };

type Scene = { d: Document; api: APIRegistry };
/** 根 = 一个 1 米见方的方块，已经开始画。 */
function scene(): Scene {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: DENSITY } }, { name: "paint.set_background", args: { asset: ROOT, visible: false } }]);   // 背景关掉（绘制工单第 61 刀：新建的画带白色的背景）：这份测试看的是图层的像素，没画的地方要是透明的
  return { d, api };
}
const strokeCall = (tips: Float64Array, brush: Brush): ApiCall => ({ name: "paint.stroke", args: { asset: ROOT, tips, brush } });
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const pictureOf = (d: Document): { width: number; height: number; rgba: Uint8Array } => { const p = paintingOf(d).picture(); if (!p) throw new Error("no picture"); return { width: p.width, height: p.height, rgba: p.rgba.slice() }; };
const same = (a: ArrayLike<number>, b: ArrayLike<number>, what: string): void => {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { assert(false, `${what}：第 ${i >> 2} 个 texel 通道 ${i & 3}：${a[i]} ≠ ${b[i]}`); return; }
};
const blank = (rgba: Uint8Array): boolean => rgba.every((v) => v === 0);
const owners = (d: Document) => { const o = texelOwnersOf(d).of(ROOT, COL); if (!o) throw new Error("no texel owners"); return o; };
/** 画布上第 k 块多边形中间那一点在它头一个主人面上的空间位置。 */
function pointOn(d: Document, k: number): [number, number, number] {
  const o = owners(d), poly = o.polygons[k];
  let u = 0, v = 0;
  for (let i = 0; i < poly.length; i += 2) { u += poly[i]; v += poly[i + 1]; }
  const at = o.positionOn(o.polygonFaces[k][0], u / (poly.length / 2), v / (poly.length / 2));
  if (!at) throw new Error("no position");
  return [at[0], at[1], at[2]];
}
/** 一串笔尖：从 a 往 (dx, dy, dz) 方向来回走（去了又回来，所以后面的笔尖盖在前面的上面）。 */
function path(a: readonly number[], n: number, step: number, radius: number, flow: number): Float64Array {
  const t = new Float64Array(n * TIP_STRIDE);
  for (let i = 0; i < n; i++) { const s = (i < n / 2 ? i : n - 1 - i) * step; t.set([a[0] + s, a[1] + s * 0.6, a[2] + s * 0.3, radius * (0.7 + 0.3 * ((i * 7) % 5) / 4), flow * (0.5 + 0.5 * ((i * 3) % 4) / 3)], i * TIP_STRIDE); }
  return t;
}
/** 把一串笔尖在 cuts 这几处切开。 */
const split = (tips: Float64Array, cuts: readonly number[]): Float64Array[] => { const out: Float64Array[] = []; let from = 0; for (const c of [...cuts, tips.length / TIP_STRIDE]) { out.push(tips.slice(from * TIP_STRIDE, c * TIP_STRIDE)); from = c; } return out; };
const historyLength = (d: Document): number => { let n = 0; while (d.undo()) n++; for (let i = 0; i < n; i++) d.redo(); return n; };

for (const [name, brush] of [["max", MAX], ["over", OVER]] as const) describe(`绘制工单第 23 刀：续成一笔（${name}）`, () => {
  it("一个手势里分几次追加，和一条命令交整份笔尖：逐字节一样；手势当中显示的 = 落定之后的；一笔 = 历史里一步", () => {
    const one = scene(), tips = path(pointOn(one.d, 0), 24, 0.03, 0.2, 0.55);
    one.api.runGesture([strokeCall(tips, brush)]);
    const want = pictureOf(one.d).rgba;
    assert(!blank(want), "一条命令画到了");
    assert(want.some((v, i) => (i & 3) === 3 && v > 0 && v < 255), "有半透明的 texel");

    const s = scene(), parts = split(tips, [1, 5, 6, 13, 20]), steps = historyLength(s.d);
    s.api.beginGesture("画");
    const shown: Uint8Array[] = [];
    for (const p of parts) { s.api.appendCall(strokeCall(p, brush)); s.api.publishFrame(); shown.push(pictureOf(s.d).rgba); }
    same(shown[shown.length - 1], want, "手势当中合成好的图（开着的一笔盖在显示上）");
    assert(shown[0].some((v, i) => v !== want[i]), "第一段之后还没画完");
    eq(s.api.commitGesture(), "committed");
    same(pictureOf(s.d).rgba, want, "落定之后");
    eq(historyLength(s.d), steps + 1, "一笔 = 历史里一步");
    eq(s.d.undo(), true); assert(blank(pictureOf(s.d).rgba), "撤一步 = 空白");
    eq(s.d.redo(), true); same(pictureOf(s.d).rgba, want, "重做");
  });
  it("取消 = 回到开头，历史里不多一步；之后照常画", () => {
    const s = scene(), a = pointOn(s.d, 1), before = pictureOf(s.d).rgba, steps = historyLength(s.d);
    s.api.beginGesture("画");
    for (const p of split(path(a, 12, 0.03, 0.2, 0.6), [4, 8])) { s.api.appendCall(strokeCall(p, brush)); s.api.publishFrame(); }
    assert(!blank(pictureOf(s.d).rgba), "手势当中看得到");
    s.api.cancelGesture();
    same(pictureOf(s.d).rgba, before, "取消之后");
    eq(historyLength(s.d), steps, "历史里不多一步");
    eq(paintingOf(s.d).foldRefusal() === "painting: a stroke is still open", false, "没有开着的一笔");
    const one = scene(), tips = path(pointOn(one.d, 1), 6, 0.03, 0.2, 0.6);
    one.api.runGesture([strokeCall(tips, brush)]);
    s.api.runGesture([strokeCall(tips, brush)]);
    same(pictureOf(s.d).rgba, pictureOf(one.d).rgba, "取消之后再画一笔 = 在空白上画这一笔");
  });
  it("退回记号 = 只剩记号之前的；接着画 = 照剩下的笔尖从头画", () => {
    const s = scene(), a = pointOn(s.d, 2);
    const first = path(a, 8, 0.03, 0.18, 0.5), dropped = path([a[0] + 0.1, a[1], a[2]], 6, 0.03, 0.22, 0.9), then = path([a[0], a[1] + 0.05, a[2]], 6, 0.02, 0.2, 0.7);
    const part = scene(); part.api.runGesture([strokeCall(first, brush)]);
    const both = scene(), joined = new Float64Array(first.length + then.length); joined.set(first); joined.set(then, first.length);
    both.api.runGesture([strokeCall(joined, brush)]);
    s.api.beginGesture("画");
    s.api.appendCall(strokeCall(first, brush));
    const mark = s.api.insertMark();
    s.api.appendCall(strokeCall(dropped, brush)); s.api.publishFrame();
    assert(pictureOf(s.d).rgba.some((v, i) => v !== pictureOf(part.d).rgba[i]), "记号之后的那一段画上了");
    s.api.rollbackToMark(mark); s.api.publishFrame();
    same(pictureOf(s.d).rgba, pictureOf(part.d).rgba, "退回记号");
    s.api.appendCall(strokeCall(then, brush));
    eq(s.api.commitGesture(), "committed");
    same(pictureOf(s.d).rgba, pictureOf(both.d).rgba, "接着画");
  });
});

describe("绘制工单第 23 刀：一笔之内不变深；换了笔 = 另一笔", () => {
  it("半透明的笔在同一个手势里来回涂同一处 = 只涂一次；分成两步涂 = 变深", () => {
    const s = scene(), a = pointOn(s.d, 0), dab = path(a, 1, 0, 0.2, 0.4);
    const once = scene(); once.api.runGesture([strokeCall(dab, MAX)]);
    const want = pictureOf(once.d).rgba;
    s.api.beginGesture("画");
    for (let i = 0; i < 5; i++) s.api.appendCall(strokeCall(dab, MAX));
    s.api.commitGesture();
    same(pictureOf(s.d).rgba, want, "同一个手势里涂五次");
    const twice = scene(); twice.api.runGesture([strokeCall(dab, MAX)]); twice.api.runGesture([strokeCall(dab, MAX)]);
    const deeper = pictureOf(twice.d).rgba;
    let more = 0;
    for (let i = 3; i < want.length; i += 4) { assert(deeper[i] >= want[i], "两步不会更浅"); if (deeper[i] > want[i]) more++; }
    assert(more > 20, `分成两步涂变深了（${more} 个 texel）`);
  });
  it("同一个手势里换了颜色 = 上一笔先落进图层，后一笔盖在它上面；和分两步画的图一样，历史里是一步", () => {
    const s = scene(), a = pointOn(s.d, 3), red = path(a, 4, 0.03, 0.2, 0.6), blue: Brush = { ...MAX, color: [0.1, 0.2, 0.9] }, across = path([a[0] + 0.03, a[1], a[2]], 4, 0.03, 0.2, 0.6);
    const two = scene(); two.api.runGesture([strokeCall(red, MAX)]); two.api.runGesture([strokeCall(across, blue)]);
    const steps = historyLength(s.d);
    s.api.runGesture([strokeCall(red, MAX), strokeCall(across, blue)]);
    same(pictureOf(s.d).rgba, pictureOf(two.d).rgba, "换了颜色");
    eq(historyLength(s.d), steps + 1, "一个手势 = 一步");
    eq(s.d.undo(), true); assert(blank(pictureOf(s.d).rgba), "撤一步 = 两笔都没了");
  });
});

describe("绘制工单第 23 刀：一笔当中碰到没有 uv 的 face", () => {
  it("画布长大、新面落到的 texel 清成空白，都不打断这一笔：老面上的和只画老面的那一段一样；回到老面接着涂不变深；撤一步全回去", () => {
    const s = scene();
    s.api.runGesture([{ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [3, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
    eq(owners(s.d).polygons.length, 6, "新面还没有位置");
    const size0 = paintingOf(s.d).size()!, before = pictureOf(s.d);
    const old = path(pointOn(s.d, 0), 6, 0.03, 0.2, 0.5), far = Float64Array.of(3, 0, 0.5, 0.6, 0.5, 3.02, 0, 0.5, 0.6, 0.7);
    const part = scene();
    part.api.runGesture([{ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [3, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
    part.api.runGesture([strokeCall(old, MAX)]);
    const kept = pictureOf(part.d), steps = historyLength(s.d);
    s.api.beginGesture("画");
    s.api.appendCall(strokeCall(old, MAX));
    const out = s.api.appendCall(strokeCall(far, MAX)) as { cells: number };
    assert(out.cells > 0, `新面上画到了（${out.cells}）`);
    s.api.appendCall(strokeCall(old, MAX));   // 回到老面再涂一遍
    s.api.publishFrame();
    const size1 = paintingOf(s.d).size()!;
    assert(size1.width > size0.width || size1.height > size0.height, `画布长大了（${size0.width} x ${size0.height} → ${size1.width} x ${size1.height}）`);
    assert(owners(s.d).polygons.length > 6, "碰到的新面铺上了");
    const check = (what: string): void => {
      const pic = pictureOf(s.d);
      let extra = 0;
      for (let y = 0; y < pic.height; y++) for (let x = 0; x < pic.width; x++) {
        const got = pic.rgba[4 * (y * pic.width + x) + 3], was = x < kept.width && y < kept.height ? kept.rgba[4 * (y * kept.width + x) + 3] : 0;
        if (was > 0 && got !== was) { assert(false, `${what}：老面上的 texel (${x}, ${y})：${got} ≠ ${was}`); return; }
        if (was === 0 && got > 0) extra++;
      }
      assert(extra > 0, `${what}：新面上有颜色（${extra} 个 texel）`);
    };
    check("手势当中");
    eq(s.api.commitGesture(), "committed");
    check("落定之后");
    eq(historyLength(s.d), steps + 1, "一步");
    eq(s.d.undo(), true);
    eq(JSON.stringify(paintingOf(s.d).size()), JSON.stringify(size0), "撤销：画布回到原来的大小");
    same(pictureOf(s.d).rgba, before.rgba, "撤销：像素回到手势之前");
    eq(s.d.redo(), true); check("重做");
  });
});

/** 测试用的落点：屏幕上的点照比例落在方块的顶面上（z = 1 的那张 face），不落密、不断开。 */
const TOP: StrokeFeelPlacer = {
  dim: 3, unit: 1 / DENSITY,
  place(cx, cy, cp, count, frozenCount): StrokeFeelPath {
    return { dim: 3, count, frozenCount, coord: (i, k) => (k === 0 ? cx[i] / 1000 - 0.3 : k === 1 ? cy[i] / 1000 - 0.25 : 1), pressure: (i) => cp[i], breakBefore: () => false };
  },
};
/** 一支有平滑、有压感、有起笔收笔渐细的笔（画画内核的预设的写法）。 */
const PRESET = { spacing: 0.12, sizeCoeff: 0.6, flowCoeff: 0.4, opaCoeff: 0, pressureGamma: 1, pressureLPF: 30, taper: { in: 0.5, out: 1.5 }, taperFloor: 0.4, smooth: { streamline: 0.5, stabilization: 0.3 } } as unknown as KernelBrushPreset;
/** 屏幕上的一串输入点：弯着走，压感有起伏。 */
const samples = (): StrokeFeelSample[] => { const out: StrokeFeelSample[] = []; for (let i = 0; i < 120; i++) out.push({ x: 100 + i * 3.5, y: 120 + 60 * Math.sin(i / 18) + i * 1.2, pressure: 0.35 + 0.5 * Math.abs(Math.sin(i / 27)), time: i * 16 }); return out; };   // 够长：有平滑和收笔渐细的笔，定型的落后笔尖一截
const joinTips = (parts: readonly Float64Array[]): Float64Array => { const out = new Float64Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

describe("绘制工单第 23 刀：一笔的手感", () => {
  it("每次交的 keep 接起来 = 抬笔之后整份笔尖的单子（逐位）；抬笔之前有还会变的 tail，抬笔之后 tail 是空的", () => {
    const [first, ...rest] = samples();
    const whole = openStrokeFeel({ preset: PRESET, size: 0.12, placer: TOP, first });
    for (const p of rest) whole.add(p);
    whole.finish();
    const all = whole.take();
    eq(all.tail.length, 0, "抬笔之后没有 tail");
    assert(all.keep.length / TIP_STRIDE > 20, `整份 ${all.keep.length / TIP_STRIDE} 颗`);
    let radii = new Set<number>(), flows = new Set<number>();
    for (let i = 0; i < all.keep.length; i += TIP_STRIDE) { radii.add(all.keep[i + 3]); flows.add(all.keep[i + 4]); assert(all.keep[i + 2] === 1 && all.keep[i + 3] > 0 && all.keep[i + 4] > 0 && all.keep[i + 4] <= 1, "每颗在顶面上，半径和浓度是正的"); }
    assert(radii.size > 5 && flows.size > 5, "压感改了半径和浓度");

    const live = openStrokeFeel({ preset: PRESET, size: 0.12, placer: TOP, first }), keeps: Float64Array[] = [];
    let tails = 0, early = 0;
    const step = (): void => { const t = live.take(); keeps.push(t.keep); if (t.tail.length) tails++; };
    step();
    for (const p of rest) { live.add(p); step(); }
    early = joinTips(keeps).length / TIP_STRIDE;
    assert(tails > 10, `抬笔之前有 tail（${tails} 帧）`);
    assert(early > 0 && early < all.keep.length / TIP_STRIDE, `抬笔之前定型了一部分（${early} / ${all.keep.length / TIP_STRIDE}）`);
    live.finish();
    const last = live.take();
    keeps.push(last.keep); eq(last.tail.length, 0, "抬笔之后没有 tail");
    same(joinTips(keeps), all.keep, "每次交的 keep 接起来");
  });
  for (const [name, brush] of [["max", MAX], ["over", OVER]] as const) it(`照 keep 留下、tail 下一帧退掉重交画出来 = 一条命令交整份笔尖（${name}）；一笔 = 历史里一步`, () => {
    const [first, ...rest] = samples();
    const whole = openStrokeFeel({ preset: PRESET, size: 0.12, placer: TOP, first });
    for (const p of rest) whole.add(p);
    whole.finish();
    const one = scene();
    one.api.runGesture([strokeCall(whole.take().keep, brush)]);
    const want = pictureOf(one.d).rgba;
    assert(!blank(want), "一条命令画到了");

    const s = scene(), steps = historyLength(s.d), live = openStrokeFeel({ preset: PRESET, size: 0.12, placer: TOP, first });
    s.api.beginGesture("画");
    let mark = s.api.insertMark(), kept = 0;
    /** 工具的底座对累加的手势做的那一帧（src/user-space/tools/base.ts 的 rerun）。 */
    const frame = (): void => {
      s.api.rollbackToMark(mark);
      const t = live.take();
      if (t.keep.length) { s.api.appendCall(strokeCall(t.keep, brush)); mark = s.api.insertMark(); kept++; }
      if (t.tail.length) s.api.appendCall(strokeCall(t.tail, brush));
      s.api.publishFrame();
    };
    frame();
    rest.forEach((p, i) => { live.add(p); if (i % 4 === 3) frame(); });   // 几个输入点一帧
    live.finish(); frame();
    assert(kept > 3, `留下了 ${kept} 条 paint.stroke`);
    same(pictureOf(s.d).rgba, want, "手势当中（最后一帧）");
    eq(s.api.commitGesture(), "committed");
    same(pictureOf(s.d).rgba, want, "落定之后");
    eq(historyLength(s.d), steps + 1, "一步");
    eq(s.d.undo(), true); assert(blank(pictureOf(s.d).rgba), "撤一步 = 空白");
  });
});
