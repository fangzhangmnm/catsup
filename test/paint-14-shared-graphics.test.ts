// test/paint-14-shared-graphics.test.ts —— 绘制工单第 14 刀（画画内核和渲染引擎共用显卡画面）在 Node 里验得到的那一半。
// created 2026-12-10 by Claude Fable 5.2。开发时用的；对照都是算出来的（共用的那条路对字节的那条路）。
// Node 里没有真的显卡画面：拿软件的显卡接口，加一个假的 textureOf（交回合成好的那张图自己当「贴图对象」）、数读回的次数。
// 验的是画的包装和绘制系统的读法这两层的规矩：共用时问一张图现在的样子只合成不读回（落一笔时内核自己读回那一笔的方框，是另一件事）、号照旧换、字节的那条路之后再问仍然对。
// 真的显卡上的那一半（渲染引擎不上传、屏幕跟着变、显卡画面丢了又恢复）= scripts/probe-paint-shared-graphics.mts（无头浏览器）。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, type ApiCommandMap } from "../src/systems/api/registry.ts";
import { openPaintImagePixels } from "../src/systems/paint/index.ts";
import { Painting, type PaintingGraphics } from "../src/paint-blob/painting.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { TIP_STRIDE } from "../src/utilities/tip-coverage/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap";
const BRUSH: ApiCommandMap["paint.stroke"]["brush"] = { color: [0.9, 0.35, 0.2], hardness: 0.5, accumulate: "max" };

/** 软件的显卡接口，装成「建在别人的显卡画面上」的样子；reads = 读回了几次。 */
function sharedSoft(): { graphics: PaintingGraphics; reads: () => number; handles: unknown[] } {
  const soft = softPaintingGraphics(), handles: unknown[] = [];
  let reads = 0;
  const port = new Proxy(soft.port, { get(t, k, r) { const v = Reflect.get(t, k, t) as unknown; if (k === "readPixels") return (...a: unknown[]) => { reads++; return (v as (...x: unknown[]) => unknown).apply(t, a); }; return typeof v === "function" ? (v as (...x: unknown[]) => unknown).bind(t) : v; } });
  return { graphics: Object.freeze({ port, wrap: soft.wrap, textureOf: (f: unknown) => { handles.push(f); return f; } }) as PaintingGraphics, reads: () => reads, handles };
}
type Scene = { d: Document; api: APIRegistry };
function scene(graphics: PaintingGraphics): Scene {
  const d = withGeometryReadings(productDocument([], () => graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 48 } }]);
  return { d, api };
}
/** 画布上第 k 块多边形中间那一点在空间里的位置上点一笔。 */
function dab(s: Scene, k: number): void {
  const o = texelOwnersOf(s.d).of(ROOT, COL)!, poly = o.polygonOn(o.blockFaces[k][0])!;
  let u = 0, v = 0;
  for (let i = 0; i < poly.length; i += 2) { u += poly[i]; v += poly[i + 1]; }
  const at = o.positionOn(o.blockFaces[k][0], u / (poly.length / 2), v / (poly.length / 2))!;
  const tips = new Float64Array(TIP_STRIDE); tips.set([at[0], at[1], at[2], 0.1, 1]);
  s.api.runGesture([{ name: "paint.stroke", args: { asset: ROOT, tips, brush: BRUSH } }]);
}
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const same = (a: ArrayLike<number>, b: ArrayLike<number>, what: string): void => {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { assert(false, `${what}：第 ${i >> 2} 格通道 ${i & 3}：${a[i]} ≠ ${b[i]}`); return; }
};

describe("绘制工单第 14 刀：画的显卡接口建在别人的显卡画面上（Node 里拿软件的那一个装）", () => {
  it("显卡接口没带 textureOf = pictureOnGraphics() 是 null，读法照旧交字节", () => {
    const s = scene(softPaintingGraphics());
    eq(paintingOf(s.d).pictureOnGraphics(), null);
    const images = openPaintImagePixels(s.d, (m) => { throw new Error(m); }), px = images.pixels(IMAGE as Guid)!;
    assert("rgba" in px, "交的是字节");
    images.close();
  });
  it("共用：读法交显卡上的那一张、一次都不读回；画一笔、撤销，号各换一次，没变时号不换", () => {
    const sh = sharedSoft(), s = scene(sh.graphics);
    const images0 = openPaintImagePixels(s.d, (m) => { throw new Error(m); }), book = images0.subscribe();
    // 落一笔时画画内核自己要读回那一笔的方框（落进内存里的图块），那几次不算；这里数的是「问这张图现在的样子」时读回了几次
    let asked = 0;
    const images = { pixels: (g: Guid) => { const n = sh.reads(), p = images0.pixels(g); asked += sh.reads() - n; return p; }, close: () => images0.close() };
    const first = images.pixels(IMAGE as Guid)!;
    assert("onGraphics" in first && !("rgba" in first), "交的是显卡上的那一张");
    if (!("onGraphics" in first)) return;
    eq(first.onGraphics, sh.handles[sh.handles.length - 1], "onGraphics = 显卡接口的 textureOf 交回的那个");
    const size = paintingOf(s.d).size()!;
    eq(`${first.width}x${first.height}`, `${size.width}x${size.height}`, "和画布一样大");
    eq(images.pixels(IMAGE as Guid)!.serial, first.serial, "没变：号不换");
    book.take();
    dab(s, 0);
    eq(JSON.stringify(book.take()), JSON.stringify([IMAGE]), "画了一笔：这张图记进账（渲染引擎照账再问一次）");
    const second = images.pixels(IMAGE as Guid)!;
    assert(second.serial !== first.serial, "画了一笔：号换了");
    s.d.undo();
    const third = images.pixels(IMAGE as Guid)!;
    assert(third.serial !== second.serial, "撤销：号换了");
    eq(asked, 0, "问这张图现在的样子：从头到尾没有读回过");
    images.close();
  });
  it("共用的那条路合成过之后再要字节：和不共用的一份逐字节一样（合成和读回分开记，读回不漏块）", () => {
    const sh = sharedSoft(), a = scene(sh.graphics), b = scene(softPaintingGraphics());
    const pa = paintingOf(a.d), pb = paintingOf(b.d);
    same(pa.picture()!.rgba, pb.picture()!.rgba, "开始画之后");
    dab(a, 0); dab(b, 0);
    pa.pictureOnGraphics();   // 只合成：字节那一份这时是旧的
    dab(a, 2); dab(b, 2);
    pa.pictureOnGraphics();
    const before = sh.reads();
    const ra = pa.picture()!, rb = pb.picture()!;
    eq(sh.reads(), before + 1, "要字节的时候才读回，两笔并成一次");
    same(ra.rgba, rb.rgba, "两笔之后");
    assert(ra.rgba.some((x) => x !== 0), "画上有东西");
    eq(pa.pictureOnGraphics()!.serial, ra.serial, "两个口是同一个号");
    a.d.undo(); b.d.undo();
    pa.pictureOnGraphics();
    same(pa.picture()!.rgba, pb.picture()!.rgba, "撤销之后");
  });
  it("伪图层的图有一截伸出画布：报的变了的矩形裁在画布里，盖着、清掉之后都读得回（绘制返工工单第 21 刀）", () => {
    const graphics = softPaintingGraphics(), p = Painting.blank(50, 40, { wroteWith: "test", warn: () => {}, graphics: () => graphics }), layer = p.layers()![0].id;
    const blank = Uint8Array.from(p.picture()!.rgba);
    for (const [box, seen] of [[{ x: 30, y: 20, w: 60, h: 60 }, { x: 30, y: 20, w: 20, h: 20 }], [{ x: -10, y: -10, w: 20, h: 20 }, { x: 0, y: 0, w: 10, h: 10 }], [{ x: 500, y: 0, w: 5, h: 5 }, { x: 0, y: 0, w: 0, h: 0 }]] as const) {
      const before = p.picture()!.serial;
      p.pseudoLayer(layer).show({ erase: false, box, pixels: (r) => new Uint8Array(4 * r.w * r.h).fill(200) }, box);
      p.picture(); eq(JSON.stringify(p.pictureChangedSince(before)), JSON.stringify(seen));
      p.pseudoLayer(layer).clear();
      same(p.picture()!.rgba, blank, "清掉之后");
    }
    p.release();
  });
});
