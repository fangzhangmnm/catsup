// scripts/engine-view/main.ts —— 只给开发看的页面：新的线里的东西第一次画到屏幕上（大刀第三十二刀）。不进产品的入口、不动 index.html。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十二刀）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十二刀」。
// 一条路：document（标准登记 + 自由建模）→ AssetSceneSource →（setSource）Renderer3 → 画一帧。大刀第三十三刀：转接删了，渲染器直接拉 SceneSource。
// 大刀第三十四刀（2026-11-26，Claude Opus 5.5）：相机换成 src/view/camera.ts 的 OrbitCamera（透视、固定斜看，和原来手写的那个同一个方向和视场角）；
//   加拾取的口 pick(x, y)：pickAt 交回的面 / 边经 placementOf 换成标记画出来；点没有标记可画，在画面上盖一个小方块（页面上的一个 div，不经渲染器）。画风用渲染器缺省的。
// 大刀第三十五刀（2026-11-26，Claude Opus 5.5）：根从编辑器场景读（SCENE）；文档带 STANDARD_UNSTAMPED。点一下 = click(x, y, mode)：pickAt → clickCalls → 一步；
//   之后每画一帧，高亮从数据现算（selectionMarks：选区列 + view_layer），点的选区在画面上盖小方块。enter(path) / exit() / undo() 也都是一步、画的时候照数据。
//   pick / mark 是第三十四刀那一套（只画点中的、不写数据），用了它们就回到「照手给的标记画」。
// 大刀第三十六刀（2026-11-26，Claude Opus 5.5）：snap(x, y, sys, anchor?) = 在屏幕 (x, y) 问一下吸附——sys = "align"（硬表面对齐：resolvePlane + 光标下的面）/
//   "free"（自由建模：freeformSnap）。吸附世界照编辑器场景里现在在哪一层取（当时是 snapWorldOf，现算、不留；上岸表第 79 件起世界是派生数据 src/derived-data/snap-world，经 cache 问）。画面上盖：光标（红圈）、吸到的点（青色方块）+ 种类、提示线（硬表面的轴线等）。
// 大刀第三十七刀（2026-11-26，Claude Opus 5.5）：页面开一个 src/systems/snap/cache.ts 的 cache（页面活多久开多久）：pick / click / snap 都读它留着的世界 + 屏幕索引，
//   不再每次 snapWorldOf / 自己走一遍。作废只靠账，结果和现算的一样（常驻检查在 test/document-walk-kit.ts + test/snap-check.ts）。
// 给探针的口：globalThis.__engineView = { run(commands), draw(), info(), top(guid), mark(marks), edgeOf, pick(x, y, opts?), screenOf(p), pointAt(guid, row),
//   click(x, y, mode), enter(path), exit(), undo(), scene(), faceToward(guid, dir), snapshot(), snap(x, y, sys, anchor?) }。打包 / 截图 = scripts/engine-view/shot.mjs。
import { MESH_GEOMETRY_TYPE } from "../../src/document-model/geometry-type/index.ts";
import { POINT_POSITION_UNIT } from "../../src/utilities/units/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_UNSTAMPED, type Document } from "../../src/document-model/document/index.ts";
import { readEditorScene } from "../../lib/editor-scene/index.ts";
import { clickCalls, selectionView, type SelectMode } from "../../src/systems/select/index.ts";
import { selectionMarks } from "../../src/workpiece-view/selection-marks.ts";
import { FREEFORM } from "../../src/freeform/index.ts";
import { APIRegistry, DOCUMENT_MODEL_API } from "../../src/systems/api/index.ts";
import { makeTransformTools } from "../../src/user-space/tools/transform.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { AssetSceneSource, listEngineHeld } from "../../src/workpiece-view/scene-source.ts";
import { Renderer3 } from "../../src/minccino/providers/three/render3.ts";
import type { ViewportSize } from "../../src/minccino/contract/view.ts";
import { OrbitCamera } from "../../src/view/camera.ts";
import { pickAt, type PickHit, type PickOptions } from "../../src/systems/pick/index.ts";
import type { Mark } from "../../src/minccino/contract/render-provider.ts";
import type { Vec3 } from "../../src/minccino/contract/geometry.ts";
import { openSnapCache } from "../../src/systems/snap/cache.ts";
import { faceUnderCursor, resolvePlane, NO_HAND, SNAP_PX } from "../../src/systems/snap/align/index.ts";
import { freeformSnap } from "../../src/systems/snap/freeform.ts";
import { openToolBase, type ToolBase, type PointerInput } from "../../src/user-space/tools/base.ts";
import { SELECT_TOOL } from "../../src/user-space/tools/select.ts";

export const ROOT = "00000000-0000-4000-8000-000000000001";
export const BOX = "00000000-0000-4000-8000-000000000002";
export const SCENE = "00000000-0000-4000-8000-0000000000e5";

let n = 0;
const doc: Document = withGeometryReadings(createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED }, { conventions: {}, writtenBy: "engine-view" }));   // 建好就递「几何类型 → 读法」（修改器工单第 1 刀）
// 根 = 一个组，摆一份形状（BOX，网格体）。形状一开始是空的：几何由探针跑的命令长出来。
// 上岸表第 99 件（edited 2026-11-29 by Claude Fable 5.2）：根和 BOX 出生时都是 mesh（探针后面给根自己也加一个方块；几何类型不能中途改写），
//   mesh 的定义落定时真相六列都在，所以建的那一步照元婴里 mesh 的登记把六列一起建好（一行都没有）。
const emptyMesh = (guid: string, properties: Record<string, unknown>) => [
  { name: "document.asset.add", args: { asset: guid, type: "definitions", properties: { ...properties, geometry_type: { value: "mesh" } } } },
  ...MESH_GEOMETRY_TYPE.truthColumns.map((c) => ({ name: "document.asset.add_attribute", args: { asset: guid, domain: c.domain, spec: { name: c.column, type: c.type, tuple_size: c.tuple_size, ...(c.of !== undefined ? { of: c.of } : {}), ...(c.quantity === "length" ? { unit: POINT_POSITION_UNIT } : {}) } } })),
];
// 元婴返工工单第 6 刀（2026-12-18）：mesh.* 只在 APIRegistry（系统层的命令）：探针交的命令经它叫；探针的命令是 JSON，登记处照松的样子看一眼，运行时照旧查名字和参数
const api = new APIRegistry(doc, [...DOCUMENT_MODEL_API, FREEFORM.api]) as unknown as { runGesture(commands: readonly { readonly name: string; readonly args?: unknown }[]): unknown[] };
doc.runGesture([
  ...emptyMesh(BOX, { name: { value: "box" } }),
  ...emptyMesh(ROOT, { name: { value: "root" }, parts: { items: [{ guid: "00000000-0000-4000-9000-000000000001", asset: { ref: BOX } }] } }),
  { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
]);
const root = readEditorScene(doc.reader, SCENE)!.root;
/** 现在在哪一层：住工作台的视图里（上岸表第 125 件）；这一页没有工作台，自己拿着。进一层 / 退一层不是命令。 */
let layerPath: string[] = [];
const source = new AssetSceneSource(doc, root);
// 大刀第三十七刀：吸附和拾取读同一份留着的世界 + 屏幕索引（作废只靠账；页面活多久它开多久）
const snapCache = openSnapCache(doc, "Snap");
const pickWorld = () => { const w = snapCache.world(root, []); return { w, ix: snapCache.index(w, cam, vp) }; };

const canvas = document.getElementById("view") as HTMLCanvasElement;
const vp: ViewportSize = { w: canvas.clientWidth || 800, h: canvas.clientHeight || 600 };
const renderer = new Renderer3(canvas);
renderer.resize(vp, 1);
renderer.setSource(source);
listEngineHeld(doc, "EngineHeld", source, renderer);   // 引擎手里的那一份进名单（大刀第四十五刀）：这一页只有一个视图
let marks: readonly Mark[] = [];
let fromData = false;   // true = 高亮照数据现算（选区）；false = 照手给的标记（mark / pick）
let points: ReturnType<typeof selectionMarks>["points"] = [];

/** 固定斜看：Z 朝上，从 (+x, −y, +z) 那一侧看包围球的中心（方向、视场角同大刀第三十二刀手写的那个相机）。 */
const DIR = { x: 0.9, y: -1.4, z: 1.0 }, FOV = (45 * Math.PI) / 180;
const cam = new OrbitCamera();
cam.projection = "persp"; cam.fovY = FOV;
cam.yaw = Math.atan2(DIR.y, DIR.x); cam.pitch = Math.asin(DIR.z / Math.hypot(DIR.x, DIR.y, DIR.z));
let camFrozen = false;   // 大刀第三十八刀：工具开着时相机不跟场景重摆（拖到一半重摆 = 指针的度量变了）
function draw(): void {
  if (fromData) { const s = selectionMarks(source, selectionView(doc.reader, SCENE, layerPath)); marks = s.marks; points = s.points; } else points = [];
  const b = renderer.sceneBounds();
  if (!camFrozen) {
    cam.target = b ? b.c : { x: 0, y: 0, z: 0 };
    cam.halfH = Math.tan(FOV / 2) * (b ? Math.max(2, b.r * 3.2) : 4);
  }
  renderer.render({ camera: cam, viewport: vp, marks: () => marks });
  placeDots();
}
/** 选着的点：每个一个小方块（世界位置 = 那份摆放的矩阵 × 表里的位置）。 */
const dots: HTMLDivElement[] = [];
function placeDots(): void {
  let k = 0;
  for (const p of points) {
    const pl = source.placements(p.pool), at = pl.ids.indexOf(p.id);   // 第五十三刀：标记认摆放的 id
    if (at < 0) continue;
    const m = pl.matrices.subarray(12 * at, 12 * at + 12), pos = doc.reader.table(p.pool, "point")!.column("position");
    for (const r of p.rows) {
      const x = pos[3 * r] * 1e-6, y = pos[3 * r + 1] * 1e-6, z = pos[3 * r + 2] * 1e-6;
      const q = cam.project({ x: m[0] * x + m[1] * y + m[2] * z + m[3], y: m[4] * x + m[5] * y + m[6] * z + m[7], z: m[8] * x + m[9] * y + m[10] * z + m[11] }, vp);
      if (!q) continue;
      const d = dots[k] ?? (dots[k] = Object.assign(document.createElement("div"), {}));
      if (!d.parentNode) { d.style.cssText = "position:absolute;width:8px;height:8px;margin:-4px 0 0 -4px;background:#ffb000;border:1px solid #000;pointer-events:none"; document.body.appendChild(d); }
      d.style.left = `${q.x}px`; d.style.top = `${q.y}px`; d.style.display = "block"; k++;
    }
  }
  for (; k < dots.length; k++) dots[k].style.display = "none";
}
/** 点中的点在画面上的小方块（不经渲染器）。 */
const dot = document.createElement("div");
dot.style.cssText = "position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;background:#ff8c00;border:1px solid #000;display:none;pointer-events:none";
document.body.appendChild(dot);
/** 吸附那一下画在画面上的：光标、吸到的点、种类、提示线（都是页面上的 div / svg，不经渲染器）。 */
const ring = Object.assign(document.createElement("div"), {}), hitDot = Object.assign(document.createElement("div"), {}), tag = Object.assign(document.createElement("div"), {});
ring.style.cssText = "position:absolute;width:14px;height:14px;margin:-8px 0 0 -8px;border:2px solid #e0203a;border-radius:50%;display:none;pointer-events:none";
hitDot.style.cssText = "position:absolute;width:10px;height:10px;margin:-6px 0 0 -6px;background:#00c8e0;border:1px solid #000;display:none;pointer-events:none";
tag.style.cssText = "position:absolute;font:13px/1.2 monospace;background:#fffe;border:1px solid #888;padding:1px 4px;display:none;pointer-events:none";
const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
svg.setAttribute("style", "position:absolute;left:0;top:0;pointer-events:none"); svg.setAttribute("width", String(vp.w)); svg.setAttribute("height", String(vp.h));
document.body.append(ring, hitDot, tag, svg);
const AXIS_COLOR: Record<string, string> = { x: "#e0203a", y: "#20a040", z: "#2050e0" };
function showSnap(x: number, y: number, got: { p: Vec3; kind: string | null; hints?: readonly { a: Vec3; b: Vec3; axis: string }[] } | null, sys: string): void {
  ring.style.left = `${x}px`; ring.style.top = `${y}px`; ring.style.display = "block";
  svg.replaceChildren();
  const q = got ? cam.project(got.p, vp) : null;
  if (q) { hitDot.style.left = `${q.x}px`; hitDot.style.top = `${q.y}px`; hitDot.style.display = "block"; } else hitDot.style.display = "none";
  tag.textContent = `${sys === "align" ? "硬表面" : "自由建模"}：${got?.kind ?? "（没吸到）"}`;
  tag.style.left = `${(q ?? { x }).x + 12}px`; tag.style.top = `${(q ?? { y }).y + 10}px`; tag.style.display = "block";
  for (const h of got?.hints ?? []) {
    const a = cam.project(h.a, vp), b = cam.project(h.b, vp);
    if (!a || !b) continue;
    const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
    for (const [k, v] of [["x1", a.x], ["y1", a.y], ["x2", b.x], ["y2", b.y]] as const) l.setAttribute(k, String(v));
    l.setAttribute("stroke", AXIS_COLOR[h.axis] ?? "#a040c0"); l.setAttribute("stroke-width", "2"); l.setAttribute("stroke-dasharray", "6 4");
    svg.appendChild(l);
  }
}
/** 大刀第三十八刀：工具的底座对外的状态画在画面上——只读 ToolState（吸附的标记、辅助线、提示行），不向底座要别的。 */
const hintBar = Object.assign(document.createElement("div"), {});
hintBar.style.cssText = "position:absolute;left:8px;bottom:8px;font:14px/1.3 monospace;background:#fffe;border:1px solid #888;padding:2px 6px;display:none;pointer-events:none";
document.body.appendChild(hintBar);
let base: ToolBase | null = null;
function showTool(): void {
  if (!base) return;
  const st = base.state;
  svg.replaceChildren(); ring.style.display = "none"; tag.style.display = "none";
  const q = base.marks.snap ? cam.project(base.marks.snap.at, vp) : null;
  if (q) { hitDot.style.left = `${q.x}px`; hitDot.style.top = `${q.y}px`; hitDot.style.display = "block"; } else hitDot.style.display = "none";
  for (const g of base.marks.guides) {
    const a = cam.project(g.a, vp), b = cam.project(g.b, vp);
    if (!a || !b) continue;
    const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
    for (const [k, v] of [["x1", a.x], ["y1", a.y], ["x2", b.x], ["y2", b.y]] as const) l.setAttribute(k, String(v));
    l.setAttribute("stroke", AXIS_COLOR[g.axis ?? st.locks.axis ?? ""] ?? "#a040c0"); l.setAttribute("stroke-width", "2");
    svg.appendChild(l);
  }
  const lock = st.locks.axis ? `锁 ${st.locks.axis.toUpperCase()}` : st.locks.plane ? `锁 ${st.locks.plane.toUpperCase()} 面` : "";
  hintBar.textContent = [`[${st.tool}${st.gesture ? " · 拖着" : ""}]`, st.hint, lock, st.typing !== null ? `打的数：${st.typing}` : ""].filter(Boolean).join("  ");
  hintBar.style.display = "block";
}
function info() {
  const pools = source.pools().map((p) => { const g = source.geometry(p); return { pool: p, tris: g?.tris.count ?? 0, lines: g?.lines.count ?? 0, placements: source.placements(p).count }; });
  return { pools, skipped: source.skipped };
}
(globalThis as { __engineView?: unknown }).__engineView = {
  run(commands: { name: string; args?: unknown }[]): unknown[] { return api.runGesture(commands); },
  draw, info,
  /** 在屏幕 (x, y)（视口的 px）点一下：交回 pickAt 的结果；面 / 边换成标记、点盖一个小方块（下一次 draw 生效）。 */
  pick(x: number, y: number, opts?: PickOptions): PickHit | null {
    const { w, ix } = pickWorld(), hit = pickAt(w, ix, cam, vp, x, y, opts ?? { tolerance: 8 });
    dot.style.display = "none"; marks = []; fromData = false;
    if (hit && hit.domain !== "point") {
      const pl = source.placementOf(hit.path);
      if (pl) marks = [{ pool: pl.pool, id: pl.id, domain: hit.domain, rows: [hit.row], material: hit.domain === "face" ? "faceSelected" : "edgeSelected" }];
    } else if (hit) {
      const q = cam.project(hit.at, vp);
      if (q) { dot.style.left = `${q.x}px`; dot.style.top = `${q.y}px`; dot.style.display = "block"; }
    }
    return hit;
  },
  /** 世界点 → 视口的 px（探针挑「在哪点」用）。 */
  screenOf(p: Vec3): { x: number; y: number } | null { return cam.project(p, vp); },
  /** 一样东西第 row 个点的位置，米（表里是微米；根下面这一份没有变换：就是世界坐标）。 */
  pointAt(guid: string, row: number): Vec3 { const pos = doc.reader.table(guid, "point")!.column("position"); return { x: pos[3 * row] * 1e-6, y: pos[3 * row + 1] * 1e-6, z: pos[3 * row + 2] * 1e-6 }; },
  /** 换一批标记（下一次 draw 生效）。 */
  mark(m: readonly Mark[]): void { marks = m; fromData = false; },
  /** 大刀第三十五刀：在屏幕 (x, y) 点一下 = 选（replace / toggle）：pickAt → clickCalls → 一步（进撤销）；没有要写的 = 不开一步。之后高亮照数据。 */
  click(x: number, y: number, mode: SelectMode = "replace"): { hit: PickHit | null; calls: number } {
    const { w, ix } = pickWorld(), hit = pickAt(w, ix, cam, vp, x, y, { tolerance: 8 }), cs = clickCalls(doc.reader, SCENE, layerPath, hit, mode);
    if (cs.length) doc.runGesture(cs);
    dot.style.display = "none"; fromData = true;
    return { hit, calls: cs.length };
  },
  /** 进到 path 那一层 / 退一层（写这一页自己拿着的那一格，不是一步；交回变没变 1 / 0）；撤一下。之后高亮照数据。 */
  enter(path: string[]): number { const same = path.length === layerPath.length && path.every((x, i) => x === layerPath[i]); layerPath = path.slice(); base?.layerChanged(); fromData = true; return same ? 0 : 1; },
  exit(): number { if (!layerPath.length) return 0; layerPath = layerPath.slice(0, -1); base?.layerChanged(); fromData = true; return 1; },
  undo(): boolean { const ok = doc.undo(); fromData = true; return ok; },
  scene() { const sc = readEditorScene(doc.reader, SCENE); return sc ? { ...sc, activePath: layerPath } : null; },
  /** 大刀第三十六刀：在屏幕 (x, y) 问一下吸附（sys = "align" 硬表面 / "free" 自由建模；anchor = 硬表面这一下的起点，给了才有从它出发的轴线）。
   *  吸附世界照现在在哪一层现取；不写数据。交回吸到的点和种类，画面上盖出来（下一次 draw 之后照样在）。 */
  snap(x: number, y: number, sys: "align" | "free", anchor?: Vec3): { p: Vec3; kind: string | null; hints?: unknown[] } | null {
    const path = layerPath, world = snapCache.world(root, path), ix = snapCache.index(world, cam, vp);
    let got: { p: Vec3; kind: string | null; hints?: { a: Vec3; b: Vec3; axis: string }[] } | null;
    if (sys === "align") {
      const s = resolvePlane(world, cam, vp, x, y, SNAP_PX, { p1: anchor, facePlane: anchor ? undefined : faceUnderCursor(world, cam, vp, x, y, ix), hand: NO_HAND, index: ix }).snap;
      got = { p: s.p, kind: s.kind, hints: s.hints };
    } else got = freeformSnap(world, cam, vp, x, y, SNAP_PX, { has: () => false }, ix);
    showSnap(x, y, got, sys);
    return got;
  },
  /** 大刀第三十八刀：开工具的底座（选 / 移动 / 旋转 / 缩放），相机从此不跟场景重摆。 */
  toolOpen(): void { draw(); camFrozen = true; base = openToolBase({ doc, scene: SCENE, layerPath: () => layerPath, setLayerPath: (q) => { layerPath = [...q]; }, snap: snapCache, snapLock: () => true, tools: [SELECT_TOOL, ...makeTransformTools(FREEFORM.transformElements).filter((t) => t.id === "move" || t.id === "rotate" || t.id === "scale")] }); fromData = true; },
  toolSet(id: string): void { base!.setTool(id); showTool(); },
  /** 一个指针事件（鼠标）：之后照数据重画、把底座的状态盖上。 */
  toolPointer(kind: PointerInput["kind"], x: number, y: number, mods?: { shift?: boolean; ctrl?: boolean; alt?: boolean }): unknown {
    base!.pointer({ kind, x, y, pf: cam, vp, device: "mouse", pressure: 0.5, t: performance.now(), mods: { shift: !!mods?.shift, ctrl: !!mods?.ctrl, alt: !!mods?.alt }, clicks: 1 });
    fromData = true; draw(); showTool(); return base!.state;
  },
  toolKey(key: string, shift = false): unknown { base!.key({ kind: "down", key, mods: { shift, ctrl: false, alt: false } }); fromData = true; draw(); showTool(); return base!.state; },
  /** 一样东西活着的面里中心沿 dir 最远的那张：面号 + 中心（米，表里的坐标）。 */
  faceToward(guid: string, dir: Vec3): { face: number; at: Vec3 } | null {
    const r = doc.reader, f = r.table(guid, "face"), c = r.table(guid, "corner"), p = r.table(guid, "point");
    if (!f || !c || !p) return null;
    const fc = f.column("corner"), nx = c.column("next"), cp = c.column("point"), pos = p.column("position");
    let best: { face: number; at: Vec3 } | null = null, bd = -Infinity;
    for (let i = 0; i < f.end; i++) {
      if (!f.alive(i)) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let k = fc[i], s = 0; s < 64; s++) { const q = cp[k]; sx += pos[3 * q]; sy += pos[3 * q + 1]; sz += pos[3 * q + 2]; n++; k = nx[k]; if (k === fc[i]) break; }
      const at = { x: (sx / n) * 1e-6, y: (sy / n) * 1e-6, z: (sz / n) * 1e-6 }, dd = at.x * dir.x + at.y * dir.y + at.z * dir.z;
      if (dd > bd) { bd = dd; best = { face: i, at }; }
    }
    return best;
  },
  /** 撤到头对拍用：三样东西的全部（含戳）+ 点 / 边 / 面表的 select 列。 */
  snapshot(): string {
    const r = doc.reader, sel = (g: string) => ["point", "edge", "face"].map((d) => { const t = r.table(g, d); return t && t.columns().some((c) => c.name === "selected") ? Array.from(t.column("selected") as ArrayLike<number>) : null; });
    return JSON.stringify([ROOT, BOX, SCENE].map((g) => [r.find(g, []), sel(g)]));
  },
  /** 那张面上的一条边（两头的点都在这张面上、活着的第一条；探针挑「一条边」用）。没有 = -1。 */
  edgeOf(guid: string, face: number): number {
    const t = this.top(guid), e = doc.reader.table(guid, "edge");
    if (!t || !e) return -1;
    const on = new Set(t.points), ep = e.column("point");
    for (let i = 0; i < e.end; i++) if (e.alive(i) && on.has(ep[2 * i]) && on.has(ep[2 * i + 1])) return i;
    return -1;
  },
  /** 一样东西的面里点的平均高度最高的那张面和它的点（探针挑「顶面」用）。 */
  top(guid: string): { face: number; points: number[] } | null {
    const r = doc.reader, f = r.table(guid, "face"), c = r.table(guid, "corner"), p = r.table(guid, "point");
    if (!f || !c || !p) return null;
    const fc = f.column("corner"), nx = c.column("next"), cp = c.column("point"), pos = p.column("position");
    let best: { face: number; points: number[] } | null = null, bz = -Infinity;
    for (let i = 0; i < f.end; i++) {
      if (!f.alive(i)) continue;
      const pts: number[] = [];
      for (let k = fc[i], s = 0; s < 64; s++) { pts.push(cp[k]); k = nx[k]; if (k === fc[i]) break; }
      const z = pts.reduce((a, q) => a + pos[3 * q + 2], 0) / pts.length;
      if (z > bz) { bz = z; best = { face: i, points: pts }; }
    }
    return best;
  },
};
draw();
