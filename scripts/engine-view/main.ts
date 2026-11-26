// scripts/engine-view/main.ts —— 只给开发看的页面：新的线里的东西第一次画到屏幕上（大刀第三十二刀）。不进产品的入口、不动 index.html。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十二刀）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十二刀」。
// 一条路：document（标准登记 + 自由建模）→ AssetSceneSource →（setSource）Renderer3 → 画一帧。大刀第三十三刀：转接删了，渲染器直接拉 SceneSource。
// 相机是这里手写的一个固定斜看的透视相机（结构上满足引擎的 CameraSource）；画风用渲染器缺省的。
// 给探针的口：globalThis.__engineView = { run(commands), draw(), info(), top(guid), mark(marks) }。打包 / 截图 = scripts/engine-view/shot.mjs。
import { createDocument, STANDARD_REGISTRATIONS, type Document } from "../../lib/document/index.ts";
import { FREEFORM_REGISTRATION } from "../../src/freeform/commands.ts";
import { AssetSceneSource } from "../../src/workpiece-view/scene-source.ts";
import { Renderer3 } from "../../src/minccino/providers/three/render3.ts";
import type { CameraSource, ViewportSize } from "../../src/minccino/contract/view.ts";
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
const source = new AssetSceneSource({ reader: doc.reader }, doc.parts, doc.placeChanges, ROOT);

const canvas = document.getElementById("view") as HTMLCanvasElement;
const vp: ViewportSize = { w: canvas.clientWidth || 800, h: canvas.clientHeight || 600 };
const renderer = new Renderer3(canvas);
renderer.resize(vp, 1);
renderer.setSource(source);
let marks: readonly Mark[] = [];

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const sub = (a: Vec3, b: Vec3) => v(a.x - b.x, a.y - b.y, a.z - b.z), cross = (a: Vec3, b: Vec3) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const unit = (a: Vec3) => { const l = Math.hypot(a.x, a.y, a.z); return v(a.x / l, a.y / l, a.z / l); };
/** 固定斜看：Z 朝上，从 (+x, −y, +z) 那一侧看原点附近。 */
function camera(target: Vec3, dist: number): CameraSource {
  const dir = unit(v(0.9, -1.4, 1.0)), eye = v(target.x + dir.x * dist, target.y + dir.y * dist, target.z + dir.z * dist);
  const fwd = unit(sub(target, eye)), right = unit(cross(fwd, v(0, 0, 1))), up = cross(right, fwd), fovY = (45 * Math.PI) / 180;
  return {
    projection: "persp", target, fovY, halfH: Math.tan(fovY / 2) * dist,
    eye: () => eye, up: () => up, forward: () => fwd, right: () => right, eyeDir: () => dir, eyeDist: () => dist,
    nearClamp: () => 0.01, halfW: (s) => (Math.tan(fovY / 2) * dist * s.w) / s.h,
  };
}
function draw(): void {
  const b = renderer.sceneBounds();
  const cam = camera(b ? b.c : v(0, 0, 0), b ? Math.max(2, b.r * 3.2) : 4);
  renderer.render({ camera: cam, viewport: vp, marks: () => marks });
}
function info() {
  const pools = source.pools().map((p) => { const g = source.geometry(p); return { pool: p, tris: g?.tris.count ?? 0, lines: g?.lines.count ?? 0, placements: source.placements(p).count }; });
  return { pools, skipped: source.skipped };
}
(globalThis as { __engineView?: unknown }).__engineView = {
  run(commands: { name: string; args?: unknown }[]): unknown[] { return doc.runGesture(commands as never); },
  draw, info,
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
