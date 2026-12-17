// v0.8 T3b-2 · LayerTree 门面行为锁（换心后：withPoint + LayerTree(json) verbs；旧 operator 流退役）。
// （区分 layer-tree-json.test.mjs——那是 v2 树组件的 verb 契约；本文件测 workpiece.layers 门面 =
//   app 调用面的「写即记账」行为：undo/redo 往返、checkpoint 聚合、keep-one、hint 文案。）
// 迁移自旧 operator-流版（v0.8.1 S1）——锚语义逐条保留：
//   - addLayer/duplicateNode = 创建即记账（undo 摘层回 prevActive、redo 连像素恢复——像素随
//     tileset 在 record 根里保活，v2 天然给出旧「undo 摘层时才捕 spec」的效果）；
//   - deleteGroup 删到 0 叶自动补空层；removeLayer keep-one 守卫透传；
//   - checkpoint:false 微步聚合（import 单整点语义 v0.7.41）；
//   - setLayerProp（拖动预览走 view 镜像、提交单账）；clearLayer 像素还原；
//   - statuses → step.hint（undo/redo 状态栏文案）；装配纪律 throw。
// mergeDown 走 GL 合成，node 不可测（归 gl-smoke/真机批，同旧注）。
import { describe, it, assert, eq } from "./runner.mjs";
import { seedWrite } from "./helpers.mjs";
import { PaintingWorkpiece } from "../src/backend/workpiece/painting-workpiece.ts";
import { PaintingView, flattenViewLeaves, countViewLeaves } from "../src/backend/workpiece/painting-view.ts";
import { History } from "../src/backend/workpiece/history.ts";
import { LayersFace } from "../src/backend/layers-face.ts";

// 测试卫生：统一释放（防 tile-pool FR 泄漏 assert 刷屏）
const _ctxs = [];
function mk() {
  let unrec = 0;
  const statuses = [];
  // 不可恢复 = 响亮失败（2026-10-10 Claude Opus 5.5）：原先只计数不断言，explode 用例撞「layer gone at undo swap」
  //   整栈清空却照样绿（树账先撤完，层数/像素断言恰好都对）。本文件没有故意触发不可恢复的用例。
  const h = new History({ maxQuotaBytes: 1 << 30, onUnrecoverable: (e) => { unrec++; throw new Error(`unrecoverable undo: ${e?.message ?? e}`); } });
  const wp2 = new PaintingWorkpiece({ undo: h.stack, tree: { width: 128, height: 128 } });
  const doc = new PaintingView(wp2);
  h.attach(wp2);
  const lt = new LayersFace({ history: h, tree: wp2.layerTree, tiles: wp2.layerTiles, port: doc, status: (m) => statuses.push(m),
    compositorBytes: (_n, w, hh) => { const data = new Uint8ClampedArray(4 * w * hh); for (let i = 0; i < data.length; i += 4) data.set([9, 8, 7, 255], i); return { data, w, h: hh }; } });   // 假的合成面：整张一个颜色
  _ctxs.push({ h });
  return { doc, wp2, h, lt, unrec: () => unrec, statuses };
}
const px = (r, g, b, a) => new Uint8ClampedArray([r, g, b, a]);
const readPx = (L, x, y) => Array.from(L.getImageData(x, y, 1, 1).data).join(",");   // eq 是严格 !== → 转字符串比对

describe("workpiece-layer-tree · 装配纪律（T5：History 编排器）", () => {
  it("未 attach 就 withPoint → throw；重复 attach → throw", () => {
    let unrec = 0;
    const h = new History({ maxQuotaBytes: 1 << 20, onUnrecoverable: () => { unrec++; } });
    const wp2 = new PaintingWorkpiece({ undo: h.stack, tree: { width: 64, height: 64 } });
    _ctxs.push({ h, wp2 });
    let threw = false;
    try { h.withPoint("x", {}, () => {}); } catch { threw = true; }
    assert(threw, "未 attach 的 withPoint 必须 throw");
    h.attach(wp2);
    assert(h.withPoint("x", {}, () => {}).ok, "attach 后 withPoint 可用（空 fn 不占步）");
    let threw2 = false;
    try { h.attach(wp2); } catch { threw2 = true; }
    assert(threw2, "重复 attach 必须 throw");
    eq(unrec, 0, "全程无不可恢复");
  });
});

describe("workpiece-layer-tree · addLayer（创建即记账）", () => {
  it("add(微步) → 同 token 填像素 → 封口 → undo 摘层回 prevActive → redo 连像素恢复", () => {
    const { doc, h, lt, unrec } = mk();
    const base = doc.activeLayer;
    const a = lt.addLayer("导入测试", { checkpoint: false });   // v2 合规形：加层+像素同一个整点
    assert(a.ok, "addLayer ok");
    const L = a.layer;
    eq(doc.activeLayer.id, L.id, "新层为 active");
    L.pixels.putRegion(7, 7, 1, 1, px(9, 8, 7, 255));   // token 开着 → 写时扣押收进同一步
    h.sealCheckpoint();
    eq(countViewLeaves(doc.layers), 2, "两叶");
    h.undo();
    eq(countViewLeaves(doc.layers), 1, "undo 摘层");
    eq(doc.activeLayer.id, base.id, "active 回创建前");
    h.redo();
    eq(countViewLeaves(doc.layers), 2, "redo 恢复层");
    const L2 = flattenViewLeaves(doc.layers).find((x) => x.name === "导入测试");
    assert(L2, "redo 后层还在");
    eq(readPx(L2, 7, 7), "9,8,7,255", "redo 连像素恢复");
    eq(unrec(), 0, "全程无不可恢复");
  });

  it("checkpoint:false 微步与后续步封成一个整点（v0.7.41 import 单整点语义）", () => {
    const { doc, h, lt } = mk();
    lt.addLayer("微步层", { checkpoint: false });
    const L = doc.activeLayer;
    lt.setLayerProp(L.id, "opacity", 0.5);   // 默认封口 → [addLayer, prop] 一个整点
    eq(countViewLeaves(doc.layers), 2, "加层生效");
    h.undo();
    eq(countViewLeaves(doc.layers), 1, "一次 undo 整包消失（含加层）");
  });
});

describe("workpiece-layer-tree · duplicateNode", () => {
  it("复制叶含像素 → undo/redo 往返", () => {
    const { doc, h, lt } = mk();
    const src = doc.activeLayer;
    seedWrite(src, () => src.pixels.putRegion(3, 3, 1, 1, px(1, 2, 3, 255)));   // 基线内容（种子，不入 undo——C7 硬化后走显式态）
    const a = lt.duplicateNode(src.id);
    assert(a.ok, "duplicate ok");
    eq(readPx(a.layer, 3, 3), "1,2,3,255", "像素已复制");
    h.undo();
    eq(countViewLeaves(doc.layers), 1, "undo 摘复制层");
    eq(doc.activeLayer.id, src.id, "active 回源层");
    h.redo();
    eq(countViewLeaves(doc.layers), 2, "redo 恢复");
  });
  it("复制组：递归深拷含像素 → undo/redo 往返", () => {
    const { doc, h, lt } = mk();
    const leaf = doc.activeLayer;
    seedWrite(leaf, () => leaf.pixels.putRegion(2, 2, 1, 1, px(5, 6, 7, 255)));
    const g = lt.addGroup("组");
    assert(g.ok, "建组");
    assert(lt.moveIntoGroup(leaf.id, g.groupId, {}).ok, "叶移入");
    const r = lt.duplicateNode(g.groupId);
    assert(r.ok, "组可复制");
    assert(r.layer.isGroup, "副本是组");
    eq(r.layer.name, "组", "名字照抄原名（与叶 duplicate 一致不改名）");
    eq(countViewLeaves(doc.layers), 2, "副本带出组内叶");
    eq(readPx(r.layer.children[0], 2, 2), "5,6,7,255", "后代叶像素已复制");
    h.undo();
    eq(countViewLeaves(doc.layers), 1, "undo 摘副本组");
    h.redo();
    eq(countViewLeaves(doc.layers), 2, "redo 恢复");
  });
  it("复制缺失 id → {ok:false,'missing'}", () => {
    const { lt } = mk();
    eq(lt.duplicateNode(99999).msg, "missing", "reason 透传");
  });
});

describe("workpiece-layer-tree · removeLayer / deleteGroup", () => {
  it("最后一张叶 keep-one 守卫拒删", () => {
    const { doc, lt } = mk();
    const st = lt.removeLayer(doc.activeLayer.id, doc.activeLayer.name);
    eq(st.ok, false, "拒绝");
    eq(countViewLeaves(doc.layers), 1, "层还在");
  });
  it("deleteGroup 删到 0 叶自动补空层；undo 树整还原", () => {
    const { doc, h, lt } = mk();
    // 唯一叶移进组 → 删组 = 删到 0 叶
    const leafId = doc.activeLayer.id;   // addGroup 会把 active 设为组本身 → 先记叶 id
    const g = lt.addGroup("组");
    assert(g.ok, "建组");
    const gid = g.groupId;
    assert(lt.moveIntoGroup(leafId, gid, {}).ok, "移入");
    const st = lt.deleteGroup(gid, { undoStatus: "恢复组", redoStatus: "删除组" });
    assert(st.ok, "删组 ok");
    eq(countViewLeaves(doc.layers), 1, "补了空层");
    assert(!doc.layers.some((n) => n.isGroup), "组已删");
    h.undo();
    assert(doc.layers.some((n) => n.id === gid), "undo 组回来了");
    h.redo();
    assert(!doc.layers.some((n) => n.isGroup), "redo 再删");
  });
});

describe("workpiece-layer-tree · 组合动词 + hint 文案", () => {
  it("addGroup 失败路径外栈不动；statuses 经 step.hint 报状态栏", () => {
    const { doc, h, lt, statuses } = mk();
    const d0 = h.depth;
    const r = lt.addGroup("甲组", { undoStatus: "撤甲组", redoStatus: "重甲组" });
    assert(r.ok, "ok");
    eq(h.depth, d0 + 1, "入栈一步");
    h.undo();
    assert(!doc.layers.some((n) => n.isGroup), "undo 组消失");
    eq(statuses[statuses.length - 1], "撤甲组", "undo hint 文案");
    h.redo();
    assert(doc.layers.some((n) => n.isGroup), "redo 组回来");
    eq(statuses[statuses.length - 1], "重甲组", "redo hint 文案");
  });
  it("ungroup：children 提到原位；undo 还原", () => {
    const { doc, h, lt } = mk();
    const leafId = doc.activeLayer.id;
    const g = lt.addGroup("外组");
    assert(lt.moveIntoGroup(leafId, g.groupId, {}).ok, "移入");
    assert(lt.ungroup(g.groupId, {}).ok, "解组 ok");
    assert(!doc.layers.some((n) => n.isGroup), "组没了、叶提出来");
    eq(countViewLeaves(doc.layers), 1, "叶保留");
    h.undo();
    assert(doc.layers.some((n) => n.isGroup), "undo 组回来");
  });
  it("explodeLayer：叶同位替换成 n 叶，undo 原叶回来", () => {
    const { doc, h, lt } = mk();
    const src = doc.activeLayer;
    seedWrite(src, () => src.pixels.putRegion(0, 0, 1, 1, px(200, 0, 0, 255)));
    const parts = [
      { data: new Uint8ClampedArray([200, 0, 0, 255]), name: "红" },
      { data: new Uint8ClampedArray([0, 0, 0, 0]), name: "空" },
    ];
    const st = lt.explodeLayer(src.id, parts, { x: 0, y: 0, w: 1, h: 1 }, {});
    assert(st.ok, "explode ok");
    eq(countViewLeaves(doc.layers), 2, "两分片");
    assert(!flattenViewLeaves(doc.layers).some((l) => l.id === src.id), "原叶退场");
    h.undo();
    eq(countViewLeaves(doc.layers), 1, "undo 回单叶");
    eq(readPx(doc.activeLayer, 0, 0), "200,0,0,255", "原叶像素还在");
    h.redo();
    eq(countViewLeaves(doc.layers), 2, "redo 再拆");
    eq(readPx(flattenViewLeaves(doc.layers)[0], 0, 0), "200,0,0,255", "redo 后红分片像素在");
  });
  // 2026-10-10 user 真机 log「layer gone at undo swap」：像素账按**层号**记、swap 时经树找实例 → 出生层（像素账先触）/
  //   死亡层（树账先触）撤销必炸其一，顺序怎么排都补不全。2026-10-13 Claude Fable 5.1：像素账改按 tileset id 记、record 持引用
  //   （layer-tiles 头注 / ADR-0008 §6 可交换性契约）；Opus 10-10 的「createTileset 入册即作废」撤掉（只盖住一种表现）。
  //   下面三条 = 两本账三种相对顺序，都要 undo / redo 干净。
  it("explodeLayer：像素账排在树账前面（新实例入册前就被写）照样 undo / redo", () => {
    const { doc, h, lt } = mk();
    const st = lt.explodeLayer(1, [
      { data: new Uint8ClampedArray([200, 0, 0, 255]), name: "红" },
      { data: new Uint8ClampedArray([0, 0, 200, 255]), name: "蓝" },
    ], { x: 0, y: 0, w: 1, h: 1 }, {});
    assert(st.ok, "explode ok");
    const step = h.stack._steps[h.stack._steps.length - 1];
    eq(step.entries.map((e) => e.c.kind).join(","), "layerTiles,layerTree", "像素账先触、指着出生层——账按 tileset 记，不问树");
    h.undo();
    eq(countViewLeaves(doc.layers), 1, "undo 回单叶");
    h.redo();
    eq(countViewLeaves(doc.layers), 2, "redo 再拆");
    eq(readPx(flattenViewLeaves(doc.layers)[0], 0, 0), "200,0,0,255", "redo 后分片像素在");
  });
  it("同一步：先改旧层 → 建新层 → 写新层：undo 回初态、redo 两层像素都对", () => {
    const { doc, h, lt } = mk();
    const base = doc.activeLayer;
    let newId = null;
    const r = h.withPoint("agg", {}, () => {
      base.pixels.putRegion(1, 1, 1, 1, px(5, 5, 5, 255));
      const a = lt.addLayer("新", { checkpoint: false });
      assert(a.ok, "addLayer ok"); newId = a.layer.id;
      a.layer.pixels.putRegion(2, 2, 1, 1, px(7, 7, 7, 255));
    });
    assert(r.ok, "聚合步 ok");
    const step = h.stack._steps[h.stack._steps.length - 1];
    eq(step.entries.map((e) => e.c.kind).join(","), "layerTiles,layerTree", "像素账先触（旧层）");
    h.undo();
    eq(countViewLeaves(doc.layers), 1, "undo 新层消失");
    eq(readPx(doc.activeLayer, 1, 1), "0,0,0,0", "旧层像素回初态");
    h.redo();
    eq(countViewLeaves(doc.layers), 2, "redo 新层回来");
    const leaves = flattenViewLeaves(doc.layers);
    eq(readPx(leaves.find((l) => l.id === base.id), 1, 1), "5,5,5,255", "旧层像素");
    eq(readPx(leaves.find((l) => l.id === newId), 2, 2), "7,7,7,255", "新层像素");
  });
  it("同一步：先建别的层 → 写 X → 删 X：undo X 带本步前像素回来、redo X 消失、再 undo 仍对", () => {
    const { doc, h, lt } = mk();
    const X = doc.activeLayer;
    assert(h.withPoint("pre", {}, () => X.pixels.putRegion(3, 3, 1, 1, px(1, 2, 3, 255))).ok, "前置步");
    const r = h.withPoint("agg", {}, () => {
      assert(lt.addLayer("别的", { checkpoint: false }).ok, "addLayer ok");
      flattenViewLeaves(doc.layers).find((l) => l.id === X.id).pixels.putRegion(3, 3, 1, 1, px(9, 9, 9, 255));
      assert(lt.removeLayer(X.id, X.name, { checkpoint: false }).ok, "removeLayer ok");
    });
    assert(r.ok, "聚合步 ok");
    const step = h.stack._steps[h.stack._steps.length - 1];
    eq(step.entries.map((e) => e.c.kind).join(","), "layerTree,layerTiles", "树账先触、像素账指着一个已不在树上的层");
    assert(!flattenViewLeaves(doc.layers).some((l) => l.id === X.id), "X 已删");
    h.undo();
    const back = flattenViewLeaves(doc.layers).find((l) => l.id === X.id);
    assert(back, "undo：X 回来");
    eq(readPx(back, 3, 3), "1,2,3,255", "X 像素 = 本步之前");
    h.redo();
    assert(!flattenViewLeaves(doc.layers).some((l) => l.id === X.id), "redo：X 再消失");
    h.undo();
    eq(readPx(flattenViewLeaves(doc.layers).find((l) => l.id === X.id), 3, 3), "1,2,3,255", "二次 undo 仍对");
  });
  // createTileset 只收新建实例：已入册实例二次入册 = 同一实例两个 id = 注册表坏账 → 机械拒收（所有权戳）。
  it("createTileset：已入册（带所有权戳）的实例二次入册 → throw", () => {
    const { wp2 } = mk();
    const ref = wp2.layerTree._json.nodes[0].pixelsRef;
    const lp = wp2.layerTiles.tilesetPixels(ref);
    assert(lp, "拿到首层实例");
    let threw = null;
    try { wp2.layerTiles.createTileset(lp); } catch (e) { threw = e; }
    assert(threw && /already owned/.test(threw.message), `二次入册必须 throw（got: ${threw && threw.message}）`);
  });
  // user 2026-10-13「tile id 是单调增的吗，会不会弄到别人身上了。然后 redo 的时候会恢复 tile id 吗」——两条都是按 tileset id 记账成立的前提。
  it("tileset id 只增不复用；undo / redo 不换 id、不换实例（树根按引用交换，不重跑 verb）", () => {
    const { h, lt, wp2 } = mk();
    const a = lt.addLayer("甲"); assert(a.ok, "addLayer");
    const refA = wp2.layerTree.leafById(a.layer.id).pixelsRef;
    const lpA = wp2.layerTiles.tilesetPixels(refA);
    h.undo();
    eq(wp2.layerTree.leafById(a.layer.id), null, "undo 后树上没有甲");
    assert(wp2.layerTiles.tilesetPixels(refA) === lpA, "注册表里甲的 tileset 还活着（树记录持引用）");
    h.redo();
    eq(wp2.layerTree.leafById(a.layer.id).pixelsRef, refA, "redo 回来是同一个 tileset id");
    assert(wp2.layerTiles.tilesetPixels(refA) === lpA, "同一个实例");
    assert(lt.removeLayer(a.layer.id, "甲").ok, "删甲");
    h.clear();   // 记录驱逐 → 甲的 tileset 释放
    eq(wp2.layerTiles.tilesetPixels(refA), null, "记录没了才释放");
    const b = lt.addLayer("乙"); assert(b.ok);
    const refB = wp2.layerTree.leafById(b.layer.id).pixelsRef;
    assert(refB > refA, `新 id ${refB} > 已释放的旧 id ${refA}：计数器只增，不复用`);
  });
  it("collapseGroup（有合成字节）：组烤成单叶，undo 组回来、redo 单叶像素在", () => {
    const { doc, h, lt } = mk();
    const leafId = doc.activeLayer.id;
    seedWrite(doc.activeLayer, () => doc.activeLayer.putImageData(0, 0, { width: 1, height: 1, data: px(1, 2, 3, 255) }));
    const g = lt.addGroup("组");
    assert(lt.moveIntoGroup(leafId, g.groupId, {}).ok, "移入");
    assert(lt.collapseGroup(g.groupId).ok, "合并为图层 ok");
    assert(!doc.layers.some((n) => n.isGroup), "组烤成叶");
    eq(readPx(doc.activeLayer, 0, 0), "9,8,7,255", "合成字节落进新叶");
    eq(readPx(doc.activeLayer, 1, 0), "0,0,0,0", "只写不空白的那个范围");
    h.undo();
    assert(doc.layers.some((n) => n.isGroup && n.id === g.groupId), "undo 组回来");
    h.redo();
    assert(!doc.layers.some((n) => n.isGroup), "redo 再烤");
    eq(readPx(doc.activeLayer, 0, 0), "9,8,7,255", "redo 后像素在");
  });
  it("stampAll：新叶置顶 + 其余根级节点隐藏，一次 undo 全撤", () => {
    const { doc, h, lt } = mk();
    lt.addLayer("下层");
    const st = lt.stampAll("盖印 1");
    assert(st.ok, "stamp ok");
    eq(doc.layers[doc.layers.length - 1].id, st.layer.id, "置顶");
    assert(doc.layers.filter((n) => n.id !== st.layer.id).every((n) => !n.visible), "其余全隐藏");
    h.undo();
    eq(countViewLeaves(doc.layers), 2, "undo 摘盖印层");
    assert(doc.layers.every((n) => n.visible), "可见性一次撤回");
  });
});

describe("workpiece-layer-tree · setLayerProp / clearLayer / moveLayer", () => {
  it("操作型 prop：undo/redo 值往返", () => {
    const { doc, h, lt } = mk();
    const L = doc.activeLayer;
    lt.setLayerProp(L.id, "visible", false);
    eq(L.visible, false, "生效");
    h.undo();
    eq(L.visible, true, "undo 回");
    h.redo();
    eq(L.visible, false, "redo 回");
  });
  it("拖动预览走 view 镜像（不碰 json），提交单账：undo 回拖动前", () => {
    const { doc, h, lt } = mk();
    const L = doc.activeLayer;
    L.opacity = 0.3;   // 拖动期实时写 view 镜像（json 未动 → record 天然是拖前根）
    const st = lt.setLayerProp(L.id, "opacity", 0.3);
    assert(st.ok, "提交记账 ok");
    h.undo();
    eq(doc.activeLayer.opacity, 1, "undo 回拖动前");
    h.redo();
    eq(doc.activeLayer.opacity, 0.3, "redo 回拖后");
  });
  it("clearLayer：undo 像素还原", () => {
    const { doc, h, lt } = mk();
    const L = doc.activeLayer;
    seedWrite(L, () => L.pixels.putRegion(5, 5, 1, 1, px(4, 5, 6, 255)));
    assert(lt.clearLayer(L.id).ok, "清空 ok");
    eq(readPx(L, 5, 5).split(",")[3], "0", "已清");
    h.undo();
    eq(readPx(L, 5, 5), "4,5,6,255", "undo 还原像素");
  });
  it("moveLayer 同级往返", () => {
    const { doc, h, lt } = mk();
    lt.addLayer("上层");
    const top = doc.activeLayer;
    assert(lt.moveLayer(top.id, -1).ok, "下移 ok");
    eq(doc.layers[0].id, top.id, "在底");
    h.undo();
    eq(doc.layers[1].id, top.id, "undo 回顶");
  });
});

// 测试卫生：统一释放（清栈 = record 驱逐 → tileset 引用计数归零还池；防 FR 泄漏 assert 刷屏）
describe("workpiece-layer-tree · 节点带着的（stack.xml 里这一版不读的；ORA 4 工单第 1 刀）", () => {
  const bagA = { attrs: [["future:a", "1"]], children: ["<future:child/>"] };
  const bagG = { attrs: [["future:g", "2"]], children: [] };
  const docBag = { imageChildrenBeforeRootStack: [], rootStackAttrs: [["name", "root"], ["future:r", "3"]], image: { attrs: [["future:i", "4"]], children: ["<future:after/>"] } };
  const leafData = (id, name, extra = {}) => ({ id, name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null, ...extra });
  const loaded = () => {
    const c = mk();
    c.wp2.load({
      width: 128, height: 128, activeId: 1, referenceLayerId: null, xres: "300", yres: "300", stackXmlCarried: docBag,
      nodes: [
        leafData(1, "a", { carried: bagA, unknownCompositeOp: "svg:hue" }),
        { id: 2, name: "g", visible: true, opacity: 1, mode: "source-over", clippingMask: false, carried: bagG, children: [leafData(3, "in")] },
        leafData(4, "plain"),
      ],
    });
    return c;
  };
  const find = (data, id) => { let f = null; const w = (ns) => { for (const n of ns) { if (n.id === id) f = n; if (n.children) w(n.children); } }; w(data.nodes); return f; };
  const J = (v) => JSON.stringify(v);

  it("读进来 → 交出去：节点的袋子、不认识的混合模式、文件一级带着的都在；新建的画 xres / yres = 72", () => {
    const { wp2 } = loaded();
    const d = wp2.exportData();
    eq(J(find(d, 1).carried), J(bagA)); eq(find(d, 1).unknownCompositeOp, "svg:hue");
    eq(J(find(d, 2).carried), J(bagG)); eq(find(d, 4).carried, undefined);
    eq(d.xres, "300"); eq(d.yres, "300"); eq(J(d.stackXmlCarried), J(docBag));
    const fresh = mk().wp2.exportData();
    eq(fresh.xres, "72"); eq(fresh.yres, "72"); eq(fresh.stackXmlCarried, undefined);
  });
  it("改名、移动、改像素之后还在；撤销重做带着", () => {
    const { doc, wp2, h, lt } = loaded();
    assert(lt.setLayerProp(1, "name", "renamed").ok);
    assert(lt.moveIntoGroup(1, 2, {}).ok);
    const L = doc.findLayer(1);
    seedWrite(L, () => L.pixels.putRegion(3, 3, 1, 1, px(1, 2, 3, 255)));
    eq(J(find(wp2.exportData(), 1).carried), J(bagA)); eq(find(wp2.exportData(), 1).unknownCompositeOp, "svg:hue");
    eq(J(doc.findLayer(1).carried), J(bagA), "活的视图上也有（导出 .ora 那条路从这里拿）");
    h.undo(); h.undo();
    eq(J(find(wp2.exportData(), 1).carried), J(bagA));
    eq(J(wp2.exportData().stackXmlCarried), J(docBag), "文件一级带着的不受撤销影响");
  });
  it("复制：袋子一起复制（组和它里面的都带）；删除：一起没；撤销删除：回来", () => {
    const { wp2, h, lt } = loaded();
    const dupLeaf = lt.duplicateNode(1); assert(dupLeaf.ok);
    eq(J(find(wp2.exportData(), dupLeaf.layer.id).carried), J(bagA)); eq(find(wp2.exportData(), dupLeaf.layer.id).unknownCompositeOp, "svg:hue");
    const dupG = lt.duplicateNode(2); assert(dupG.ok);
    eq(J(find(wp2.exportData(), dupG.layer.id).carried), J(bagG));
    assert(lt.removeLayer(1, "a").ok);
    eq(find(wp2.exportData(), 1), null, "删掉节点，袋子一起没");
    h.undo();
    eq(J(find(wp2.exportData(), 1).carried), J(bagA), "撤销删除，袋子回来");
  });
  it("人换了混合模式：不认识的原文拿掉（撤销回来）；袋子不动", () => {
    const { wp2, h, lt } = loaded();
    assert(lt.setLayerProp(1, "mode", "multiply").ok);
    eq(find(wp2.exportData(), 1).unknownCompositeOp, undefined); eq(find(wp2.exportData(), 1).mode, "multiply");
    eq(J(find(wp2.exportData(), 1).carried), J(bagA));
    h.undo();
    eq(find(wp2.exportData(), 1).unknownCompositeOp, "svg:hue");
    // 改别的属性不碰它
    assert(lt.setLayerProp(1, "opacity", 0.5).ok);
    eq(find(wp2.exportData(), 1).unknownCompositeOp, "svg:hue");
  });
  it("按颜色拆分：每一张都带一份；组烤成一张图层：组的袋子不带过去", () => {
    const { wp2, lt } = loaded();
    const st = lt.explodeLayer(1, [{ data: new Uint8ClampedArray(4), name: "p0" }, { data: new Uint8ClampedArray(4), name: "p1" }], { x: 0, y: 0, w: 1, h: 1 }, { undoStatus: "", redoStatus: "" });
    assert(st.ok);
    const parts = wp2.exportData().nodes.filter((n) => n.name === "p0" || n.name === "p1");
    eq(parts.length, 2);
    for (const p of parts) { eq(J(p.carried), J(bagA)); eq(p.unknownCompositeOp, "svg:hue"); }
    assert(lt.collapseGroup(2, { undoStatus: "", redoStatus: "" }).ok);
    const flat = wp2.exportData().nodes.find((n) => n.name === "g");
    assert(flat && !("children" in flat)); eq(flat.carried, undefined);
  });
});

describe("workpiece-layer-tree · 节点的 GUID（ORA 4 工单第 3 刀）：什么时候发新的、什么时候不变", () => {
  const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const all = (wp2) => { const out = []; const w = (ns) => { for (const n of ns) { out.push(n.guid); if ("children" in n) w(n.children); } }; w(wp2.layerTree.view().nodes); return out; };
  const distinct = (wp2) => { const g = all(wp2); assert(g.every((x) => GUID.test(x)), `每个节点都有 GUID（${g.join(",")}）`); eq(new Set(g).size, g.length, "一棵树里互不重复"); return g; };

  it("发新的：出生的那一层、新建图层、新建图层组、复制图层、复制图层组（组的副本里每个后代也是）", () => {
    const { doc, lt, wp2 } = mk();
    const first = doc.activeLayer;
    assert(GUID.test(first.guid), "出生的那一层有 GUID");
    const a = lt.addLayer("a").layer, g = lt.addGroup("组");
    assert(lt.moveIntoGroup(a.id, g.groupId, {}).ok);
    const dupLeaf = lt.duplicateNode(first.id).layer;
    const dupGroup = lt.duplicateNode(g.groupId).layer;
    assert(dupLeaf.guid !== first.guid, "复制出来的图层是新的 GUID");
    assert(dupGroup.guid !== lt.guidOf(g.groupId) && dupGroup.children[0].guid !== a.guid, "复制出来的组和它里面的图层都是新的 GUID");
    eq(distinct(wp2).length, 6);
    eq(lt.idByGuid(a.guid), a.id, "按 GUID 找节点"); eq(lt.guidOf(a.id), a.guid, "问一个节点的 GUID"); eq(lt.guidOf(g.groupId), doc.findLayer(g.groupId).guid);
    eq(lt.idByGuid("ffffffff-ffff-4fff-8fff-ffffffffffff"), null); eq(lt.guidOf(99999), null);
  });

  it("不变：改名、移动、移进移出组、改属性、改像素、清空", () => {
    const { doc, lt, wp2, h } = mk();
    const a = doc.activeLayer, ga = a.guid;
    const b = lt.addLayer("b").layer, gb = b.guid, g = lt.addGroup("组"), gg = lt.guidOf(g.groupId);
    assert(lt.setLayerProp(a.id, "name", "改过名").ok && lt.setLayerProp(a.id, "opacity", 0.4).ok && lt.setLayerProp(a.id, "visible", false).ok && lt.setLayerProp(g.groupId, "mode", "multiply").ok);
    assert(lt.moveLayer(a.id, 1).ok);
    assert(lt.moveIntoGroup(a.id, g.groupId, {}).ok && lt.moveOutOfGroup(a.id, {}).ok);
    h.withPoint("paint", {}, () => wp2.layerTiles.replaceLayer(b.id, px(1, 2, 3, 255), { x: 0, y: 0, w: 1, h: 1 }));
    assert(lt.clearLayer(b.id).ok);
    eq(lt.guidOf(a.id), ga); eq(lt.guidOf(b.id), gb); eq(lt.guidOf(g.groupId), gg);
    eq(doc.findLayer(a.id).guid, ga, "视图上的 GUID 也是它");
    distinct(wp2);
  });

  it("不变：撤销删除回来的节点还是原来的 GUID；撤销新建再重做，还是那一次发的", () => {
    const { doc, lt, h } = mk();
    const a = doc.activeLayer, b = lt.addLayer("b").layer, gb = b.guid;
    assert(lt.removeLayer(b.id, "b").ok);
    eq(lt.idByGuid(gb), null, "删了就找不到");
    h.undo();
    eq(lt.guidOf(b.id), gb, "撤销回来还是它");
    h.undo(); eq(lt.idByGuid(gb), null); h.redo();
    eq(lt.guidOf(b.id), gb, "重做新建：还是那一次发的 GUID，不另发");
    const g = lt.addGroup("组"), gg = lt.guidOf(g.groupId);
    assert(lt.moveIntoGroup(b.id, g.groupId, {}).ok && lt.deleteGroup(g.groupId, {}).ok);
    h.undo();
    eq(lt.guidOf(g.groupId), gg); eq(lt.guidOf(b.id), gb); assert(lt.guidOf(a.id));
  });

  it("向下合并：留下的是下面那个节点的 GUID，上面那个的没了", () => {
    const { doc, wp2, h } = mk();
    const tree = wp2.layerTree;
    const under = doc.activeLayer, gu = under.guid;
    const top = h.withPoint("add", {}, () => tree.addLayer("top")).value, gt = top.guid;
    assert(h.withPoint("merge", {}, () => tree.mergeDown(top.id, { bytes: px(9, 9, 9, 255), rect: { x: 0, y: 0, w: 1, h: 1 }, resultClipping: false })).value, "合并成了");
    eq(tree.view().nodes.length, 1); eq(tree.view().nodes[0].guid, gu); eq(tree.nodeByGuid(gt), null);
    h.undo();
    eq(tree.nodeByGuid(gt).id, top.id, "撤销：上面那个回来，还是它的 GUID");
  });

  it("发新的（这一刀定的）：按颜色拆分出来的每一张、组烤成的那一张图层、删组删空之后补的那一张", () => {
    const { doc, lt, wp2 } = mk();
    const src = doc.activeLayer, gs = src.guid;
    assert(lt.explodeLayer(src.id, [{ data: px(200, 0, 0, 255), name: "红" }, { data: px(0, 0, 0, 0), name: "空" }], { x: 0, y: 0, w: 1, h: 1 }, {}).ok);
    const parts = distinct(wp2);
    eq(parts.length, 2); assert(!parts.includes(gs), "拆出来的每一张都是新的，源图层的 GUID 没了");
    const g = lt.addGroup("组"), gg = lt.guidOf(g.groupId);
    assert(lt.collapseGroup(g.groupId).ok);
    assert(!distinct(wp2).includes(gg), "组烤成的图层是新节点，不沿用组的 GUID");
    const g2 = lt.addGroup("组2");
    for (const l of flattenViewLeaves(doc.layers)) assert(lt.moveIntoGroup(l.id, g2.groupId, {}).ok);
    const before = distinct(wp2);
    assert(lt.deleteGroup(g2.groupId, {}).ok);
    const after = distinct(wp2);
    eq(after.length, 1); assert(!before.includes(after[0]), "补的那一张是新的");
  });

  it("装载：没给 GUID、写法不对、和前面重复的发新的；给了的留着；exportData 交出来每个节点都有", () => {
    const { wp2 } = mk();
    const G = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const leaf = (name, guid) => ({ name, ...(guid !== undefined ? { guid } : {}), visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null });
    wp2.load({ width: 8, height: 8, nodes: [leaf("给了", G), leaf("重复", G), leaf("没给"), leaf("写法不对", "NOPE"), { name: "组", guid: G, visible: true, opacity: 1, mode: "pass-through", clippingMask: false, children: [leaf("组里")] }] });
    const g = distinct(wp2);
    eq(g.length, 6); eq(g[0], G, "给了的留着"); eq(g.filter((x) => x === G).length, 1);
    const out = wp2.exportData();
    eq(JSON.stringify(out.nodes.map((n) => n.guid).concat(out.nodes[4].children.map((n) => n.guid))), JSON.stringify(g), "exportData 交出来的就是树里的");
    wp2.load(out);
    eq(JSON.stringify(distinct(wp2)), JSON.stringify(g), "再装回去：一个都不变");
  });
});

describe("workpiece-layer-tree 收尾", () => {
  it("清栈释放本文件的 undo 包", () => {
    for (const { h } of _ctxs) h.clear();
    _ctxs.length = 0;
    assert(true, "disposed");
  });
});
