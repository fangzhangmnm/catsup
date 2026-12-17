// test/paint-29-receive-repack.test.ts —— 绘制工单第 29 刀的验收：auto uv 收下搬来的 chart（auto_uv.receive）；全部重排压紧、画跟着走、画布裁小（paint.repack）。
// created 2026-12-13 by Claude Opus 5.5。Node，画画内核自带的软件的显卡接口；对照都是算出来的（照 test/paint-16-remap.test.ts 的搭法）：
//   · 收下：点名的面只平移整数个 texel、形状不变；没点名的面一个数都不变；收下之后 chart 的块两两之间隔着 margin；点名里没有 uv 的面照旧没有 uv（尽量懒）。
//   · 手动的 UV map：收下不做、说 uvPolicyManual。
//   · 重排：每张面整数平移；after 里归它的每个 texel、每个图层 = before 里减掉位移的那一格，逐字节；画布 = 新的范围（「每一格归谁」的宽高）；撤销一步回到之前（uv、像素、画布大小）。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { readyPaintImage } from "../src/systems/paint/index.ts";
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

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap", DENSITY = 8, MARGIN = 1;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
type Scene = { d: Document; api: APIRegistry };
const run = (s: Scene, call: ApiCall): unknown => s.api.runGesture([call])[0];
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const ownersOf = (d: Document) => { const o = texelOwnersOf(d).of(ROOT, COL); if (!o) throw new Error("no texel owners"); return o; };
const snapOwners = (d: Document) => { const o = texelOwnersOf(d).fromScratch(`${ROOT}/${COL}`); if (!o || typeof o === "string") throw new Error("no texel owners"); return o; };   // 做之前的样子：手上的那一份会原地补，要留着比的另算一份
const uvOf = (d: Document): Float64Array => Float64Array.from(d.reader.table(ROOT, "corner")!.column(COL) as Float64Array);
const J = (x: unknown): string => JSON.stringify(x, (_k, v) => (v instanceof Float64Array || v instanceof Int32Array || v instanceof Uint8ClampedArray ? Array.from(v) : v));

/** 第 f 张面的角（照圈的先后）。 */
function ringOf(d: Document, f: number): number[] {
  const fc = d.reader.table(ROOT, "face")!.column("corner") as Int32Array, cn = d.reader.table(ROOT, "corner")!.column("next") as Int32Array, out: number[] = [];
  for (let c0 = fc[f], c = c0; ; ) { out.push(c); c = cn[c]; if (c === c0) break; }
  return out;
}
/** 第 f 张面在 uv 里的角 [u0, v0, u1, v1, …]。 */
const polyOf = (d: Document, uv: Float64Array, f: number): number[] => ringOf(d, f).flatMap((c) => [uv[2 * c], uv[2 * c + 1]]);
/** 块 = 包围盒往外取整（和小库 uv-packing 同一个）。 */
function blockOf(P: readonly number[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  return [Math.floor(x0), Math.floor(y0), Math.max(Math.ceil(x1), Math.floor(x0) + 1), Math.max(Math.ceil(y1), Math.floor(y0) + 1)];
}
/** 两块之间至少隔 gap 格。 */
const apart = (a: number[], b: number[], gap: number): boolean => a[2] + gap <= b[0] || b[2] + gap <= a[0] || a[3] + gap <= b[1] || b[3] + gap <= a[1];

function layersOf(d: Document): { width: number; height: number; layers: Uint8ClampedArray[] } {
  const p = paintingOf(d), k = p.kernel!, { width, height } = p.size()!, layers: Uint8ClampedArray[] = [];
  k.layerTree!.eachLeaf((l) => { layers.push(k.layerTiles.getRegion(l.id, 0, 0, width, height).slice()); });
  return { width, height, layers };
}

/** 根 = 一个 1 米见方的方块，开始画（每张面一个 chart，条目里 margin = 1）。 */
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

/** 存了、把图换成手搭的 ORA（宽 × 高，两层，每层的字节由 fill 给）、再开、解开。 */
async function reopenWith(s: Scene, width: number, height: number, fill: (layer: number) => Uint8ClampedArray): Promise<Scene> {
  const files = await savedFiles(s.d);
  const nodes = [0, 1].map((i) => ({ id: i + 1, name: `L${i}`, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: width, h: height }, bytes: fill(i) } }));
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
const coords = (width: number, height: number) => (layer: number): Uint8ClampedArray => {
  const b = new Uint8ClampedArray(4 * width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const o = 4 * (y * width + x); b[o] = (x * 7 + layer * 40) & 255; b[o + 1] = (y * 11 + layer * 90) & 255; b[o + 2] = (x * y + layer * 13) & 255; b[o + 3] = layer === 0 ? 255 : 128 + ((x + y) & 63); }
  return b;
};

describe("绘制工单第 29 刀：auto uv 收下搬来的 chart（auto_uv.receive）", () => {
  it("点名的面只平移整数个 texel、形状不变；没点名的一个数都不变；收下之后块两两隔着 margin", () => {
    const s = scene(), faces = [0, 1, 2, 3, 4, 5];
    // 面 3、4 摊回左上角 = 和别的 chart 叠着（像从别的定义带着那边的 uv 搬来）
    run(s, { name: "uv.unwrap", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(3, 4), method: "per_face", texel_density: DENSITY } });
    const before = uvOf(s.d);
    const out = run(s, { name: "auto_uv.receive", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(3, 4) } }) as { moved: number[]; left: number[] } | undefined;
    assert(out !== undefined, `做了（${said(s)}）`);
    eq(J(out!.left), "[]", "点名的都有 uv");
    const after = uvOf(s.d);
    for (const f of faces) {
      const A = polyOf(s.d, after, f), B = polyOf(s.d, before, f);
      if (f !== 3 && f !== 4) { eq(J(A), J(B), `没点名的面 ${f} 不变`); continue; }
      const dx = A[0] - B[0], dy = A[1] - B[1];
      assert(Number.isInteger(dx) && Number.isInteger(dy), `面 ${f} 的位移是整数（${dx}, ${dy}）`);
      for (let i = 0; i < A.length; i += 2) assert(A[i] - B[i] === dx && A[i + 1] - B[i + 1] === dy, `面 ${f} 整个平移`);
    }
    const blocks = faces.map((f) => blockOf(polyOf(s.d, after, f)));
    for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) assert(apart(blocks[i], blocks[j], MARGIN), `面 ${faces[i]}、${faces[j]} 的块隔着 ${MARGIN} 格：${J(blocks[i])} ${J(blocks[j])}`);
    eq(s.d.undo(), true); eq(J(uvOf(s.d)), J(before), "撤销：uv 回到之前");
  });

  it("点名里没有 uv 的面照旧没有 uv（尽量懒：等第一笔画到再铺），交回在 left 里", () => {
    const s = scene(), ring = ringOf(s.d, 5);
    // 没有 uv = 一圈角挤在一点上（围着的面积是 0；问小库 place-on-canvas）
    run(s, { name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from(ring), values: Float64Array.from(ring.flatMap(() => [3, 3])) } });
    eq(said(s), "", "挤到一点上：写进去了");
    const before = uvOf(s.d);
    const out = run(s, { name: "auto_uv.receive", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(5) } }) as { moved: number[]; left: number[] } | undefined;
    assert(out !== undefined, `做了（${said(s)}）`);
    eq(J(out), J({ moved: [], shifts: [], left: [5] }));
    eq(J(uvOf(s.d)), J(before), "uv 一个数都不变");
  });

  it("手动的 UV map：收下不做、说 uvPolicyManual；没有条目的：uvPolicyNotAssigned", () => {
    const s = scene();
    run(s, { name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "manual" } });
    eq(run(s, { name: "auto_uv.receive", args: { asset: ROOT, uv_map: COL, faces: Int32Array.of(0) } }), undefined); eq(said(s), "uvPolicyManual");
    run(s, { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "Other", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } });
    eq(run(s, { name: "auto_uv.receive", args: { asset: ROOT, uv_map: "Other", faces: Int32Array.of(0) } }), undefined); eq(said(s), "uvPolicyNotAssigned");
  });
});

describe("绘制工单第 29 刀：全部重排压紧（paint.repack）", () => {
  it("每张面整数平移；归它的每个 texel、每个图层 = before 里减掉位移的那一格，逐字节；画布裁到新的范围；撤销一步回到之前", async () => {
    const s0 = scene();
    // 弄松：面 5 整个往右挪 20 格（整数），atlas 右边空出一大块
    const ring = ringOf(s0.d, 5), uv0 = uvOf(s0.d);
    run(s0, { name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from(ring), values: Float64Array.from(ring.flatMap((c) => [uv0[2 * c] + 20, uv0[2 * c + 1]])) } });
    eq(said(s0), "", "挪面 5：写进去了");
    const o0 = ownersOf(s0.d), W = o0.width + 5, H = o0.height + 5;
    const s = await reopenWith(s0, W, H, coords(W, H));
    const before = layersOf(s.d), uvBefore = uvOf(s.d), ob = snapOwners(s.d);
    const out = run(s, { name: "paint.repack", args: { asset: ROOT, uv_map: COL } }) as { copied: number; resampled: number; cleared: number; width: number; height: number } | undefined;
    assert(out !== undefined, `做了（${said(s)}）`);
    eq(out!.resampled, 0, "没有重采样"); eq(out!.cleared, 0, "没有清");
    const after = layersOf(s.d), o = ownersOf(s.d);
    eq(J([after.width, after.height]), J([o.width, o.height]), "画布 = 新的范围");
    eq(J([out!.width, out!.height]), J([o.width, o.height]), "交回的宽高 = 新的范围");
    assert(after.width < W && after.height < H, `画布裁小了（${W} × ${H} → ${after.width} × ${after.height}）`);
    let moved = 0;
    after.layers.forEach((L, layer) => {
      const B = before.layers[layer];
      o.blockFaces.forEach((fs, p) => { const P = o.polygonOn(fs[0])!;
        const f = o.blockFaces[p][0], Q = ob.polygonOn(ob.blockFaces[ob.blockFaces.findIndex((fs) => fs.includes(f))][0])!;
        const dx = P[0] - Q[0], dy = P[1] - Q[1];
        assert(Number.isInteger(dx) && Number.isInteger(dy), `面 ${f} 的位移是整数（${dx}, ${dy}）`);
        if (layer === 0 && (dx || dy)) moved++;
        for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
          if (o.owner[y * o.width + x] !== p) continue;
          const a = 4 * (y * after.width + x), b = 4 * ((y - dy) * before.width + (x - dx));
          for (let c = 0; c < 4; c++) if (L[a + c] !== B[b + c]) { assert(false, `图层 ${layer} texel (${x}, ${y}) ← (${x - dx}, ${y - dy}) 通道 ${c}：${L[a + c]} ≠ ${B[b + c]}`); return; }
        }
      });
    });
    assert(moved > 0, "有面挪了");
    eq(out!.copied, moved, "交回的原样拷贝数 = 挪了的面数");
    eq(s.d.undo(), true);
    const back = layersOf(s.d);
    eq(J([back.width, back.height]), J([W, H]), "撤销：画布大小回到之前");
    back.layers.forEach((L, i) => eq(J(L) === J(before.layers[i]), true, `撤销：图层 ${i} 回到之前`));
    eq(J(uvOf(s.d)), J(uvBefore), "撤销：uv 回到之前");
  });

  it("手动的 UV map：不做、说 uvPolicyManual，文档不变", () => {
    const s = scene();
    run(s, { name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "manual" } });
    const was = J([uvOf(s.d), paintingOf(s.d).size()]);
    eq(run(s, { name: "paint.repack", args: { asset: ROOT, uv_map: COL } }), undefined); eq(said(s), "uvPolicyManual");
    eq(J([uvOf(s.d), paintingOf(s.d).size()]), was, "文档不变");
  });
});
