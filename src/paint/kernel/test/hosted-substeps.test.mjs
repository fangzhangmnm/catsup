// 子步（src/backend/plugins/hosted-substeps.ts；三维绘制返工工单第 7 刀，设计 = CatsUp ai-docs/20261216-paint-rework-workorder.md 第二十一节）。created 2026-12-16 by Claude Opus 5.5
// 问题陈述：
//   输入 = 一串宿主的步；每一步里随机做画画的操作（画一块、图层加删挪合并拆、翻转、旋转、换画布大小、背景、选区），中间随机立子步、回到子步，最后落定或者取消。
//   输出 = 回到第 k 个子步 = 立它那一刻的画，逐字节；落定之后对调一次 = 这一步开头的画，再对调一次 = 落定时的画；并和不并两种一样。
//   对照 = 每一刻真的抄下来的整幅画（每层整张像素的指纹、结构、背景、选区），不是手抄的期望值。
// 内核自己的测试（test/kernel-tests.json）：不读仓里的文件。
import { describe, it, assert, eq } from "./runner.mjs";
import { PaintingWorkpiece } from "../src/backend/workpiece/painting-workpiece.ts";
import { StepOrderError } from "../src/backend/workpiece/hosted-steps.ts";
import { Workpiece } from "../src/backend/workpiece/workpiece.ts";
import { WeebPaintBackend } from "../src/backend/weebpaint-backend.ts";
import { HostedSubsteps } from "../src/backend/plugins/hosted-substeps.ts";
import { Selection } from "../src/backend/selection.ts";
import { CpuTilePool } from "../src/backend/tiles/cpu-tile-pool.ts";
import { appTilePool } from "../src/backend/tiles/app-tile-pool.ts";

const W = 270, H = 60;   // 宽过一个图块：一层有两格
const solid = (w, h, c) => { const b = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) b.set(c, i * 4); return b; };
const hash = (b) => { const u = new Uint32Array(b.buffer, b.byteOffset, b.byteLength >> 2); let x = 2166136261; for (let i = 0; i < u.length; i++) { x ^= u[i]; x = Math.imul(x, 16777619); } return (x >>> 0).toString(16); };
const throwsOrder = (fn, msg) => { try { fn(); } catch (e) { assert(e instanceof StepOrderError, `${msg}：抛的不是 StepOrderError（${e?.message}）`); return; } throw new Error(`${msg}：应当抛`); };

const made = [];
/** 一件作品；merge = false：把组件的 mergeRecords 盖掉 = 一条都不并（对照）。 */
function makeArt({ merge = true, refuse } = {}) {
  const errs = [], sub = new HostedSubsteps({ refuse, onUnrecoverable: (e) => { errs.push(e); sub.steps.clear(); } });
  const wp = new PaintingWorkpiece({ undo: sub.steps, tree: { width: W, height: H }, onTokenLeak: () => {} });
  sub.attach(wp);
  if (!merge) for (const c of [wp.layerTiles, wp.layerTree, wp.background]) c.mergeRecords = undefined;
  const art = { wp, sub, errs, tree: wp.layerTree, tiles: wp.layerTiles };
  art.leaves = () => { const out = []; wp.layerTree.eachLeaf((l) => out.push(l.id)); return out; };
  art.write = (fn) => { const t = wp.begin("op"); try { fn(); } catch (e) { t.cancel(); throw e; } t.commit(); };
  art.paint = (id, x, y, w, h, c) => art.write(() => wp.layerTiles.putRegion(id, x, y, w, h, solid(w, h, c)));
  art.look = () => {
    const v = wp.layerTree.view(), s = wp.selection.view();
    const node = (n) => ("children" in n ? ["g", n.id, n.children.map(node)] : [n.id, n.name, n.visible, n.opacity, hash(wp.layerTiles.getRegion(n.id, 0, 0, v.width, v.height))]);
    return JSON.stringify([v.width, v.height, v.nodes.map(node), wp.background.view(), s ? [s.bboxX, s.bboxY, s.bboxW, s.bboxH] : null]);
  };
  made.push(art);
  return art;
}
const rndOf = (seed) => { let s = seed * 7919; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; };
const int = (rnd, n) => Math.floor(rnd() * n);

/** 随机做一下。交回做了什么。只用编号和现在的样子，所以同一个随机串在并、不并两件作品上做的是同一件事。 */
function randomOp(a, rnd) {
  const v = a.tree.view(), id = a.leaves()[int(rnd, a.leaves().length)], r = rnd();
  const color = [int(rnd, 255), int(rnd, 255), 40, 255], x = int(rnd, v.width - 20), y = int(rnd, v.height - 20);
  if (r < 0.4) { a.paint(id, x, y, 20, 20, color); return "paint"; }
  if (r < 0.5) { a.write(() => a.tree.addLayer("n")); return "add"; }
  if (r < 0.58) { if (a.leaves().length > 1) a.write(() => a.tree.removeLayer(id)); return "remove"; }
  if (r < 0.64) { a.write(() => a.tree.moveLayer(id, rnd() < 0.5 ? 1 : -1)); return "move"; }
  if (r < 0.68) { a.write(() => { const l = a.tree.addLayer("m"); if (l) a.tiles.putRegion(l.id, x, y, 20, 20, solid(20, 20, color)); }); return "add+paint"; }
  if (r < 0.72) { a.write(() => { a.tiles.putRegion(id, x, y, 20, 20, solid(20, 20, color)); if (a.leaves().length > 1) a.tree.removeLayer(id); }); return "paint+remove"; }
  if (r < 0.78) { a.write(() => a.tiles.flipHorizontalAll()); return "flip"; }
  if (r < 0.82) { a.write(() => { a.tiles.rotate90All(1); a.tree.setTreeProp("width", v.height); a.tree.setTreeProp("height", v.width); }); return "rotate"; }
  if (r < 0.86) { a.write(() => a.tiles.offsetWrapAll(7, 3)); return "offset"; }
  if (r < 0.91) { const w = 240 + int(rnd, 60), h = 40 + int(rnd, 40); a.write(() => { a.tiles.resizeAllLeaves((_i, lp) => lp.cropped(0, 0, w, h)); a.tree.setTreeProp("width", w); a.tree.setTreeProp("height", h); }); return "resize"; }
  if (r < 0.95) { a.write(() => a.wp.background.setColor(`#${String(100000 + int(rnd, 899999))}`)); return "background"; }
  a.write(() => a.wp.selection.set(Selection.fromGray8Region(x, y, 2, 2, new Uint8Array(4).fill(255)))); return "select";
}

describe("子步（hosted-substeps）", () => {
  it("随机走：回到第 k 个子步 = 那一刻的画；落定后来回对调 = 开头 / 落定时的画；并和不并一样；变了什么不漏报；全丢掉之后活步为零", () => {
    let rewinds = 0, joins = 0, fewer = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const looks = [];
      for (const merge of [true, false]) {
        const a = makeArt({ merge }), rnd = rndOf(seed), hist = [], seen = [];
        let cur = 0, asked = a.look();
        const ask = (now = a.look()) => { const c = a.sub.changes("asked"); if (now !== asked) assert(c !== null, `种子 ${seed}：变了却说没变`); asked = now; };
        for (let i = 0; i < 12; i++) {
          const r = rnd();
          if (r < 0.25 && cur > 0) { const e = hist[--cur]; a.sub.swap(e.step); eq(a.look(), e.before, `种子 ${seed} 撤销`); }
          else if (r < 0.4 && cur < hist.length) { const e = hist[cur++]; a.sub.swap(e.step); eq(a.look(), e.after, `种子 ${seed} 重做`); }
          else {
            const before = a.look(), marks = [], log = [];
            for (let j = 0, n = 2 + int(rnd, 9); j < n; j++) {
              const q = rnd();
              if (q < 0.25) { a.sub.mark(); marks.push(a.look()); log.push("mark"); }
              else if (q < 0.4) { const k = int(rnd, marks.length + 1); a.sub.rewindTo(k); marks.length = k; eq(a.look(), k ? marks[k - 1] : before, `种子 ${seed} 回到子步 ${k}（${log.join(" ")}）`); log.push(`rewind ${k}`); rewinds++; }
              else log.push(randomOp(a, rnd));
              const now = a.look();
              if (rnd() < 0.3) ask(now);
              if (now !== before) assert(a.sub.changes("step") !== null, `种子 ${seed}：这一步变了却说没变`);
              if (marks.length && now !== marks[marks.length - 1]) assert(a.sub.changes("substep") !== null, `种子 ${seed}：这个子步变了却说没变`);
            }
            if (rnd() < 0.15) { a.sub.rewindTo(0); eq(a.sub.seal(), null, "取消之后没有可封的"); eq(a.look(), before, `种子 ${seed} 取消`); continue; }
            const after = a.look(), pos = a.wp.stateVersion, sealed = a.sub.seal();
            eq(a.look(), after, "落定不改画"); eq(a.wp.stateVersion, pos, "落定之后停的还是同一个位置");
            if (!sealed) { eq(after, before, "没有可封的 = 没变"); continue; }
            a.sub.swap(sealed); eq(a.look(), before, `种子 ${seed} 对调一次（${log.join(" ")}）`);
            a.sub.swap(sealed); eq(a.look(), after, `种子 ${seed} 对调两次（${log.join(" ")}）`);
            for (const e of hist.splice(cur)) a.sub.dispose(e.step);
            hist.push({ step: sealed, before, after }); cur++; joins++;
            seen.push(sealed.entries.length);
          }
          ask();
        }
        looks.push(a.look());
        (merge ? (a.n = seen) : null);
        if (!merge) fewer += seen.reduce((x, y) => x + y, 0) - made[made.length - 2].n.reduce((x, y) => x + y, 0);
        for (const e of hist) a.sub.dispose(e.step);
        eq(a.sub.steps.liveCount(), 0, `种子 ${seed} 活步`); eq(a.errs.length, 0, "没有不可恢复");
      }
      eq(looks[0], looks[1], `种子 ${seed}：并和不并`);
    }
    assert(rewinds > 20 && joins > 40 && fewer > 40, `真走到过：退回 ${rewinds}，落定 ${joins}，并掉的记录 ${fewer}`);
  });

  it("同一格写 8 次：并好的记录里这一格只留一块，中间的当场还给图块池", () => {
    const a = makeArt(), id = a.leaves()[0];
    a.paint(id, 0, 0, 10, 10, [1, 1, 1, 255]); a.sub.seal();
    const n0 = appTilePool().stats().count;
    for (let i = 0; i < 8; i++) { a.sub.mark(); a.paint(id, i, 0, 10, 10, [i * 20, 2, 3, 255]); }
    eq(appTilePool().stats().count, n0 + 8, "落定之前每次都留着");
    const s = a.sub.seal();
    eq(s.entries.length, 1); eq(s.entries[0].data.layers[0].tiles.length, 1, "这一格一块");
    eq(appTilePool().stats().count, n0 + 1, "中间的 7 块还了");
    eq(a.tiles.tilesetRefs(s.entries[0].data.layers[0].tilesetId) >= 2, true, "记录还持着那一层的引用");
  });

  it("翻转照那一刻的叶走：加图层、翻转、删图层不许越过翻转去并", () => {
    const a = makeArt(), id = a.leaves()[0];
    a.paint(id, 3, 5, 40, 20, [200, 0, 0, 255]); a.sub.seal();
    const before = a.look();
    a.write(() => a.tree.addLayer("x")); a.write(() => a.tiles.flipHorizontalAll()); a.write(() => a.tree.removeLayer(id));
    const after = a.look(), s = a.sub.seal();
    eq(s.entries.map((e) => e.c.kind).join(), "layerTree,layerTiles,layerTree", "三条都留着");
    a.sub.swap(s); eq(a.look(), before); a.sub.swap(s); eq(a.look(), after);
  });

  it("令牌开着：立子步、回到子步、落定、对调都当场拒，什么都没碰；没有的子步、没接上作品也拒", () => {
    const a = makeArt(), id = a.leaves()[0];
    a.paint(id, 0, 0, 5, 5, [9, 9, 9, 255]);
    const old = a.sub.seal(); a.sub.mark(); a.paint(id, 8, 0, 5, 5, [9, 0, 9, 255]);
    const look = a.look(), pos = a.wp.stateVersion, t = a.wp.begin("x");
    assert(a.sub.refusal() !== null); eq(a.sub.changes("step"), "all", "写到一半问 = 照全变了算");
    for (const [f, n] of [[() => a.sub.mark(), "mark"], [() => a.sub.rewindTo(0), "rewindTo"], [() => a.sub.seal(), "seal"], [() => a.sub.swap(old), "swap"]]) throwsOrder(f, n);
    t.cancel();
    eq(a.look(), look); eq(a.wp.stateVersion, pos); eq(a.sub.refusal(), null);
    throwsOrder(() => a.sub.rewindTo(2), "没有第 2 个子步");
    throwsOrder(() => new HostedSubsteps({ onUnrecoverable() {} }).mark(), "没接上作品");
    a.sub.rewindTo(1); a.sub.rewindTo(0); eq(a.sub.seal(), null);
  });

  it("变了什么：只报碰过的组件；撤销又重做回来 = 没变；问在一步中间、落定之后再撤销 = 照报", () => {
    const a = makeArt(), id = a.leaves()[0], names = (c) => (c instanceof Set ? [...c].sort().join() : c);
    eq(a.sub.changes("asked"), null);
    a.write(() => a.wp.background.setColor("#123456"));
    eq(names(a.sub.changes("step")), "background"); a.sub.mark(); eq(a.sub.changes("substep"), null);
    a.paint(id, 0, 0, 5, 5, [9, 9, 9, 255]);
    eq(names(a.sub.changes("substep")), "layerTiles"); eq(names(a.sub.changes("step")), "background,layerTiles");
    eq(names(a.sub.changes("asked")), "background,layerTiles"); eq(a.sub.changes("asked"), null, "问完清账");
    a.paint(id, 9, 0, 5, 5, [9, 9, 9, 255]);
    const s = a.sub.seal();
    a.sub.swap(s); eq(names(a.sub.changes("asked")), "background,layerTiles", "问的那个位置落定之后没有了：撤销照报，不许说没变");
    a.sub.swap(s); a.sub.changes("asked");
    a.sub.swap(s); a.sub.swap(s); eq(a.sub.changes("asked"), null, "撤销又重做");
    a.sub.mark(); a.sub.steps.clear();
    eq(a.sub.changes("asked"), "all", "作废过"); eq(a.sub.changes("step"), "all"); a.sub.rewindTo(1); eq(a.sub.seal(), null);
    eq(a.sub.changes("asked"), null);
  });

  it("refuse：不收的那一步翻回去、丢掉、从 commit 抛出来，画和没写一样", () => {
    let no = false;
    const a = makeArt({ refuse: () => (no ? "not now" : null) }), look = a.look();
    no = true;
    let msg = ""; try { a.paint(a.leaves()[0], 0, 0, 5, 5, [9, 9, 9, 255]); } catch (e) { msg = e.message; }
    assert(/not now/.test(msg) || /already closed/.test(msg), msg);
    eq(a.look(), look); eq(a.sub.steps.liveCount(), 0); eq(a.sub.changes("step"), null); eq(a.sub.inStep, false);
  });

  it("翻步时组件抛 = onUnrecoverable 一次、错照抛；hint 和标签接得上", () => {
    class Val { constructor(wp) { this.kind = "val"; this._wp = wp; this.v = 0; this._o = null; this.boom = false; } set(x) { this._wp._componentWrite(this); if (!this._o) this._o = { v: this.v }; this.v = x; } sealRecord() { const o = this._o; this._o = null; return o; } swapRecord(d) { if (this.boom) throw new Error("swap boom"); const c = this.v; this.v = d.v; return { v: c }; } recordBytes() { return 8; } disposeRecord() {} }
    class Wp extends Workpiece { constructor(o) { super(o); this.val = new Val(this); this.register(this.val, { undo: "recorded" }); } }
    const errs = [], sub = new HostedSubsteps({ onUnrecoverable: (e) => { errs.push(e); sub.steps.clear(); } }), wp = new Wp({ undo: sub.steps }), said = [];
    sub.attach(wp);
    const set = (x, label) => { const t = wp.begin(label); wp.val.set(x); t.commit({ hint: (d) => said.push(`${label} ${d}`) }); };
    set(1, "a"); set(2, "b"); set(3, "a");
    const s = sub.seal();
    eq(s.label, "a+b"); eq(s.entries.length, 3, "没写 mergeRecords 的组件照先后留着");
    sub.swap(s); eq(wp.val.v, 0); sub.swap(s); eq(wp.val.v, 3);
    eq(said.join(), "a undo,b undo,a undo,a redo,b redo,a redo");
    wp.val.boom = true;
    let msg = ""; try { sub.swap(s); } catch (e) { msg = e.message; }
    eq(msg, "swap boom"); eq(errs.length, 1); eq(sub.steps.liveCount(), 0);
    // 不收的那一步翻回去时抛：同样算
    const errs2 = [], s2 = new HostedSubsteps({ refuse: () => "no", onUnrecoverable: (e) => { errs2.push(e); s2.steps.clear(); } }), w2 = new Wp({ undo: s2.steps });
    s2.attach(w2); w2.val.boom = true;
    const t = w2.begin("x"); w2.val.set(1); msg = ""; try { t.commit(); } catch (e) { msg = e.message; }
    eq(msg, "swap boom"); eq(errs2.length, 1); eq(s2.steps.liveCount(), 0);
  });

  it("joinTail：不挨着、不是末尾、丢掉的步都拒，什么都没碰", () => {
    const a = makeArt(), id = a.leaves()[0], got = [];
    for (let i = 0; i < 3; i++) { a.paint(id, i * 9, 0, 5, 5, [i, 9, 9, 255]); got.push(a.sub._open[i]); }
    const look = a.look();
    throwsOrder(() => a.sub.steps.joinTail([got[0], got[2]]), "不挨着"); throwsOrder(() => a.sub.steps.joinTail([got[0], got[1]]), "不是末尾"); throwsOrder(() => a.sub.steps.joinTail([]), "空的");
    eq(a.look(), look); eq(a.sub.steps.liveCount(), 3);
    const s = a.sub.seal(); throwsOrder(() => a.sub.steps.flip(got[2]), "换掉的那一步不是活步了");
    a.sub.dispose(s); eq(a.sub.steps.liveCount(), 0);
  });

  // 三维绘制返工工单第 19 刀，2026-12-17 Claude Opus 5.5
  it("接在装配根上：步的账只有装配根那一份；装载不算进一步里；立子步、退回、落定、对调照旧；上限由宿主递", () => {
    const errs = [], sub = new HostedSubsteps({ onUnrecoverable: (e) => errs.push(e) });
    const px = (c) => ({ rect: { x: 0, y: 0, w: 4, h: 4 }, bytes: solid(4, 4, c) }), leaf = (name, c) => ({ name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: px(c) });
    const be = WeebPaintBackend.fromData({ width: W, height: H, nodes: [leaf("a", [1, 2, 3, 255]), leaf("b", [4, 5, 6, 255])] }, { stepHost: sub.host, maxLayers: 3, maxSide: 300 });
    sub.attach(be.wp2, be.hostedSteps);
    assert(sub.steps === be.hostedSteps && be.history.steps === be.hostedSteps, "同一份账");
    eq(sub.inStep, false); eq(sub.changes("asked"), null); eq(be.hostedSteps.liveCount(), 0);
    eq(JSON.stringify(be.background()), JSON.stringify(new PaintingWorkpiece({ undo: new HostedSubsteps({ onUnrecoverable() {} }).steps, tree: { width: 1, height: 1 } }).background.view()), "数据里没写背景 = 没有背景，不补白");
    const names = () => be.layerTree().map((n) => n.name).join();
    eq(names(), "a,b");
    be.layerSetProp(be.layerTree()[0].id, "name", "A"); sub.mark();
    eq(be.layerAdd("c").ok, true); eq(be.layerAdd("d").msg, "maxLayers", "宿主递的图层数上限");
    sub.rewindTo(1); eq(names(), "A,b");
    eq(be.crop(0, 0, 301, 10).ok, false, "宿主递的边长上限"); eq(be.crop(0, 0, 300, 10).ok, true);
    const s = sub.seal(); sub.swap(s); eq(names(), "a,b"); eq(be.docInfo().width, W); sub.swap(s); eq(names(), "A,b"); eq(be.docInfo().width, 300);
    let msg = ""; try { const other = new HostedSubsteps({ onUnrecoverable() {} }); other.steps; other.attach(be.wp2, be.hostedSteps); } catch (e) { msg = e.message; }
    assert(/its own steps/.test(msg), "已经有自己的一份账 = 抛");
    be.dispose(); eq(sub.steps.liveCount(), 0); eq(errs.length, 0);
    const plain = WeebPaintBackend.blank({ width: 8, height: 8 }); eq(plain.hostedSteps, null); eq(plain.crop(0, 0, 8193, 1).ok, false); eq(plain.crop(0, 0, 8192, 1).ok, true); plain.dispose();
  });

  it("（收尾）清掉这些作品的步：图块的句柄都还回去（泄漏门在整个套件跑完后查）", () => {
    for (const a of made) a.sub.steps.clear();
    made.length = 0;
    eq(CpuTilePool.leaksSeen, 0);
  });
});
