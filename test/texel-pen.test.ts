// test/texel-pen.test.ts —— texel 的映射第 6、7 刀：像素笔画上的就是看到的那一格，开没开修改器都一样。created 2026-12-16 by Claude Opus 5.5。
// 开发时用的测试（Node，画画内核自带的软件的显卡接口）。对照都是算出来的：
//   看到的那一格 = 落点取的 texel（surfaceTexelAt，和渲染引擎同一个取法）；笔几格宽 = 量画上的 texel 离落点的 uv 多远；拆开发和整笔发比合成好的图。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry } from "../src/systems/api/index.ts";
import { surfaceTexelAt, surfaceTexelLength } from "../src/systems/paint/index.ts";
import { derivedAttributesOf } from "../src/derived-data/of-document.ts";
import { finalSurfaceHit, type FinalSurfaceHit } from "../src/derived-data/final-surface-hit/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";

const ROOT = gid(1), IMAGE = gid(2), GRAPHICS = softPaintingGraphics();
type Mod = { readonly mirror?: boolean; readonly levels?: number };
/** 一个方块，画好画布（背景关着），再加修改器。uv：auto = 自动铺的；turned = 整列转过、带小数（角不在整数上）。 */
function scene(density: number, mod: Mod, uv: "auto" | "turned", size: [number, number, number] = [0.8, 1, 1]): { d: Document; api: APIRegistry } {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0.5, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: density } }]);
  if (uv === "turned") {
    const now = d.reader.table(ROOT, "corner")!.column("UVMap") as Float64Array, c = Math.cos(0.4), s = Math.sin(0.4), rows = Int32Array.from({ length: now.length / 2 }, (_, i) => i), up = density * 3;
    api.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: "UVMap", indices: rows, values: Float64Array.from(now, (_, k) => { const i = k >> 1, u = now[2 * i], v = now[2 * i + 1]; return k % 2 ? s * u + c * v + 0.37 : c * u - s * v + up + 0.61; }) } }]);
  }
  api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, visible: false } }]);
  if (mod.mirror) api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "mirror", new_modifier: gid(7), params: { axis: "x" } } }]);
  if (mod.levels) api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "subdivision", new_modifier: gid(8), params: { levels: mod.levels } } }]);
  return { d, api };
}
/** 画上了的 texel。 */
const painted = (d: Document): [number, number][] => { const p = (d.reader.blob(IMAGE) as Painting).picture()!, out: [number, number][] = []; for (let i = 0; i < p.width * p.height; i++) if (p.rgba[4 * i + 3]) out.push([i % p.width, Math.floor(i / p.width)]); return out; };
let seed = 7;
const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** 从四面八方打中模型的随便一点。 */
function anyHit(d: Document): FinalSurfaceHit {
  for (;;) {
    const a = rnd() * 2 * Math.PI, z = 2 * rnd() - 1, r = Math.sqrt(1 - z * z), from = [3 * r * Math.cos(a), 3 * r * Math.sin(a), 3 * z], to = [2 * rnd() - 1, rnd() - 0.5, rnd() - 0.5];
    const h = finalSurfaceHit(d, ROOT, { origin: from, dir: to.map((t, i) => t - from[i]) });
    if (h) return h;
  }
}
const stroke = (tips: readonly number[], pixel_size: number, more: object = {}) => ({ name: "paint.stroke" as const, args: { asset: ROOT, tips: Float64Array.from(tips), brush: { color: [1, 0, 0] as [number, number, number], hardness: 1, accumulate: "max", pixel: true, pixel_size }, ...more } });
const CASES: readonly [string, Mod][] = [["没有修改器", {}], ["对称", { mirror: true }], ["细分一级", { levels: 1 }], ["细分两级", { levels: 2 }], ["对称加细分两级", { mirror: true, levels: 2 }]];

describe("texel 的映射第 6、7 刀：像素笔", () => {
  for (const uv of ["auto", "turned"] as const) for (const [name, mod] of CASES) it(`1 格的像素笔点一下：画上的正好是看到的那一格（${name}，${uv === "auto" ? "自动铺的 uv" : "uv 带小数、转过"}）`, () => {
    const { d, api } = scene(32, mod, uv), bad: string[] = [];
    let nothing = 0;
    for (let n = 0; n < 60; n++) {
      const hit = anyHit(d), at = surfaceTexelAt(d, ROOT, "UVMap", hit)!;
      api.runGesture([stroke([...hit.at, 0.5 / 32, 1], 1)]);
      const got = painted(d).map(String).join(" ");
      if (!got) nothing++;
      if (got !== String(at)) bad.push(`[${at}] → ${got || "什么都没画"}`);
      if (got) d.undo();
    }
    eq(bad.length, 0, `${bad.length} / 60 下不对（什么都没画 ${nothing}）：${bad.slice(0, 4).join("；")}`);
  });
  it("比 1 格大的像素笔：细分把表面收小了，画上的在哪个方向上都不超过那么多格", () => {
    const { d, api } = scene(32, { levels: 2 }, "auto"), fuv = derivedAttributesOf(d).get(ROOT).final.column("corner", "UVMap") as ArrayLike<number>;
    let cells = 0, inTriangle = 0;
    for (let n = 0; n < 40; n++) {
      const hit = anyHit(d), at = surfaceTexelAt(d, ROOT, "UVMap", hit)!, u = [0, 1].map((k) => hit.corners.reduce((s, c, i) => s + hit.weights[i] * fuv[2 * c + k], 0));
      assert(surfaceTexelLength(d, ROOT, "UVMap", hit)! > 0, "量得出一个 texel 多长");
      api.runGesture([stroke([...hit.at, 2.5 / 32, 1], 5)]);
      const got = painted(d).filter(([x, y]) => Math.abs(x - at[0]) < 12 && Math.abs(y - at[1]) < 12);
      assert(got.some(([x, y]) => x === at[0] && y === at[1]), "落着的那一格一定在");
      // 落点所在的三角形里 uv → 空间是一个固定的对应：取样点（格的正中）在这个三角形里的格，离落点的 uv 不超过半支笔
      const T = hit.corners.map((c) => [fuv[2 * c], fuv[2 * c + 1]]), side = (p: number[], q: number[], x: number, y: number): number => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
      for (const [x, y] of got) {
        const w = [0, 1, 2].map((i) => side(T[i], T[(i + 1) % 3], x + 0.5, y + 0.5));
        if (!(w.every((v) => v > 0) || w.every((v) => v < 0)) || (x === at[0] && y === at[1])) continue;
        inTriangle++;
        assert(Math.hypot(x + 0.5 - u[0], y + 0.5 - u[1]) <= 2.5 + 1e-6, `第 ${n} 下：[${x}, ${y}] 离落点 ${u} 超过半支笔`);
      }
      cells += got.length; d.undo();
    }
    assert(cells / 40 > 8 && inTriangle > 100, `5 格的笔平均画上 ${cells / 40} 格，比过 ${inTriangle} 格`);
  });
  it("一笔拆成几条命令和放在一条里，画上的逐字节一样（像素笔和软笔，压感一颗一颗不同，对称加细分）", () => {
    for (const uv of ["auto", "turned"] as const) for (const [size, soft] of [[1, false], [4, false], [0, true]] as const) for (const accumulate of ["max", "over"]) {
      const { d, api } = scene(24, { mirror: true, levels: 1 }, uv), hits = Array.from({ length: 30 }, () => anyHit(d));
      const tips = hits.flatMap((h) => [...h.at, 2 / 24, 0.2 + 0.8 * rnd()]), brush = { color: [0.2, 0.5, 1] as [number, number, number], hardness: 0.3, accumulate, ...(soft ? {} : { pixel: true, pixel_size: size }) };
      const bytes = (): string => { const p = (d.reader.blob(IMAGE) as Painting).picture()!; return p.rgba.join(); }, args = (a: number, b: number, more: object) => ({ name: "paint.stroke" as const, args: { asset: ROOT, tips: Float64Array.from(tips.slice(5 * a, 5 * b)), brush, ...more } });
      api.runGesture([args(0, 30, {})]);
      const whole = bytes(); d.undo();
      api.runGesture([args(0, 7, { unfinished: true }), args(7, 8, { unfinished: true }), args(8, 22, { unfinished: true }), args(22, 30, {})]);
      eq(bytes() === whole, true, `${uv}、${soft ? "软笔" : `${size} 格`}、${accumulate}`);
    }
  });
  it("重排（paint.repack）：整格平移由 uv.pack 交过来，没有重采样；模型上每一点看到的颜色和重排之前一样（对称加细分，uv 带小数、转过）", () => {
    const { d, api } = scene(24, { mirror: true, levels: 2 }, "turned");
    for (let n = 0; n < 40; n++) api.runGesture([{ name: "paint.stroke", args: { asset: ROOT, tips: Float64Array.from([...anyHit(d).at, 0.1, 1]), brush: { color: [rnd(), rnd(), rnd()], hardness: 1, accumulate: "max", pixel: true, pixel_size: 5 } } }]);
    const hits = Array.from({ length: 400 }, () => anyHit(d)), look = (): string => { const p = (d.reader.blob(IMAGE) as Painting).picture()!; return hits.map((h) => { const [x, y] = surfaceTexelAt(d, ROOT, "UVMap", h)!, o = 4 * (y * p.width + x); return p.rgba.slice(o, o + 4).join(); }).join(" "); };
    const before = look(), out = api.runGesture([{ name: "paint.repack", args: { asset: ROOT, uv_map: "UVMap" } }])[0] as { copied: number; resampled: number };
    assert(out.copied > 0 && out.resampled === 0, `搬了 ${out.copied} 张、重采样 ${out.resampled} 张`);
    eq(look() === before, true, "看到的颜色一样");
  });
});
