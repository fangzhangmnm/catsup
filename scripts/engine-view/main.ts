// scripts/engine-view/main.ts —— 只给开发看的页面：新的线里的东西第一次画到屏幕上（大刀第三十二刀）。不进产品的入口、不动 index.html。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十二刀）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十二刀」。
// 一条路：document（标准登记 + 自由建模）→ AssetSceneSource →（setSource）Renderer3 → 画一帧。大刀第三十三刀：转接删了，渲染器直接拉 SceneSource。
// 大刀第三十四刀（2026-11-26，Claude Opus 5.5）：相机换成 src/view/camera.ts 的 OrbitCamera（透视、固定斜看，和原来手写的那个同一个方向和视场角）；
//   加拾取的口 pick(x, y)：pickAt 交回的面 / 边经 placementOf 换成标记画出来；点没有标记可画，在画面上盖一个小方块（页面上的一个 div，不经渲染器）。画风用渲染器缺省的。
// 给探针的口：globalThis.__engineView = { run(commands), draw(), info(), top(guid), mark(marks), edgeOf, pick(x, y, opts?), screenOf(p), pointAt(guid, row) }。打包 / 截图 = scripts/engine-view/shot.mjs。
import { createDocument, STANDARD_REGISTRATIONS, type Document } from "../../lib/document/index.ts";
import { FREEFORM_REGISTRATION } from "../../src/freeform/commands.ts";
import { AssetSceneSource } from "../../src/workpiece-view/scene-source.ts";
import { Renderer3 } from "../../src/minccino/providers/three/render3.ts";
import type { ViewportSize } from "../../src/minccino/contract/view.ts";
import { OrbitCamera } from "../../src/view/camera.ts";
import { pickAt, type PickHit, type PickOptions } from "../../src/pick/index.ts";
import type { Mark } from "../../src/minccino/contract/render-provider.ts";
import type { Vec3 } from "../../src/minccino/contract/geometry.ts";

export const ROOT = "00000000-0000-4000-8000-000000000001";
export const BOX = "00000000-0000-4000-8000-000000000002";

let n = 0;
const doc: Document = createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM_REGISTRATION] }, { conventions: {}, writtenBy: "engine-view" });
// 根 = 一个组，摆一份形状（BOX，网格体）。形状一开始是空的：几何由探针跑的命令长出来。
doc.runGesture([
  { name: "asset.add", args: { guid: BOX, type: "definitions", properties: { name: "box", definition_type: "mesh" } } },
  { name: "asset.add", args: { guid: ROOT, type: "definitions", properties: { name: "root", parts: [{ guid: "00000000-0000-4000-9000-000000000001", asset: { ref: BOX } }] } } },
] as never);
const source = new AssetSceneSource(doc, doc.parts, doc.placeChanges, ROOT);

const canvas = document.getElementById("view") as HTMLCanvasElement;
const vp: ViewportSize = { w: canvas.clientWidth || 800, h: canvas.clientHeight || 600 };
const renderer = new Renderer3(canvas);
renderer.resize(vp, 1);
renderer.setSource(source);
let marks: readonly Mark[] = [];

/** 固定斜看：Z 朝上，从 (+x, −y, +z) 那一侧看包围球的中心（方向、视场角同大刀第三十二刀手写的那个相机）。 */
const DIR = { x: 0.9, y: -1.4, z: 1.0 }, FOV = (45 * Math.PI) / 180;
const cam = new OrbitCamera();
cam.projection = "persp"; cam.fovY = FOV;
cam.yaw = Math.atan2(DIR.y, DIR.x); cam.pitch = Math.asin(DIR.z / Math.hypot(DIR.x, DIR.y, DIR.z));
function draw(): void {
  const b = renderer.sceneBounds();
  cam.target = b ? b.c : { x: 0, y: 0, z: 0 };
  cam.halfH = Math.tan(FOV / 2) * (b ? Math.max(2, b.r * 3.2) : 4);
  renderer.render({ camera: cam, viewport: vp, marks: () => marks });
}
/** 点中的点在画面上的小方块（不经渲染器）。 */
const dot = document.createElement("div");
dot.style.cssText = "position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;background:#ff8c00;border:1px solid #000;display:none;pointer-events:none";
document.body.appendChild(dot);
function info() {
  const pools = source.pools().map((p) => { const g = source.geometry(p); return { pool: p, tris: g?.tris.count ?? 0, lines: g?.lines.count ?? 0, placements: source.placements(p).count }; });
  return { pools, skipped: source.skipped };
}
(globalThis as { __engineView?: unknown }).__engineView = {
  run(commands: { name: string; args?: unknown }[]): unknown[] { return doc.runGesture(commands as never); },
  draw, info,
  /** 在屏幕 (x, y)（视口的 px）点一下：交回 pickAt 的结果；面 / 边换成标记、点盖一个小方块（下一次 draw 生效）。 */
  pick(x: number, y: number, opts?: PickOptions): PickHit | null {
    const hit = pickAt(doc.reader, ROOT, cam, vp, x, y, opts ?? { tolerance: 8 });
    dot.style.display = "none"; marks = [];
    if (hit && hit.domain !== "point") {
      const pl = source.placementOf(hit.path);
      if (pl) marks = [{ pool: pl.pool, index: pl.index, domain: hit.domain, rows: [hit.row], material: hit.domain === "face" ? "faceSelected" : "edgeSelected" }];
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
  mark(m: readonly Mark[]): void { marks = m; },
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
