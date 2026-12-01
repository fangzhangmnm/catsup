// src/app/key-actions.ts —— 新页面上键表动作的接法（键表 src/controller/keymap.ts 认出来的动作 → 跑什么）。
// created 2026-11-29 by Claude Opus 5.5（user 11-29：键表里登记了、新程序没接的键「都接一下」）。
// boot.ts 先接它自己管的（撤销 / 重做、扩缩选、软选择、全选、键盘起手、K），剩下的交到这里；这里也不认识的、新程序还没做的，
//   在提示行如实说一句「还没做」，不让键按下去毫无反应。改数据的都走现成的命令、一下 = 一步、进撤销。
import type { Call } from "../document-model/undo/index.ts";
import type { AssetReader, Guid } from "../document-model/asset-workpiece/index.ts";
import { assetAtPath, readEditorScene } from "../../lib/editor-scene/index.ts";
import { effectiveProperty, partsOf } from "../document-model/expansion/index.ts";
import { selectionView } from "../systems/select/index.ts";
import { pickAt } from "../systems/pick/index.ts";
import type { openSnapCache } from "../systems/snap/cache.ts";
import type { openToolBase } from "../interface/tools/base.ts";
import type { openWorkbench } from "../interface/workbench/index.ts";
import { ACTIVE_PATH, SNAP_LOCK, TOOL, TOOL_OPTIONS_KEY } from "../interface/workbench/keys.ts";
import { optionRow, pickKindsOf, withOption } from "../controller/tool-config.ts";
import { pickAfter, pickSay, type PickKind } from "../controller/pick-kinds.ts";
import { toolFace } from "../controller/tool-faces.ts";
import { HIT_PX, MESH_VERT_HIT_PX, unitPx } from "../controller/feel.ts";
import type { Tool as ToolId } from "../controller/ids.ts";
import type { OrbitCamera, Viewport } from "../view/camera.ts";
import type { Resolved } from "../controller/keymap.ts";
import { closePopupMenu, isPopupOpen, openPopupMenu } from "./ui/popup-menu.ts";
import { DOM_LABEL, SIMILAR_MENU, similarCall } from "../interface/tools/select-extra.ts";

/** 文档上用到的三个口（document 只由 boot 装配，这里不 import 它）。 */
export interface KeyActionDoc {
  readonly reader: AssetReader;
  runGesture(calls: readonly Call[], opts: { readonly label: string }): unknown;
  lastComments(): readonly { readonly code: string }[];
}
export interface KeyActionDeps {
  readonly doc: KeyActionDoc;
  readonly scene: Guid;
  readonly base: ReturnType<typeof openToolBase>;
  readonly wb: ReturnType<typeof openWorkbench>;
  readonly snap: ReturnType<typeof openSnapCache>;
  readonly registered: ReadonlySet<string>;
  readonly cam: () => OrbitCamera;
  readonly camAct: (f: (c: OrbitCamera) => void) => void;
  readonly vp: Viewport;
  /** 光标最后在哪（画布本地 CSS 像素 + client 坐标）；还没进过画布 = null。 */
  readonly pointer: () => { x: number; y: number; clientX: number; clientY: number } | null;
  /** 提示行说一句。 */
  readonly say: (text: string) => void;
  /** 写了文档之后（撤销钮刷新）。 */
  readonly wrote: () => void;
  /** 手势里改了选项，照光标最后的位置补一帧。 */
  readonly refresh: () => void;
}

type Sel = NonNullable<ReturnType<typeof selectionView>>;
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** 新程序还没做的：键按下去说一句（名字照键表那一行的说明）。 */
const NOT_YET = new Set(["edit.cut", "edit.copy", "edit.paste", "doc.save", "doc.open", "group.make", "group.explode", "component.make", "objects.join", "mesh.duplicateMove", "mesh.connect", "view.xray"]);

export function openKeyActions(d: KeyActionDeps): { run(r: Resolved): boolean; /** 缩放到选区 / 全部（右上角放大镜点一下也叫它；2026-11-30）。 */ zoom(toSelection: boolean): boolean } {
  const { doc, scene, base, wb, snap } = d;
  const sceneNow = () => readEditorScene(doc.reader, scene);
  /** 现在在哪一层：工作台的视图里那一格（上岸表第 125 件）。 */
  const layerPath = (): readonly string[] => wb.view.get(ACTIVE_PATH, scene);
  const layerNow = (): Guid | null => { const sc = sceneNow(); return sc ? assetAtPath(doc.reader, sc.root, layerPath()) : null; };
  const world = () => { const sc = sceneNow()!; return snap.world(sc.root, layerPath()); };
  /** 这一层（路径 = active_path）锁着没有（不能改）。 */
  const lockedAt = (path: readonly string[]): boolean => { const w = world(), k = w.find(path); return k >= 0 && w.locked(k); };
  const step = (calls: readonly Call[], label: string, done: string): boolean => {
    if (!calls.length) return false;
    try { doc.runGesture(calls, { label }); }
    catch (err) { d.say(`${label}：做不成`); console.warn(`${label} refused:`, err); return true; }
    d.say(done); d.wrote(); return true;
  };
  const rowsOf = (s: Sel) => ({ points: s.point, edges: s.edge, faces: s.face });
  const hasRows = (s: Sel) => s.point.length + s.edge.length + s.face.length > 0;
  /** 选着的、这一层的直接部件（路径比 active_path 多一段）。 */
  const directParts = (s: Sel): string[] => { const sc = sceneNow()!; return sc.selected.filter((p) => p.length === s.layerPath.length + 1 && s.layerPath.every((x, i) => x === p[i])).map((p) => p[p.length - 1]); };
  const viewSelected = (selected: readonly (readonly string[])[], active: readonly string[] | null): Call =>
    ({ name: "asset.setPropertyValues", args: { guid: scene, at: ["view_layer"], ids: ["selected", "active"], values: [selected.map((p) => p.slice()), active ? active.slice() : null] } });
  /** 从选区里拿掉这一层的这几个直接部件。 */
  const dropFromSelection = (lp: readonly string[], guids: readonly string[]): Call[] => {
    const sc = sceneNow()!, gone = (p: readonly string[]) => p.length === lp.length + 1 && guids.includes(p[p.length - 1]) && lp.every((x, i) => x === p[i]);
    const kept = sc.selected.filter((p) => !gone(p));
    return kept.length === sc.selected.length ? [] : [viewSelected(kept, sc.active && gone(sc.active) ? null : sc.active)];
  };

  // ---------- 删除（Delete / Backspace）、X 的小菜单 ----------
  function remove(kind: "delete" | "dissolve"): boolean {
    const s = selectionView(doc.reader, scene, layerPath()), layer = layerNow();
    if (!s || !layer) { d.say("删除：现在这一层走不通"); return true; }
    const parts = kind === "delete" ? directParts(s) : [];
    if (!hasRows(s) && !parts.length) { d.say(kind === "delete" ? "删除：没有选中的" : "溶解：没有选中的点、边、面"); return true; }
    if (lockedAt(s.layerPath)) { d.say("这一层锁着，不能改"); return true; }
    const calls: Call[] = [];
    if (hasRows(s)) calls.push({ name: kind === "delete" ? "mesh.deleteElements" : "mesh.dissolve", args: { guid: layer, ...rowsOf(s) } });
    if (parts.length) { calls.push(...dropFromSelection(s.layerPath, parts)); calls.push({ name: "part.delete", args: { owner: layer, parts } }); }
    return step(calls, kind === "delete" ? "删除" : "溶解", kind === "delete" ? "删除了选中的" : "溶解了选中的") || true;
  }
  function deleteMenu(): boolean {
    const p = d.pointer(), s = selectionView(doc.reader, scene, layerPath());
    if (!s || (!hasRows(s) && !directParts(s).length)) { d.say("删除：没有选中的"); return true; }
    const at = p ? { x: p.clientX, y: p.clientY } : { x: innerWidth / 2, y: innerHeight / 2 };
    openPopupMenu<"delete" | "dissolve">({
      anchor: document.body, at,
      items: () => [{ id: "delete", label: "删除", hint: "Delete" }, { id: "dissolve", label: "溶解", hint: "只对点、边、面", disabled: !hasRows(s) }],
      onPick: (id) => { remove(id); },
    });
    return true;
  }

  // ---------- 造面（F） ----------
  function makeFace(): boolean {
    const s = selectionView(doc.reader, scene, layerPath()), layer = layerNow();
    if (!s || !layer || !hasRows(s)) { d.say("造面：先选几个点、边"); return true; }
    if (lockedAt(s.layerPath)) { d.say("这一层锁着，不能改"); return true; }
    return step([{ name: "mesh.fillFaces", args: { guid: layer, ...rowsOf(s) } }], "造面", "造了面") || true;
  }

  // ---------- 选连着的一块（L / Shift+L） ----------
  function linked(off: boolean): boolean {
    const p = d.pointer(), sc = sceneNow(), layer = layerNow();
    if (!p || !sc || !layer) { d.say("选连着的：先把光标放到画布上"); return true; }
    const w = world(), kinds = pickKindsOf(optionRow(base.state.tool, wb.config.get(TOOL_OPTIONS_KEY, scene)));
    const hit = pickAt(w, snap.index(w, d.cam(), d.vp), d.cam(), d.vp, p.x, p.y, { tolerance: HIT_PX * unitPx(d.vp), pointTolerance: MESH_VERT_HIT_PX * unitPx(d.vp), ...(kinds ? { kinds } : {}) });
    if (!hit || hit.selectLocked || hit.asset !== layer || !same(hit.path, layerPath())) { d.say("选连着的：光标下没有这一层的点、边、面"); return true; }
    const label = off ? "拿掉连着的" : "选连着的";
    try { doc.runGesture([{ name: "mesh.selectLinked", args: { guid: layer, [hit.domain]: hit.row, ...(off ? { deselect: true } : {}) } }], { label }); }
    catch (err) { d.say(`${label}：这一层不是自由建模的网格`); console.warn("selectLinked refused:", err); return true; }
    d.say(doc.lastComments().some((c) => c.code === "selectionUnchanged") ? `${label}：选区没有变` : off ? "拿掉了连着的一块" : "选上了连着的一块");
    d.wrote(); return true;
  }

  // ---------- 选相似（Shift+G：光标处弹菜单，按选区里有的几种图元分节）、非流形、镜像（2026-11-30） ----------
  function similarMenu(): boolean {
    const s = selectionView(doc.reader, scene, layerPath()), layer = layerNow();
    if (!s || !layer || !hasRows(s)) { d.say("选相似：先选几个点、边或面"); return true; }
    const p = d.pointer(), at = p ? { x: p.clientX, y: p.clientY } : { x: innerWidth / 2, y: innerHeight / 2 };
    const doms = (["point", "edge", "face"] as const).filter((k) => s[k].length > 0);
    openPopupMenu<string>({
      anchor: document.body, at,
      items: () => doms.flatMap((k) => SIMILAR_MENU[k].map((m, i) => ({ id: m.type, label: m.label, ...(i === 0 && doms.length > 1 ? { sectionBefore: `相似的${DOM_LABEL[k]}` } : {}) }))),
      onPick: (type) => { selectOp([similarCall(layer, type)], "选相似"); },
    });
    return true;
  }
  /** 一条选择命令 = 一步；没变说一句。 */
  function selectOp(calls: readonly Call[], label: string): boolean {
    if (!layerNow()) { d.say(`${label}：现在这一层走不通`); return true; }
    try { doc.runGesture(calls, { label }); }
    catch (err) { d.say(`${label}：这一层不是自由建模的网格`); console.warn(`${label} refused:`, err); return true; }
    d.say(doc.lastComments().some((c) => c.code === "selectionUnchanged") ? `${label}：选区没有变` : label); d.wrote(); return true;
  }

  // ---------- 拾取范围（1 / 2 / 3，Shift 加减） ----------
  function pick(kind: PickKind, how: "solo" | "toggle"): boolean {
    let all = wb.config.get(TOOL_OPTIONS_KEY, scene);
    const row = optionRow("select", all), cur = { verts: row.pickVerts === true, edges: row.pickEdges === true, faces: row.pickFaces === true };
    const next = pickAfter(cur, kind, how);
    for (const [k, v] of [["pickVerts", next.verts], ["pickEdges", next.edges], ["pickFaces", next.faces]] as const) { const n = withOption(all, "select", k, v); if (n) all = n; }
    wb.config.set(TOOL_OPTIONS_KEY, all, scene);
    d.say(pickSay(next)); return true;
  }

  // ---------- 藏（H）/ 藏起没选中的（Shift+H）/ 全部显示（Alt+H）：这一层的直接部件 ----------
  function hide(which: "selected" | "others" | "showAll"): boolean {
    const s = selectionView(doc.reader, scene, layerPath()), layer = layerNow();
    if (!s || !layer) { d.say("现在这一层走不通"); return true; }
    const ps = partsOf(doc.reader, layer), all = ps === "unreadable" ? [] : ps, sel = new Set(directParts(s));
    const hiddenNow = (g: string, ref: Guid) => { const v = effectiveProperty(doc.reader, layer, g, ref, "display"); return isObj(v) && v.hidden === true; };
    const pick = which === "showAll" ? all.filter((p) => hiddenNow(p.guid, p.asset.ref)) : which === "selected" ? all.filter((p) => sel.has(p.guid)) : all.filter((p) => !sel.has(p.guid) && !hiddenNow(p.guid, p.asset.ref));
    if (!pick.length) {
      d.say(which === "showAll" ? "没有藏着的物体" : which === "selected" && hasRows(s) ? "点、边、面还不能藏（网格还没有藏起来的功能）；藏的是物体" : which === "selected" ? "藏：没有选中的物体" : "没有别的物体可藏");
      return true;
    }
    const values = pick.map((p) => {
      const v = effectiveProperty(doc.reader, layer, p.guid, p.asset.ref, "display"), o = isObj(v) ? { ...v } : {};
      if (which === "showAll") delete o.hidden; else o.hidden = true;
      return o;
    });
    const guids = pick.map((p) => p.guid);
    const calls: Call[] = [...(which === "showAll" ? [] : dropFromSelection(s.layerPath, guids)), { name: "part.setProperty", args: { owner: layer, parts: guids, name: "display", values } } as Call];
    const label = which === "showAll" ? "全部显示" : which === "selected" ? "藏起选中的" : "藏起没选中的";
    return step(calls, label, `${label}：${guids.length} 个物体`) || true;
  }

  // ---------- 视角：缩放到全部（Shift+Z）/ 缩放到选区（.） ----------
  function zoom(toSelection: boolean): boolean {
    const w = world(), s = selectionView(doc.reader, scene, layerPath()), pts: { x: number; y: number; z: number }[] = [];
    const push = (k: number, i: number) => { const M = w.matrix(k), P = w.shape(k).points.position, x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; pts.push({ x: M[0] * x + M[1] * y + M[2] * z + M[3], y: M[4] * x + M[5] * y + M[6] * z + M[7], z: M[8] * x + M[9] * y + M[10] * z + M[11] }); };
    if (!toSelection) { for (let k = 0; k < w.count; k++) for (let i = 0; i < w.shape(k).points.count; i++) push(k, i); }
    else if (s) {
      const k = w.find(s.layerPath);
      if (k >= 0) {
        const sh = w.shape(k), P = new Set(s.point), E = new Set(s.edge), F = new Set(s.face), use = new Set<number>();
        for (let i = 0; i < sh.points.count; i++) if (P.has(sh.points.row[i])) use.add(i);
        for (let e = 0; e < sh.segments.row.length; e++) if (E.has(sh.segments.row[e])) { use.add(sh.segments.ends[2 * e]); use.add(sh.segments.ends[2 * e + 1]); }
        for (let f = 0; f < sh.faces.row.length; f++) if (F.has(sh.faces.row[f])) for (let j = sh.faces.loopStart[f]; j < sh.faces.loopStart[f + 1]; j++) use.add(sh.faces.loop[j]);
        for (const i of use) push(k, i);
      }
      for (const part of s.parts) for (let j = 0; j < w.count; j++) { const pj = w.path(j); if (pj.length >= part.length && part.every((x, i) => x === pj[i])) for (let i = 0; i < w.shape(j).points.count; i++) push(j, i); }
    }
    if (!pts.length) { d.say(toSelection ? "缩放到选区：没有选中的" : "缩放到全部：场景里没有东西"); return true; }
    d.camAct((c) => c.fitPoints(pts, d.vp));
    d.say(toSelection ? "缩放到选区" : "缩放到全部"); return true;
  }

  // ---------- 藏起 / 叫回所有窗（\） ----------
  let windowsHidden = false;
  function toggleWindows(): boolean {
    windowsHidden = !windowsHidden;
    for (const el of document.querySelectorAll<HTMLElement>(".hud, .hud-topstack, .hud-gizmo")) el.style.visibility = windowsHidden ? "hidden" : "";
    d.say(windowsHidden ? "藏起了所有窗（再按 \\ 叫回来）" : "叫回了所有窗"); return true;
  }

  return {
    zoom,
    run(r) {
      const a = r.action, gesture = base.state.gesture !== null;
      // 小菜单开着：Esc 只关它（新页面没装老程序的输入闸，菜单的 Esc 原来靠闸独占）；别的键这里不接
      if (isPopupOpen()) { if (a === "escape") { closePopupMenu(); return true; } return false; }
      const tool = /^tool\.key:[^:]+:(.+)$/.exec(a);
      if (tool) {
        if (gesture) return false;
        const t = tool[1];
        if (d.registered.has(t)) { wb.appState.set(TOOL, t as never, scene); return true; }
        d.say(`「${toolFace(t as ToolId).label}」这把工具新程序里还没有`); return true;
      }
      const pk = /^pick\.(solo|toggle):(verts|edges|faces)$/.exec(a);
      if (pk) return pick(pk[2] as PickKind, pk[1] as "solo" | "toggle");
      if (a === "move.slideToggle") {   // 手势里按 G（Blender G G）= 这一下沿边滑：空心，只管这一下，手势完了复原（底座 setOption 判；UX 表第 3 件，原上岸表第 120 件第 ②条）
        const on = (base.state.once?.options.slide ?? optionRow("move", wb.config.get(TOOL_OPTIONS_KEY, scene)).slide) === true;
        base.setOption("move", "slide", !on);
        d.say(on ? "这一下不沿边滑" : "这一下沿边滑");
        return true;
      }
      if (gesture) return false;   // 下面的都是动作外的
      switch (a) {
        case "delete": return remove("delete");
        case "delete.menu": return deleteMenu();
        case "mesh.makeFace": return makeFace();
        case "select.linked": return linked(false);
        case "select.linked:remove": return linked(true);
        case "select.similar": return similarMenu();
        case "select.nonManifold": { const g = layerNow(); return g ? selectOp([{ name: "mesh.selectNonManifold", args: { guid: g } }], "选非流形") : (d.say("选非流形：现在这一层走不通"), true); }
        case "select.mirror": { const g = layerNow(); return g ? selectOp([{ name: "mesh.selectMirror", args: { guid: g } }], "镜像选") : (d.say("镜像选：现在这一层走不通"), true); }
        case "hide": return hide("selected");
        case "hide.others": return hide("others");
        case "show.all": return hide("showAll");
        case "view.zoomExtents": return zoom(false);
        case "view.zoomTo": return zoom(true);
        case "grid.toggle": { const on = !wb.config.get(SNAP_LOCK, scene); wb.config.set(SNAP_LOCK, on, scene); d.say(on ? "格点吸附 开" : "格点吸附 关"); return true; }
        case "ui.hideWindows": return toggleWindows();
        case "escape": {
          if (base.state.typing !== null) return false;   // 刚做完一步的数值小窗里有字 = 交给底座
          const lp = layerPath();
          if (!sceneNow() || lp.length === 0) return false;
          wb.view.set(ACTIVE_PATH, lp.slice(0, -1), scene);   // 退一层 = 写视图，不是命令、不占撤销步（上岸表第 125 件）
          d.say("退了一层"); return true;
        }
      }
      if (NOT_YET.has(a)) { d.say(`「${r.label}」新程序里还没做`); return true; }
      return false;
    },
  };
}
