// layers-face —— 结构类写面门面（v0.8.1 S1 立；T3b-2 换心 v2 verbs；T5 迁出 workpiece/ 正名）。
// app 侧胶水：layers-panel/topbar/import/explode/blender-sync 的图层结构入口（ctx.layers）。
//
// 「写即记账」契约不变：每个公共方法 = 一个 withPoint 令牌整点（checkpoint:false = 留开聚合；
// import 单整点/stampAll 复合沿用）。方法体内直写 LayerTree/LayerTiles verbs，
// undo 包 = 组件 collector 的根/tile record。
//
// undo/redo 状态栏文案：经 o.statuses 由调用方传入（本门面不碰 i18n），落 step.hint
// （非权威附注——文案丢了不影响状态正确性，符合 hint 三纪律）。
// 合并的合成字节都在此烤（_bake：向下合并、组合成一层、合并全部为新层；2026-12-17 三维层次控件工单第 4 刀起面板和宿主都不自己合成）——v2 verb 收字节不碰 GL（T3a 定形）。

import type { History } from "./workpiece/history.ts";
import { isUnreadableNode, type ExplodePart, type LayerTree, type LayerPropKey } from "./workpiece/layer-tree.ts";
import type { LayerTiles, Rect } from "./workpiece/layer-tiles.ts";
import { flattenViewLeaves, isViewUnreadable, type PaintingView, type ViewLeaf, type ViewNode } from "./workpiece/painting-view.ts";
import { renderNodesToBytes, type DocCompositorBytesFn } from "./doc-render.ts";
import type { BackgroundComponent } from "./workpiece/background-component.ts";
import { isBackgroundColor } from "../common/painting-background.ts";

export type OpStatus = { ok: true } | { ok: false; msg?: string };
export interface TreeStatuses { undoStatus?: string; redoStatus?: string }
export interface RunOpts { checkpoint?: boolean; label?: string; statuses?: TreeStatuses }
export type AddLayerResult = { ok: true; layer: ViewLeaf } | { ok: false; msg?: string };
/** 一个图层为什么不能向下合并：bottom = 它下面没有东西（或者它不是图层）；merge-into-group = 正下方是组、或者是读不了的节点；
 *  clipping-under = 下面那个开着剪贴蒙版、这个没开；empty-active = 这个图层是空的。 */
export type MergeDownRefusal = "bottom" | "merge-into-group" | "clipping-under" | "empty-active";
export type AddNodeResult = { ok: true; layer: ViewNode } | { ok: false; msg?: string };

export class LayersFace {
  private _history: History;
  private _tree: LayerTree;
  private _tiles: LayerTiles;
  private _port: PaintingView;
  private _status: (msg: string) => void;
  private _compositor: DocCompositorBytesFn;
  private _background: BackgroundComponent;

  constructor(deps: {
    history: History; tree: LayerTree; tiles: LayerTiles; port: PaintingView; status?: (msg: string) => void;
    /** 这幅画的背景部件（PaintingWorkpiece.background）。 */
    background: BackgroundComponent;
    /** per-tenant 合成注入（C7）：多 backend 并存时各持己面；缺省回落 doc-render 全局接缝（壳单租户）。 */
    compositorBytes?: DocCompositorBytesFn;
  }) {
    this._history = deps.history;
    this._tree = deps.tree;
    this._tiles = deps.tiles;
    this._port = deps.port;
    this._status = deps.status ?? (() => {});
    this._compositor = deps.compositorBytes ?? renderNodesToBytes;
    this._background = deps.background;
  }

  /** o.statuses → step.hint（undo/redo 时报状态栏；非权威附注）。 */
  private _hint(o?: RunOpts): ((dir: "undo" | "redo") => void) | undefined {
    const s = o?.statuses;
    if (!s || (!s.undoStatus && !s.redoStatus)) return undefined;
    const status = this._status;
    return (dir) => {
      const msg = dir === "undo" ? s.undoStatus : s.redoStatus;
      if (msg) status(msg);
    };
  }
  private _point<T>(label: string, o: RunOpts | undefined, fn: () => T): { ok: boolean; value?: T; msg?: string } {
    return this._history.withPoint(o?.label ?? label, { checkpoint: o?.checkpoint, hint: this._hint(o) }, fn);
  }

  /** 新建空层（active 同级之上，active 是组也一样：放在组的正上面，不进组；active=新层）。失败：msg="maxLayers"。 */
  addLayer(name?: string, o?: RunOpts): AddLayerResult {
    const r = this._point("addLayer", o, () => this._tree.addLayer(name));
    if (!r.ok) return { ok: false, msg: r.msg };
    if (!r.value) return { ok: false, msg: "maxLayers" };
    return { ok: true, layer: this._port.findLayer(r.value.id) as ViewLeaf };
  }

  /** 新建空层，放在整个图层栈的最上面（不看 active 在哪；active=新层）。失败：msg="maxLayers"。 */
  addLayerTop(name?: string, o?: RunOpts): AddLayerResult {
    const r = this._point("addLayer", o, () => this._tree.addLayerTop(name));
    if (!r.ok) return { ok: false, msg: r.msg };
    if (!r.value) return { ok: false, msg: "maxLayers" };
    return { ok: true, layer: this._port.findLayer(r.value.id) as ViewLeaf };
  }

  /** 复制节点——叶或组（插源之上 + 设 active；叶 tileset 句柄共享零拷贝、组递归深拷）。
   *  msg="max"（叶数预算超上限）|"missing"。 */
  duplicateNode(id: number, o?: RunOpts): AddNodeResult {
    const src = this._tree.nodeById(id);
    if (!src) return { ok: false, msg: "missing" };
    if (isUnreadableNode(src)) return { ok: false, msg: "unreadable" };   // 读不了的节点不能复制
    const r = this._point("duplicateNode", o, () => this._tree.duplicateNode(id));
    if (!r.ok) return { ok: false, msg: r.msg };
    if (!r.value) return { ok: false, msg: "max" };
    return { ok: true, layer: this._port.findLayer(r.value.id)! };
  }

  /** 删除叶层（keep-one 守卫：msg="keep-one guard"）。 */
  removeLayer(id: number, _layerName: string, o?: RunOpts): OpStatus {
    const r = this._point("removeLayer", o, () => this._tree.removeLayer(id));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "keep-one guard" };
  }

  /** 删掉一个读不了的节点（整个元素和它指着的文件；一步撤销，撤销回来字节一样）。msg="not-unreadable"。 */
  removeUnreadable(id: number, statuses?: TreeStatuses, o?: RunOpts): OpStatus {
    const r = this._point("removeUnreadable", { ...o, statuses }, () => this._tree.removeUnreadable(id));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "not-unreadable" };
  }

  /** 删组（连带 children；删到 0 叶自动补一张空层）。 */
  deleteGroup(id: number, statuses: TreeStatuses, o?: RunOpts): OpStatus {
    const r = this._point("deleteGroup", { ...o, statuses }, () => this._tree.removeGroupAndFillEmpty(id));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "not-group" };
  }

  /** 同级上移/下移（delta=+1 上 / -1 下）。 */
  moveLayer(id: number, delta: number, o?: RunOpts): OpStatus {
    const r = this._point("moveLayer", o, () => this._tree.moveLayer(id, delta));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "cannot move" };
  }

  /** 向下合并的那两个图层；合不了 = 为什么。规矩只有这一份：mergeDown 和 mergeDownRefusal 都问它。 */
  private _mergeDownPair(id: number): MergeDownRefusal | { top: ViewLeaf; under: ViewLeaf } {
    const port = this._port;
    const top = port.findLayer(id);
    if (!top || top.isGroup) return "bottom";
    const loc = port.locateNode(id);
    if (!loc || loc.index <= 0) return "bottom";
    // 正下方 = 整个图层栈里的正下方（连读不了的节点在内）：是组、或者是读不了的节点，都不能合进去。
    const under = loc.siblings[loc.index - 1];
    if (!under || isViewUnreadable(under) || under.isGroup) return "merge-into-group";
    if (under.clippingMask && !top.clippingMask) return "clipping-under";
    if (!(top.bboxW > 0 && top.bboxH > 0)) return "empty-active";
    return { top, under };
  }

  /** 这个图层能不能向下合并：能 = null，不能 = 为什么。只问不做，不要令牌（三维绘制返工工单第 18 刀，2026-12-17 Claude Opus 5.5）。
   *  不查合成面在不在（mergeDown 的 no-gl）。 */
  mergeDownRefusal(id: number): MergeDownRefusal | null {
    const got = this._mergeDownPair(id);
    return typeof got === "string" ? got : null;
  }

  /** 把几个节点合成成一块像素（背景不合进去），只留 leaves 里不是空白的那个范围；全是空白 = null，不用合成面；要合成而合成面不在 = "no-gl"。 */
  private _bake(nodes: readonly unknown[], leaves: readonly ViewLeaf[]): { bytes: Uint8ClampedArray; rect: Rect } | null | "no-gl" {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of leaves) {
      if (!(l.bboxW > 0 && l.bboxH > 0)) continue;
      x0 = Math.min(x0, l.bboxX); y0 = Math.min(y0, l.bboxY);
      x1 = Math.max(x1, l.bboxX + l.bboxW); y1 = Math.max(y1, l.bboxY + l.bboxH);
    }
    if (x1 <= x0) return null;
    const w = x1 - x0, h = y1 - y0, docW = this._port.width, comp = this._compositor(nodes, docW, this._port.height, null, { x: x0, y: y0, w, h });
    if (!comp) return "no-gl";
    if (comp.w === w && comp.h === h) return { bytes: comp.data, rect: { x: x0, y: y0, w, h } };   // 只读回了这一块（或者这一块就是整张）
    const bytes = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      const from = ((y0 + y) * docW + x0) * 4;
      bytes.set(comp.data.subarray(from, from + w * 4), y * w * 4);
    }
    return { bytes, rect: { x: x0, y: y0, w, h } };
  }

  /** 向下合并：合成字节在此烤（_bake，与 display 同一套混合数学——v0.6.39 拍板），
   *  verb 只收字节。msg = MergeDownRefusal 的四种 | no-gl。 */
  mergeDown(id: number, o?: RunOpts): OpStatus {
    const got = this._mergeDownPair(id);
    if (typeof got === "string") return { ok: false, msg: got };
    const { top: L, under } = got;

    // 剪裁语义沿 v258/doc.mergeDownLayer：active 剪裁+under 基底 → dst-in 裁进；链内合并保持剪裁。
    const clipActiveToUnder = L.clippingMask && !under.clippingMask;
    const resultClipping = L.clippingMask && under.clippingMask;
    const baked = this._bake([
      { isGroup: false, id: under.id, opacity: under.opacity, mode: "source-over", clippingMask: false, visible: true, pixels: under.pixels },
      { isGroup: false, id: L.id, opacity: L.opacity, mode: L.mode || "source-over", clippingMask: clipActiveToUnder, visible: true, pixels: L.pixels },
    ], [under, L]);
    if (baked === "no-gl") return { ok: false, msg: "no-gl" };
    const r = this._point("mergeDown", o, () =>
      this._tree.mergeDown(id, { ...baked!, resultClipping }));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "bottom" };
  }

  /** 层/组属性（rename/visible/opacity/mode/clippingMask/lockAlpha）。
   *  拖动期预览走 view 镜像（不碰 json），提交只在此记一账——旧 initialOld 舞蹈退役。 */
  setLayerProp(id: number, prop: string, value: unknown, o?: RunOpts): OpStatus {
    // 标签按「改的是什么」分开（2026-11-08 修改锁）：可见性是「看法」——锁着时也能动（壳的写门按标签放行，见 src/edit-lock.ts LOOK_LABELS），其余属性是作品内容。
    const r = this._point(prop === "visible" ? "layerVisible" : "layerProp", o, () => this._tree.setLayerProp(id, prop as LayerPropKey, value));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "node gone" };
  }

  /** 参考层指定（doc 级 unique；null = 取消）。 */
  setReferenceLayer(id: number | null, o?: RunOpts): OpStatus {
    const r = this._point("referenceLayer", o, () => { this._tree.setTreeProp("referenceLayerId", id); });
    return r.ok ? { ok: true } : { ok: false, msg: r.msg };
  }

  /** 清空叶层像素（保留图层/名字/属性）。 */
  clearLayer(id: number, o?: RunOpts): OpStatus {
    if (!this._tree.leafById(id)) return { ok: false, msg: "layer gone" };
    const r = this._point("clearLayer", o, () => this._tiles.clearLayer(id));
    return r.ok ? { ok: true } : { ok: false, msg: r.msg };
  }

  // ---- 背景（ORA 4 工单第 4 刀）：一个颜色、一个眼睛；文件一级的，不是图层。两个操作各自一个标签、各自一步撤销。----

  /** 改背景色（"#rrggbb"）。标签 backgroundColor = 内容。msg="bad-color"（不是这个写法）| "unchanged"（和现在一样，不占撤销的步）。 */
  setBackgroundColor(color: string, statuses?: TreeStatuses, o?: RunOpts): OpStatus {
    if (!isBackgroundColor(color)) return { ok: false, msg: "bad-color" };
    const r = this._point("backgroundColor", { ...o, statuses }, () => this._background.setColor(color));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "unchanged" };
  }

  /** 开关背景的眼睛。标签 backgroundVisible = 看法（进文件）。msg="unchanged"。 */
  setBackgroundVisible(visible: boolean, statuses?: TreeStatuses, o?: RunOpts): OpStatus {
    const r = this._point("backgroundVisible", { ...o, statuses }, () => this._background.setVisible(visible));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "unchanged" };
  }

  // ---- GUID（ORA 4 工单第 3 刀）：文件里指着节点的地方用 GUID；id 是内存里的句柄，这两个口在两边之间换。读口，不要令牌。----

  /** 按 GUID 找节点（图层、图层组、读不了的节点都算），交回它的 id；这幅画里没有 = null。 */
  idByGuid(guid: string): number | null {
    const n = this._tree.nodeByGuid(guid);
    return n ? n.id : null;
  }

  /** 一个节点的 GUID；这幅画里没有这个 id = null。 */
  guidOf(id: number): string | null {
    const n = this._tree.nodeById(id);
    return n ? n.guid : null;
  }

  /** 焦点写（显式声明的不入 undo 写；undo/redo 的焦点还原由根快照天然给出）。 */
  setActive(id: number): boolean {
    return this._tree.setActive(id);
  }

  // ---- 结构组合动作（原 treeTx 住户，各归各名）----

  /** 新建空组（恒插 active **同级**之上，与 addLayer 同规则；active=新组）。命名归调用方（UI 惯例「组 N」）。 */
  addGroup(name?: string, statuses?: TreeStatuses, o?: RunOpts): { ok: boolean; groupId?: number; msg?: string } {
    const r = this._point("addGroup", { ...o, statuses }, () => this._tree.addGroup(name));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true, groupId: r.value.id } : { ok: false, msg: "failed" };
  }

  /** 解组：children 提到原位。 */
  ungroup(id: number, statuses: TreeStatuses, o?: RunOpts): OpStatus {
    const r = this._point("ungroup", { ...o, statuses }, () => this._tree.explodeGroupInPlace(id));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "not-group" };
  }

  /** 把组合成一层，放在组原来的位置，名字和设置照组的（看上去不变）；空的组 = 空的图层。msg="not-group" | "no-gl"。 */
  collapseGroup(id: number, statuses?: TreeStatuses, o?: RunOpts): AddLayerResult {
    const g = this._port.findLayer(id);
    if (!g || !g.isGroup) return { ok: false, msg: "not-group" };
    const merged = this._bake(g.children, flattenViewLeaves(g.children));
    if (merged === "no-gl") return { ok: false, msg: "no-gl" };
    const r = this._point("collapseGroup", { ...o, statuses }, () => this._tree.collapseGroupToLeaf(id, merged));
    if (!r.ok) return { ok: false, msg: r.msg };
    if (!r.value) return { ok: false, msg: "not-group" };
    return { ok: true, layer: this._port.findLayer(r.value.id) as ViewLeaf };
  }

  /** 移入组（保持相对上下：原在组下方→组内底、在组上方→组内顶；跨级按树路径判，见 LayerTree.moveIntoGroup）。 */
  moveIntoGroup(id: number, gid: number, statuses: TreeStatuses, o?: RunOpts): OpStatus {
    const r = this._point("moveIntoGroup", { ...o, statuses }, () => this._tree.moveIntoGroup(id, gid));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "cannot move" };
  }

  /** 移出组（组同级；组内底→组下方、其余→组上方）。 */
  moveOutOfGroup(id: number, statuses: TreeStatuses, o?: RunOpts): OpStatus {
    const r = this._point("moveOutOfGroup", { ...o, statuses }, () => this._tree.moveOutOfGroup(id));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "cannot move" };
  }

  /** 放到某一级的第几个（拖用）：parentId = 组的 id，null = 最外面一级；index = 放好之后在那一级里从下往上数第几个（连读不了的节点在内）。
   *  规矩见 LayerTree.moveNodeTo。本来就在那里 = ok，不占撤销的步。msg="cannot move"。 */
  moveNodeTo(id: number, parentId: number | null, index: number, statuses?: TreeStatuses, o?: RunOpts): OpStatus {
    const r = this._point("moveNodeTo", { ...o, statuses }, () => this._tree.moveNodeTo(id, parentId, index));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true } : { ok: false, msg: "cannot move" };
  }

  /** 按颜色拆分（v0.7.9 explode）：叶同位替换成 n 张新叶。ids = 新叶的 id，照 parts 的先后（从下往上）。 */
  explodeLayer(id: number, parts: readonly ExplodePart[], rect: Rect, statuses: TreeStatuses, o?: RunOpts): { ok: true; ids: number[] } | { ok: false; msg?: string } {
    const r = this._point("explodeLayer", { ...o, statuses }, () => this._tree.explodeLeaf(id, parts, rect));
    if (!r.ok) return { ok: false, msg: r.msg };
    return r.value ? { ok: true, ids: r.value.map((l) => l.id) } : { ok: false, msg: "maxLayers" };
  }

  /** 新建一个图层，像素照给的那一块：rect 是画布坐标里的矩形，bytes 是这个矩形里逐行的 RGBA（4 × w × h 个字节）；
   *  矩形外面是空白。插在哪同 addLayer / addLayerTop（at = "top"）；active = 新层；一步。
   *  rect 不是整数、有一边是负的、伸出了画布 = msg "bad-rect"；字节数对不上 = msg "bad-bytes"（都不占步、什么都不写；
   *  不替人裁到画布里，裁归叫的人）。图层满了 = msg "maxLayers"。w 或 h 是 0 = 空的图层。 */
  addLayerWithPixels(name: string | undefined, pixels: { bytes: Uint8ClampedArray; rect: Rect }, at?: "top", o?: RunOpts): AddLayerResult {
    const { bytes, rect } = pixels, W = this._port.width, H = this._port.height;
    const whole = [rect.x, rect.y, rect.w, rect.h].every((v) => Number.isInteger(v) && v >= 0);
    if (!whole || rect.x + rect.w > W || rect.y + rect.h > H) return { ok: false, msg: "bad-rect" };
    if (bytes.length !== 4 * rect.w * rect.h) return { ok: false, msg: "bad-bytes" };
    const r = this._point("addLayerWithPixels", o, () => {
      const leaf = at === "top" ? this._tree.addLayerTop(name) : this._tree.addLayer(name);
      if (!leaf) return null;
      if (rect.w > 0 && rect.h > 0) this._tiles.replaceLayer(leaf.id, bytes, rect);
      return leaf;
    });
    if (!r.ok) return { ok: false, msg: r.msg };
    if (!r.value) return { ok: false, msg: "maxLayers" };
    return { ok: true, layer: this._port.findLayer(r.value.id) as ViewLeaf };
  }

  /** 盖印全部可见层 → 新叶置顶 + 其余**根级节点**隐藏（组作为组藏，沿旧行为；一个整点）。背景不合进去。
   *  全是空白 = 空叶。msg="maxLayers" | "no-gl"。 */
  stampAll(name: string, statuses?: TreeStatuses, o?: RunOpts): AddLayerResult {
    const merged = this._bake(this._port.layers, flattenViewLeaves(this._port.layers));
    if (merged === "no-gl") return { ok: false, msg: "no-gl" };
    const r = this._point("stampAll", { ...o, statuses }, () => {
      const leaf = this._tree.addLayerTop(name);
      if (!leaf) return null;
      if (merged) this._tiles.replaceLayer(leaf.id, merged.bytes, merged.rect);
      for (const n of this._port.layers) {
        if (n.id !== leaf.id && n.visible) this._tree.setLayerProp(n.id, "visible", false);
      }
      return leaf;
    });
    if (!r.ok) return { ok: false, msg: r.msg };
    if (!r.value) return { ok: false, msg: "maxLayers" };
    return { ok: true, layer: this._port.findLayer(r.value.id) as ViewLeaf };
  }
}
