// 油漆桶重新打开的两个毛病的复现（绘制工单第 73 刀）。created 2026-12-17 by Claude Opus 5.5
// node experiments/20261217-flood-gap-across-seams/bucket-open-issues.mts
// ① 方块的单数面密 ratio 倍，绕侧面一圈封死的线，从底面、顶面点：漏填 = 该填没填的 texel，漏出 = 线那一边被填的。修好 = 全是 0。
// ② 24576 张面、都没有 uv：点一下多久。对照 = 旧的 paint.fill 填同一批面。
import "../../src/paint/kernel/test/kernel-shim.mjs";
import { APIRegistry, type ApiCall } from "../../src/systems/api/registry.ts";
import { finalSurface } from "../../src/systems/paint/reads.ts";
import { Painting } from "../../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../../scripts/gen-commands.mts";
import { gid } from "../../test/document-walk-kit.ts";
import { softPaintingGraphics } from "../../test/painting-kit.ts";
const R = gid(1), I = gid(2), COL = "UVMap", G = softPaintingGraphics();
function scene(density: number, levels = 0) {
  const d = withGeometryReadings(productDocument([], () => G)), api = new APIRegistry(d, PRODUCT_API_MODULES), run = (...calls: ApiCall[]): unknown => api.runGesture(calls)[0];
  run({ name: "document.asset.add", args: { asset: R, type: "definitions", properties: { name: { value: "r" }, geometry_type: { value: "mesh" } } } }, { name: "mesh.add_primitive", args: { asset: R, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });
  if (levels) { run({ name: "modifier.add", args: { asset: R, new_modifier: gid(9), type: "subdivision", params: { levels } } }); run({ name: "modifier.apply", args: { asset: R, modifier: gid(9) } }); }
  run({ name: "paint.add_image", args: { asset: R, new_image: I, texel_density: density } });
  return { d, run, painting: () => d.reader.blob(I) as Painting };
}
for (const ratio of [1, 2, 2.3]) {
  const s = scene(24), { d } = s, t = d.reader.table(R, "corner")!, uv = Float64Array.from(t.column(COL) as ArrayLike<number>), m = finalSurface({ derivedData: d }, R, COL)!.mesh, side = 200;
  for (let f = 0; f < 6; f++) { const cs = [...m.ringCorner.subarray(m.ringStart[f], m.ringStart[f + 1])], u0 = Math.min(...cs.map((c) => uv[2 * c])), v0 = Math.min(...cs.map((c) => uv[2 * c + 1])), k = f % 2 ? ratio : 1; for (const c of cs) { uv[2 * c] = 60 * (f % 3) + 2 + (uv[2 * c] - u0) * k; uv[2 * c + 1] = 60 * Math.floor(f / 3) + 2 + (uv[2 * c + 1] - v0) * k; } }
  s.run({ name: "document.asset.set_attribute_values", args: { asset: R, domain: "corner", attribute: COL, indices: Int32Array.from({ length: t.end }, (_, i) => i), values: uv } }); s.run({ name: "document.asset.edit_blob", args: { asset: I, edit: { op: "resize", width: side, height: side } } });
  const o = texelOwnersOf(d).of(R, COL)!, surface = finalSurface({ derivedData: d }, R, COL)!, cells: { x: number; y: number; b: number; z: number }[] = [];
  for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) { const b = o.blockAt(x, y); if (b >= 0) { const q = o.sample(x, y)!; cells.push({ x, y, b, z: o.positionOn(q.face, q.u, q.v)![2] }); } }
  const lo = Math.min(...cells.map((c) => c.z)), hi = Math.max(...cells.map((c) => c.z)), mid = (lo + hi) / 2, ink = new Uint8Array(side * side), layer = s.painting().layers()![0].id;
  for (const c of cells) if (Math.abs(c.z - mid) < 0.08) ink[c.y * side + c.x] = 1;
  s.run({ name: "document.asset.edit_blob", args: { asset: I, edit: { op: "fill", layer, color: "#000000", to: [{ x: 0, y: 0, w: side, h: side, offset: 0, stride: side }] }, buffers: { to: ink, regions: Int32Array.of(1) } } });
  for (const from of ["底", "顶"] as const) for (const gap of [0, 3, 8]) {
    const way = from === "底" ? -1 : 1, end = way < 0 ? lo : hi, at = cells.find((c) => Math.abs(c.z - end) < 1e-9 && o.blockAt(c.x - 6, c.y - 6) === c.b && o.blockAt(c.x + 6, c.y + 6) === c.b)!;
    s.run({ name: "paint.flood_fill", args: { asset: R, face: surface.storedFace(o.blockFaces[at.b][0]), texel: [at.x, at.y], color: [1, 0, 0], stop_at_sharp: false, gap } });
    const k = s.painting().kernel!, v = k.layerTree!.view(), px = k.layerTiles.tilesetPixels(k.layerTree!.leafById(layer)!.pixelsRef)!.getRegion(0, 0, v.width, v.height), red = (c: { x: number; y: number }): boolean => px[4 * (c.y * v.width + c.x)] === 255;
    console.log(`① 密 ${ratio} 倍，从${from}面点，容隙 ${gap}：漏填 ${cells.filter((c) => (c.z - mid) * way > 0.15 && !red(c)).length}，漏出 ${cells.filter((c) => (c.z - mid) * way < -0.1 && red(c)).length}`);
    d.undo();
  }
}
for (const which of ["paint.flood_fill", "paint.fill"] as const) {
  const s = scene(64, 6), n = s.d.reader.table(R, "face")!.end, all = Int32Array.from({ length: n }, (_, i) => i);
  s.run({ name: "auto_uv.delete_uvs", args: { asset: R, uv_map: COL, faces: all } });
  const t = performance.now(); s.run(which === "paint.fill" ? { name: which, args: { asset: R, faces: all, color: [1, 0, 0] } } : { name: which, args: { asset: R, face: 0, color: [1, 0, 0], stop_at_sharp: false } });
  console.log(`② ${n} 张没有 uv 的面，${which}：${Math.round(performance.now() - t)} 毫秒`);
}
