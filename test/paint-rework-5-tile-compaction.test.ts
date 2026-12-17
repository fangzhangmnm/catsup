// test/paint-rework-5-tile-compaction.test.ts —— 绘制返工工单第 5 刀：画的旧图块的压缩。created 2026-12-16 by Claude Opus 5.5。
// ① 时机：手停着照表给、手在动不压；到后台一段一段压完、回到前台就停。② 全压之后撤销、重做、存，和没压过的一份逐字节一样。
// 编码器在这个进程里装上就不卸，所以没压过的那一份 = 同一份文档压之前抄下来的。
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { openTileCompaction } from "../src/app/painting-tile-compaction.ts";
import { APIRegistry } from "../src/systems/api/index.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import { openPaintingTiles, type Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

describe("绘制返工工单第 5 刀：什么时候压", () => {
  const rig = (answer: () => "done" | "more" = () => "done") => {
    const asked: number[] = [], later: (() => void)[] = [], warned: string[] = [];
    const c = openTileCompaction({ compactOldest: (ms) => { asked.push(ms); return answer(); } }, { now: 0, later: (fn) => { later.push(fn); }, warn: (m) => { warned.push(m); } });
    return { c, asked, warned, waiting: () => later.length, runLater: () => { later.shift()!(); } };
  };
  it("停 1 / 5 / 30 秒给 5 / 15 / 50 毫秒，250 毫秒最多一次；手一动从头数", () => {
    const r = rig();
    for (const t of [500, 999]) r.c.tick(t);
    eq(r.asked.join(), "");
    r.c.tick(1000); eq(r.asked.join(), "", "离上一次看还不到 250 毫秒");
    r.c.tick(1249); r.c.tick(1300); r.c.tick(5200); r.c.tick(30_000);
    eq(r.asked.join(), "5,15,50");
    r.c.busy(30_100); r.c.tick(31_000); eq(r.asked.length, 3, "手刚动过");
    r.c.tick(31_300); eq(r.asked.join(), "5,15,50,5");
  });
  it("到后台：一段一段压到没有为止，段和段之间让出来；回到前台就停", () => {
    let left = 3;
    const r = rig(() => (--left > 0 ? "more" : "done"));
    r.c.setHidden(true); eq(r.asked.length, 0, "当场不压：没存的先落本机");
    while (r.waiting()) r.runLater();
    eq(r.asked.length, 3);
    left = 99; r.c.setHidden(true); r.c.setHidden(true); eq(r.waiting(), 1, "不重复排");
    r.runLater(); r.c.setHidden(false); r.runLater();
    eq(r.asked.length, 4); eq(r.waiting(), 0);
  });
  it("压的时候抛了：说一次，以后不再压", () => {
    const r = rig(() => { throw new Error("boom"); });
    for (const t of [2000, 3000, 4000]) r.c.tick(t);
    eq(r.asked.length, 1); eq(r.warned.length, 1);
  });
});

describe("绘制返工工单第 5 刀：压过之后一个字节不变", () => {
  it("填几次、全压：占的内存变小；一路撤到头、重做到头，每一步的像素和压之前一样", () => {
    const tiles = openPaintingTiles((m) => { throw new Error(m); });
    const graphics = softPaintingGraphics(), ROOT = gid(1), IMAGE = gid(2);
    const d = withGeometryReadings(productDocument([], () => graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
    api.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    ]);
    api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 150 } }]);
    const layer = paintLayers(d.reader, ROOT)![0]!.id;
    const pixels = (): Uint8ClampedArray => {
      const k = (d.reader.blob(IMAGE) as Painting).kernel!, v = k.layerTree!.view();
      return k.layerTiles.tilesetPixels(k.layerTree!.leafById(layer)!.pixelsRef)!.getRegion(0, 0, v.width, v.height);
    };
    api.runGesture([{ name: "paint.fill", args: { asset: ROOT, layer, faces: Int32Array.of(0, 1, 2, 3, 4, 5), color: [0.5, 0.5, 0.5] } }]);
    const was = [pixels()];
    for (let i = 0; i < 6; i++) {
      api.runGesture([{ name: "paint.fill", args: { asset: ROOT, layer, faces: Int32Array.of(i), color: [i / 6, 0.3, 1 - i / 6] } }]);
      was.push(pixels());
    }
    const same = (i: number, what: string): void => { const now = pixels(), then = was[i]!; assert(now.length === then.length && now.every((x, j) => x === then[j]), `${what} ${i}`); };
    const before = tiles.stats();
    while (tiles.compactOldest(1000) === "more");
    const after = tiles.stats();
    eq(after.count, before.count); eq(after.raw, 0, "没有没压的了");
    assert(after.compressed * 4 < before.raw, `${before.raw} 字节压到 ${after.compressed}`);
    for (let i = 5; i >= 0; i--) { d.undo(); same(i, "撤到"); }
    while (tiles.compactOldest(1000) === "more");
    for (let i = 1; i <= 6; i++) { d.redo(); same(i, "重做到"); }
  });
});
