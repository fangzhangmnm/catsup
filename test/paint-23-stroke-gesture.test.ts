// test/paint-23-stroke-gesture.test.ts —— 一笔（src/systems/paint/base/open-stroke.ts）和 paint.stroke 的 unfinished、tail。
// created 2026-12-12 by Claude Fable 5.2（绘制工单第 23 刀）· rewritten 2026-12-16 by Claude Opus 5.5（绘制返工工单第 2 刀，8.5；以前测的是「同一步里的几条自己续成一笔」）。
// 开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是算出来的：
//   · 参与者的合同（./step-participant-contract.ts）：分很多条发、带尾巴、一笔当中铺新面，回到任意记号再接着画。
//   · 一条带整笔，和分很多条发（带不带尾巴）= 落进图层逐字节一样（max、over、像素笔、橡皮）。
//   · 碰到没有 uv 的 face：分批铺的位置可能和一次铺完不一样，两边各 paint.repack 之后比。
//   · 一条 = 完整的一笔；开着时别的笔不许来；收笔可以不带笔尖；伪图层不进存的字节、不进抄的那一份。
//   · 一笔当中点被别的命令挪了（派生数据是原地补的）= 照新的表面从头算。
//   · 内存：同一块地方来回画，笔迹缓冲不随条数涨。
//   · 一笔的手感：keep 接起来 = 整份笔尖；keep 当 tips、tail 当 tail 画出来 = 一条命令交整份。
import { apiHandOf } from "./step-hand.ts";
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
import { checkParticipantContract, historyLength, sameNumbers as same, seeded, type ParticipantSubject } from "./step-participant-contract.ts";
import type { OpenStroke } from "../src/systems/paint/base/open-stroke.ts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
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
const strokeCall = (tips: Float64Array, brush: Brush, more: { unfinished?: boolean; tail?: Float64Array; layer?: number } = {}): ApiCall => ({ name: "paint.stroke", args: { asset: ROOT, tips, brush, ...more } });
const MORE = { unfinished: true } as const, NONE = new Float64Array(0);
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const pictureOf = (d: Document): { width: number; height: number; rgba: Uint8Array } => { const p = paintingOf(d).picture(); if (!p) throw new Error("no picture"); return { width: p.width, height: p.height, rgba: p.rgba.slice() }; };
const blank = (rgba: Uint8Array): boolean => rgba.every((v) => v === 0);
const owners = (d: Document) => { const o = texelOwnersOf(d).of(ROOT, COL); if (!o) throw new Error("no texel owners"); return o; };
/** 画布上第 k 块多边形中间那一点在它头一个主人面上的空间位置。 */
function pointOn(d: Document, k: number): [number, number, number] {
  const o = owners(d), poly = o.polygonOn(o.blockFaces[k][0])!;
  let u = 0, v = 0;
  for (let i = 0; i < poly.length; i += 2) { u += poly[i]; v += poly[i + 1]; }
  const at = o.positionOn(o.blockFaces[k][0], u / (poly.length / 2), v / (poly.length / 2));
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

const layerOf = (d: Document): number => paintingOf(d).layers()![0].id;
/** 又一个方块，面都没有位置。 */
const FAR_BOX: ApiCall = { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [1.2, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } };
/** 图层里面的像素（不含盖着的伪图层）：有像素的图块接起来。 */
const layerPixels = (d: Document): Uint8Array => { const out: number[] = []; for (const n of paintingOf(d).kernel!.exportData().nodes) if ("pixels" in n && n.pixels) for (const v of n.pixels.bytes) out.push(v); return Uint8Array.from(out); };
const truth = (d: Document): number[] => { const s = paintingOf(d).size()!; return [s.width, s.height, ...(attributeTablesOf(d.reader, ROOT).column("corner", COL) as Float64Array), ...pictureOf(d).rgba]; };
const PIXEL: Brush = { ...MAX, hardness: 1, pixel: true };
/** 从一个方块的顶面走到另一个的顶面（后面那些面没有位置）。 */
const across = (n: number): Float64Array => { const t = new Float64Array(n * TIP_STRIDE); for (let i = 0; i < n; i++) t.set([-0.3 + (1.8 * i) / (n - 1), 0.1 * Math.sin(i), 1, 0.15 + 0.03 * (i % 3), 0.4 + 0.1 * (i % 4)], i * TIP_STRIDE); return t; };

for (const [name, brush, fresh, withTail] of [["max", MAX, false, false], ["over，带尾巴", OVER, false, true], ["over，一笔当中铺新面", OVER, true, false], ["max，带尾巴，一笔当中铺新面", MAX, true, true]] as const) describe(`一笔守参与者的合同（${name}）`, () => {
  checkParticipantContract("分六条发的一笔", 6, (): ParticipantSubject => {
    const s = scene();
    if (fresh) s.api.runGesture([FAR_BOX]);
    const tips = fresh ? across(18) : path(pointOn(s.d, 0), 18, 0.03, 0.2, 0.55), parts = split(tips, [3, 6, 9, 12, 15]);
    return { ...s, name: `paint.stroke:${IMAGE}:${layerOf(s.d)}`, look: () => truth(s.d), ...(withTail ? { momentary: true as const } : {}),
      step: (i) => { apiHandOf(s.api).appendCall(strokeCall(parts[i], brush, { unfinished: true, ...(withTail && i < 5 ? { tail: parts[i + 1].slice(0, TIP_STRIDE) } : {}) })); },
      finish: () => { apiHandOf(s.api).appendCall(strokeCall(NONE, brush)); } };
  });
});
describe("回到记号之后的尾巴", () => {
  it("是空的：样子 = 只画到那个记号为止的定了的笔尖；退到收笔之前 = 又盖在图层上、没落进去", () => {
    const s = scene(), tips = path(pointOn(s.d, 0), 12, 0.03, 0.2, 0.55), [a, b] = split(tips, [6]), want = scene();
    want.api.runGesture([strokeCall(a, OVER)]);
    apiHandOf(s.api).beginGesture("画");
    apiHandOf(s.api).appendCall(strokeCall(a, OVER, { unfinished: true, tail: b })); const m = apiHandOf(s.api).insertMark();
    apiHandOf(s.api).appendCall(strokeCall(b, OVER)); apiHandOf(s.api).publishFrame();
    apiHandOf(s.api).rollbackToMark(m); apiHandOf(s.api).publishFrame();
    same(pictureOf(s.d).rgba, pictureOf(want.d).rgba, "退到收笔之前");
    assert(blank(layerPixels(s.d)), "图层里还是空的");
    apiHandOf(s.api).appendCall(strokeCall(NONE, OVER)); eq(apiHandOf(s.api).commitGesture(), "committed");
    same(pictureOf(s.d).rgba, pictureOf(want.d).rgba, "从那里收笔"); assert(!blank(layerPixels(s.d)), "收笔之后图层里有了");
  });
});

describe("一条带整笔 = 分很多条发", () => {
  const eraser: Brush = { ...MAX, erase: true };
  for (const [name, brush] of [["max", MAX], ["over", OVER], ["像素笔", PIXEL], ["橡皮", eraser]] as const) it(`只碰到已有位置的面（${name}）：落进图层逐字节一样；cells 一样；最后一帧看到的 = 落定之后的`, () => {
    const start = (): Scene => { const s = scene(); if (brush.erase) s.api.runGesture([{ name: "paint.fill", args: { asset: ROOT, faces: Int32Array.of(0, 1, 2, 3, 4, 5), color: [0.2, 0.5, 0.7] } }]); return s; };
    const one = start(), before = pictureOf(one.d).rgba, tips = path(pointOn(one.d, 0), 24, 0.03, 0.2, 0.55), got: unknown[] = [];
    apiHandOf(one.api).beginGesture("画"); got.push(apiHandOf(one.api).appendCall(strokeCall(tips, brush))); apiHandOf(one.api).commitGesture();
    const want = pictureOf(one.d).rgba;
    assert(want.some((v, i) => v !== before[i]), "画到了");
    for (const seed of [1, 2, 3, 4]) {
      const s = start(), rnd = seeded(seed), withTail = seed % 2 === 0;
      apiHandOf(s.api).beginGesture("画");
      let out: unknown;
      for (let i = 0; i < 24; ) {
        const n = Math.min(24 - i, 1 + Math.floor(rnd() * 5)), last = i + n === 24;
        const wild = path(pointOn(s.d, 0), 1 + Math.floor(rnd() * 3), 0.1, 0.35, 1);   // 尾巴画到别处、画得更浓：退掉之后不留痕迹
        out = apiHandOf(s.api).appendCall(strokeCall(tips.slice(i * TIP_STRIDE, (i + n) * TIP_STRIDE), brush, last ? {} : { unfinished: true, ...(withTail ? { tail: wild } : {}) }));
        apiHandOf(s.api).publishFrame(); i += n;
      }
      same(pictureOf(s.d).rgba, want, `种子 ${seed}：手势当中`);
      eq(JSON.stringify(out), JSON.stringify(got[0]), "cells");
      eq(apiHandOf(s.api).commitGesture(), "committed");
      same(pictureOf(s.d).rgba, want, `种子 ${seed}：落定`);
    }
  });
  it("碰到没有位置的面：两边各 repack 之后逐字节一样；撤一步画布、uv、像素全回去", () => {
    const run = (cuts: readonly number[] | null, brush: Brush): { s: Scene; after: number[] } => {
      const s = scene(); s.api.runGesture([FAR_BOX]);
      const start = truth(s.d), tips = across(20), parts = cuts ? split(tips, cuts) : [tips];
      apiHandOf(s.api).beginGesture("画");
      parts.forEach((p, i) => { apiHandOf(s.api).appendCall(strokeCall(p, brush, i + 1 < parts.length ? { unfinished: true, tail: parts[i + 1] } : {})); apiHandOf(s.api).publishFrame(); });
      eq(apiHandOf(s.api).commitGesture(), "committed");
      const landed = truth(s.d);
      eq(s.d.undo(), true); same(truth(s.d), start, "撤"); eq(s.d.redo(), true); same(truth(s.d), landed, "重做");
      s.api.runGesture([{ name: "paint.repack", args: { asset: ROOT, uv_map: COL } }]);
      return { s, after: truth(s.d) };
    };
    for (const brush of [MAX, OVER]) {
      const whole = run(null, brush);
      assert(owners(whole.s.d).blockFaces.length > 6, "碰到的新面铺上了");
      for (const cuts of [[10], [1, 2, 3, 7, 12, 18]]) same(run(cuts, brush).after, whole.after, `切在 ${cuts.join()}`);
    }
  });
});

describe("收笔时删一次：自己铺过、最后没画到的 face 的 uv（绘制返工工单第 10 刀）", () => {
  const uv = (d: Document): Float64Array => Float64Array.from(attributeTablesOf(d.reader, ROOT).column("corner", COL) as Float64Array);
  const placed = (d: Document): Set<number> => new Set(owners(d).blockFaces.flat());
  const far = (): Scene => { const s = scene(); s.api.runGesture([FAR_BOX]); return s; };
  const onFar = Float64Array.of(1.2, 0, 1, 0.2, 1), dab = Float64Array.of(0, 0, 1, 0.2, 1);
  /** 这张面归它的 texel 里有没有看得见的像素。 */
  const painted = (d: Document, f: number): boolean => { const o = owners(d), i = o.blockFaces.findIndex((x) => x.includes(f)), p = pictureOf(d); return o.owner.some((own, k) => own === i && p.rgba[4 * (Math.floor(k / o.width) * p.width + (k % o.width)) + 3] > 0); };
  it("尾巴扫过的新面：一笔当中有 uv，收笔之后整列 uv 逐个数和画之前一样；撤销、重做、回到记号都跟着", () => {
    const s = far(), start = uv(s.d), had = placed(s.d), steps = historyLength(s.d), plain = far();
    plain.api.runGesture([strokeCall(dab, MAX)]);
    apiHandOf(s.api).beginGesture("画");
    apiHandOf(s.api).appendCall(strokeCall(dab, MAX, { unfinished: true, tail: onFar })); apiHandOf(s.api).publishFrame();
    assert(placed(s.d).size > had.size, "尾巴碰到的铺上了"); const m = apiHandOf(s.api).insertMark();
    apiHandOf(s.api).appendCall(strokeCall(NONE, MAX)); same(uv(s.d), start, "收笔");
    apiHandOf(s.api).rollbackToMark(m); apiHandOf(s.api).publishFrame(); assert(placed(s.d).size > had.size, "退到收笔之前：uv 又在");
    apiHandOf(s.api).appendCall(strokeCall(NONE, MAX)); eq(apiHandOf(s.api).commitGesture(), "committed"); eq(s.api.lastComments().length, 0);
    same(uv(s.d), start, "落定"); const p = plain.d, w = pictureOf(p), g = pictureOf(s.d);
    for (let y = 0; y < w.height; y++) same(g.rgba.subarray(4 * y * g.width, 4 * (y * g.width + w.width)), w.rgba.subarray(4 * y * w.width, 4 * (y + 1) * w.width), `像素第 ${y} 行`);
    eq(historyLength(s.d), steps + 1); s.d.undo(); same(uv(s.d), start, "撤"); s.d.redo(); same(uv(s.d), start, "重做");
    s.api.runGesture([strokeCall(onFar, MAX)]); assert(placed(s.d).size > had.size, "之后真画到 = 再铺");
  });
  it("画到的留着、没画到的删；mirror 的另一半画到也算画到", () => {
    for (const mirror of [false, true]) {
      const s = far();
      if (mirror) s.api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "mirror", new_modifier: gid(9), params: { axis: "x" } } }]);
      const had = placed(s.d);
      apiHandOf(s.api).beginGesture("画");
      apiHandOf(s.api).appendCall(strokeCall(dab, MAX, { unfinished: true, tail: Float64Array.of(1.7, 0, 0.5, 0.2, 1) }));   // 尾巴在远处那个方块的侧面
      apiHandOf(s.api).appendCall(strokeCall(mirror ? Float64Array.of(-1.2, 0, 1, 0.2, 1) : onFar, MAX)); eq(apiHandOf(s.api).commitGesture(), "committed");
      const now = [...placed(s.d)].filter((f) => !had.has(f));
      assert(now.length >= 1, `mirror ${mirror}：画到的留着`);
      for (const f of now) assert(painted(s.d, f), `mirror ${mirror}：留着的第 ${f} 张画到了`);
    }
  });
  it("以前就有 uv 的没画到也不动；同一步里别的图层也有笔 = 不删；填色不管", () => {
    const s = far();
    s.api.runGesture([strokeCall(onFar, MAX), { name: "paint.add_layer", args: { asset: ROOT, name: "上" } }]);
    const start = uv(s.d), [low, top] = paintingOf(s.d).layers()!.map((l) => l.id), side = Float64Array.of(1.7, 0, 0.5, 0.2, 1);
    apiHandOf(s.api).beginGesture("画"); apiHandOf(s.api).appendCall(strokeCall(dab, MAX, { unfinished: true, tail: onFar })); apiHandOf(s.api).appendCall(strokeCall(NONE, MAX)); apiHandOf(s.api).commitGesture();
    same(uv(s.d), start, "以前铺的");
    apiHandOf(s.api).beginGesture("两层");
    apiHandOf(s.api).appendCall(strokeCall(dab, MAX, { unfinished: true, tail: side, layer: low })); const laid = uv(s.d);
    assert(laid.some((v, i) => !Object.is(v, start[i])), "侧面铺上了");
    apiHandOf(s.api).appendCall(strokeCall(side, MAX, { layer: top })); apiHandOf(s.api).appendCall(strokeCall(NONE, MAX, { layer: low }));
    eq(apiHandOf(s.api).commitGesture(), "committed"); same(uv(s.d), laid, "上面那一层画在侧面上：留着");
  });
  it("一笔当中面增删过 = 记着的行号作不得数：一张都不删、说 paintLaidFacesUnknown；退回到增删之前 = 照旧删；只挪了点不算（绘制返工工单第 30 刀）", () => {
    for (const mirror of [false, true]) {
      const s = far(), start = uv(s.d), api = apiHandOf(s.api);
      if (mirror) s.api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "mirror", new_modifier: gid(9), params: { axis: "x" } } }]);
      const had = placed(s.d), codes = (): string => s.api.lastComments().map((c) => c.code).join();
      api.beginGesture("画");
      api.appendCall(strokeCall(dab, MAX, { unfinished: true, tail: onFar }));
      const fresh = [...placed(s.d)].filter((f) => !had.has(f)), m = api.insertMark();
      assert(fresh.length > 0, "尾巴碰到的铺上了");
      // 删掉铺过的头一张，再加一个方块：空出来的行号可能归了别的面
      api.appendCall({ name: "mesh.delete_elements", args: { asset: ROOT, faces: Int32Array.of(fresh[0]), only: true } });
      api.appendCall({ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 5, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });
      const before = uv(s.d);
      api.appendCall(strokeCall(NONE, MAX));
      eq(codes(), "paintLaidFacesUnknown", `mirror ${mirror}`); same(uv(s.d), before, "一张都没删");
      api.rollbackToMark(m);
      api.appendCall({ name: "mesh.move_points", args: { asset: ROOT, points: Int32Array.of(0), new_positions: Float64Array.of(-0.6, -0.5, -0.1) } });
      api.appendCall(strokeCall(NONE, MAX));
      eq(codes(), "", "退回去、只挪了点"); same(uv(s.d), start, "铺过没画到的删了"); eq(api.commitGesture(), "committed");
      // 没铺过面的一笔：面增删过也不说
      api.beginGesture("画"); api.appendCall(strokeCall(dab, MAX, { unfinished: true }));
      api.appendCall({ name: "mesh.delete_elements", args: { asset: ROOT, faces: Int32Array.of(fresh[0]), only: true } });
      api.appendCall(strokeCall(NONE, MAX)); eq(codes(), "", "没铺过"); api.commitGesture();
    }
  });
  it("auto_uv.delete_uvs：点名的删、别的不动；手动的不做、说 uvPolicyManual；uv.delete_uvs 不看政策；不在的 face = 不做", () => {
    const s = scene(), start = uv(s.d), one = Int32Array.of(2);
    eq(JSON.stringify(s.api.runGesture([{ name: "auto_uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: one } }])) + s.api.lastComments().map((c) => c.why).join(), '[{"deleted":[2]}]');
    eq(placed(s.d).size, 5); eq(uv(s.d).filter((v, i) => !Object.is(v, start[i])).length, 8, "只动了那张面的四个角"); s.d.undo();
    s.api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "manual" } }]);
    s.api.runGesture([{ name: "auto_uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: one } }]); eq(s.api.lastComments().map((c) => c.code).join(), "uvPolicyManual"); same(uv(s.d), start, "手动的");
    s.api.runGesture([{ name: "uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(99) } }]); eq(s.api.lastComments().map((c) => c.code).join(), "faceNotFound");
    s.api.runGesture([{ name: "uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: one } }]); eq(placed(s.d).size, 5);
  });
});

describe("document.asset.set_attribute_values 的 NaN（绘制返工工单第 10 刀）", () => {
  it("default_value 里有 null 的列（UV）收；点的位置、无穷大不收，什么都没变", () => {
    const s = scene(), set = (domain: string, attribute: string, values: number[] | Float64Array): ApiCall => ({ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain, attribute, indices: Int32Array.of(0), values } });
    const start = truth(s.d), points = (): Float64Array => Float64Array.from(attributeTablesOf(s.d.reader, ROOT).column("point", "position") as Float64Array), at = points();
    for (const v of [[NaN, NaN, NaN], Float64Array.of(NaN, NaN, NaN)]) { let threw = ""; try { s.api.runGesture([set("point", "position", v)]); } catch (e) { threw = String(e); } assert(/not a finite number/.test(threw), threw || "没有拒"); }
    for (const v of [[Infinity, 0], Float64Array.of(Infinity, 0)]) { s.api.runGesture([set("corner", COL, v)]); eq(s.api.lastComments().map((c) => c.code).join(), "badArgs"); }
    same(truth(s.d), start, "没变"); same(points(), at, "点没变"); eq(s.api.gestureOpen, false);
    s.api.runGesture([set("corner", COL, Float64Array.of(NaN, NaN))]); assert(Number.isNaN((attributeTablesOf(s.d.reader, ROOT).column("corner", COL) as Float64Array)[0]), "UV 收");
  });
});

describe("paint.stroke 的 unfinished、tail", () => {
  it("同一步里两条不写 unfinished 的 = 两笔，盖上去变深；和分两步画一样", () => {
    const s = scene(), dab = path(pointOn(s.d, 0), 1, 0, 0.2, 0.4), two = scene(), once = scene();
    s.api.runGesture([strokeCall(dab, MAX), strokeCall(dab, MAX)]);
    two.api.runGesture([strokeCall(dab, MAX)]); two.api.runGesture([strokeCall(dab, MAX)]);
    once.api.runGesture([strokeCall(dab, MAX, MORE), strokeCall(dab, MAX)]);
    same(pictureOf(s.d).rgba, pictureOf(two.d).rgba, "两笔");
    const deep = pictureOf(s.d).rgba, light = pictureOf(once.d).rgba;
    assert(deep.some((v, i) => (i & 3) === 3 && v > light[i]), "一笔之内不变深，两笔变深");
  });
  it("开着时：同一层上换了笔、填色 = 不做，说 strokeOpen，开着的这一笔不受影响；别的图层上可以同时开着一笔", () => {
    const s = scene(), a = path(pointOn(s.d, 0), 8, 0.03, 0.2, 0.6), [p, q] = split(a, [4]);
    const top = (s.api.runGesture([{ name: "paint.add_layer", args: { asset: ROOT, name: "上" } }]), paintingOf(s.d).layers()![1].id), low = layerOf(s.d);
    const plain = scene(); plain.api.runGesture([{ name: "paint.add_layer", args: { asset: ROOT, name: "上" } }, strokeCall(a, MAX, { layer: low }), strokeCall(a, OVER, { layer: top })]);
    apiHandOf(s.api).beginGesture("画");
    apiHandOf(s.api).appendCall(strokeCall(p, MAX, { ...MORE, layer: low }));
    const fill: ApiCall = { name: "paint.fill", args: { asset: ROOT, layer: low, faces: Int32Array.of(0), color: [0, 0, 1] } };
    for (const c of [strokeCall(q, OVER, { layer: low }), strokeCall(q, OVER, { ...MORE, layer: low }), fill]) {
      eq(apiHandOf(s.api).appendCall(c), undefined); eq(s.api.lastComments().map((x) => x.code).join(), "strokeOpen");
    }
    apiHandOf(s.api).appendCall(strokeCall(p, OVER, { ...MORE, layer: top }));
    apiHandOf(s.api).appendCall(strokeCall(q, MAX, { layer: low })); apiHandOf(s.api).appendCall(strokeCall(q, OVER, { layer: top }));
    eq(apiHandOf(s.api).commitGesture(), "committed");
    same(pictureOf(s.d).rgba, pictureOf(plain.d).rgba, "两层各一笔");
  });
  it("tail 不写 unfinished = 不做；空的一条收得了笔；一个 texel 都没画到的一笔 = 没有这一步", () => {
    const s = scene(), tips = path(pointOn(s.d, 0), 6, 0.03, 0.2, 0.6), steps = historyLength(s.d), one = scene(); one.api.runGesture([strokeCall(tips, MAX)]);
    apiHandOf(s.api).beginGesture("画");
    apiHandOf(s.api).appendCall(strokeCall(tips, MAX, { tail: tips })); eq(s.api.lastComments().map((x) => x.code).join(), "tailNeedsUnfinished");
    apiHandOf(s.api).appendCall(strokeCall(NONE, MAX, { unfinished: true, tail: tips }));
    apiHandOf(s.api).publishFrame(); same(pictureOf(s.d).rgba, pictureOf(one.d).rgba, "只有尾巴也看得见");
    apiHandOf(s.api).appendCall(strokeCall(tips, MAX, MORE)); apiHandOf(s.api).appendCall(strokeCall(NONE, MAX));
    eq(apiHandOf(s.api).commitGesture(), "committed"); same(pictureOf(s.d).rgba, pictureOf(one.d).rgba, "空的一条收笔");
    apiHandOf(s.api).beginGesture("空处"); const off = Float64Array.of(50, 50, 50, 0.1, 1);
    apiHandOf(s.api).appendCall(strokeCall(off, MAX, MORE)); apiHandOf(s.api).appendCall(strokeCall(off, MAX));
    eq(apiHandOf(s.api).commitGesture(), "nothing"); eq(historyLength(s.d), steps + 1);
  });
  it("一笔开着时：发布报在第二栏、真相那一栏是空的；抄一份、存的字节里没有盖着的这一笔", async () => {
    const s = scene(), before = pictureOf(s.d), seen: string[] = [];
    let truthChanged = 0;
    s.d.onChanges(() => { truthChanged++; }); s.d.onVisibleChanges((c: { participants: ReadonlyMap<string, object> }) => { seen.push([...c.participants.keys()].join()); });
    apiHandOf(s.api).beginGesture("画");
    apiHandOf(s.api).appendCall(strokeCall(path(pointOn(s.d, 0), 4, 0.03, 0.2, 1), MAX, MORE)); apiHandOf(s.api).publishFrame();
    eq(truthChanged, 0); eq(seen.join("|"), `paint.stroke:${IMAGE}:${layerOf(s.d)}`);
    apiHandOf(s.api).publishFrame(); eq(seen.length, 1, "没变 = 不再报");
    const covered = pictureOf(s.d).rgba, copy = paintingOf(s.d).clone(), bytes = await paintingOf(s.d).toBytes();
    await copy.unfold(); same(copy.picture()!.rgba, before.rgba, "抄的那一份");
    const reopened = new Painting(bytes, { wroteWith: "test", warn: () => {}, graphics }); await reopened.unfold();
    same(reopened.picture()!.rgba, before.rgba, "存的字节");
    same(pictureOf(s.d).rgba, covered, "存过之后照旧盖着");
    apiHandOf(s.api).cancelGesture(); same(pictureOf(s.d).rgba, before.rgba, "取消");
  });
  it("一笔当中点被别的命令挪了 = 照新的表面从头算，和挪好了再画整笔一样", () => {
    const s = scene(), want = scene(), tips = path(pointOn(s.d, 0), 10, 0.03, 0.2, 0.6), [p, q] = split(tips, [5]);
    const move: ApiCall = { name: "mesh.transform_all", args: { asset: ROOT, transform: { translation: [0.07, 0.04, 0] } } };
    want.api.runGesture([move]); want.api.runGesture([strokeCall(tips, OVER)]);
    const still = scene(); still.api.runGesture([strokeCall(tips, OVER)]);
    assert(pictureOf(still.d).rgba.some((v, i) => v !== pictureOf(want.d).rgba[i]), "挪了和没挪画出来不一样");
    apiHandOf(s.api).beginGesture("画");
    apiHandOf(s.api).appendCall(strokeCall(p, OVER, MORE)); apiHandOf(s.api).publishFrame(); eq((apiHandOf(s.api).appendCall(move), s.api.lastComments().length), 0);
    apiHandOf(s.api).appendCall(strokeCall(q, OVER, MORE)); apiHandOf(s.api).publishFrame();
    same(pictureOf(s.d).rgba, pictureOf(want.d).rgba, "手势当中");
    apiHandOf(s.api).appendCall(strokeCall(NONE, OVER)); apiHandOf(s.api).commitGesture();
    same(pictureOf(s.d).rgba, pictureOf(want.d).rgba, "落定");
  });
  it("一笔自己铺了新面 = 攒着的不从头算（报出来的只有这一条改到的那一块）；别人动过的照旧从头算", () => {
    const s = scene(); s.api.runGesture([FAR_BOX]);
    const name = `paint.stroke:${IMAGE}:${layerOf(s.d)}`, rects: { w: number; h: number }[] = [];
    s.d.onVisibleChanges((c: { participants: ReadonlyMap<string, object> }) => { const x = c.participants.get(name) as { rect: { w: number; h: number } } | undefined; if (x) rects.push(x.rect); });
    const dab = (x: number, y: number, r: number): Float64Array => Float64Array.of(x, y, 1, r, 1), laid = (): number => owners(s.d).blockFaces.filter((x) => x.length).length;
    apiHandOf(s.api).beginGesture("画");
    apiHandOf(s.api).appendCall(strokeCall(Float64Array.of(...dab(0, 0, 0.3), ...dab(-0.3, 0.3, 0.1)), MAX, MORE)); apiHandOf(s.api).publishFrame();
    const had = laid(); rects.length = 0;
    apiHandOf(s.api).appendCall(strokeCall(dab(1.2, 0, 0.05), MAX, MORE)); apiHandOf(s.api).publishFrame();
    assert(laid() > had, "铺了新面"); eq(rects.length, 1);
    assert(rects[0].w <= 8 && rects[0].h <= 8, `只报了新画到的那一块（${rects[0].w} × ${rects[0].h}）`);
    rects.length = 0;
    apiHandOf(s.api).appendCall({ name: "mesh.transform_all", args: { asset: ROOT, transform: { translation: [0.01, 0, 0] } } });
    apiHandOf(s.api).appendCall(strokeCall(dab(1.2, 0, 0.05), MAX, MORE)); apiHandOf(s.api).publishFrame();
    assert(rects[0].w > 20, "别人挪了点 = 整块重算"); apiHandOf(s.api).cancelGesture();
  });
  it("内存：同一块地方来回画四百条，笔迹缓冲不涨，单子照笔尖的颗数", () => {
    const s = scene(), tips = path(pointOn(s.d, 0), 5, 0.02, 0.15, 0.3);
    apiHandOf(s.api).beginGesture("画");
    const bytes = () => (s.d.stepParticipant(`paint.stroke:${IMAGE}:${layerOf(s.d)}`) as OpenStroke).bytes;
    apiHandOf(s.api).appendCall(strokeCall(tips, OVER, { unfinished: true, tail: tips })); const first = bytes().coverage;
    for (let i = 1; i < 400; i++) apiHandOf(s.api).appendCall(strokeCall(tips, OVER, { unfinished: true, tail: tips }));
    const end = bytes();
    console.log(`  一笔开着（400 条、2000 颗）：笔迹缓冲 ${end.coverage} 字节（第一条之后 ${first}），单子 ${end.tips} 字节`);
    eq(end.coverage, first); assert(end.tips <= 2 * 400 * tips.byteLength + tips.byteLength, "单子最多两倍");
    apiHandOf(s.api).cancelGesture();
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
  for (const [name, brush] of [["max", MAX], ["over", OVER]] as const) it(`keep 当 tips、tail 当 tail 画出来 = 一条命令交整份笔尖（${name}）；一笔 = 历史里一步`, () => {
    const [first, ...rest] = samples();
    const whole = openStrokeFeel({ preset: PRESET, size: 0.12, placer: TOP, first });
    for (const p of rest) whole.add(p);
    whole.finish();
    const one = scene();
    one.api.runGesture([strokeCall(whole.take().keep, brush)]);
    const want = pictureOf(one.d).rgba;
    assert(!blank(want), "一条命令画到了");

    const s = scene(), steps = historyLength(s.d), live = openStrokeFeel({ preset: PRESET, size: 0.12, placer: TOP, first });
    apiHandOf(s.api).beginGesture("画");
    let kept = 0;
    /** 一帧一条：定了的当 tips，还会变的当 tail；抬笔那一条收笔。 */
    const frame = (last = false): void => {
      const t = live.take();
      if (t.keep.length) kept++;
      apiHandOf(s.api).appendCall(strokeCall(t.keep, brush, last ? {} : { unfinished: true, tail: t.tail }));
      apiHandOf(s.api).publishFrame();
    };
    frame();
    rest.forEach((p, i) => { live.add(p); if (i % 4 === 3) frame(); });   // 几个输入点一帧
    live.finish(); frame(true);
    assert(kept > 3, `留下了 ${kept} 条 paint.stroke`);
    same(pictureOf(s.d).rgba, want, "手势当中（最后一帧）");
    eq(apiHandOf(s.api).commitGesture(), "committed");
    same(pictureOf(s.d).rgba, want, "落定之后");
    eq(historyLength(s.d), steps + 1, "一步");
    eq(s.d.undo(), true); assert(blank(pictureOf(s.d).rgba), "撤一步 = 空白");
  });
});
