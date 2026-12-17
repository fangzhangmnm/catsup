// test/paint-11-paint-system.test.ts —— 绘制工单第 11 刀的验收：脚本里能开始画、画一笔、撤销、存了再开；mirror、细分开着也对。
// created 2026-12-10 by Claude Fable 5.2。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是算出来的：
//   · 一笔落下去的每一格 = 笨办法（把画布上每一格的每个主人面上的空间位置都交给小库 tip-coverage）算出来的吃多少，四舍五入到 8 位。
//     命令里只取笔尖附近的格；笨办法取全部的格。两边一样 = 「附近」没有漏格。
//   · 撤销 = 回到之前（图、property、列、像素）；重做 = 和做完那一刻逐字节一样；存了再开 = 像素逐字节一样。
//   · mirror：在一点画和在它镜过去的那一点画，落下的像素一样。
// 替掉第 7 刀探路时写的 test/paint-7-stall.test.ts（那条路现在做在画的包装和绘制系统里）。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall, ApiCommandMap } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { IMAGE_MAPPING, openPaintImagePixels, readImageMapping, readyPaintImage, type ImagePixels } from "../src/systems/paint/index.ts";
import { DEFAULT_PACK_MARGIN, UV_POLICY } from "../src/systems/auto-uv/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { sampleOnPolygon } from "../src/derived-data/texel-owners/index.ts";
import { finalTriMeshOf, texelOwnersOf } from "../src/derived-data/of-document.ts";
import type { DerivedTriMesh } from "../src/derived-data/tri-mesh/index.ts";
import { texelInTriangle } from "../src/systems/paint/reads.ts";
import { seeded } from "./step-participant-contract.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
import { TIP_STRIDE, type TipShape } from "../src/utilities/tip-coverage/index.ts";
import { tipCoverage } from "./tip-coverage-kit.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), MOD = gid(3), COL = "UVMap", DENSITY = 48;
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
const SOFT: TipShape = { hardness: 0.5, accumulate: "max", pixel: false };
const BRUSH: ApiCommandMap["paint.stroke"]["brush"] = { color: [0.9, 0.35, 0.2], hardness: 0.5, accumulate: "max" };

type Scene = { d: Document; api: APIRegistry };
/** 根 = 一个 1 米见方的方块。 */
function scene(): Scene {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  return { d, api };
}
const run = (s: Scene, call: ApiCall): unknown => s.api.runGesture([call])[0];
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");
const start = (s: Scene, more: Partial<ApiCommandMap["paint.add_image"]> = {}): unknown => s.api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: DENSITY, ...more } }, { name: "paint.set_background", args: { asset: ROOT, visible: false } }])[0];   // 背景关掉（绘制工单第 61 刀：新建的画带白色的背景）：这份测试看的是图层的像素，没画的地方要是透明的
const stroke = (s: Scene, tips: Float64Array, brush: ApiCommandMap["paint.stroke"]["brush"] = BRUSH): number => ((run(s, { name: "paint.stroke", args: { asset: ROOT, tips, brush } }) as { cells: number } | undefined)?.cells ?? -1);
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const pictureOf = (d: Document): { width: number; height: number; rgba: Uint8Array } => { const p = paintingOf(d).picture(); if (!p) throw new Error("no picture"); return { width: p.width, height: p.height, rgba: p.rgba.slice() }; };
const propertyOf = (d: Document, key: string): string => JSON.stringify((d.reader.find(ROOT, []) as Record<string, unknown>)[key] ?? null);
const same = (a: ArrayLike<number>, b: ArrayLike<number>, what: string): void => {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { assert(false, `${what}：第 ${i >> 2} 格通道 ${i & 3}：${a[i]} ≠ ${b[i]}`); return; }
};
const owners = (d: Document) => { const o = texelOwnersOf(d).of(ROOT, COL); if (!o) throw new Error("no texel owners"); return o; };
/** 画布上第 k 块多边形中间那一点在它头一个主人面上的空间位置。 */
function pointOn(d: Document, k: number, which = 0): [number, number, number] {
  const o = owners(d), poly = o.polygonOn(o.blockFaces[k][0])!;
  let u = 0, v = 0;
  for (let i = 0; i < poly.length; i += 2) { u += poly[i]; v += poly[i + 1]; }
  const at = o.positionOn(o.blockFaces[k][which], u / (poly.length / 2), v / (poly.length / 2));
  if (!at) throw new Error("no position");
  return [at[0], at[1], at[2]];
}
const tipsAt = (points: readonly (readonly number[])[], radius: number, flow = 1): Float64Array => { const t = new Float64Array(points.length * TIP_STRIDE); points.forEach((p, i) => t.set([p[0], p[1], p[2], radius, flow], i * TIP_STRIDE)); return t; };
/** 笨办法：画布上每一格，归它的那一块里够得着的每张小面的取样点的空间位置都交给小库。交回每一格吃多少（照格的编号）。 */
function brute(d: Document, tips: Float64Array, shape: TipShape): Map<number, number> {
  const o = owners(d), cell: number[] = [], position: number[] = [], ids: number[] = [];
  for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
    const p = o.owner[y * o.width + x];
    if (p < 0) continue;
    let any = false;
    for (const f of o.blockFaces[p]) { const at = sampleOnPolygon(o.polygonOn(f)!, x, y), w = at && o.positionOn(f, at[0], at[1]); if (w) { cell.push(x, y); position.push(w[0], w[1], w[2]); any = true; } }
    if (any) ids.push(y * o.width + x);
  }
  const got = tipCoverage({ count: cell.length / 2, cell: Int32Array.from(cell), position: Float64Array.from(position) }, tips, shape), out = new Map<number, number>();
  ids.forEach((id, i) => { if (got[i] > 0) out.set(id, got[i]); });
  return out;
}
/** 空白的画上落了一笔之后：每一格的不透明度 = 笨办法的吃多少四舍五入到 8 位；没吃到的格是空的。交回吃到几格。 */
function checkAgainstBrute(d: Document, tips: Float64Array, shape: TipShape, what: string): number {
  const want = brute(d, tips, shape), pic = pictureOf(d), o = owners(d);
  let eaten = 0;
  for (let y = 0; y < pic.height; y++) for (let x = 0; x < pic.width; x++) {
    const a = pic.rgba[4 * (y * pic.width + x) + 3], w = x < o.width && y < o.height ? Math.round((want.get(y * o.width + x) ?? 0) * 255) : 0;
    if (a !== w) { assert(false, `${what}：格 (${x}, ${y}) 的不透明度 ${a}，笨办法 ${w}`); return eaten; }
    if (a > 0) eaten++;
  }
  return eaten;
}

describe("绘制工单第 11 刀：开始画", () => {
  it("paint.add_image：建列、铺、记方法和密度、建图、image_mapping 写上归属的引用；图一开始 = 这一列占着的范围；撤销回到之前", () => {
    const s = scene(), before = { mapping: propertyOf(s.d, IMAGE_MAPPING), layout: propertyOf(s.d, UV_POLICY) };
    const out = start(s) as { image: string; uv: string; width: number; height: number };
    eq(out.uv, COL); eq(out.image, IMAGE);
    const o = owners(s.d);
    eq(out.width, o.width); eq(out.height, o.height);
    assert(o.blockFaces.length === 6, `六张面都有位置（${o.blockFaces.length}）`);
    eq(propertyOf(s.d, UV_POLICY), JSON.stringify({ items: { [COL]: { unwrap: { method: "per_face", texel_density: DENSITY }, pack: { margin: DEFAULT_PACK_MARGIN } } } }));
    eq(JSON.stringify(readImageMapping((s.d.reader.find(ROOT, []) as Record<string, unknown>)[IMAGE_MAPPING])), JSON.stringify([{ name: "color", uv: COL, image: IMAGE }]));
    eq(JSON.stringify(s.d.dependency.ownedBy(IMAGE as Guid).map((x) => x.guid)), JSON.stringify([ROOT]), "图归这个定义");
    const p = paintingOf(s.d);
    eq(p.state, "unfolded"); eq(JSON.stringify(p.size()), JSON.stringify({ width: o.width, height: o.height }));
    assert(pictureOf(s.d).rgba.every((v) => v === 0), "一开始是空白的");
    eq(s.d.undo(), true);
    eq(s.d.reader.has(IMAGE as Guid), false, "撤销：图没了");
    eq(propertyOf(s.d, IMAGE_MAPPING), before.mapping); eq(propertyOf(s.d, UV_POLICY), before.layout);
    eq(s.d.reader.table(ROOT, "corner")!.columns().some((c) => c.name === COL), false, "撤销：列没了");
  });
  it("这一行已经有图 = 不做，说 semanticTaken；方法给 manual = 一张不铺，图 1 × 1", () => {
    const s = scene();
    start(s);
    eq(run(s, { name: "paint.add_image", args: { asset: ROOT, new_image: gid(9), texel_density: DENSITY } }), undefined); eq(said(s), "semanticTaken");
    const m = scene();
    const out = start(m, { method: "manual" }) as { width: number; height: number };
    eq(out.width, 1); eq(out.height, 1);
    eq(propertyOf(m.d, UV_POLICY), JSON.stringify({ items: { [COL]: { unwrap: { method: "manual", texel_density: DENSITY }, pack: { margin: DEFAULT_PACK_MARGIN } } } }));
  });
});

describe("绘制工单第 11 刀：一笔", () => {
  it("落下去的每一格 = 笨办法算的；撤销回到空白，重做逐字节一样；连着两笔各是一步", () => {
    const s = scene();
    start(s);
    const a = pointOn(s.d, 0), tips = tipsAt([a, [a[0] + 0.05, a[1] + 0.05, a[2] + 0.05]], 0.22, 0.8);
    const cells = stroke(s, tips);
    const eaten = checkAgainstBrute(s.d, tips, SOFT, "第一笔");
    assert(eaten > 100, `吃到 ${eaten} 格`); eq(cells, eaten, "命令交回的格数");
    const one = pictureOf(s.d).rgba;
    const b = pointOn(s.d, 3);
    assert(stroke(s, tipsAt([b], 0.3)) > 0, "第二笔");
    const two = pictureOf(s.d).rgba;
    assert(one.some((v, i) => v !== two[i]), "第二笔真的改了画");
    eq(s.d.undo(), true); same(pictureOf(s.d).rgba, one, "撤一步 = 第一笔之后");
    eq(s.d.undo(), true); assert(pictureOf(s.d).rgba.every((v) => v === 0), "再撤一步 = 空白");
    eq(s.d.redo(), true); same(pictureOf(s.d).rgba, one, "重做一步");
    eq(s.d.redo(), true); same(pictureOf(s.d).rgba, two, "重做两步");
  });
  it("像素笔：一格要么吃满要么不吃；橡皮：擦到的格变淡，没擦到的不变", () => {
    const s = scene();
    start(s);
    const a = pointOn(s.d, 1), tips = tipsAt([a], 0.25);
    stroke(s, tips, { ...BRUSH, pixel: true });
    assert(checkAgainstBrute(s.d, tips, { ...SOFT, pixel: true }, "像素笔") > 50, "像素笔吃到格");
    const before = pictureOf(s.d).rgba;
    assert(before.every((v, i) => (i & 3) !== 3 || v === 0 || v === 255), "像素笔：不透明度只有 0 和 255");
    const rub = tipsAt([a], 0.1), want = brute(s.d, rub, SOFT);
    stroke(s, rub, { ...BRUSH, erase: true });
    const after = pictureOf(s.d).rgba, o = owners(s.d);
    let less = 0;
    for (let i = 0; i < o.width * o.height; i++) {
      if (!want.has(i)) { eq(after[4 * i + 3], before[4 * i + 3], `没擦到的格 ${i}`); continue; }
      if (after[4 * i + 3] < before[4 * i + 3]) less++;
    }
    assert(less > 10, `擦淡了 ${less} 格`);
  });
  it("笔碰到没有位置的面：自动的列当步铺、清新面落到的格、画布不够就长大；手动的列不铺、说一句", () => {
    const s = scene();
    start(s);
    const size0 = paintingOf(s.d).size()!;
    stroke(s, tipsAt([pointOn(s.d, 0)], 0.2));
    const kept = pictureOf(s.d);
    // 另一个方块：新长出来的面在这一列上没有位置
    run(s, { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [3, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });
    eq(owners(s.d).blockFaces.filter((x) => x.length).length, 6, "新面还没有位置");
    const far = tipsAt([[3, 0, 0.5]], 0.6);
    const cells = stroke(s, far);
    assert(cells > 0, `新面上画到了（${cells} 格）`);
    assert(owners(s.d).blockFaces.length > 6, "碰到的新面铺上了");
    const size1 = paintingOf(s.d).size()!, o = owners(s.d);
    assert(size1.width >= o.width && size1.height >= o.height && (size1.width > size0.width || size1.height > size0.height), `画布长大了（${size0.width} x ${size0.height} → ${size1.width} x ${size1.height}）`);
    const pic = pictureOf(s.d);
    for (let y = 0; y < kept.height; y++) for (let x = 0; x < kept.width; x++) if (kept.rgba[4 * (y * kept.width + x) + 3] !== pic.rgba[4 * (y * pic.width + x) + 3]) { assert(false, `老面上的像素变了 (${x}, ${y})`); return; }
    eq(s.d.undo(), true);
    eq(JSON.stringify(paintingOf(s.d).size()), JSON.stringify(size0), "撤销：画布回到原来的大小");
    eq(owners(s.d).blockFaces.filter((x) => x.length).length, 6, "撤销：新面又没有位置了");
    same(pictureOf(s.d).rgba, kept.rgba, "撤销：像素回到那一笔之前");
    // 改成手动：不铺，说一句，一格不画
    run(s, { name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "manual" } });
    eq(stroke(s, far), 0); eq(said(s), "uvPolicyManual");
    eq(owners(s.d).blockFaces.filter((x) => x.length).length, 6, "手动的列上新面照旧没有位置");
  });
  it("这一行没有图、图还收着 = 不做，说一句", () => {
    const s = scene();
    eq(stroke(s, tipsAt([[0, 0, 0]], 0.2)), -1); eq(said(s), "semanticNotPainted");
  });
});

describe("绘制工单第 11 刀：mirror、细分开着", () => {
  it("mirror：一格有两个主人；在一点画和在它镜过去的那一点画，落下的像素一样；每一格 = 笨办法", () => {
    const pictureAfter = (flip: boolean): Uint8Array => {
      const s = scene();
      s.api.runGesture(addModifierCalls(ROOT, "mirror", MOD, { axis: "x" }, "positive"));
      start(s);
      const o = owners(s.d), k = o.blockFaces.findIndex((f) => f.length === 2);
      assert(k >= 0, "有一块多边形是两张面共用的");
      const p = pointOn(s.d, k, 0), q = pointOn(s.d, k, 1);
      assert(Math.abs(p[0] + q[0]) < 1e-9 && Math.abs(p[0]) > 1e-3, `两个主人面上的位置是镜过去的（${p[0]}, ${q[0]}）`);
      const tips = tipsAt([flip ? q : p], 0.18);
      stroke(s, tips);
      assert(checkAgainstBrute(s.d, tips, SOFT, flip ? "镜过去的那一点" : "这一点") > 30, "吃到格");
      return pictureOf(s.d).rgba;
    };
    same(pictureAfter(false), pictureAfter(true), "两边画出来一样");
  });
  it("细分：照最后那一份（光滑的那一份）画；笔碰到的没有位置的面回到存着的面去铺", () => {
    const s = scene();
    s.api.runGesture(addModifierCalls(ROOT, "subdivision", MOD, { levels: 2 }));
    start(s);
    const o = owners(s.d);
    eq(o.blockFaces.length, 6, "一块 = 存着的一张面"); eq(o.blockFaces[0].length, 16, "里面是它细分出来的十六张小面");
    const tips = tipsAt([pointOn(s.d, 0), pointOn(s.d, 5)], 0.15);
    stroke(s, tips);
    assert(checkAgainstBrute(s.d, tips, SOFT, "细分") > 30, "吃到格");
  });
});

describe("绘制返工工单第 13 刀：够得着就画（2026-12-16，Claude Opus 5.5）", () => {
  it("六张面的 UV 叠在一起、半格错开：在哪张面上的哪一点画，画面上那一点取的那一格就画上了（像素笔、圆笔）", () => {
    const s = scene();
    start(s);
    const t = s.d.reader.table(ROOT as Guid, "corner")!, uv = t.column(COL) as Float64Array, m = finalTriMeshOf(s.d, ROOT as Guid) as DerivedTriMesh, indices: number[] = [], values: number[] = [];
    for (let f = 0; f < m.faceRows; f++) {
      const cs = Array.from(m.ringCorner.subarray(m.ringStart[f], m.ringStart[f + 1])), u0 = Math.min(...cs.map((c) => uv[2 * c])), v0 = Math.min(...cs.map((c) => uv[2 * c + 1]));
      for (const c of cs) { indices.push(c); values.push(uv[2 * c] - u0 + 3.5 * f + 0.25, uv[2 * c + 1] - v0 + 5.5 * f + 0.5); }
    }
    run(s, { name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices, values: Float64Array.from(values) } });
    const o = owners(s.d), rnd = seeded(13);
    let notOwner = 0;
    for (let k = 0; k < 60; k++) {
      const f = k % m.faceRows, tri = m.triStart[f] + Math.floor(rnd() * m.triCount[f]), a = rnd(), b = rnd() * (1 - a);
      const js = [0, 1, 2].map((i) => m.ringStart[f] + m.tri[3 * tri + i]), cs = js.map((j) => m.ringCorner[j]), P = js.map((j) => 3 * m.ringPoint[j]);
      const at = [0, 1, 2].map((i) => m.position[P[0] + i] * (1 - a - b) + m.position[P[1] + i] * a + m.position[P[2] + i] * b);
      const [x, y] = texelInTriangle(s.d.reader.table(ROOT as Guid, "corner")!.column(COL) as Float64Array, cs[0], cs[1], cs[2], a, b)!;
      if (o.owner[y * o.width + x] !== o.blockOf(f)) notOwner++;
      for (const brush of [{ ...BRUSH, pixel: true, pixel_size: 1 }, { ...BRUSH, hardness: 1 }]) {
        assert(stroke(s, tipsAt([at], 0.08), brush) > 0, `第 ${k} 点画到了`);
        const p = pictureOf(s.d);
        eq(p.rgba[4 * (y * p.width + x) + 3], 255, `第 ${k} 点（面 ${f}，格 ${x}, ${y}${brush.hardness === 1 ? "，圆笔" : "，像素笔"}）`);
        s.d.undo();
      }
    }
    assert(notOwner > 20, `这些点里真的有不是主人的（${notOwner}）`);
  });
});

describe("绘制工单第 11 刀：存了再开；显示只重拿改到的那一块", () => {
  it("存了再开：像素逐字节一样；图还收着时画 = imageNotReady，解开之后接着画", async () => {
    const s = scene();
    start(s);
    const tips = tipsAt([pointOn(s.d, 2)], 0.25);
    stroke(s, tips);
    const before = pictureOf(s.d), files = await savedFiles(s.d);
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (bytes: Uint8Array) => new Painting(bytes, scriptPaintingOpts(graphics)) } });
    eq(door.blocking.length + door.droppable.length, 0, "再开：不挡、不问丢不丢");
    const d = withGeometryReadings((await door.open()).document as Document), again: Scene = { d, api: new APIRegistry(d, PRODUCT_API_MODULES) };
    eq(paintingOf(d).state, "folded");
    eq(stroke(again, tips), -1); eq(said(again), "imageNotReady");
    await readyPaintImage(d.reader, IMAGE as Guid);
    same(pictureOf(d).rgba, before.rgba, "再开回来的像素");
    assert(stroke(again, tipsAt([pointOn(d, 4)], 0.2)) > 0, "解开之后接着画");
  });
  it("图的像素的读法：给了上一次的号 = 只交变了的矩形；撤销 = 整张", () => {
    const s = scene();
    start(s);
    const images = openPaintImagePixels(s.d, (m) => { throw new Error(m); });
    /** Node 里显卡接口不和渲染引擎共用：交的是字节的那一种。 */
    const bytesOf = (have?: number): ImagePixels => { const p = images.pixels(IMAGE as Guid, have); if (!p || "onGraphics" in p) throw new Error("expected pixels as bytes"); return p; };
    const first = bytesOf();
    eq(first.changed, undefined, "第一次：整张");
    const blank = first.rgba.slice();
    stroke(s, tipsAt([pointOn(s.d, 0)], 0.1));
    const second = bytesOf(first.serial), r = second.changed!;
    assert(!!r && r.w > 0 && r.h > 0 && r.w * r.h < second.width * second.height / 4, `变了的矩形比整张小（${r?.w} x ${r?.h} / ${second.width} x ${second.height}）`);
    for (let y = 0; y < second.height; y++) for (let x = 0; x < second.width; x++) {
      const inside = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h, i = 4 * (y * second.width + x);
      if (!inside && (second.rgba[i + 3] !== blank[i + 3])) { assert(false, `矩形外面的格 (${x}, ${y}) 变了`); return; }
    }
    eq(JSON.stringify(bytesOf(second.serial).changed), JSON.stringify({ x: 0, y: 0, w: 0, h: 0 }), "没变 = 空的矩形");
    s.d.undo();
    eq(bytesOf(second.serial).changed, undefined, "撤销 = 整张");
    images.close();
  });
});
