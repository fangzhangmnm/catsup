// test/paint-faces-changed.test.ts —— 同一个定义里的 face 换了之后画跟上（paint.faces_changed）、「删除」一个 UV map（paint.delete_uv_map）。
// created 2026-12-28 by Claude Code。起因 = user 12-28 报的「突然白一块，有时候白了之后填色也填不了」。Node，画画内核自带的软件的显卡接口。
// 看的都是「照显示的三角形取到的颜色」：每张面填一个自己的颜色，做一次操作，再在面上撒点取格——
//   · 溶掉一圈边（中间夹着重排过的 chart）：每一点还是原来那张面的颜色；再逐张填，每张都填得满。
//   · 应用镜像：两半各有一份；同一张 image，画布只往大长；只填一半，另一半不变。应用之后再加回镜像：留下的那一半用自己的画。
//   · 原地复制：同上。桥接出来的面没有 uv（不照旁边外推）。
//   · 手动的 UV map：uv、像素都不动，说 paintNotFollowed。撤销一步回到之前。
//   · 删除：image_mapping、uv_policy、那一列都没有了，image 还在；一步撤销；再开始画从头铺。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, type ApiCall } from "../src/systems/api/registry.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { derivedAttributesOf, finalTriMeshOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
import { sayAfterCommands } from "../src/user-space/interaction/command-say.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), MIRROR = gid(3), IMAGE2 = gid(4), COL = "UVMap";
const GRAPHICS = softPaintingGraphics();
type Scene = { d: Document; api: APIRegistry };
type P3 = readonly number[];
const run = (s: Scene, ...calls: ApiCall[]): unknown[] => s.api.runGesture(calls);
const said = (s: Scene): string[] => s.api.lastComments().map((c) => c.code);
const col = (d: Document, t: string, c: string): ArrayLike<number> => d.reader.table(ROOT, t)!.column(c) as ArrayLike<number>;
function rows(d: Document, t: string): number[] { const x = d.reader.table(ROOT, t)!, out: number[] = []; for (let r = 0; r < x.end; r++) if (x.alive(r)) out.push(r); return out; }
const at = (d: Document, p: number): P3 => { const q = col(d, "point", "position"); return [q[3 * p], q[3 * p + 1], q[3 * p + 2]]; };
const edgesWhere = (d: Document, ok: (a: P3, b: P3) => boolean): Int32Array => { const ep = col(d, "edge", "point"); return Int32Array.from(rows(d, "edge").filter((e) => ok(at(d, ep[2 * e]), at(d, ep[2 * e + 1])))); };
const sizeOf = (d: Document, image = IMAGE) => (d.reader.blob(image) as Painting).size()!;
const uvNow = (d: Document): string => JSON.stringify(Array.from(col(d, "corner", COL)));
function pixels(d: Document): Uint8ClampedArray { const k = (d.reader.blob(IMAGE) as Painting).kernel!, { width, height } = sizeOf(d); let px: Uint8ClampedArray | null = null; k.layerTree!.eachLeaf((l) => { px = k.layerTiles.getRegion(l.id, 0, 0, width, height).slice(); }); return px!; }

/** 在显示的每个三角形上撒点：哪张存着的面、空间里哪一点、取到的颜色（"" = 空白，null = 没有 uv）。 */
function samples(d: Document): { face: number; p: P3; colour: string | null }[] {
  const mesh = finalTriMeshOf(d, ROOT)!, a = derivedAttributesOf(d).get(ROOT);
  if (typeof mesh === "string") throw new Error(mesh);
  const origin = a.origin("final", "face"), uv = a.final.column("corner", COL)!, cp = a.final.column("corner", "point")!, pos = a.final.column("point", "position")!, px = pixels(d), { width, height } = sizeOf(d), out: { face: number; p: P3; colour: string | null }[] = [], N = 8;
  for (let f = 0; f < mesh.faceRows; f++) for (let t = mesh.triStart[f]; t < mesh.triStart[f] + mesh.triCount[f]; t++) {
    const c = [0, 1, 2].map((i) => mesh.ringCorner[mesh.ringStart[f] + mesh.tri[3 * t + i]]);
    for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) {
      const w1 = (i + 0.33) / N, w2 = (j + 0.33) / N, w = [1 - w1 - w2, w1, w2], mix = (from: ArrayLike<number>, n: number, k: number, by: (c: number) => number): number => w.reduce((s, x, q) => s + x * from[n * by(c[q]) + k], 0);
      const u = mix(uv, 2, 0, (q) => q), v = mix(uv, 2, 1, (q) => q), x = Math.floor(u), y = Math.floor(v), o = 4 * (y * width + x);
      out.push({ face: origin ? origin[f] : f, p: [0, 1, 2].map((k) => mix(pos, 3, k, (q) => cp[q])), colour: Number.isNaN(u) ? null : x < 0 || y < 0 || x >= width || y >= height || px[o + 3] === 0 ? "" : `${px[o]},${px[o + 1]},${px[o + 2]}` });
    }
  }
  return out;
}
const same = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => a.length === b.length && Array.from(a).every((v, i) => v === b[i]);
const colourOf = (i: number): [number, number, number] => [((i * 53) % 200 + 40) / 255, ((i * 17) % 200 + 40) / 255, ((i * 101) % 200 + 40) / 255];
const nameOf = (c: readonly number[]): string => c.map((v) => Math.round(255 * v)).join(",");
const fill = (s: Scene, faces: number[], color: [number, number, number]) => run(s, { name: "paint.fill", args: { asset: ROOT, faces: Int32Array.from(faces), color } });

/** 2 × 1.5 × 1.2 米的盒子，绕着 z 切三刀（x = −0.5、0、0.5 米），每张面填一个自己的颜色。before = 开始画之前先做的。 */
function scene(before: (s: Scene) => void = () => {}): Scene {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), s = { d, api: new APIRegistry(d, PRODUCT_API_MODULES) };
  run(s, { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 1.5, 1.2] } });
  run(s, { name: "mesh.loop_cut", args: { asset: ROOT, edge: edgesWhere(d, (a, b) => a[1] === b[1] && a[2] === b[2])[0], cuts: 3 } });
  before(s);
  run(s, { name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 16 } });
  rows(d, "face").forEach((f, i) => fill(s, [f], colourOf(i)));
  return s;
}
/** 点 p 原来取到什么颜色：原来的样本里离它最近、又近到同一张面里的（这里的面都是平的、颜色一张一个，最近的样本就是那张面的；边上两张都算）。 */
function colourMap(s: Scene): (p: P3) => Set<string> {
  const old = samples(s.d);
  return (p) => { const near = old.map((o) => ({ o, d: Math.hypot(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]) })).sort((a, b) => a.d - b.d); return new Set(near.filter((x) => x.d <= near[0].d + 60000).map((x) => String(x.o.colour))); };   // 60000 格 = 6 厘米，一个 texel
}
function everyFaceFills(s: Scene): void {
  const want = new Map<number, string>();
  rows(s.d, "face").forEach((f, i) => { const c = colourOf(i + 40); fill(s, [f], c); want.set(f, nameOf(c)); });
  for (const x of samples(s.d)) eq(x.colour, want.get(x.face), `face ${x.face} takes its own fill`);
}

describe("face 换了之后画跟上：并面", () => {
  it("重排之后溶掉一圈边：每一点还是原来的颜色，一张都不白，再逐张填都填得满；说一句", () => {
    const s = scene();
    run(s, { name: "paint.repack", args: { asset: ROOT, uv_map: COL } });
    const was = colourMap(s), n = rows(s.d, "face").length;
    run(s, { name: "mesh.dissolve", args: { asset: ROOT, edges: edgesWhere(s.d, (a, b) => a[0] === 0 && b[0] === 0) } });
    eq(rows(s.d, "face").length, n - 4, "four pairs of faces were joined");
    assert(said(s).includes("paintFollowed"), "says the paint followed");
    assert(sayAfterCommands("溶解", s.api.lastComments(), { done: "溶解了选中的" }) === "溶解了选中的；并出来的 4 张面重新铺了 UV，原来的画搬过去了", sayAfterCommands("溶解", s.api.lastComments(), { done: "溶解了选中的" }));
    for (const x of samples(s.d)) assert(was(x.p).has(String(x.colour)), `at ${x.p.map(Math.round)}: ${x.colour}`);
    everyFaceFills(s);
  });
  it("撤销一步回到之前：uv、画布、像素", () => {
    const s = scene(), uv = uvNow(s.d), px = pixels(s.d), size = JSON.stringify(sizeOf(s.d));
    run(s, { name: "mesh.dissolve", args: { asset: ROOT, edges: edgesWhere(s.d, (a, b) => a[0] === 0 && b[0] === 0) } });
    assert(uvNow(s.d) !== uv, "the UVs changed");
    s.d.undo();
    eq(uvNow(s.d), uv); eq(JSON.stringify(sizeOf(s.d)), size); assert(same(pixels(s.d), px), "the texels are back");
  });
  it("手动的 UV map：像素、留下的角的 uv 都不动，说 paintNotFollowed", () => {
    const s = scene();
    run(s, { name: "document.asset.set_property_values", args: { asset: ROOT, at: ["uv_policy", "items", COL, "unwrap"], ids: ["method"], values: ["manual"] } });
    const px = pixels(s.d);
    run(s, { name: "mesh.dissolve", args: { asset: ROOT, edges: edgesWhere(s.d, (a, b) => a[0] === 0 && b[0] === 0) } });
    assert(said(s).includes("paintNotFollowed"), said(s).join(" "));
    assert(!said(s).includes("paintFollowed"), said(s).join(" "));
    assert(same(pixels(s.d), px), "no texel changed");
    assert(sayAfterCommands("溶解", s.api.lastComments(), { done: "溶解了" }) === "溶解了；并出来的 4 张面，UV 和画没动：UV map 不归自动管", sayAfterCommands("溶解", s.api.lastComments(), { done: "溶解了" }));
  });
  it("刚切开又溶回来：原来几块本来就连着，一格不动、不说", () => {
    const s = scene(), faces = rows(s.d, "face").length;
    run(s, { name: "mesh.loop_cut", args: { asset: ROOT, edge: edgesWhere(s.d, (a, b) => a[0] === b[0] && a[1] === b[1])[0], cuts: 1 } });
    const px = pixels(s.d), z = 600000;
    run(s, { name: "mesh.dissolve", args: { asset: ROOT, edges: edgesWhere(s.d, (a, b) => a[2] === z && b[2] === z), use_points: true } });
    eq(rows(s.d, "face").length, faces);
    assert(!said(s).includes("paintFollowed"), said(s).join(" "));
    assert(same(pixels(s.d), px), "no texel changed");
  });
});

describe("face 换了之后画跟上：抄出来的", () => {
  const mirrored = (): Scene => scene((s) => { run(s, ...addModifierCalls(ROOT, "mirror", MIRROR, { axis: "x" }, "positive")); });
  const apply = (s: Scene) => run(s, { name: "modifier.apply", args: { asset: ROOT, modifier: MIRROR } });
  it("应用镜像：样子不变，同一张 image，画布只往大长，两半各填各的", () => {
    const s = mirrored(), was = colourMap(s), before = sizeOf(s.d), half = rows(s.d, "face").length;
    apply(s);
    const faces = rows(s.d, "face"), now = sizeOf(s.d);
    eq(faces.length, 2 * half);
    assert(now.width >= before.width && now.height >= before.height && now.width * now.height > before.width * before.height, "the canvas grew");
    for (const x of samples(s.d)) assert(was(x.p).has(String(x.colour)), `at ${x.p.map(Math.round)}: ${x.colour}`);
    const left = new Set(samples(s.d).filter((x) => x.p[0] < 0).map((x) => x.face)), right = samples(s.d).filter((x) => !left.has(x.face)).map((x) => x.colour).join(" ");
    fill(s, [...left], [1, 1, 1]);
    for (const x of samples(s.d)) if (left.has(x.face)) eq(x.colour, "255,255,255");
    eq(samples(s.d).filter((x) => !left.has(x.face)).map((x) => x.colour).join(" "), right, "the other half keeps its paint");
    everyFaceFills(s);
  });
  it("应用之后两半画得不一样，再加回镜像：留下哪边就用哪边的画", () => {
    const s = mirrored();
    apply(s);
    fill(s, [...new Set(samples(s.d).filter((x) => x.p[0] < 0).map((x) => x.face))], [1, 1, 1]);
    fill(s, [...new Set(samples(s.d).filter((x) => x.p[0] > 0).map((x) => x.face))], [0, 0, 0]);
    run(s, ...addModifierCalls(ROOT, "mirror", IMAGE2, { axis: "x" }, "negative"));
    const xs = samples(s.d);
    assert(xs.some((x) => x.p[0] > 0) && xs.some((x) => x.p[0] < 0), "both sides show");
    for (const x of xs) eq(x.colour, "255,255,255");
  });
  it("原地复制：抄出来的有自己的 texel；桥接出来的面没有 uv", () => {
    const s = scene(), was = colourMap(s), top = [...new Set(samples(s.d).filter((x) => x.p[2] > 1199000).map((x) => x.face))];
    run(s, { name: "mesh.duplicate", args: { asset: ROOT, faces: Int32Array.from(top) } });
    assert(said(s).includes("paintFollowed"), said(s).join(" "));
    for (const x of samples(s.d)) assert(was(x.p).has(String(x.colour)), `at ${x.p.map(Math.round)}: ${x.colour}`);
    everyFaceFills(s);
    const b = scene(), low = samples(b.d).find((x) => x.p[2] < 1000)!.face, faces = rows(b.d, "face").length;
    run(b, { name: "mesh.bridge_edge_loops", args: { asset: ROOT, faces: Int32Array.from([top[0], low]) } });
    eq(rows(b.d, "face").length, faces - 2 + 1, "two faces went, one side came (the other three were there already)");
    const blank = samples(b.d).filter((x) => x.colour === null);
    eq(new Set(blank.map((x) => x.face)).size, 1, "the new side has no UVs");
    for (const x of samples(b.d)) if (x.colour !== null) assert(was(x.p).has(x.colour), `at ${x.p.map(Math.round)}: ${x.colour}`);
  });
});

describe("删除一个 UV map", () => {
  it("回到没开始画的样子，image 留着；一步撤销；再开始画从头铺", () => {
    const s = scene(), props = (): Record<string, unknown> => s.d.reader.find(ROOT, []) as Record<string, unknown>, before = JSON.stringify([props().image_mapping, props().uv_policy]), uv = uvNow(s.d);
    run(s, { name: "paint.set_texel_density_scale", args: { asset: ROOT, faces: Int32Array.of(rows(s.d, "face")[0]), times: 2, filter: "nearest" } });
    const scaled = JSON.stringify([props().image_mapping, props().uv_policy]), uv2 = uvNow(s.d);
    assert(scaled !== before && uv2 !== uv, "one face has its own density");
    const out = run(s, { name: "paint.delete_uv_map", args: { asset: ROOT, uv_map: COL } })[0] as { images: string[] };
    eq(JSON.stringify(out.images), JSON.stringify([IMAGE]));
    assert(props().image_mapping === undefined && props().uv_policy === undefined, "both properties are gone");
    assert(!s.d.reader.table(ROOT, "corner")!.columns().some((c) => c.name === COL), "the UV map is gone");
    assert(!s.d.reader.table(ROOT, "face")!.columns().some((c) => c.name === "texel_density_scale"), "the density scale is gone");
    assert(s.d.reader.has(IMAGE), "the image stays");
    s.d.undo();
    eq(JSON.stringify([props().image_mapping, props().uv_policy]), scaled); eq(uvNow(s.d), uv2);
    s.d.redo();
    run(s, { name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE2, texel_density: 32 } });
    eq((props().image_mapping as { items: { color: { uv: string } } }).items.color.uv, COL);
  });
  it("别的 UV map 照旧；没有这个 UV map = 不做", () => {
    const s = scene();
    run(s, { name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE2, semantic: "other", uv_map: "Second", method: "per_face", texel_density: 4 } });
    run(s, { name: "paint.delete_uv_map", args: { asset: ROOT, uv_map: "Second" } });
    const p = s.d.reader.find(ROOT, []) as { image_mapping: { items: object }; uv_policy: { items: object } };
    eq(Object.keys(p.image_mapping.items).join(), "color"); eq(Object.keys(p.uv_policy.items).join(), COL);
    run(s, { name: "paint.delete_uv_map", args: { asset: ROOT, uv_map: "Second" } });
    assert(said(s).includes("uvMapNotThere"), said(s).join(" "));
  });
});
