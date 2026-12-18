// 装配根的宿主面（compositeFrame / compositeInvalidate / compositeToBytes / layerLand）。created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 21 刀）
//   ① 合成一帧 = 同一份画交给 GLBoard.composite，逐字节（盖着图的、擦的、锁定不透明度的、有组的、背景显示 / 不显示的）
//   ② 盖着看到的 = 落进图层之后看到的；落一次 = 一步，撤销、重做逐位还原
//   ③ 伸出画布的范围裁掉；整个在外面 = 什么都不做
//   ④ 显卡接口写成函数：第一次要用时才问，没有 = 合成交 null、落层交 ok: false，之后有了照常
//   ⑤ 一份画在显卡上只有一套图块；放掉 = 还清；画面丢了又恢复 = 从内存重建
//   第 24 刀（2026-12-17）：⑥ 拷出冻结的一份、编成 .ora（画放掉了也行）= encodeOra，逐字节；open 只收 .ora
//   第 25 刀（2026-12-17）：拷出来、抄一份都共用图块，不拷像素；没动过的图层不重编，存出来和从头编的逐字节一样
//   ⑦ 新建放在最上面；拆图层一块一块交像素 = 整块交
//   三维层次控件工单第 4 刀（2026-12-17）：⑨ 合并全部、把组合成一层 = 装配根自己合成，和整张画布合成了写进去逐字节一样；图层组的方法；放到某一级的第几个
//   ⑧ 图块池的接线口：压了之后像素逐字节不变
import "./kernel-shim.mjs";
import { installDomParserShim } from "./xml-shim.mjs";
import { describe, it, assert, eq } from "./runner.mjs";
installDomParserShim();

const { WeebPaintBackend } = await import("../src/backend/weebpaint-backend.ts");
const { SoftGl2Port } = await import("../src/backend/soft-gl2-port.ts");
const { appTilePool } = await import("../src/backend/tiles/app-tile-pool.ts");
const { LayerPngs } = await import("../src/backend/workpiece/frozen-painting.ts");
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

const rejects = async (p) => { try { await p; return ""; } catch (e) { return String(e.message); } };
describe("装配根的宿主面：拷出来、存和开、放在最上面、一块一块拆、图块池", () => {
  it("冻结的一份编出来 = encodeOra，逐字节；之后改画、放掉画都不影响它；fromFrozen、open 都建得回来", async () => {
    const self = {}, { be } = mk({ color: "#336699", visible: true }, { appVersion: "t", compositorBytes: (n, w, h, b) => self.be.compositeToBytes(n, w, h, b) }); self.be = be;
    const frozen = be.frozen(), merged = be.mergedImage(), ora = await be.encodeOra(), opts = { wroteWith: "t", merged };
    assert(merged && merged.w === W, "有合成图");
    const port2 = new SoftGl2Port(); assert(same(WeebPaintBackend.mergedImageOf(frozen, port2).data, merged.data), "画不在手上也合得出同一张"); eq(port2.arenaStats.count, 0, "临时的放掉了");
    be.layerClear(leafIds(be)[0]); be.dispose();
    assert(same(await WeebPaintBackend.encodeFrozen(frozen, opts), ora), "画放掉之后编");
    const none = { compositorBytes: () => null }, back = WeebPaintBackend.fromFrozen(frozen, none), opened = (await WeebPaintBackend.open(ora, none, { only: "ora" })).backend;
    frozen.release();
    for (const x of [back, opened]) { const f = x.frozen(); assert(same(await WeebPaintBackend.encodeFrozen(f, opts), ora)); f.release(); x.dispose(); }
  });
  it("拷出来不拷像素、抄一份共用图块：谁先改谁那一块才另开，另一边一个字节不变；都放掉 = 图块还清", async () => {
    const pool = appTilePool(), count0 = pool.stats().count, be = WeebPaintBackend.fromData(data()), count = pool.stats().count;
    const frozen = be.frozen({ apart: true }), two = WeebPaintBackend.fromFrozen(frozen); frozen.release();
    eq(pool.stats().count, count, "没有新图块");
    const ids = leafIds(be), was = ids.map((id) => layer(be, id)); eq(JSON.stringify(leafIds(two)), JSON.stringify(ids));
    two.layerClear(ids[0]); ids.forEach((id, i) => assert(same(layer(be, id), was[i]), "改抄的，原来的不变")); two.undo();
    be.layerClear(ids[0]); ids.forEach((id, i) => assert(same(layer(two, id), was[i]), "改原来的，抄的不变"));
    be.dispose(); ids.forEach((id, i) => assert(same(layer(two, id), was[i]), "放掉原来的，抄的不变"));
    two.dispose(); eq(pool.stats().count, count0, "还清");
    assert((() => { try { frozen.hold(); return ""; } catch (e) { return e.message; } })().includes("after release"));
  });
  it("没动过的图层不重编；动过的、撤销的、删了又撤回的，存出来都和从头编的逐字节一样", async () => {
    const none = { compositorBytes: () => null }, merged = { data: solid(W, H, [0, 0, 0, 0]), w: W, h: H }, be = WeebPaintBackend.fromData(data(), none), ids = leafIds(be);
    const puts = [], put = LayerPngs.prototype.put;
    LayerPngs.prototype.put = function (id, ...r) { puts.push(id); return put.call(this, id, ...r); };
    const save = async (x) => { const f = x.frozen(); try { return await WeebPaintBackend.encodeFrozen(f, { wroteWith: "t", merged }); } finally { f.release(); } };
    const fresh = async () => { const x = WeebPaintBackend.fromData(be.wp2.exportData(), none), out = await save(x); x.dispose(); return out; };
    const check = async (want, why) => { puts.length = 0; const got = await save(be); eq(JSON.stringify(puts), JSON.stringify(want), why); assert(same(got, await fresh()), why); };
    try {
      const drawn = ids.filter((id) => be.wp2.layerTiles.contentBounds(id, true)), first = drawn[0];
      await check(drawn, "第一次全编"); await check([], "没动过");
      be.layerSetProp(first, "opacity", 0.25); await check([], "只改了设置");
      const t = be.wp2.begin("x"); be.wp2.layerTiles.putRegion(first, 3, 3, 2, 2, solid(2, 2, [1, 2, 3, 255])); t.commit();
      await check([first], "改了一层"); be.undo(); await check([first], "撤销");
      const was = be.frozen({ apart: true }), two = WeebPaintBackend.fromFrozen(was, none); was.release();
      puts.length = 0; assert(same(await save(two), await save(be))); eq(puts.length, 0, "抄的那一份带着编好的"); two.dispose();
      be.layerRemove(first); await check([], "删了一层"); be.undo(); await check([first], "撤回来");
    } finally { LayerPngs.prototype.put = put; be.dispose(); }
  });
  it("没有合成面：mergedImage 是 null，不明写占位 = 抛；合成图的函数当场叫一次；only ora 不收一张 png", async () => {
    const be = WeebPaintBackend.fromData(data(), { compositorBytes: () => null }), f = be.frozen();
    eq(be.mergedImage(), null); be.dispose();
    assert((await rejects(WeebPaintBackend.encodeFrozen(f, { wroteWith: "t", merged: null }))).includes("whenNoMergedImage"));
    let asked = 0;
    const p = WeebPaintBackend.encodeFrozen(f, { wroteWith: "t", merged: () => { asked++; return null; }, whenNoMergedImage: "write-transparent-placeholder" });
    f.release(); eq(asked, 1, "没等就叫了"); assert((await p).length > 0); eq(asked, 1);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert((await rejects(WeebPaintBackend.open(png, {}, { only: "ora" }))).includes("not an .ora"));
  });
  it("放在最上面：不看现在的那个在哪；一步；到了上限 = maxLayers", () => {
    const be = WeebPaintBackend.fromData(data(), { maxLayers: 4 }), [a] = leafIds(be), tree0 = JSON.stringify(be.layerTree());
    be.layerSetActive(a);
    const r = be.layerAdd("顶", "top"); assert(r.ok);
    eq(be.layerTree().at(-1).id, r.id); eq(be.layerAdd("再来", "top").msg, "maxLayers");
    be.undo(); eq(JSON.stringify(be.layerTree()), tree0); be.dispose();
  });
  it("拆图层一块一块交像素 = 整块交；一步，撤销还原", () => {
    const rect = { x: 0, y: 0, w: W, h: H }, px = solid(W, H, [0, 0, 0, 0]);
    for (let y = 100; y < 140; y++) for (let x = 200; x < 290; x++) px.set([x & 255, y, 7, 200], 4 * (y * W + x));
    const cut = (x, y, w, h) => { const d = new Uint8ClampedArray(4 * w * h); for (let j = 0; j < h; j++) d.set(px.subarray(4 * ((y + j) * W + x), 4 * ((y + j) * W + x + w)), 4 * w * j); return { x, y, w, h, data: d }; };
    const one = WeebPaintBackend.fromData(data()), two = WeebPaintBackend.fromData(data()), id = leafIds(one)[0], before = layer(two, leafIds(two)[0]);
    const r1 = one.layerExplode(id, [{ name: "p", data: px }, { name: "q", data: solid(W, H, [0, 0, 0, 0]) }], rect);
    const r2 = two.layerExplode(leafIds(two)[0], [{ name: "p", tiles: [cut(0, 0, 250, 256), cut(250, 90, 50, 60)] }, { name: "q", tiles: [] }], { x: 0, y: 0, w: 0, h: 0 });
    assert(r1.ok && r2.ok);
    for (const k of [0, 1]) assert(same(layer(one, r1.ids[k]), layer(two, r2.ids[k])), `第 ${k} 份`);
    two.undo(); assert(same(layer(two, leafIds(two)[0]), before), "撤销"); one.dispose(); two.dispose();
  });
  it("图块池的接线口：压一遍，像素逐字节不变，占的字节从没压的挪到压着的", async () => {
    const { openHostTilePool } = await import("../src/backend/plugins/host-tile-pool.ts");
    const pool = openHostTilePool({ rawQuotaBytes: 128 * 1024 * 1024, onLeak: () => {} }), be = WeebPaintBackend.fromData(data()), was = layer(be, leafIds(be)[0]);
    const s0 = pool.stats(); while (pool.compactOldest(50) === "more");
    const s1 = pool.stats(); assert(s1.compressed > s0.compressed && s1.raw < s0.raw);
    assert(same(layer(be, leafIds(be)[0]), was)); be.dispose();
  });
});

describe("装配根：图层组、自己合成的两种合并", () => {
  /** 用它自己的栅格合成的一份。 */
  const own = (bg) => { const self = {}, r = mk(bg, { compositorBytes: (n, w, h, b, rect) => self.be.compositeToBytes(n, w, h, b, rect) }); self.be = r.be; return r; };
  const tree = (be) => JSON.stringify(be.layerTree());
  const shape = (be) => { const f = (ns) => ns.map((n) => n.children ? `${n.name}[${f(n.children)}]` : n.name).join(); return f(be.layerTree()); };
  const shown = (port, be) => { be.compositeInvalidate(); return read(port, be.compositeFrame()); };
  const off = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
  const undoRedo = (be, t0, t1) => { assert(be.undo()); eq(tree(be), t0); assert(be.redo()); eq(tree(be), t1); };

  it("把组合成一层：原地、名字和设置照组的，画面不变；像素 = 整张画布合成了写进去；一步", () => {
    for (const clip of [false, true]) {
      const { port, be } = own({ color: "#336699", visible: true }), t0 = () => tree(be);
      const g = be.layerTree()[1]; be.layerSetActive(g.children[0].id); be.layerAdd("空"); be.layerSetProp(g.id, "clippingMask", clip);
      const before = t0(), pic = shown(port, be), want = be.compositeToBytes(be.view.findLayer(g.id).children, W, H).data;
      const r = be.groupCollapse(g.id); assert(r.ok);
      const made = be.layerTree()[1]; eq(made.id, r.id); eq(made.children, undefined);
      eq([made.name, made.visible, made.opacity, made.mode, made.clippingMask].join(), ["g", true, 0.7, "multiply", clip].join());
      assert(same(layer(be, r.id), want), "逐字节"); assert(off(pic, shown(port, be)) <= 2, "画面");
      undoRedo(be, before, tree(be)); assert(same(layer(be, r.id), want), "重做");
      be.dispose();
    }
  });
  it("合并全部为新层：像素 = 整张画布合成了写进去；背景不合进去；原来的藏起来；一步", () => {
    const { be } = own({ color: "#336699", visible: true }), before = tree(be), want = be.compositeToBytes(be.view.layers, W, H).data;
    const r = be.layerStampAll("合并"); assert(r.ok);
    assert(same(layer(be, r.id), want), "逐字节"); eq(layer(be, r.id)[3], 0);
    eq(be.layerTree().map((n) => `${n.name}:${n.visible}`).join(), "a:false,g:false,c:false,合并:true");
    undoRedo(be, before, tree(be)); be.dispose();
  });
  it("只读回有像素的那一块（三维绘制返工工单第 22 刀）：读回的 = 整张里裁出来的；合并全部只要不空白的范围，和不管 rect 的合成面写出来的一样", () => {
    const { be } = own({ color: "#336699", visible: true }), all = be.compositeToBytes(be.view.layers, W, H).data, r = { x: 1, y: 2, w: W - 3, h: H - 4 };
    const part = be.compositeToBytes(be.view.layers, W, H, null, r); eq([part.w, part.h].join(), [r.w, r.h].join());
    for (let y = 0; y < r.h; y++) assert(same(part.data.subarray(4 * y * r.w, 4 * (y + 1) * r.w), all.subarray(4 * ((r.y + y) * W + r.x), 4 * ((r.y + y) * W + r.x + r.w))), `第 ${y} 行`);
    be.dispose();
    const made = [true, false].map((heeds) => {
      const self = {}, asked = [], k = mk(undefined, { compositorBytes: (n, w, h, b, rect) => { asked.push(rect); return self.be.compositeToBytes(n, w, h, b, heeds ? rect : undefined); } }).be; self.be = k;
      for (const id of leafIds(k).slice(1)) k.layerClear(id);
      const id = leafIds(k)[0], px = new Uint8ClampedArray(4 * 5 * 3).fill(200); k.history.withPoint("t", {}, () => k.wp2.layerTiles.replaceLayer(id, px, { x: 4, y: 6, w: 5, h: 3 }));
      const s = k.layerStampAll("x"); assert(s.ok); eq(JSON.stringify(asked), JSON.stringify([{ x: 4, y: 6, w: 5, h: 3 }]));
      const out = layer(k, s.id); k.dispose(); return out;
    });
    assert(same(made[0], made[1]), "两种合成面一样"); assert(made[0].some((v) => v !== 0));
  });
  it("没有合成面：要合成的说 no-gl、什么都不变；全是空白的不用合成，照做", () => {
    const { be } = mk(undefined, { compositorBytes: () => null }), t0 = tree(be), g = be.layerTree()[1];
    eq(be.groupCollapse(g.id).msg, "no-gl"); eq(be.layerStampAll("x").msg, "no-gl"); eq(tree(be), t0); eq(be.canUndo(), false);
    eq(be.groupCollapse(g.children[0].id).msg, "not-group"); eq(be.groupCollapse(999).msg, "not-group");
    const e = be.groupAdd("空组"); assert(be.groupCollapse(e.id).ok); eq(shape(be), "a,空组,g[b],c");
    for (const id of leafIds(be)) be.layerClear(id);
    assert(be.groupCollapse(g.id).ok); assert(be.layerStampAll("x").ok); be.dispose();
  });
  it("穿透的组合成一层：图层没有穿透，变成正常，画面不变", () => {
    const { port, be } = own({ color: "#336699", visible: true }), g = be.layerTree()[1];
    be.layerSetProp(g.id, "mode", "pass-through"); be.layerSetProp(g.id, "opacity", 1);
    const pic = shown(port, be), r = be.groupCollapse(g.id); eq(be.layerTree()[1].mode, "source-over"); eq(be.layerTree()[1].id, r.id);
    assert(off(pic, shown(port, be)) <= 2); be.dispose();
  });
  it("新建、移进、移出、解开、删组：各一步", () => {
    const { be } = mk(), [a, , c] = be.layerTree().map((n) => n.id), step = (fn, want) => { const t0 = tree(be), r = fn(); assert(r.ok, r.msg); eq(shape(be), want); undoRedo(be, t0, tree(be)); return r; };
    be.layerSetActive(a);
    const n = step(() => be.groupAdd("n"), "a,n[],g[b],c").id;
    step(() => be.groupMoveInto(a, n), "n[a],g[b],c"); step(() => be.groupMoveInto(c, n), "n[a,c],g[b]");
    step(() => be.groupMoveOut(c), "n[a],c,g[b]"); step(() => be.groupUngroup(n), "a,c,g[b]");
    step(() => be.groupRemove(be.layerTree()[2].id), "a,c"); eq(be.groupMoveOut(a).ok, false); eq(be.groupUngroup(a).ok, false); be.dispose();
  });
  it("放到某一级的第几个：每个节点、每一级、每个位置都和笨办法一样；不行的不动；原地不占步", () => {
    const { be } = mk(), [a, g] = be.layerTree().map((n) => n.id);
    be.layerSetActive(be.layerTree()[1].children[0].id); const inner = be.groupAdd("内").id; be.layerSetActive(inner); be.layerAdd("d"); be.layerAdd("e"); be.groupMoveInto(be.docInfo().activeId, inner);
    eq(shape(be), "a,g[b,内[e],d],c");
    const all = []; const walk = (ns, p) => ns.forEach((x, i) => { all.push({ id: x.id, p, i, x }); if (x.children) walk(x.children, x.id); }); walk(be.layerTree(), null);
    const has = (x, id) => x.id === id || (x.children ?? []).some((y) => has(y, id));
    let moved = 0, refused = 0, still = 0;
    for (const { id, p, i, x } of all) for (const to of [null, g, inner, a]) for (let at = -1; at <= 4; at++) {
      const t0 = tree(be), want = JSON.parse(t0), find = (ns) => { for (const y of ns) { if (y.id === to) return y; const r = y.children && find(y.children); if (r) return r; } return null; };
      const drop = (ns) => { const k = ns.findIndex((y) => y.id === id); if (k >= 0) return ns.splice(k, 1)[0]; for (const y of ns) { const r = y.children && drop(y.children); if (r) return r; } return null; };
      const node = drop(want), into = to === null ? want : has(x, to) ? null : find(want)?.children;
      const ok = !!into && at >= 0 && at <= into.length, r = be.layerMoveTo(id, to, at);
      eq(r.ok, ok, `${id} → ${to}:${at}`);
      if (!ok) { refused++; eq(tree(be), t0); continue; }
      into.splice(at, 0, node); eq(tree(be), JSON.stringify(want));
      if (to === p && at === i) { still++; continue; }
      moved++; assert(be.undo()); eq(tree(be), t0);
    }
    eq(still, all.length); assert(moved > 20 && refused > 20);
    eq(be.layerMoveTo(999, null, 0).ok, false); be.dispose();
  });
  it("拿一批像素新建图层（三维导入工单第一期第 1 刀）：像素逐字节照给的、矩形外空白；插在哪同 layerAdd；一步；不对的什么都不写", () => {
    const { be } = mk(), t0 = tree(be), rect = { x: 7, y: 11, w: 23, h: 5 }, px = new Uint8ClampedArray(4 * rect.w * rect.h);
    for (let i = 0; i < px.length; i++) px[i] = (i * 37 + 5) & 255;
    const want = new Uint8ClampedArray(4 * W * H);
    for (let y = 0; y < rect.h; y++) want.set(px.subarray(4 * y * rect.w, 4 * (y + 1) * rect.w), 4 * ((rect.y + y) * W + rect.x));
    be.layerSetActive(be.layerTree()[0].id);
    const r = be.layerAddWithPixels({ bytes: px, rect }, "图"); assert(r.ok, r.msg);
    eq(shape(be), "a,图,g[b],c"); eq(be.docInfo().activeId, r.id); assert(same(layer(be, r.id), want), "逐字节");
    undoRedo(be, t0, tree(be)); assert(same(layer(be, r.id), want), "重做之后");
    const top = be.layerAddWithPixels({ bytes: px, rect }, "顶", "top"); assert(top.ok); eq(shape(be), "a,图,g[b],c,顶");
    const empty = be.layerAddWithPixels({ bytes: new Uint8ClampedArray(0), rect: { x: 0, y: 0, w: 0, h: 0 } }, "空"); assert(empty.ok); eq(layer(be, empty.id).some((v) => v !== 0), false);
    const t1 = tree(be), steps = () => [be.canUndo(), be.canRedo()].join();
    const s1 = steps();
    for (const [bad, msg] of [
      [{ bytes: px, rect: { ...rect, x: W - 22 } }, "bad-rect"], [{ bytes: px, rect: { ...rect, y: -1 } }, "bad-rect"], [{ bytes: px, rect: { ...rect, x: 1.5 } }, "bad-rect"],
      [{ bytes: px.subarray(4), rect }, "bad-bytes"], [{ bytes: px, rect: { ...rect, w: 22 } }, "bad-bytes"],
    ]) { eq(be.layerAddWithPixels(bad, "x").msg, msg); eq(tree(be), t1); eq(steps(), s1); }
    const edge = be.layerAddWithPixels({ bytes: new Uint8ClampedArray(4 * W * H).fill(9), rect: { x: 0, y: 0, w: W, h: H } }, "满"); assert(edge.ok, "正好铺满画布");
    be.dispose();
  });
});
