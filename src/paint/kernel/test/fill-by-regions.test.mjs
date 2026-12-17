// 照区号图填色（src/backend/plugins/fill-by-regions.ts）。created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 26 刀）
// 内核自己的测试（test/kernel-tests.json）：不读仓里的文件。随机的区号图对一份笨办法（整张读出来、一个一个算）；8、16、32 位和三种矩形的交法一样；锁着、清空；一次一步；样子不对 = 抛。
import "./kernel-shim.mjs";
import { describe, it, assert, eq } from "./runner.mjs";
import { WeebPaintBackend } from "../src/backend/weebpaint-backend.ts";
import { fillByRegions } from "../src/backend/plugins/fill-by-regions.ts";

const W = 300, H = 280;   // 跨图块（一格 256）
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** 空白、半透明、不透明三种都有。 */
function noise(seed) {
  const r = rng(seed), b = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { const k = r(), a = k < 0.3 ? 0 : k < 0.6 ? 255 : 1 + Math.floor(r() * 254); if (a) { b[4 * i] = r() * 256; b[4 * i + 1] = r() * 256; b[4 * i + 2] = r() * 256; b[4 * i + 3] = a; } }
  return b;
}
function mk(images, lockAlpha = false) {
  const nodes = images.map((bytes, i) => ({ id: i + 1, name: `L${i + 1}`, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha, pixels: bytes ? { rect: { x: 0, y: 0, w: W, h: H }, bytes } : null }));
  const be = WeebPaintBackend.fromData({ width: W, height: H, activeId: 1, referenceLayerId: null, nodes }, {}), ids = [];
  be.wp2.layerTree.eachLeaf((l) => ids.push(l.id));
  return { be, ids, read: (i) => be.wp2.layerTiles.getRegion(i, 0, 0, W, H), depth: () => be.history.steps.depth() };
}
const same = (a, b) => Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
const ok = (r) => { assert(r.ok, r.msg); return r; };
const whole = (ids) => ({ ids, rects: [{ x: 0, y: 0, w: W, h: H, offset: 0, stride: W }] });
const cells = (n, seed) => { const r = rng(seed), by = Array.from({ length: 80 }, () => Math.floor(r() * n)); return Int32Array.from({ length: W * H }, (_, i) => by[Math.floor((i % W) / 40) + 10 * Math.floor(Math.floor(i / W) / 40)]); };
function oracle(before, map, named, color, locked) {
  const out = new Uint8ClampedArray(before);
  let texels = 0;
  for (let i = 0; i < map.length; i++) {
    if (!named.includes(map[i])) continue;
    texels++;
    if (!color) out.set([0, 0, 0, 0], 4 * i);
    else if (!locked) out.set([...color, 255], 4 * i);
    else if (before[4 * i + 3]) out.set(color, 4 * i);
  }
  return { out, texels };
}

describe("fillByRegions", () => {
  for (const locked of [false, true]) for (const color of [[200, 3, 77], null]) it(`${color ? "填色" : "清空"}${locked ? "，图层锁着不透明度" : ""}：= 笨办法；8、16、32 位、几种矩形一样；别的图层不动；一步撤销`, () => {
    const { be, ids, read, depth } = mk([noise(1), noise(2)], locked), before = ids.map(read), map = cells(12, 7), named = [0, 3, 4, 11, 3, 5000], want = oracle(before[1], map, named, color, locked);
    const big = new Int32Array((W + 7) * (H + 3)).fill(3); for (let y = 0; y < H; y++) big.set(map.subarray(y * W, (y + 1) * W), (y + 2) * (W + 7) + 4);
    const ways = [whole(map), whole(Uint8Array.from(map)), whole(Uint16Array.from(map)), { ids: big, rects: [{ x: 0, y: 0, w: W, h: H, offset: 2 * (W + 7) + 4, stride: W + 7 }] },
      { ids: map, rects: [{ x: 0, y: 0, w: 130, h: H, offset: 0, stride: W }, { x: 130, y: 0, w: W - 130, h: H, offset: 130, stride: W }] }];
    for (const m of ways) {
      const res = ok(fillByRegions(be, { layerId: ids[1], map: m, regions: Int32Array.from(named), color }));
      eq(res.texels, want.texels); eq(res.changed, true); eq(depth(), 1);
      assert(same(read(ids[1]), want.out), "和笨办法不一样"); assert(same(read(ids[0]), before[0]), "别的图层动了");
      be.undo(); assert(same(read(ids[1]), before[1]), "撤销");
    }
    be.redo(); assert(same(read(ids[1]), want.out), "重做");
    be.dispose();
  });
  it("空白的图层也填得上；没有矩形盖到的、区号 < 0 的不动；外框", () => {
    const { be, ids, read } = mk([null]), map = new Int32Array(100).fill(-1); map[0] = 2; map[33] = 2; map[34] = 1;
    const res = ok(fillByRegions(be, { layerId: ids[0], map: { ids: map, rects: [{ x: 250, y: 250, w: 10, h: 10, offset: 0, stride: 10 }] }, regions: Int32Array.of(2), color: [9, 8, 7] }));
    eq(JSON.stringify(res), JSON.stringify({ ok: true, texels: 2, changed: true, rect: { x: 250, y: 250, w: 4, h: 4 } }));
    const px = read(ids[0]), filled = []; for (let i = 0; i < W * H; i++) if (px[4 * i + 3]) filled.push(`${i % W},${Math.floor(i / W)}:${px.subarray(4 * i, 4 * i + 4).join()}`);
    eq(filled.join(" "), "250,250:9,8,7,255 253,253:9,8,7,255");
    be.dispose();
  });
  it("什么都没变 = 什么也没记；清干净了的图块放掉", () => {
    const { be, ids, depth } = mk([null]), m = whole(new Int32Array(W * H)), fill = (color, regions = Int32Array.of(0)) => ok(fillByRegions(be, { layerId: ids[0], map: m, regions, color }));
    eq(fill(null).changed, false); eq(fill([1, 2, 3], new Int32Array(0)).rect, null); eq(depth(), 0);
    eq(fill([1, 2, 3]).changed, true); eq(fill([1, 2, 3]).changed, false); eq(depth(), 1);
    eq(fill(null).changed, true); eq(be.wp2.layerTiles.tilesetPixels(be.wp2.layerTree.leafById(ids[0]).pixelsRef).isEmpty(), true);
    be.dispose();
  });
  it("样子不对 = 抛，一个字节都没写", () => {
    const { be, ids, read, depth } = mk([noise(5)]), before = read(ids[0]), map = whole(new Int32Array(W * H)), good = { layerId: ids[0], map, regions: Int32Array.of(0), color: [0, 0, 0] };
    for (const [bad, re] of [[{ layerId: 99 }, /no layer/], [{ color: [0, 0, 256] }, /whole numbers/], [{ color: [0, 0.5, 0] }, /whole numbers/], [{ regions: Int32Array.of(0, -1) }, /negative/],
      [{ map: { ids: map.ids, rects: [{ x: 1, y: 0, w: W, h: 10, offset: 0, stride: W }] } }, /outside the canvas/], [{ map: { ids: new Float32Array(W * H), rects: map.rects } }, /Uint8Array/]]) {
      let said = ""; try { fillByRegions(be, { ...good, ...bad }); } catch (e) { said = e.message; }
      assert(re.test(said), `${re}: ${said}`);
    }
    assert(same(read(ids[0]), before)); eq(depth(), 0);
    be.dispose();
  });
});
