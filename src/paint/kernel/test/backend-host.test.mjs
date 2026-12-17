// 装配根的宿主面（compositeFrame / compositeInvalidate / compositeToBytes / layerLand）。created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 21 刀）
//   ① 合成一帧 = 同一份画交给 GLBoard.composite，逐字节（盖着图的、擦的、锁定不透明度的、有组的、背景显示 / 不显示的）
//   ② 盖着看到的 = 落进图层之后看到的；落一次 = 一步，撤销、重做逐位还原
//   ③ 伸出画布的范围裁掉；整个在外面 = 什么都不做
//   ④ 显卡接口写成函数：第一次要用时才问，没有 = 合成交 null、落层交 ok: false，之后有了照常
//   ⑤ 一份画在显卡上只有一套图块；放掉 = 还清；画面丢了又恢复 = 从内存重建
import { describe, it, assert, eq } from "./runner.mjs";

const { WeebPaintBackend } = await import("../src/backend/weebpaint-backend.ts");
const { SoftGl2Port } = await import("../src/backend/soft-gl2-port.ts");
const { GLBoard } = await import("../src/shell/gl-board.ts");

const W = 300, H = 270;
const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
/** 一块半透明的图（预乘），rect 外面全透明；bleed = 外面也写上像素（范围要自己管住）。 */
function image(port, rect, rgba) {
  const px = new Uint8Array(4 * W * H), a = rgba[3] / 255;
  for (let y = Math.max(0, rect.y); y < Math.min(H, rect.y + rect.h); y++) for (let x = Math.max(0, rect.x); x < Math.min(W, rect.x + rect.w); x++) {
    const i = 4 * (y * W + x), k = ((x * 7 + y * 3) % 5) / 4;
    px[i] = Math.round(rgba[0] * a * k); px[i + 1] = Math.round(rgba[1] * a * k); px[i + 2] = Math.round(rgba[2] * a * k); px[i + 3] = Math.round(rgba[3] * k);
  }
  return port.wrapExternal({ pixels: px, w: W, h: H, prec: "u8" });
}
const solid = (w, h, rgba) => { const d = new Uint8ClampedArray(4 * w * h); for (let i = 0; i < w * h; i++) d.set(rgba, 4 * i); return d; };
function data(background) {
  const leaf = (id, name, rgba, rect, o = {}) => ({ id, name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect, bytes: solid(rect.w, rect.h, rgba) }, ...o });
  return { width: W, height: H, background, activeId: 1, referenceLayerId: null, nodes: [
    leaf(1, "a", [200, 40, 30, 255], { x: 10, y: 10, w: 200, h: 150 }),
    { id: 2, name: "g", isGroup: true, visible: true, opacity: 0.7, mode: "multiply", clippingMask: false, children: [leaf(3, "b", [20, 180, 90, 160], { x: 60, y: 40, w: 220, h: 200 }, { lockAlpha: true })] },
    leaf(4, "c", [30, 60, 220, 120], { x: 100, y: 100, w: 90, h: 120 }, { mode: "screen", opacity: 0.6 }),
  ] };
}
const mk = (bg, inject = {}) => { const port = new SoftGl2Port(); return { port, be: WeebPaintBackend.fromData(data(bg), { gl: port, ...inject }) }; };
const read = (port, f) => new Uint8Array(port.readPixels(f, 0, 0, W, H));
const layer = (be, id) => new Uint8ClampedArray(be.wp2.layerTiles.getRegion(id, 0, 0, W, H));
const leafIds = (be) => { const out = []; const walk = (ns) => ns.forEach((n) => n.children ? walk(n.children) : out.push(n.id)); walk(be.layerTree()); return out; };

describe("装配根的宿主面：合成一帧、落一张图", () => {
  for (const bg of [undefined, { color: "#336699", visible: true }, { color: "#336699", visible: false }]) it(`合成一帧 = GLBoard.composite（背景 ${bg ? `${bg.color} ${bg.visible}` : "没有"}）`, () => {
    const { port, be } = mk(bg), other = new SoftGl2Port(), board = new GLBoard(other, 1024), [a, b, c] = leafIds(be);
    const r1 = { x: 20, y: 30, w: 120, h: 90 }, r2 = { x: 90, y: 60, w: 100, h: 160 };
    const cases = [[], [[a, r1, [250, 250, 10, 200], false]], [[a, r1, [0, 0, 0, 255], true], [b, r2, [10, 240, 240, 180], false]], [[c, r2, [255, 0, 255, 90], false]], []];
    for (const cs of cases) {
      be.compositeInvalidate(); board.markContentDirty();
      const got = read(port, be.compositeFrame(cs.map(([id, rect, rgba, erase]) => ({ layerId: id, tex: image(port, rect, rgba), rect, erase }))));
      const want = read(other, board.composite({ layers: be.view.layers, width: W, height: H, background: be.view.background }, null, [],
        cs.map(([id, r, rgba, erase]) => ({ kind: "host", tex: image(other, r, rgba), bx: r.x, by: r.y, bw: r.w, bh: r.h, layerId: id, opacity: 1, erase, blendMode: "source-over", lockAlpha: id === b, selMask: null }))));
      assert(same(got, want), `盖着 ${cs.length} 张`);
    }
    assert(same(be.compositeToBytes(be.view.layers, W, H).data, board.compositeToBytes(be.view.layers, W, H).data), "合成成字节");
    board.dispose(); be.dispose();
  });

  it("落进图层 = 盖着时看到的；一次一步，撤销、重做逐位还原", () => {
    const { port, be } = mk({ color: "#ffffff", visible: true });
    const r = { x: 40, y: 50, w: 150, h: 140 };
    for (const id of leafIds(be)) for (const erase of [false, true]) {
      const cover = { layerId: id, tex: image(port, r, [90, 10, 200, 210]), rect: r, erase }, before = layer(be, id);
      be.compositeInvalidate(); const seen = read(port, be.compositeFrame([cover]));
      eq(be.layerLand(cover).ok, true);
      const after = layer(be, id);
      be.compositeInvalidate(); const now = read(port, be.compositeFrame());
      let off = 0; for (let i = 0; i < seen.length; i++) off = Math.max(off, Math.abs(seen[i] - now[i]));
      assert(off <= 2, `盖着看到的和落完看到的差 ${off}（图层存 8 位，取整一次）`);
      assert(!same(before, after), "落上了");
      assert(be.undo()); assert(same(layer(be, id), before), "撤销");
      assert(be.redo()); assert(same(layer(be, id), after), "重做");
      assert(be.undo());
    }
    be.dispose();
  });

  it("伸出画布的范围裁掉，整个在外面的什么都不做；不是图层 = 说做不了；别的档口开着 = 抛", () => {
    const { port, be } = mk(), [a] = leafIds(be), out = { x: W + 5, y: 0, w: 10, h: 10 }, half = { x: -20, y: -20, w: 60, h: 60 };
    eq(be.layerLand({ layerId: a, tex: image(port, out, [1, 2, 3, 255]), rect: out, erase: false }).ok, true); eq(be.canUndo(), false);
    eq(be.layerLand({ layerId: a, tex: image(port, half, [1, 2, 3, 255]), rect: half, erase: false }).ok, true); eq(be.canUndo(), true);
    eq(be.layerLand({ layerId: 999, tex: image(port, half, [1, 2, 3, 255]), rect: half, erase: false }).ok, false);
    const f = be.filterBegin(a, "hsb"); let threw = false;
    try { be.layerLand({ layerId: a, tex: image(port, half, [1, 2, 3, 255]), rect: half, erase: false }); } catch { threw = true; }
    eq(threw, true); be.filterCancel(f);
    threw = false;   // 图和画布不一样大 = 抛，令牌关着、图层没动
    const was = layer(be, a);
    try { be.layerLand({ layerId: a, tex: port.wrapExternal({ pixels: new Uint8Array(400), w: 10, h: 10, prec: "u8" }), rect: half, erase: false }); } catch { threw = true; }
    eq(threw, true); eq(be.wp2.tokenOpen, false); assert(same(layer(be, a), was));
    be.dispose();
  });

  it("显卡接口写成函数：要用时才问；没有 = 交 null / 做不了，之后有了照常", () => {
    let asked = 0, port = null;
    const be = WeebPaintBackend.fromData(data(), { gl: () => { asked++; return port; } }), [a] = leafIds(be), r = { x: 0, y: 0, w: 20, h: 20 };
    eq(asked, 0);
    eq(be.compositeFrame(), null); eq(be.compositeToBytes(be.view.layers, W, H), null);
    const soft = new SoftGl2Port(), cover = { layerId: a, tex: image(soft, r, [9, 9, 9, 255]), rect: r, erase: false };
    eq(be.layerLand(cover).ok, false); eq(be.wp2.tokenOpen, false); eq(be.canUndo(), false);
    port = soft;
    assert(be.compositeFrame()); eq(be.layerLand(cover).ok, true);
    be.dispose();
  });

  it("一份画只有一套图块；画面丢了又恢复 = 重建成一样的；放掉 = 还清", () => {
    const { port, be } = mk({ color: "#102030", visible: true }), [a] = leafIds(be), r = { x: 5, y: 5, w: 100, h: 100 };
    const cover = { layerId: a, tex: image(port, r, [9, 200, 9, 255]), rect: r, erase: false };
    be.compositeFrame(); be.layerLand(cover); be.compositeToBytes(be.view.layers, W, H);
    eq(port.arenaStats.count, 1, "图组");
    be.compositeInvalidate(); const was = read(port, be.compositeFrame());
    be._tree.handleContextRestored();
    assert(same(read(port, be.compositeFrame()), was), "重建");
    be.dispose();
    eq(port.arenaStats.count, 0, "放掉之后");
  });
});
