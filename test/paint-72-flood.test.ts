// test/paint-72-flood.test.ts —— 绘制工单第 72、73、94 刀：paint.flood_fill（颜色连着的一片，跨 UV 接缝、容隙）、参考层。
// created 2026-12-17 by Claude Opus 5.5。开发时用的测试（Node）。对照从三维的位置算：每个 texel 的取样点在空间里哪里（「每一格归谁」），线是照空间里的位置画的，填到的也照空间里的位置查。
// 漫延和容隙本身对不对 = 画画内核的 flood-across-pieces.test.mjs。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, type ApiCall } from "../src/systems/api/registry.ts";
import { paintLayers, paintReferenceLayer } from "../src/systems/paint/index.ts";
import { floodPieces, surfaceEdges } from "../src/systems/paint/flood-pieces.ts";
import { finalSurface } from "../src/systems/paint/reads.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap", GRAPHICS = softPaintingGraphics();
type Scene = { d: Document; api: APIRegistry };
type P3 = readonly [number, number, number];
const run = (s: Scene, ...calls: ApiCall[]): unknown => s.api.runGesture(calls)[0];
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");
/** 1 米见方的方块，x、y、z 都从 0 到 1（中心在 0.5）。 */
function scene(modifiers: readonly string[] = [], density = 24): Scene {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), s = { d, api: new APIRegistry(d, PRODUCT_API_MODULES) };
  run(s, { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });
  modifiers.forEach((type, i) => run(s, { name: "modifier.add", args: { asset: ROOT, new_modifier: gid(9 + i), type } }));
  run(s, { name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: density } });
  return s;
}
const painting = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
/** 一个图层的像素，画布大小。 */
function pixels(d: Document, layer = paintLayers(d.reader, ROOT)![0].id): { w: number; at(x: number, y: number): string } {
  const k = painting(d).kernel!, v = k.layerTree!.view(), px = k.layerTiles.tilesetPixels(k.layerTree!.leafById(layer)!.pixelsRef)!.getRegion(0, 0, v.width, v.height);
  return { w: v.width, at: (x, y) => { const i = 4 * (y * v.width + x); return px[i + 3] ? [...px.subarray(i, i + 3)].join() : "-"; } };
}
/** 每个有主人的 texel：格号、存着的哪张面、取样点在空间里哪里。 */
function texels(d: Document): { x: number; y: number; face: number; p: P3 }[] {
  const o = texelOwnersOf(d).of(ROOT, COL)!, surface = finalSurface({ derivedData: d }, ROOT, COL)!, out: { x: number; y: number; face: number; p: P3 }[] = [];
  for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) { const b = o.blockAt(x, y); if (b < 0) continue; const q = o.sample(x, y)!; out.push({ x, y, face: surface.storedFace(o.blockFaces[b][0]), p: o.positionOn(q.face, q.u, q.v)! }); }
  return out;
}
/** 照空间里的位置画线：on = 这一点在线上。 */
function ink(s: Scene, on: (p: P3, face: number) => boolean, layer = paintLayers(s.d.reader, ROOT)![0].id): void {
  const { width, height } = painting(s.d).size()!, mask = new Uint8Array(width * height);
  for (const t of texels(s.d)) if (on(t.p, t.face)) mask[t.y * width + t.x] = 1;
  run(s, { name: "document.asset.edit_blob", args: { asset: IMAGE, edit: { op: "fill", layer, color: "#000000", to: [{ x: 0, y: 0, w: width, h: height, offset: 0, stride: width }] }, buffers: { to: mask, regions: Int32Array.of(1) } } });
}
const faceAt = (d: Document, is: (p: P3) => boolean): { face: number; texel: [number, number] } => { const t = texels(d).find((x) => is(x.p))!; return { face: t.face, texel: [t.x, t.y] }; };
const bucket = (at: { face: number; texel?: [number, number] }, more: object = {}): ApiCall => ({ name: "paint.flood_fill", args: { asset: ROOT, ...at, color: [1, 0, 0], stop_at_sharp: false, stop_at_uv_seam: false, ...more } as never });
const RED = "255,0,0";
/** 方块的中心在哪（基本体从原点往哪边长，这里不猜）。 */
function measure(s: Scene): { lo: P3; hi: P3 } { const ps = texels(s.d).map((t) => t.p), by = (f: (...v: number[]) => number): P3 => [0, 1, 2].map((k) => ps.reduce((m, p) => f(m, p[k]), ps[0][k])) as unknown as P3; return { lo: by(Math.min), hi: by(Math.max) }; }

describe("paint.flood_fill：颜色连着的一片", () => {
  it("空白的方块：不停 = 六张面的每个 texel 都填上；停在棱 = 只有点中的那一张；一步撤销", () => {
    for (const [stop, want] of [[false, 6], [true, 1]] as const) {
      const s = scene(["smooth_by_angle"]), { lo, hi } = measure(s), at = faceAt(s.d, (p) => p[2] > hi[2] - 1e-9 && Math.abs(p[0] - (lo[0] + hi[0]) / 2) < 0.1), h = s.d.topHistoryStep();
      const out = run(s, bucket(at, { stop_at_sharp: stop })) as { texels: number }, px = pixels(s.d), all = texels(s.d), filled = all.filter((t) => px.at(t.x, t.y) === RED);
      eq(new Set(filled.map((t) => t.face)).size, want); eq(filled.length, out.texels); eq(filled.length, all.filter((t) => want === 6 || t.face === at.face).length);
      s.d.undo(); eq(s.d.topHistoryStep(), h);
    }
  });
  it("标了的 UV 接缝：停得住，也能不停；auxiliary 永远不停", () => {
    const s = scene(), { hi } = measure(s), at = faceAt(s.d, (p) => p[2] > hi[2] - 1e-9), n = s.d.reader.table(ROOT, "edge")!.end, edges = Array.from({ length: n }, (_, i) => i);
    run(s, { name: "mesh.set_edge_marks", args: { asset: ROOT, edges, mark: "uv_seam", on: true } });
    const faces = (more: object): number => { run(s, bucket(at, more)); const px = pixels(s.d), k = new Set(texels(s.d).filter((t) => px.at(t.x, t.y) === RED).map((t) => t.face)).size; s.d.undo(); return k; };
    eq(faces({ stop_at_uv_seam: true }), 1); eq(faces({}), 6);
    run(s, { name: "mesh.set_edge_marks", args: { asset: ROOT, edges, mark: "auxiliary", on: true } }); eq(faces({ stop_at_uv_seam: true, stop_at_sharp: true }), 6);
  });
  for (const [name, modifiers] of [["方块", []], ["镜像", ["mirror"]], ["细分", ["subdivision"]]] as const) it(`${name}：绕侧面一圈线，从上面点 = 线以上的全填、线以下的一个不填；缺口漏得下去，开了容隙就不漏`, () => {
    const s = scene(modifiers, 40), { lo, hi } = measure(s), H = hi[2] - lo[2], mid = (k: number): number => (lo[k] + hi[k]) / 2, z0 = lo[2] + 0.5 * H, tall = 3 / 40;
    const band = (p: P3): boolean => Math.abs(p[2] - z0) < tall / 2 && p[2] < hi[2] - 1e-9;
    const at = faceAt(s.d, (p) => p[2] > hi[2] - 0.02 * H && Math.abs(p[0] - mid(0)) < 0.2 * H), check = (open: (p: P3) => boolean, gap: number, leaks: boolean): void => {
      ink(s, (p) => band(p) && !open(p)); run(s, bucket(at, { gap }));
      const px = pixels(s.d), all = texels(s.d), below = all.filter((t) => t.p[2] < z0 - tall && px.at(t.x, t.y) === RED).length, above = all.filter((t) => t.p[2] > z0 + tall && px.at(t.x, t.y) !== RED).length;
      eq(below > 0, leaks, `容隙 ${gap}：线以下填了 ${below} 个`); eq(above, 0, "线以上漏填的"); s.d.undo(); s.d.undo();
    };
    check(() => false, 0, false);
    const wide = 2.2 / 40, face = (p: P3): boolean => p[1] < lo[1] + 0.02 * H && Math.abs(p[0] - (lo[0] + 0.3 * (hi[0] - lo[0]))) < wide, seam = (p: P3): boolean => p[1] < lo[1] + wide && p[0] < lo[0] + wide;
    if (name === "细分") return;   // 圆的：缺口的位置照方块写的，只查不漏
    for (const open of [face, seam]) { check(open, 0, true); check(open, 10, false); }
  });
  it("扩张：线朝着填的那一边往里盖一圈，跨接缝也一样；不越过要停的棱；不为它铺新的面", () => {
    const s = scene(["smooth_by_angle"], 40), { lo, hi } = measure(s), z0 = (lo[2] + hi[2]) / 2, one = 1 / 40, up = faceAt(s.d, (p) => p[2] > hi[2] - 1e-9);
    ink(s, (p) => Math.abs(p[2] - z0) < 2.4 * one);
    const eaten = (more: object): number[] => { run(s, bucket(up, more)); const px = pixels(s.d), zs = texels(s.d).filter((t) => Math.abs(t.p[2] - z0) < 2.4 * one && px.at(t.x, t.y) === RED).map((t) => t.p[2]); s.d.undo(); return zs; };
    eq(eaten({}).length, 0); for (const expand of [1, 2]) { const zs = eaten({ expand }); assert(zs.length >= 4 * 38 * expand, `${zs.length}`); assert(zs.every((z) => z > z0 + 2.4 * one - (expand + 0.6) * one), "只盖上边那几圈"); }
    run(s, bucket(up, { expand: 3, stop_at_sharp: true })); { const px = pixels(s.d); assert(texels(s.d).every((t) => (px.at(t.x, t.y) === RED) === (t.face === up.face)), "停在棱：不长到旁边的面上"); } s.d.undo();
    const down = faceAt(s.d, (p) => p[2] < lo[2] + 1e-9).face; run(s, { name: "auto_uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(down) } }); ink(s, (p) => p[2] < lo[2] + 1.2 * one);
    run(s, bucket(faceAt(s.d, (p) => p[2] < z0 - 6 * one && p[2] > lo[2] + 6 * one), { expand: 4 })); assert(!texels(s.d).some((t) => t.face === down), "底下那张不铺");
  });
  it("没有 uv 的面：漫延到了才铺，线挡住的那一边不铺；清空不铺", () => {
    const s = scene(), { lo, hi } = measure(s), up = faceAt(s.d, (p) => p[2] > hi[2] - 1e-9), down = faceAt(s.d, (p) => p[2] < lo[2] + 1e-9).face, side = [0, 1, 2, 3, 4, 5].filter((f) => f !== up.face && f !== down);
    const placed = (): string => [...new Set(texels(s.d).map((t) => t.face))].sort().join(), drop = (faces: number[]): void => { run(s, { name: "auto_uv.delete_uvs", args: { asset: ROOT, uv_map: COL, faces: Int32Array.from(faces) } }); };
    drop([down, side[0]]); run(s, bucket(up, { erase: true, color: undefined })); eq(placed(), [up.face, ...side.slice(1)].sort().join(), "清空");
    run(s, bucket(up)); eq(placed(), "0,1,2,3,4,5"); { const px = pixels(s.d); assert(texels(s.d).every((t) => px.at(t.x, t.y) === RED)); } s.d.undo(); s.d.undo();
    drop([down]); ink(s, (p, f) => side.includes(f) && p[2] < lo[2] + 0.1); run(s, bucket(up)); eq(placed(), [up.face, ...side].sort().join(), "底下那张碰不到，不铺"); s.d.undo(); s.d.undo(); s.d.undo();
    drop([0, 1, 2, 3, 4, 5]); run(s, { name: "paint.flood_fill", args: { asset: ROOT, face: 3, color: [1, 0, 0], stop_at_sharp: false } }); eq(placed(), "0,1,2,3,4,5", "从没有 uv 的面起手");
  });
  it("参考层：线在一层、颜色填在另一层，照线停；没设 = 照自己这一层；存了再开还在；撤得掉", async () => {
    const s = scene(), { lo, hi } = measure(s), z0 = (lo[2] + hi[2]) / 2, low = paintLayers(s.d.reader, ROOT)![0].id, line = (run(s, { name: "paint.add_layer", args: { asset: ROOT, name: "线" } }) as { layer: number }).layer;
    ink(s, (p) => Math.abs(p[2] - z0) < 0.07, line); const up = faceAt(s.d, (p) => p[2] > hi[2] - 1e-9), below = (): boolean => { const px = pixels(s.d, low); return texels(s.d).some((t) => t.p[2] < z0 - 0.1 && px.at(t.x, t.y) === RED); };
    run(s, bucket(up, { layer: low })); eq(below(), true); s.d.undo();
    run(s, { name: "paint.set_reference_layer", args: { asset: ROOT, layer: line } }); eq(paintReferenceLayer(s.d.reader, ROOT), line);
    run(s, bucket(up, { layer: low })); eq(below(), false); eq(pixels(s.d, line).at(up.texel[0], up.texel[1]), "-", "参考层自己不动");
    const again = new Painting(await painting(s.d).toBytes(), (painting(s.d) as unknown as { _opts: ConstructorParameters<typeof Painting>[1] })._opts); await again.unfold();
    eq(again.layers()!.find((l) => l.id === again.referenceLayer())!.name, "线"); again.release();
    s.d.undo(); s.d.undo(); eq(paintReferenceLayer(s.d.reader, ROOT), null);
    run(s, { name: "paint.set_reference_layer", args: { asset: ROOT, layer: 12345 } }); assert(said(s).includes("layerNotFound"));
  });
  it("样子不对、做不了的说一句，不写", () => {
    const s = scene(), up = { face: 0 }, h = s.d.topHistoryStep(), tried = (more: object): string => { run(s, bucket(up, more)); return said(s); };
    assert(tried({ face: 99 }).includes("rowNotFound")); assert(tried({ gap: 1.5 }).includes("gapNotRight")); assert(tried({ expand: 33 }).includes("expandNotRight")); assert(tried({ tolerance: 101 }).includes("toleranceNotRight")); assert(tried({ erase: true }).includes("colorNotRight")); eq(s.d.topHistoryStep(), h);
  });
});

describe("另外挨着谁（flood-pieces.ts）", () => {
  it("两头答得一样：甲答乙，乙也答甲，两个变换互为来回；挨着的两格在空间里离得近。密度不一样、镜像、细分、不照格子对齐的 UV", () => {
    for (const [modifiers, skew] of [[[], 1], [["mirror"], 1], [["subdivision"], 1], [[], 1.7], [["smooth_by_angle"], 0.6]] as const) {
      const s = scene(modifiers, 16);
      if (skew !== 1) {   // 每隔一张面把 uv 乘一个数、再斜着放：两侧密度不一样、边不躺在格子上
        const t = s.d.reader.table(ROOT, "corner")!, uv = Float64Array.from(t.column(COL) as ArrayLike<number>), surface = finalSurface({ derivedData: s.d }, ROOT, COL)!;
        for (let f = 0; f < 6; f++) { const cs = [...surface.mesh.ringCorner.subarray(surface.mesh.ringStart[f], surface.mesh.ringStart[f + 1])], u0 = Math.min(...cs.map((c) => uv[2 * c])), v0 = Math.min(...cs.map((c) => uv[2 * c + 1])), k = f % 2 ? skew : 1; for (const c of cs) { const u = (uv[2 * c] - u0) * k, v = (uv[2 * c + 1] - v0) * k; uv[2 * c] = 40 * (f % 3) + 10 + 0.9 * u - 0.3 * v; uv[2 * c + 1] = 45 * Math.floor(f / 3) + 3 + 0.3 * u + 0.9 * v; } }
        run(s, { name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from({ length: t.end }, (_, i) => i), values: uv } }); eq(said(s), "");
      }
      const o = texelOwnersOf(s.d).of(ROOT, COL)!, surface = finalSurface({ derivedData: s.d }, ROOT, COL)!, pieces = floodPieces(surfaceEdges({ derivedData: s.d }, ROOT, surface, { sharp: false, uvSeam: false }), surface, o);
      const links = new Map<string, number[]>(); let most = 0, crossing = 0;
      for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) { if (o.blockAt(x, y) < 0) continue; let k = 0; pieces.next(x, y, (X, Y, ...m) => { links.set(`${x},${y}>${X},${Y}`, m); k++; }, () => {}); most = Math.max(most, k); }
      const at = new Map(texels(s.d).map((t) => [`${t.x},${t.y}`, t.p]));
      for (const [key, m] of links) {
        const [p, q] = key.split(">"), b = links.get(`${q}>${p}`); assert(b, `${key} 有，反过来没有`);
        if (p === q) continue;
        crossing++; const [a, c, e, f, sx, sy] = m, [A, B, C, D, SX, SY] = b!;   // q 的中心从 p 看过去再看回来 = 自己
        const ux = A * 0 + B * 0 - SX, uy = C * 0 + D * 0 - SY; assert(Math.hypot(a * ux + c * uy - sx, e * ux + f * uy - sy) < 1e-6 || modifiers.includes("mirror" as never), key);
        const P = at.get(p)!, Q = at.get(q)!; if (!modifiers.length) assert(Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]) < 2.5 / 16 / Math.min(1, skew), `${key} 离得远`);
      }
      assert(crossing > 100, `${crossing}`); if (skew === 1.7) assert(most >= 3, `一步到几格：${most}`);
    }
  });
});
