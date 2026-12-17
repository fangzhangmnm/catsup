// experiments/20261216-paint-rework-4-graphics/page.ts —— 笔迹缓冲的两份（显卡的、CPU 的）在真的显卡接口上对照、量一帧多少毫秒（绘制返工工单第 4 刀；run.mjs 打包、开无头浏览器、打结果）。
// created 2026-12-16 by Claude Opus 5.5。
// 两份文档、同一块显卡画面：一份递了显卡的笔迹缓冲，一份没递（= CPU 的）；同样的笔触各画一遍，逐格比落进图层的 alpha（0–255）。每一笔画完撤销，下一笔从空白开始。
//   对照：max、over、橡皮；方块、mirror、细分；一条带整笔、分很多条带尾巴、回到记号再接着画、一笔当中画面丢了。
//   「离笔的边线多远」：每一颗笔尖单独看（over 的笔每一颗都有自己的边线）：把它的半径加减 k 格各画一遍 CPU 的，一格在两遍里一样是画上或者没画上 = 离这一颗的边线超过 k 格。
import { apiHandOf } from "../../test/step-hand.ts";
import { Renderer3 } from "../../src/minccino/providers/three/render3.ts";
import { configureStrokeCoverage, prepareToPaint, strokeCoverageGraphics } from "../../src/systems/paint/index.ts";
import { sharedPaintingGraphics } from "../../src/paint-blob/painting-graphics.ts";
import type { Painting } from "../../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { APIRegistry, type ApiCommandMap } from "../../src/systems/api/registry.ts";
import { finalTriMeshOf, texelOwnersOf } from "../../src/derived-data/of-document.ts";
import type { DerivedTriMesh } from "../../src/derived-data/tri-mesh/index.ts";
import { TIP_STRIDE } from "../../src/utilities/tip-coverage/index.ts";
import type { Guid } from "../../src/document-model/asset-workpiece/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../../scripts/gen-commands.mts";

const id = (n: number): Guid => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as Guid;
const A = id(1), IMAGE = id(2), COL = "UVMap";
type Brush = ApiCommandMap["paint.stroke"]["brush"];
const result: Record<string, unknown> = {};
let seed = 7;
const rnd = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

const canvas = document.getElementById("view") as HTMLCanvasElement;
canvas.width = 64; canvas.height = 64;
const renderer = new Renderer3(canvas);
const shared = renderer.sharedGraphics()!, gl = shared.gl, warn = (m: string): void => console.warn(m);
/** 收笔里落层那一条花了多少毫秒。 */
let landMs = 0;
/** 删了不是这块画面上的东西的：谁删的。 */
const wrongDeletes = new Set<string>();
for (const n of ["deleteTexture", "deleteFramebuffer", "deleteBuffer", "deleteVertexArray", "deleteProgram"] as const) {
  const orig = (gl[n] as (x: unknown) => void).bind(gl);
  (gl as unknown as Record<string, unknown>)[n] = (x: unknown): void => { gl.getError(); orig(x); if (gl.getError()) wrongDeletes.add(`${n} ${(new Error().stack ?? "").split("\n").slice(2, 6).map((l) => l.trim().split(" (")[0]).join(" < ")}`); };
}
const graphics = sharedPaintingGraphics(() => shared, warn), coverage = strokeCoverageGraphics(() => shared, warn);

interface Scene { readonly d: ReturnType<typeof productDocument>; readonly api: APIRegistry; readonly painting: Painting }
/** 六张面的 UV 叠在一起、错开半格（第 13 刀：够得着就画，两份同一条规矩）。 */
function stack(s: Scene): void {
  const t = s.d.reader.table(A, "corner")!, uv = t.column(COL) as Float64Array, m = finalTriMeshOf(s.d, A) as DerivedTriMesh, indices: number[] = [], values: number[] = [];
  for (let f = 0; f < m.faceRows; f++) {
    const cs = Array.from(m.ringCorner.subarray(m.ringStart[f], m.ringStart[f + 1])), u0 = Math.min(...cs.map((c) => uv[2 * c])), v0 = Math.min(...cs.map((c) => uv[2 * c + 1]));
    for (const c of cs) { indices.push(c); values.push(uv[2 * c] - u0 + 13.5 * f + 0.25, uv[2 * c + 1] - v0 + 15.5 * f + 0.5); }
  }
  s.api.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: A, domain: "corner", attribute: COL, indices, values: Float64Array.from(values) } }]);
}
function scene(onGraphics: boolean, levels: number, mirror: boolean, density: number): Scene {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  if (onGraphics) configureStrokeCoverage(d, coverage);
  api.runGesture([{ name: "document.asset.add", args: { asset: A, type: "definitions", properties: { name: { value: "r" }, geometry_type: { value: "mesh" } } } }]);
  api.runGesture([{ name: "mesh.add_primitive", args: { asset: A, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
  if (levels) { api.runGesture([{ name: "modifier.add", args: { asset: A, new_modifier: id(50), type: "subdivision", params: { levels } } }]); api.runGesture([{ name: "modifier.apply", args: { asset: A, modifier: id(50) } }]); }
  if (mirror) api.runGesture([{ name: "modifier.add", args: { asset: A, new_modifier: id(51), type: "mirror", params: { axis: "x" } } }]);
  api.runGesture([{ name: "paint.add_image", args: { asset: A, new_image: IMAGE, texel_density: density } }, { name: "paint.set_background", args: { asset: A, visible: false } }]);
  const painting = d.reader.blob(IMAGE) as Painting | undefined, begin = painting && (painting as unknown as { _landPseudoLayer(...a: unknown[]): void })._landPseudoLayer;
  if (painting && begin) (painting as unknown as Record<string, unknown>)._landPseudoLayer = function (...a: unknown[]): void { const t = performance.now(); begin.apply(this, a); landMs += performance.now() - t; };
  if (!d.reader.has(IMAGE)) throw new Error(`scene: ${JSON.stringify(api.lastComments())}`);
  return { d, api, painting: d.reader.blob(IMAGE) as Painting };
}
/** 合成好的图的 alpha（读回）。 */
function alphaOf(s: Scene): { w: number; h: number; a: Uint8Array } {
  const p = s.painting.picture()!, a = new Uint8Array(p.width * p.height);
  for (let i = 0; i < a.length; i++) a[i] = p.rgba[4 * i + 3];
  return { w: p.width, h: p.height, a };
}
function pointOn(s: Scene): number[] {
  const o = texelOwnersOf(s.d).of(A, COL)!, f = o.blockFaces[Math.floor(rnd() * o.blockFaces.length)][0], P = o.polygonOn(f)!, m = P.length / 2;
  let u = 0, v = 0;
  for (let i = 0; i < m; i++) { const w = rnd() * 2 / m; u += P[2 * i] * w; v += P[2 * i + 1] * w; }
  return [...o.positionOn(f, u, v)!];
}
const grow = (t: Float64Array, by: number): Float64Array => { const g = t.slice(); for (let i = 3; i < g.length; i += TIP_STRIDE) g[i] = Math.max(1e-9, g[i] + by); return g; };
type How = "once" | "parts" | "rewind";
function paint(s: Scene, tips: Float64Array, brush: Brush, how: How): Uint8Array {
  const call = (t: Float64Array, more: { unfinished?: true; tail?: Float64Array } = {}) => ({ name: "paint.stroke" as const, args: { asset: A, tips: t, ...more, brush } });
  apiHandOf(s.api).beginGesture("t");
  if (how === "once") apiHandOf(s.api).appendCall(call(tips));
  else {
    const n = tips.length / TIP_STRIDE, half = Math.floor(n / 2) * TIP_STRIDE;
    apiHandOf(s.api).appendCall(call(tips.slice(0, half), { unfinished: true, tail: grow(tips.slice(half), 0.05) }));
    if (how === "rewind") { apiHandOf(s.api).appendCall(call(grow(tips, 0.1), { unfinished: true })); apiHandOf(s.api).rollbackToMark(1); }
    for (let i = half; i < tips.length; i += TIP_STRIDE) apiHandOf(s.api).appendCall(call(tips.slice(i, i + TIP_STRIDE), { unfinished: true, tail: grow(tips.slice(i, i + TIP_STRIDE), 0.03) }));
    apiHandOf(s.api).appendCall(call(new Float64Array(0)));
  }
  landed = apiHandOf(s.api).commitGesture() === "committed";
  return alphaOf(s).a;
}
/** 上一笔落成了一步没有（一个 texel 都没画到 = 没有，不许撤）。 */
let landed = false;
/** 画一笔、看一眼、撤掉。 */
function tryOut(s: Scene, tips: Float64Array, brush: Brush, how: How): Uint8Array { const a = paint(s, tips, brush, how); if (landed) s.d.undo(); return a; }
interface Diff { strokes: number; texels: number; differ: number; worst: number; flips: number; histogram: Record<string, number> }
const blank = (): Diff => ({ strokes: 0, texels: 0, differ: 0, worst: 0, flips: 0, histogram: {} });
/** skip = 这一格不比（离边线太近、几块 chart 抢的）。 */
function tally(into: Diff, a: Uint8Array, b: Uint8Array, skip: (i: number) => boolean): void {
  into.strokes++;
  for (let i = 0; i < a.length; i++) {
    if ((!a[i] && !b[i]) || skip(i)) continue;
    into.texels++;
    const d = Math.abs(a[i] - b[i]);
    if (!d) continue;
    into.differ++; into.worst = Math.max(into.worst, d);
    if (!a[i] !== !b[i]) into.flips++;
    const k = d <= 4 ? String(d) : d <= 8 ? "5-8" : d <= 16 ? "9-16" : d <= 64 ? "17-64" : ">64";
    into.histogram[k] = (into.histogram[k] ?? 0) + 1;
  }
}

async function main(): Promise<void> {
  const shapes = [["方块", 0, false, 60], ["方块 + mirror", 0, true, 60], ["细分 2 级", 2, false, 60], ["细分 3 级 + mirror", 3, true, 80], ["方块，六张面的 UV 叠着", 0, false, 60]] as const;
  const compare: Record<string, unknown> = {}, worstCase: unknown[] = [];
  for (const [name, levels, mirror, density] of shapes) {
    const g = scene(true, levels, mirror, density), c = scene(false, levels, mirror, density);
    if (name.includes("叠着")) { stack(g); stack(c); }
    const all: Record<string, Diff> = {};
    for (let t = 0; t < 36; t++) {
      const n = 2 + Math.floor(rnd() * 6), tips = new Float64Array(n * TIP_STRIDE), a = pointOn(c), soft = t % 3 !== 0, over = t % 2 === 1;
      for (let i = 0; i < n; i++) tips.set([a[0] + i * 0.05 * rnd(), a[1] + i * 0.05 * rnd(), a[2] + i * 0.03 * rnd(), 0.03 + rnd() * 0.35, 0.2 + rnd() * 0.8], i * TIP_STRIDE);
      const brush: Brush = { color: [rnd(), rnd(), rnd()], hardness: soft ? rnd() * 0.9 : 1, accumulate: over ? "over" : "max" };
      const how = (["once", "parts", "rewind"] as const)[t % 3];
      const pg = tryOut(g, tips, brush, how), pc = tryOut(c, tips, brush, "once");
      const hard: Brush = { color: [1, 1, 1], hardness: 1, accumulate: "max" };
      const edge = [1, 2].map((k) => {
        const near = new Uint8Array(pc.length);
        for (let i = 0; i < n; i++) { const one = tips.slice(i * TIP_STRIDE, (i + 1) * TIP_STRIDE); one[4] = 1; const lo = tryOut(c, grow(one, -k / density), hard, "once"), hi = tryOut(c, grow(one, k / density), hard, "once"); for (let j = 0; j < near.length; j++) if (!lo[j] !== !hi[j]) near[j] = 1; }
        return near;
      });
      const key = `${over ? "over" : "max"} ${soft ? "软" : "硬"}`;
      for (const k of [0, 1, 2]) tally((all[`${key} · 离边线超过 ${k} 格`] ??= blank()), pg, pc, k === 0 ? () => false : (i) => edge[k - 1][i] === 1);
      let w = 0, at = -1;
      for (let i = 0; i < pg.length; i++) if (!edge[0][i] && Math.abs(pg[i] - pc[i]) > w) { w = Math.abs(pg[i] - pc[i]); at = i; }
      if (w > 3 && worstCase.length < 12) { const W = alphaOf(c).w, o = texelOwnersOf(c.d).of(A, COL)!; worstCase.push({ name, t, key, how, w, x: at % W, y: Math.floor(at / W), gpu: pg[at], cpu: pc[at], sample: o.sample(at % W, Math.floor(at / W)), bounds: o.boundsOf(o.owner[at]) }); }
    }
    compare[name] = all;
  }
  result["对照"] = compare; result["差得最多的几格"] = worstCase;

  // 橡皮、Esc、画面丢了
  const s = scene(true, 2, false, 60), c = scene(false, 2, false, 60), at = pointOn(s), tips = new Float64Array(3 * TIP_STRIDE);
  for (let i = 0; i < 3; i++) tips.set([at[0] + i * 0.05, at[1], at[2], 0.3, 1], i * TIP_STRIDE);
  const red: Brush = { color: [1, 0, 0], hardness: 0.5, accumulate: "max" };
  const diff = (p: Uint8Array, q: Uint8Array): Diff => { const d = blank(); tally(d, p, q, () => false); return d; };
  paint(s, tips, red, "parts"); paint(c, tips, red, "parts");
  const rub = grow(tips, -0.12);
  result["橡皮"] = diff(paint(s, rub, { ...red, erase: true }, "parts"), paint(c, rub, { ...red, erase: true }, "parts"));
  const before = alphaOf(s).a;
  apiHandOf(s.api).beginGesture("esc"); apiHandOf(s.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: grow(tips, 0.1), unfinished: true, brush: red } });
  const during = alphaOf(s).a; apiHandOf(s.api).cancelGesture();
  result["一笔当中看得见（变了几格）"] = diff(during, before).differ; result["Esc 零痕迹（变了几格，应该 0）"] = diff(alphaOf(s).a, before).differ;
  const lose = gl.getExtension("WEBGL_lose_context")!, wait = (n: string) => new Promise<void>((ok) => canvas.addEventListener(n, () => setTimeout(ok, 50), { once: true }));
  apiHandOf(s.api).beginGesture("lost"); apiHandOf(s.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: grow(tips, 0.1), unfinished: true, brush: red } });
  const seen = alphaOf(s).a, gone = wait("webglcontextlost"); lose.loseContext(); await gone;
  const back = wait("webglcontextrestored"); lose.restoreContext(); await back;
  result["画面丢了又回来，这一笔还在画面上（和丢之前差几格，应该 0）"] = diff(alphaOf(s).a, seen).differ;
  apiHandOf(s.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: new Float64Array(0), brush: red } }); apiHandOf(s.api).commitGesture();
  result["丢过的那一笔落下来（和丢之前差几格，应该 0）"] = diff(alphaOf(s).a, seen).differ;

  // 很淡的长笔（over，400 颗、浓度 2%）；显卡画不进浮点贴图时的 R8；一笔当中铺新面、画布长大
  const sharedScene = (maker: typeof coverage | null): Scene => { const f = scene(false, 2, true, 60); if (maker) configureStrokeCoverage(f.d, maker); return f; };
  const r8: typeof coverage = strokeCoverageGraphics(() => shared, warn), status = gl.checkFramebufferStatus.bind(gl), storage = gl.texStorage2D.bind(gl), patched = gl as unknown as Record<string, unknown>;
  let format = 0;
  patched.texStorage2D = (...a: Parameters<typeof storage>): void => { format = a[2]; storage(...a); };
  patched.checkFramebufferStatus = (t: number): number => (format === gl.R16F ? 0 : status(t));   // 这台显卡装作画不进 R16F，直到那一份开过
  const opened = r8.open({ shape: { hardness: 1, accumulate: "max", pixel: false, pixelSize: null }, color: [0, 0, 0] }, () => ({ width: 8, height: 8 }));
  patched.texStorage2D = storage; patched.checkFramebufferStatus = status;
  result["R8 那一份一格几个字节（应该 5）"] = opened!.bytes / 64; opened!.release();
  const eight = sharedScene(r8), sixteen = sharedScene(coverage), cpu = sharedScene(null), from = pointOn(cpu);
  for (const [name, count, flow, how] of [["很淡的长笔（over，400 颗，浓度 0.02）", 400, 0.02, "over"], ["更淡的长笔（over，400 颗，浓度 0.004）", 400, 0.004, "over"], ["max 的笔（20 颗）", 20, 0.8, "max"]] as const) {
    const long = new Float64Array(count * TIP_STRIDE);
    for (let i = 0; i < count; i++) long.set([from[0] + 0.1 * Math.sin(i / 60), from[1] + 0.1 * Math.cos(i / 45), from[2], 0.3, flow], i * TIP_STRIDE);
    const b: Brush = { color: [0.2, 0.5, 1], hardness: 0.2, accumulate: how }, want = tryOut(cpu, long, b, "once");
    result[`${name}：R8`] = diff(tryOut(eight, long, b, "once"), want); result[`${name}：R16F`] = diff(tryOut(sixteen, long, b, "once"), want);
  }
  const fresh = [true, false].map((onG) => {
    const f = scene(onG, 0, false, 60), was = f.painting.size()!;
    f.api.runGesture([{ name: "mesh.add_primitive", args: { asset: A, kind: "box", frame: { o: [1.1, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
    apiHandOf(f.api).beginGesture("fresh");
    const walk = (i: number): Float64Array => Float64Array.from([0.2 + 0.1 * i, 0.5, 1, 0.16, 0.9]), b: Brush = { color: [1, 0, 0], hardness: 0.5, accumulate: "max" };
    for (let i = 0; i < 18; i++) apiHandOf(f.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: walk(i), tail: Float64Array.from([0.3 + 0.1 * i, 0.5 + (i === 9 ? 0.5 : 0), 1, 0.16, 0.9]), unfinished: true, brush: b } });
    const out = apiHandOf(f.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: new Float64Array(0), brush: b } }) as { cells: number };
    apiHandOf(f.api).commitGesture();
    const o = texelOwnersOf(f.d).of(A, COL)!, now = f.painting.size()!;
    return { a: alphaOf(f).a, grew: now.width * now.height > was.width * was.height, blocks: o.blockFaces.length, cells: out.cells };
  });
  result["一笔当中铺新面、画布长大"] = { ...diff(fresh[0].a, fresh[1].a), 显卡: { ...fresh[0], a: 0 }, CPU: { ...fresh[1], a: 0 } };

  // 一笔当中撑画布（绘制返工工单第 15 刀）：4K 上先画 6000 颗大笔尖，再一张一张地碰没有位置的小方块的面；撑了画布的那几条、没撑的那几条各多少毫秒
  result["一笔当中碰新面"] = ["max", "over"].map((how) => {
    const f = scene(true, 4, false, 2500), BOXES = 12, SIDE = 0.05, size = () => f.painting.size()!, same: number[] = [], grew: number[] = [];
    for (let i = 0; i < BOXES; i++) f.api.runGesture([{ name: "mesh.add_primitive", args: { asset: A, kind: "box", frame: { o: [2 + 0.2 * i, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [SIDE, SIDE, SIDE] } }]);
    const brush: Brush = { color: [1, 0, 0], hardness: 0.3, accumulate: how as "max" | "over" }, p = pointOn(f), many = new Float64Array(6000 * TIP_STRIDE);
    for (let i = 0; i < 6000; i++) many.set([p[0] + 0.3 * Math.sin(i / 700), p[1] + 0.3 * Math.sin(i / 900), p[2], 0.1, 0.7], i * TIP_STRIDE);
    const timed = (tips: Float64Array): number => { const t0 = performance.now(); apiHandOf(f.api).appendCall({ name: "paint.stroke", args: { asset: A, tips, unfinished: true, brush } }); f.painting.pictureOnGraphics(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return performance.now() - t0; };
    apiHandOf(f.api).beginGesture("grow");
    const first = timed(many);
    for (let i = 0; i < BOXES; i++) for (const c of [[0.5, 0.5, 0], [0.5, 0.5, 1], [0.5, 0, 0.5], [0.5, 1, 0.5], [0, 0.5, 0.5], [1, 0.5, 0.5]]) {
      const was = size(), ms = timed(Float64Array.from([2 + 0.2 * i + (c[0] - 0.5) * SIDE, (c[1] - 0.5) * SIDE, c[2] * SIDE, 0.004, 0.8])), now = size();
      (now.width !== was.width || now.height !== was.height ? grew : same).push(ms);
    }
    const end = size();
    apiHandOf(f.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: new Float64Array(0), brush } }); apiHandOf(f.api).commitGesture();
    const mid = (xs: number[]): string => { xs.sort((x, y) => x - y); return `${xs.length} 次，中位 ${(xs[xs.length >> 1] ?? 0).toFixed(1)} ms（最慢 ${(xs[xs.length - 1] ?? 0).toFixed(1)}）`; };
    return `${how}：画布到 ${end.width}×${end.height}；开头 6000 颗 ${first.toFixed(1)} ms；没撑画布 ${mid(same)}；撑了 ${mid(grew)}`;
  });

  // 下第一笔（第 15 刀）：一块从没用过的笔迹缓冲，4K 上头一条 paint.stroke 多少毫秒；先备好过 / 没备过
  result["第一笔"] = [false, true].map((ahead) => {
    const f = scene(false, 4, false, 2500), maker = strokeCoverageGraphics(() => shared, warn), p = pointOn(f);
    configureStrokeCoverage(f.d, maker); f.painting.pictureOnGraphics();
    const t0 = performance.now(); if (ahead) { prepareToPaint(f.d, { asset: A, uv: COL, image: IMAGE }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
    const t1 = performance.now();
    apiHandOf(f.api).beginGesture("first");
    apiHandOf(f.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: Float64Array.from([p[0], p[1], p[2], 0.02, 0.7]), unfinished: true, brush: { color: [1, 0, 0], hardness: 0.3, accumulate: "max" } } });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const t2 = performance.now();
    apiHandOf(f.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: new Float64Array(0), brush: { color: [1, 0, 0], hardness: 0.3, accumulate: "max" } } }); apiHandOf(f.api).commitGesture();
    return `${ahead ? `先备好（${(t1 - t0).toFixed(1)} ms）` : "没备"}：第一条 ${(t2 - t1).toFixed(1)} ms（毫秒）`;
  });

  // 一帧多少毫秒：照 experiments/20261215-paint-stroke-speed 的样子（1536 张面、每帧 2 颗定了的 + 2 颗尾巴），加上合成；gl.finish 等显卡做完
  const speed: string[] = [];
  for (const [density, label] of [[255, "画布约 500"], [1900, "画布约 4K"]] as const) for (const onG of [true, false]) {
    if (!onG && density > 1000) continue;
    const f = scene(onG, 4, false, density), p = pointOn(f), size = f.painting.size()!;
    const o = texelOwnersOf(f.d).of(A, COL)!, mids = o.blockFaces.map((x) => { const P = o.polygonOn(x[0])!; return o.positionOn(x[0], (P[0] + P[4]) / 2, (P[1] + P[5]) / 2)!; });
    const on = (q: number[]): readonly number[] => mids.reduce((b, m) => (Math.hypot(m[0] - q[0], m[1] - q[1], m[2] - q[2]) < Math.hypot(b[0] - q[0], b[1] - q[1], b[2] - q[2]) ? m : b));
    for (const how of ["max", "over"] as const) for (const texels of [13, 26, 51, 102, 400]) {
      if (texels > 102 && density < 1000) continue;
      const radius = texels / density, ms: number[] = [], ends: number[] = [], brush: Brush = { color: [1, 0, 0], hardness: 0.3, accumulate: how };
      const ax = p[0] - 0.5, ay = p[1] - 0.5, turn = (0.1 * radius) / Math.max(0.1, Math.hypot(ax, ay));
      const some = (from: number): Float64Array => { const t = new Float64Array(2 * TIP_STRIDE); for (let i = 0; i < 2; i++) { const cs = Math.cos((from + i) * turn), sn = Math.sin((from + i) * turn); t.set([...on([0.5 + ax * cs - ay * sn, 0.5 + ax * sn + ay * cs, p[2]]), radius, 0.7], i * TIP_STRIDE); } return t; };
      apiHandOf(f.api).beginGesture("s");
      for (let k = 0; k < 24; k++) {
        const a = some(2 * k), b = some(2 * k + 2), t0 = performance.now();
        apiHandOf(f.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: a, tail: b, unfinished: true, brush } });
        f.painting.pictureOnGraphics(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        if (k >= 6) ms.push(performance.now() - t0);
        await new Promise((r) => setTimeout(r, 0));
      }
      const t1 = performance.now(); landMs = 0; apiHandOf(f.api).appendCall({ name: "paint.stroke", args: { asset: A, tips: new Float64Array(0), brush } }); ends.push(performance.now() - t1);
      apiHandOf(f.api).commitGesture(); f.d.undo();
      ms.sort((x, y) => x - y);
      speed.push(`${onG ? "显卡" : "CPU "} ${label}（${size.width}×${size.height}）${how} 半径 ${texels} 格：一帧中位 ${ms[ms.length >> 1].toFixed(1)} ms（最慢 ${ms[ms.length - 1].toFixed(1)}），收笔 ${ends[0].toFixed(1)} ms（其中落层 ${landMs.toFixed(1)}）`);
    }
  }
  result["一帧"] = speed;
  result["显卡错误"] = gl.getError(); result["删错的"] = [...wrongDeletes];
}
main().then(() => { (window as unknown as { __result: unknown }).__result = result; }, (e: unknown) => { result.error = e instanceof Error ? `${e.message}\n${e.stack}` : String(e); (window as unknown as { __result: unknown }).__result = result; });
