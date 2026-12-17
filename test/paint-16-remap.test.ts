// test/paint-16-remap.test.ts —— 绘制工单第 16 刀的验收：uv 变了画跟着走（paint.remap、paint.pack_remap、paint.unwrap_pack_remap）。
// created 2026-12-12 by Claude Opus 5.5。Node，画画内核自带的软件的显卡接口；对照都是算出来的：
//   · 画先做成两个图层：存了之后把图换成一张手搭的两层 ORA（每一层每个 texel 的值是它的坐标和层号算出来的，或者每张 face 一种颜色），再开。
//   · 重排 atlas（paint.pack_remap）：每张 face 的位移 = 它的角 after − before（整数）；after 里归它的每个 texel、每个图层 = before 里减掉位移的那一格，逐字节；
//     别的 texel 一个不动。
//   · 重新 unwrap（paint.unwrap_pack_remap，换密度）、换一个 UV map（paint.remap）：每张 face 一种颜色画满 → 之后 after 里归它的每个 texel 还是它的颜色（nearest、linear 都是）。
//   · 原来没有 uv 的 face：落到的 texel 清成空白。
//   · filter 不填 = 拒绝、文档不变；撤销一步回到之前（uv、像素）。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { IMAGE_MAPPING, readImageMapping, readyPaintImage } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { encodeDocToOra, paintingDataToEncodeDoc } from "../src/paint/kernel/src/backend/ora.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap", OTHER = "UVMap.001", DENSITY = 8;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
type Scene = { d: Document; api: APIRegistry };
const run = (s: Scene, call: ApiCall): unknown => s.api.runGesture([call])[0];
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const ownersOf = (d: Document, column = COL) => { const o = texelOwnersOf(d).of(ROOT, column); if (!o) throw new Error("no texel owners"); return o; };
const snapOwners = (d: Document) => { const o = texelOwnersOf(d).fromScratch(`${ROOT}/${COL}`); if (!o || typeof o === "string") throw new Error("no texel owners"); return o; };   // 做之前的样子：手上的那一份会原地补，要留着比的另算一份
const uvOf = (d: Document, column = COL): Float64Array => Float64Array.from(d.reader.table(ROOT, "corner")!.column(column) as Float64Array);

/** 每个图层的字节（照树上叶子的先后），整张画布。 */
function layersOf(d: Document): { width: number; height: number; layers: Uint8ClampedArray[] } {
  const p = paintingOf(d), k = p.kernel!, { width, height } = p.size()!, layers: Uint8ClampedArray[] = [];
  k.layerTree!.eachLeaf((l) => { layers.push(k.layerTiles.getRegion(l.id, 0, 0, width, height).slice()); });
  return { width, height, layers };
}

/** 根 = 一个 1 米见方的方块，开始画（每张面一个 chart）。 */
function scene(): Scene {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  const s = { d, api };
  run(s, { name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: DENSITY } });
  return s;
}

/** 存了、把图换成手搭的 ORA（宽 × 高，layers 层，每层的字节由 fill 给）、再开、解开。 */
async function reopenWith(s: Scene, width: number, height: number, fill: (layer: number) => Uint8ClampedArray, layers = 2): Promise<Scene> {
  const files = await savedFiles(s.d);
  const nodes = Array.from({ length: layers }, (_, i) => ({ id: i + 1, name: `L${i}`, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: width, h: height }, bytes: fill(i) } }));
  const ora = await encodeDocToOra(paintingDataToEncodeDoc({ width, height, activeId: 1, referenceLayerId: null, nodes }), { warn: () => {}, whenNoMergedImage: "write-transparent-placeholder" } as never);
  const bytes = ora instanceof Uint8Array ? ora : new Uint8Array(await (ora as Blob).arrayBuffer());
  const key = [...files.keys()].find((k) => k.includes(IMAGE) && k.endsWith(".ora"));
  if (!key) throw new Error(`no file for the image among ${[...files.keys()].join(", ")}`);
  files.set(key, bytes);
  const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (b: Uint8Array) => new Painting(b, scriptPaintingOpts(graphics)) } });
  eq(door.blocking.length + door.droppable.length, 0, "再开：不挡");
  const d = withGeometryReadings((await door.open()).document as Document);
  await readyPaintImage(d.reader, IMAGE as Guid);
  return { d, api: new APIRegistry(d, PRODUCT_API_MODULES) };
}
/** 每个 texel 的值由坐标和层号算出来（不透明，层和层不一样）。 */
const coords = (width: number, height: number) => (layer: number): Uint8ClampedArray => {
  const b = new Uint8ClampedArray(4 * width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const o = 4 * (y * width + x); b[o] = (x * 7 + layer * 40) & 255; b[o + 1] = (y * 11 + layer * 90) & 255; b[o + 2] = (x * y + layer * 13) & 255; b[o + 3] = layer === 0 ? 255 : 128 + ((x + y) & 63); }
  return b;
};
/** 一张 face 的颜色（照它的头一张最后的面的行号；不透明）。 */
const colorOf = (face: number, layer: number): [number, number, number, number] => [(40 + face * 37) & 255, (200 - face * 29 + layer * 50) & 255, (90 + face * 53) & 255, 255];
/** 每张 face 一种颜色画满它在 column 里归它的 texel；没人的 texel 是一种不会出现的颜色。 */
const perFace = (d: Document, width: number, height: number, column = COL) => (layer: number): Uint8ClampedArray => {
  const o = ownersOf(d, column), b = new Uint8ClampedArray(4 * width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = x < o.width && y < o.height ? o.owner[y * o.width + x] : -1;
    b.set(p < 0 ? [1, 2, 3, 255] : colorOf(o.blockFaces[p][0], layer), 4 * (y * width + x));
  }
  return b;
};
/** after 里每个归给 face 的 texel 是这张 face 的颜色（每个图层）。交回查了几格。 */
function checkPerFace(d: Document, what: string, column = COL): number {
  const o = ownersOf(d, column), { width, layers } = layersOf(d);
  let n = 0;
  layers.forEach((L, layer) => {
    for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
      const p = o.owner[y * o.width + x];
      if (p < 0) continue;
      const want = colorOf(o.blockFaces[p][0], layer), at = 4 * (y * width + x);
      for (let c = 0; c < 4; c++) if (L[at + c] !== want[c]) { assert(false, `${what}：图层 ${layer} texel (${x}, ${y}) 通道 ${c} = ${L[at + c]}，这张 face 的颜色 ${want[c]}`); return; }
      n++;
    }
  });
  return n;
}

describe("绘制工单第 16 刀：重排 atlas（paint.pack_remap）", () => {
  it("每张 face 只平移整数个 texel；after 里归它的每个 texel、每个图层 = before 里减掉位移的那一格，逐字节；别的 texel 不动；撤销一步回到之前", async () => {
    const s0 = scene(), o0 = ownersOf(s0.d), W = o0.width + 6, H = o0.height + 6;
    const s = await reopenWith(s0, W, H, coords(W, H));
    // 让 face 有地方可挪：先用 uv.unwrap（只动 uv、不搬画）把几张面摊回左上角，再 paint.pack_remap 它们——它们只会平移整数个 texel，
    //   搬的是摊回去之后那一刻的画（和 uv 对不对得上不要紧：这里只查「after 的每一格 = before 里减掉位移的那一格」）。
    for (const [unwrap, faces] of [[Int32Array.of(5), Int32Array.of(5)], [Int32Array.of(3, 4, 5), undefined]] as const) {
      run(s, { name: "uv.unwrap", args: { asset: ROOT, uv_map: COL, faces: unwrap, method: "per_face", texel_density: DENSITY } });
      const before = layersOf(s.d), uvBefore = uvOf(s.d), ob = snapOwners(s.d);
      const out = run(s, { name: "paint.pack_remap", args: { asset: ROOT, uv_map: COL, ...(faces ? { faces } : {}) } }) as { copied: number; resampled: number; cleared: number } | undefined;
      assert(out !== undefined, `做了（${said(s)}）`);
      eq(out!.resampled, 0, "没有重采样"); eq(out!.cleared, 0, "没有清");
      const after = layersOf(s.d), uvAfter = uvOf(s.d), o = ownersOf(s.d);
      // 每张面的位移（存着的面 = 最后那一份的面：没有修改器）
      const shift = new Map<number, [number, number]>();
      o.blockFaces.forEach((fs) => { for (const f of fs) shift.set(f, [0, 0]); });
      o.blockFaces.forEach((fs, p) => { const P = o.polygonOn(fs[0])!;
        // 这一块多边形在 before 里是哪一块：同一张面
        const f = o.blockFaces[p][0], q = ob.blockFaces.findIndex((fs) => fs.includes(f));
        const Q = ob.polygonOn(ob.blockFaces[q][0])!;
        const dx = P[0] - Q[0], dy = P[1] - Q[1];
        assert(Number.isInteger(dx) && Number.isInteger(dy), `面 ${f} 的位移是整数（${dx}, ${dy}）`);
        for (let i = 0; i < P.length; i += 2) assert(P[i] - Q[i] === dx && P[i + 1] - Q[i + 1] === dy, `面 ${f} 整个平移`);
        shift.set(f, [dx, dy]);
      });
      let moved = 0;
      shift.forEach(([dx, dy]) => { if (dx || dy) moved++; });
      eq(out!.copied, moved, "交回的原样拷贝数 = 挪了的面数");
      assert(moved > 0, "有面挪了");
      const written = new Set<number>();
      after.layers.forEach((L, layer) => {
        const B = before.layers[layer];
        for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
          const p = o.owner[y * o.width + x];
          if (p < 0) continue;
          const [dx, dy] = shift.get(o.blockFaces[p][0])!;
          if (!dx && !dy) continue;
          const a = 4 * (y * after.width + x), b = 4 * ((y - dy) * before.width + (x - dx));
          for (let c = 0; c < 4; c++) if (L[a + c] !== B[b + c]) { assert(false, `图层 ${layer} texel (${x}, ${y}) ← (${x - dx}, ${y - dy}) 通道 ${c}：${L[a + c]} ≠ ${B[b + c]}`); return; }
          written.add(y * after.width + x);
        }
        for (let i = 0; i < B.length / 4; i++) if (!written.has(i)) for (let c = 0; c < 4; c++) if (L[4 * i + c] !== B[4 * i + c]) { assert(false, `图层 ${layer} 没归给挪了的面的 texel ${i} 变了`); return; }
      });
      eq(s.d.undo(), true);
      const back = layersOf(s.d);
      back.layers.forEach((L, i) => eq(JSON.stringify(Array.from(L)) === JSON.stringify(Array.from(before.layers[i])), true, `撤销：图层 ${i} 回到之前`));
      eq(JSON.stringify(Array.from(uvOf(s.d))), JSON.stringify(Array.from(uvBefore)), "撤销：uv 回到之前");
      eq(s.d.redo(), true);
      eq(JSON.stringify(Array.from(uvOf(s.d))), JSON.stringify(Array.from(uvAfter)), "重做：uv");
    }
  });
});

describe("绘制工单第 16 刀：重新 unwrap（paint.unwrap_pack_remap）、换一个 UV map（paint.remap）", () => {
  for (const filter of ["nearest", "linear"] as const) {
    it(`换密度重新 unwrap（filter ${filter}）：画还在原来的 face 上——after 里归每张 face 的 texel、每个图层都是它的颜色；图长大`, async () => {
      const s0 = scene(), o0 = ownersOf(s0.d);
      const s = await reopenWith(s0, o0.width, o0.height, perFace(s0.d, o0.width, o0.height));
      const out = run(s, { name: "paint.unwrap_pack_remap", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(0, 1, 2, 3, 4, 5), texel_density: DENSITY * 2, filter } }) as { copied: number; resampled: number; cleared: number } | undefined;
      assert(out !== undefined, `做了（${said(s)}）`);
      eq(out!.resampled, 6, "六张面都重采样"); eq(out!.cleared, 0);
      const o = ownersOf(s.d), size = paintingOf(s.d).size()!;
      assert(o.width > o0.width && size.width >= o.width && size.height >= o.height, `图长到这一列占着的范围（${size.width} × ${size.height}，范围 ${o.width} × ${o.height}）`);
      assert(checkPerFace(s.d, `重新 unwrap（${filter}）`) > 0, "查到了格");
    });
    it(`paint.remap 换到另一个 UV map（filter ${filter}）：每张 face 的颜色跟到新的 UV map 上；image_mapping 那一行改写成新的；两个 UV map 都不变`, async () => {
      const s0 = scene(), o0 = ownersOf(s0.d);
      const s = await reopenWith(s0, o0.width, o0.height, perFace(s0.d, o0.width, o0.height));
      run(s, { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: OTHER, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } });
      run(s, { name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: OTHER, method: "per_face", texel_density: DENSITY * 3 } });
      const a = uvOf(s.d, COL), b = uvOf(s.d, OTHER);
      const out = run(s, { name: "paint.remap", args: { asset: ROOT, uv_map: COL, to_uv_map: OTHER, filter } }) as { resampled: number } | undefined;
      assert(out !== undefined, `做了（${said(s)}）`);
      eq(out!.resampled, 6);
      eq(JSON.stringify(readImageMapping((s.d.reader.find(ROOT, []) as Record<string, unknown>)[IMAGE_MAPPING])), JSON.stringify([{ name: "color", uv: OTHER, image: IMAGE }]), "那一行改写成新的 UV map");
      eq(JSON.stringify(Array.from(uvOf(s.d, COL))), JSON.stringify(Array.from(a))); eq(JSON.stringify(Array.from(uvOf(s.d, OTHER))), JSON.stringify(Array.from(b)));
      assert(checkPerFace(s.d, `remap（${filter}）`, OTHER) > 0, "查到了格");
      eq(s.d.undo(), true);
      eq(JSON.stringify(readImageMapping((s.d.reader.find(ROOT, []) as Record<string, unknown>)[IMAGE_MAPPING])), JSON.stringify([{ name: "color", uv: COL, image: IMAGE }]), "撤销：那一行回到原来的");
    });
  }
  it("原来没有 uv 的 face 落到的 texel 清成空白（画布上本来满是别的颜色）", async () => {
    const s0 = scene(), o0 = ownersOf(s0.d), W = o0.width * 3, H = o0.height * 3;
    const s = await reopenWith(s0, W, H, coords(W, H));
    run(s, { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [3, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });
    const before = layersOf(s.d);
    const out = run(s, { name: "paint.unwrap_pack_remap", args: { asset: ROOT, uv_map: COL, filter: "nearest" } }) as { copied: number; resampled: number; cleared: number } | undefined;
    assert(out !== undefined, `做了（${said(s)}）`);
    eq(out!.cleared, 6, "新方块的六张面"); eq(out!.resampled, 0); eq(out!.copied, 0);
    const o = ownersOf(s.d), after = layersOf(s.d);
    let cleared = 0;
    after.layers.forEach((L, layer) => {
      for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
        const p = o.owner[y * o.width + x], at = 4 * (y * after.width + x);
        if (p >= 0 && o.blockFaces[p][0] >= 6) { for (let c = 0; c < 4; c++) if (L[at + c] !== 0) { assert(false, `图层 ${layer} 新面的 texel (${x}, ${y}) 没清`); return; } cleared++; }
        else if (x < before.width && y < before.height) { const bt = 4 * (y * before.width + x); for (let c = 0; c < 4; c++) if (L[at + c] !== before.layers[layer][bt + c]) { assert(false, `图层 ${layer} 别的 texel (${x}, ${y}) 变了`); return; } }
      }
    });
    assert(cleared > 0, "清了格");
  });
});

describe("绘制工单第 16 刀：filter 必须填", () => {
  it("paint.remap、paint.unwrap_pack_remap 不填 filter = 不做，文档不变；填别的 = filterNotRight；paint.pack_remap 没有 filter 这个参数", async () => {
    const s = scene();
    run(s, { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: OTHER, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } });
    run(s, { name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: OTHER, method: "per_face", texel_density: DENSITY } });
    const look = (): string => JSON.stringify([(s.d.reader.find(ROOT, []) as Record<string, unknown>)[IMAGE_MAPPING], Array.from(uvOf(s.d)), Array.from(layersOf(s.d).layers[0])]);
    const was = look();
    eq(run(s, { name: "paint.remap", args: { asset: ROOT, uv_map: COL, to_uv_map: OTHER } } as never), undefined, "remap 没填 filter");
    eq(run(s, { name: "paint.unwrap_pack_remap", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(0), texel_density: DENSITY * 2 } } as never), undefined, "unwrap_pack_remap 没填 filter");
    eq(look(), was, "文档不变");
    eq(run(s, { name: "paint.remap", args: { asset: ROOT, uv_map: COL, to_uv_map: OTHER, filter: "cubic" } }), undefined); eq(said(s), "filterNotRight");
    eq(run(s, { name: "paint.pack_remap", args: { asset: ROOT, uv_map: COL, filter: "nearest" } } as never), undefined, "pack_remap 多给 filter = 参数不对");
    eq(look(), was, "文档不变");
  });
});
