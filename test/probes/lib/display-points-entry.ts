// 第 104 件的探针入口：显示把点接上。created 2026-11-29 by Claude Opus 5.5
// 和产品的总接线（src/app/boot.ts）同一条路：document → 交给显示的三角形和线（派生数据）→ 显示入口 AssetSceneSource → 渲染引擎；
//   选区 → 选中的标记（派生数据）→ 引擎的标记；点长什么样问画风（pointLooks）。不经界面、手势、工具。
// 开机内容照 boot.ts：根（empty）里一个部件 PART 摆着方块 BOX，编辑器场景站在 PART 里（「现在在哪一层」= 方块那份摆放）。
// 由 test/probes/probe-display-points.mjs 打包（esbuild，three 照 build.sh 的 alias）后塞进空白页。
import type { Call } from "../../../src/document-model/undo/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED } from "../../../src/document-model/document/index.ts";
import { readEditorScene } from "../../../lib/editor-scene/index.ts";
import { FREEFORM } from "../../../src/freeform/index.ts";
import { AssetSceneSource } from "../../../src/workpiece-view/scene-source.ts";
import { selectionMarksOf } from "../../../src/derived-data/selection-marks/index.ts";
import { selectionView } from "../../../src/systems/select/index.ts";
import { Renderer3 } from "../../../src/minccino/providers/three/render3.ts";
import type { Mark, OverlayCtx, OverlayItem } from "../../../src/minccino/index.ts";
import { OrbitCamera } from "../../../src/view/camera.ts";
import { lookFacts, translateUx, uxLookOf } from "../../../src/look/ux/index.ts";   // 2026-12-16 接口工单第 3 刀：点长什么样问画风的函数（没有本机的选中色）
import { editOverlayAux } from "../../../src/look/edit-overlay.ts";   // 接口工单第 4 刀：编辑线、全部点、软边淡线、选中的点 = 交在 overlay 里的辅助几何
import { lookLeaves } from "../../../src/look/tree.ts";
import { resolveLook } from "../../../src/look/stored.ts";

const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-0000000000e5", PART = "00000000-0000-4000-9000-000000000001";
let n = 0;
const doc = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => new Date().toISOString() }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED });
doc.runGesture([
  { name: "document.asset.add", args: { asset: BOX, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } },
  { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" }, parts: { items: [{ guid: PART, asset: { ref: BOX } }] } } } },
  { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
  { name: "mesh.add_primitive", args: { asset: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
], { label: "开机" });
const root = readEditorScene(doc.reader, SCENE)!.root;

const canvas = document.getElementById("c") as HTMLCanvasElement;
const vp = { w: canvas.width, h: canvas.height };
const r = new Renderer3(canvas);
r.resize(vp, 1);
const source = new AssetSceneSource(doc, root);
r.setSource(source);
const selMarks = selectionMarksOf(doc, root), sub = selMarks.subscribe();
const cam = new OrbitCamera(); cam.target = { x: 0, y: 0, z: 0.5 }; cam.halfH = 1.2; cam.yaw = -0.55; cam.pitch = 0.5; cam.projection = "persp";

/** 点表里活着的那几行的位置（点表存的是微米的整数，这里换成米；方块自己的坐标 = 世界坐标，PART 没有挪）。 */
function pointsOfBox(): { row: number; at: [number, number, number] }[] {
  const t = doc.reader.table(BOX, "point")!, P = t.column("position") as ArrayLike<number>, out: { row: number; at: [number, number, number] }[] = [];
  for (let i = 0; i < t.end; i++) if (t.alive(i)) out.push({ row: i, at: [P[3 * i] / 1e6, P[3 * i + 1] / 1e6, P[3 * i + 2] / 1e6] });
  return out;
}
/** 选这几行的点（照选的系统写 selected 列的样子：没有列先加一列）。 */
function selectPoints(rows: number[]): void {
  const calls: Call[] = [];
  if (!doc.reader.table(BOX, "point")!.columns().some((c) => c.name === "selected")) calls.push({ name: "document.asset.add_attribute", args: { asset: BOX, domain: "point", spec: { name: "selected", type: "bool" } } });
  calls.push({ name: "document.asset.set_attribute_values", args: { asset: BOX, domain: "point", attribute: "selected", indices: rows, values: rows.map(() => 1) } });
  doc.runGesture(calls, { label: "选点" });
}
/** 换「现在在哪一层」：[] = 站在根上（方块那份摆放不是这一层）。 */
let layerPath: string[] = [PART];   // 现在在哪一层住工作台的视图里（上岸表第 125 件）；这一页没有工作台，自己拿着
function enter(path: string[]): void { layerPath = path; }
/** 画一帧：选区照数据 set 进选中的标记，交回像素（自上而下）、点色和选中色、点在屏幕上的位置。 */
function frame(): { px: number[]; w: number; selected: number; vert: number; marks: unknown; pts: { row: number; x: number; y: number }[] } {
  selMarks.selection.set(selectionView(doc.reader, SCENE, layerPath));
  let selected = -1, vert = -1;
  const marks = selMarks.current().marks, engineMarks = marks.filter((m) => m.domain !== "point") as readonly Mark[];
  const overlay = (ctx: OverlayCtx): OverlayItem[] => {
    const ux = uxLookOf(lookFacts(ctx.look), { selection: null });
    selected = ux.answer({ word: "selected", primitive: "point" }).color; vert = ux.answer({ word: "edit_point", primitive: "point" }).color;
    return translateUx(editOverlayAux(selMarks.current().editingLayer, marks), ctx, ux);
  };
  r.render({ camera: cam, viewport: vp, grid: null, marks: () => engineMarks, editing: () => selMarks.current().editingLayer, overlay });
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true }) as WebGL2RenderingContext;
  const buf = new Uint8Array(vp.w * vp.h * 4); gl.readPixels(0, 0, vp.w, vp.h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const px: number[] = []; for (let y = vp.h - 1; y >= 0; y--) for (let x = 0; x < vp.w; x++) { const o = 4 * (y * vp.w + x); px.push((buf[o] << 16) | (buf[o + 1] << 8) | buf[o + 2]); }
  const pts = pointsOfBox().map((p) => { const s = cam.project({ x: p.at[0], y: p.at[1], z: p.at[2] }, vp)!; return { row: p.row, x: s.x, y: s.y }; });
  return { px, w: vp.w, selected, vert, marks: JSON.parse(JSON.stringify(marks)), pts };
}
(globalThis as unknown as { __dp: unknown }).__dp = { frame, selectPoints, enter, pointsOfBox, preset: (id: string) => r.setLook(resolveLook(lookLeaves().find((l) => l.id === id)!.look).look),   // 画风工单第 2 刀：按入口树叶子的 id 递轴的值
  close: () => sub.close?.() };
