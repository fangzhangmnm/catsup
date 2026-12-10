// test/paint-7-stall.test.ts —— 绘制工单第 7 刀探路（Node 里的那一半）：画画内核的档口、显卡接口、合成在新的线上通不通。
// created 2026-12-09 by Claude Fable 5.2。开发时用的探路测试，不是常驻三样里的；第 11 刀把这条路做进绘制系统和画的包装之后，换成它自己的「存了再开」。
// 走的路（每一步用的都是产品里现成的口，只有接线是这里写的）：
//   标准答案（小库 tip-coverage）→ 每一格吃多少 → 一张和画布一样大的薄层（预乘、每通道 8 位）
//   → 内核的显卡接口 wrapExternal（Node 里 = 内核自带的软件的那一个 SoftGl2Port）
//   → 档口 StrokeSession 的 host 方式（令牌 = 画的包装的 begin(通行证)，通行证来自元婴里的一条命令）
//   → 落层（GLBoard.commitBrushStroke）→ 内核封的一步经 HostedSteps 交给画的包装 → 元婴的一步撤销。
// 核的：落了层（每一格的不透明度 = 吃多少四舍五入到 8 位）；元婴撤销一步 = 画回到空白；重做 = 和落层之后逐字节一样；
//   只合成、不上屏（GLBoard.composite）读回 = 画的包装的 picture()，逐字节（软件的显卡接口读回来的是不预乘的）；橡皮；存了再开，像素逐字节一样。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { defineChecked } from "./checked-command-kit.ts";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import type { WritePass } from "../src/document-model/undo/index.ts";
import { STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type DocumentOptions } from "../src/document-model/document/index.ts";
import { PAINT_REGISTRATION } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { documentBuild, inspectPackage, newDocumentFile } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { TIP_STRIDE, tipCoverage, type CoverageCells } from "../src/utilities/tip-coverage/index.ts";
import { SoftGl2Port } from "../src/paint/kernel/src/backend/soft-gl2-port.ts";
import { GLBoard } from "../src/paint/kernel/src/shell/gl-board.ts";
import { StrokeSession, type StrokeSessionDeps } from "../src/paint/kernel/src/backend/stroke-session.ts";
import { PaintingView } from "../src/paint/kernel/src/backend/workpiece/painting-view.ts";
import type { PaintingWorkpiece } from "../src/paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import type { DocNode } from "../src/paint/kernel/src/backend/gl/gl-doc-bridge.ts";
import { gid } from "./document-walk-kit.ts";
installDomParserShim();

const IMAGE = gid(2), W = 96, H = 64;
const OPTS = { wroteWith: "catsup paint-7 probe", warn: (m: string) => { throw new Error(`painting warned: ${m}`); } };
const COLOR: readonly [number, number, number] = [0.9, 0.35, 0.2];

/** 画布上的每一格摆在空间里的一张歪着的平面上（只为了有位置可算）。 */
const CELLS = ((): CoverageCells => {
  const cell = new Int32Array(2 * W * H), position = new Float64Array(3 * W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; cell[2 * i] = x; cell[2 * i + 1] = y; position.set([(x + 0.5) * 0.01, (y + 0.5) * 0.01, 0.002 * x - 0.001 * y], 3 * i); }
  return { count: W * H, cell, position };
})();
const posOf = (x: number, y: number): [number, number, number] => [(x + 0.5) * 0.01, (y + 0.5) * 0.01, 0.002 * x - 0.001 * y];
/** 一串笔尖：从 (x0, y0) 那一格走到 (x1, y1) 那一格。 */
function tipsAlong(x0: number, y0: number, x1: number, y1: number, n: number, radius: number, alpha: number): Float64Array {
  const t = new Float64Array(n * TIP_STRIDE);
  for (let i = 0; i < n; i++) { const k = n === 1 ? 0 : i / (n - 1); t.set([...posOf(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k), radius, alpha], i * TIP_STRIDE); }
  return t;
}

// ---- 这一段 = 第 11 刀要做进画的包装的那条路（探路时写在测试里）----
/** 显卡接口：app 壳照口递进来的那一个。Node 里 = 内核自带的软件的那一个。一张画一块只合成、不上屏的画板。 */
const PORT = new SoftGl2Port(), BOARDS = new WeakMap<PaintingWorkpiece, GLBoard>();
const boardOf = (k: PaintingWorkpiece): GLBoard => { let b = BOARDS.get(k); if (!b) { b = new GLBoard(PORT, 64); BOARDS.set(k, b); } return b; };
function docNodes(k: PaintingWorkpiece): { layers: DocNode[]; width: number; height: number } {
  const v = k.layerTree!.view();
  const conv = (ns: readonly unknown[]): DocNode[] => (ns as { id: number; opacity: number; mode: string; clippingMask: boolean; visible: boolean; children?: unknown[]; pixelsRef?: number }[]).map((n): DocNode =>
    n.children ? { isGroup: true, id: n.id, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, visible: n.visible, children: conv(n.children) } as DocNode
      : { isGroup: false, id: n.id, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, visible: n.visible, pixels: k.layerTiles.tilesetPixels(n.pixelsRef!)! } as DocNode);
  return { layers: conv(v.nodes), width: v.width, height: v.height };
}
/** 落一张薄层：每一格吃多少（照画布的行列排，整张）、颜色、是不是橡皮。一次 = 档口的一笔 = 内核封的一步。 */
function land(painting: Painting, pass: WritePass, coverage: Float32Array, color: readonly [number, number, number], erase: boolean): void {
  const k = painting.kernel!, view = new PaintingView(k), board = boardOf(k);
  const leaf = view.layers.find((l) => !("children" in l) && l.id === view.activeId) as unknown as { id: number; lockAlpha: boolean; pixels: { docW: number; docH: number }; applyRegionDiff(x: number, y: number, w: number, h: number, px: Uint8ClampedArray): { tx: number; ty: number }[] };
  const w = leaf.pixels.docW, h = leaf.pixels.docH, px = new Uint8Array(4 * w * h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) {
    const v = coverage[i];
    if (!(v > 0)) continue;
    px[4 * i] = Math.round(color[0] * v * 255); px[4 * i + 1] = Math.round(color[1] * v * 255); px[4 * i + 2] = Math.round(color[2] * v * 255); px[4 * i + 3] = Math.round(v * 255);
    const x = i % w, y = (i - x) / w;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return;
  const deps: StrokeSessionDeps = {
    begin: (label) => painting.begin(pass, label),
    tokenChanged: (lid) => k.layerTiles.tokenChanged(lid),
    tokenBeforeImage: (lid) => k.layerTiles.tokenBeforeImage(lid),
    getSelection: () => null,
    commitStamps: () => false,
    invalidate: () => { board.markContentDirty(); },
    setShadows: () => {},
    openRegion: () => { throw new Error("no region strokes here"); },
    setRegions: () => {},
    commitRegion: () => false,
    setHostOverlays: () => {},
    commitHost: (ov) => board.commitBrushStroke(ov.layerId, leaf.pixels as never, ov, w, h, (bytes, x, y, bw, bh) => leaf.applyRegionDiff(x, y, bw, bh, bytes)),
  };
  const engine = { extendStroke() {}, endStroke() { return null; }, cancelStroke() {}, flushDirty() { return null; } };
  const session = new StrokeSession(deps, engine, [leaf as never], { historyType: "stroke", finalize: true }, "host");
  const tex = PORT.wrapExternal({ pixels: px, w, h, prec: "u8" });
  try { session.setHostLayers([{ tex, bx: x0, by: y0, bw: x1 - x0 + 1, bh: y1 - y0 + 1, layerId: leaf.id, opacity: 1, erase, blendMode: "source-over" }]); session.end(); }
  catch (e) { session.cancel(); throw e; }
}
/** 只合成、不上屏，读回（预乘、行从上到下）。 */
function composed(painting: Painting): Uint8Array {
  const k = painting.kernel!, doc = docNodes(k), board = boardOf(k);
  board.markContentDirty();
  const f = board.composite(doc, null);
  if (!f) throw new Error("composite returned null");
  return PORT.readPixels(f, 0, 0, doc.width, doc.height);
}
// ---- 到这里 ----

const registration = Object.freeze({
  name: "testkit-paint-7",
  commands(reg: CommandRegistry<AssetWriter>): void {
    defineChecked(reg, { name: "testkit.blankPainting", tier: "high", doc: "Test only: puts a blank painting on an asset.", params: { guid: { shape: { kind: "guid" }, doc: "the image" } },
      run(w, p, a) { w.setBlob(p, a.guid as Guid, Painting.blank(W, H, OPTS)); return null; } });
    defineChecked(reg, { name: "testkit.land", tier: "high", doc: "Test only: lands tips on a painting through the kernel's stroke session.", params: { guid: { shape: { kind: "guid" }, doc: "the image" }, tips: { shape: { kind: "json" }, doc: "tips" }, erase: { shape: { kind: "json" }, doc: "eraser" } },
      run(w, p, a) {
        const painting = w.blob(a.guid as Guid);
        if (!(painting instanceof Painting)) throw new Error("not a painting");
        land(painting, p, tipCoverage(CELLS, Float64Array.from(a.tips as number[]), { hardness: 0.5, accumulate: "max", pixel: false }), COLOR, a.erase === true);
        return null;
      } });
  },
});
const options = (): DocumentOptions => { let n = 0; return { types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, PAINT_REGISTRATION, registration], unstamped: STANDARD_UNSTAMPED, devChecks: true }; };
const BLOBS = { ora: (bytes: Uint8Array) => new Painting(bytes, OPTS) };
function fresh(): { file: ReturnType<typeof newDocumentFile>; d: Document } {
  const file = newDocumentFile({ build: documentBuild(options()), blobs: BLOBS }, { conventions: {}, writtenBy: "test" }), d = file.document;
  d.runGesture([
    { name: "document.asset.add", args: { guid: IMAGE, type: "images", properties: { name: { value: "color" }, pixel_format: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } } },
    { name: "testkit.blankPainting", args: { guid: IMAGE } },
  ] as never, { label: "scene" });
  return { file, d };
}
const paintingOf = (d: Document): Painting => d.reader.blob(IMAGE) as Painting;
const pictureOf = (d: Document): Uint8Array => { const p = paintingOf(d).picture(); if (!p) throw new Error("no picture"); return p.rgba; };
const stroke = (d: Document, tips: Float64Array, erase = false): void => { d.runGesture([{ name: "testkit.land", args: { guid: IMAGE, tips: Array.from(tips), erase } }] as never, { label: erase ? "erase" : "stroke" }); };
const same = (a: ArrayLike<number>, b: ArrayLike<number>, what: string): void => {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { const p = i >> 2; assert(false, `${what}：格 (${p % W}, ${Math.floor(p / W)}) 通道 ${i & 3}：${a[i]} ≠ ${b[i]}`); return; }
};
const TIPS = tipsAlong(20, 16, 70, 44, 24, 0.09, 0.8);

describe("绘制工单第 7 刀探路：标准答案 → 薄层 → 档口 → 落层 → 元婴的一步（Node，软件的显卡接口）", () => {
  it("落了层：每一格的不透明度 = 吃多少四舍五入到 8 位，颜色 = 笔的颜色；没吃到的格不动", () => {
    const { d } = fresh(), cov = tipCoverage(CELLS, TIPS, { hardness: 0.5, accumulate: "max", pixel: false });
    same(pictureOf(d), new Uint8Array(4 * W * H), "开始是空白的");
    stroke(d, TIPS);
    const px = pictureOf(d);
    let eaten = 0, soft = 0;
    for (let i = 0; i < W * H; i++) {
      const a = Math.round(cov[i] * 255);
      eq(px[4 * i + 3], a, `格 ${i} 的不透明度`);
      if (a === 0) { eq(px[4 * i] + px[4 * i + 1] + px[4 * i + 2], 0, `格 ${i} 没吃到`); continue; }
      eaten++; if (a < 255) soft++;
      const slack = Math.ceil(255 / a) + 1;   // 颜色和不透明度各自四舍五入到 8 位（预乘）再除回来：最多差这么多
      for (let c = 0; c < 3; c++) assert(Math.abs(px[4 * i + c] - COLOR[c] * 255) <= slack, `格 ${i} 通道 ${c}：${px[4 * i + c]} vs ${COLOR[c] * 255}（不透明度 ${a}）`);
    }
    assert(eaten > 400 && soft > 100, `吃到的格 ${eaten}，其中吃了一部分的 ${soft}`);
  });
  it("一笔 = 元婴的一步：撤销回到空白，重做和落层之后逐字节一样；连着两笔各是一步", () => {
    const { d } = fresh();
    stroke(d, TIPS);
    const one = pictureOf(d).slice();
    stroke(d, tipsAlong(70, 10, 30, 50, 20, 0.07, 1));
    const two = pictureOf(d).slice();
    assert(one.some((v, i) => v !== two[i]), "第二笔真的改了画");
    eq(d.undo(), true); same(pictureOf(d), one, "撤一步 = 第一笔之后");
    eq(d.undo(), true); same(pictureOf(d), new Uint8Array(4 * W * H), "再撤一步 = 空白");
    eq(d.redo(), true); same(pictureOf(d), one, "重做一步");
    eq(d.redo(), true); same(pictureOf(d), two, "重做两步");
  });
  it("只合成、不上屏读回 = 画的包装现在交给显示的那一份；撤销之后再合成也跟着", () => {
    const { d } = fresh();
    stroke(d, TIPS);
    const got = composed(paintingOf(d)), want = pictureOf(d);
    assert(got.some((v) => v > 0), "合成出来的不是空的");
    same(got, want, "一层、不透明度 1、普通混合、没有底色：合成读回 = 这一层的像素（不预乘），逐字节");
    d.undo();
    assert(composed(paintingOf(d)).every((v) => v === 0), "撤销之后合成 = 空白");
  });
  it("橡皮：同一条路，erase = true；擦过的格不透明度变小，没擦到的不变", () => {
    const { d } = fresh();
    stroke(d, TIPS);
    const before = pictureOf(d).slice(), rub = tipsAlong(45, 30, 45, 30, 1, 0.08, 1), cov = tipCoverage(CELLS, rub, { hardness: 0.5, accumulate: "max", pixel: false });
    stroke(d, rub, true);
    const after = pictureOf(d);
    let less = 0;
    for (let i = 0; i < W * H; i++) {
      if (cov[i] === 0) { eq(after[4 * i + 3], before[4 * i + 3], `没擦到的格 ${i}`); continue; }
      assert(after[4 * i + 3] <= before[4 * i + 3], `擦到的格 ${i} 没有变浓`);
      if (after[4 * i + 3] < before[4 * i + 3]) less++;
      if (cov[i] === 1) eq(after[4 * i + 3], 0, `吃满的格 ${i} 擦干净`);
    }
    assert(less > 50, `擦掉了 ${less} 格`);
    d.undo(); same(pictureOf(d), before, "撤销橡皮");
  });
  it("存了再开：像素逐字节一样", async () => {
    const { file, d } = fresh();
    stroke(d, TIPS);
    const before = pictureOf(d).slice(), files = await file.copy().files();
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(options()), blobs: BLOBS });
    eq(door.blocking.length + door.droppable.length, 0, "再开：不挡、不问丢不丢");
    const again = (await door.open()).document, p = again.reader.blob(IMAGE) as Painting;
    await p.unfold();
    same(p.picture()!.rgba, before, "再开回来的像素");
  });
});
