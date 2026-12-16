// 第 102 件的探针入口：不经显示、不经元婴，直接喂渲染引擎一份方块的几何（带点）和标记，问画风要点的样子。created 2026-11-29 by Claude Opus 5.5
// 由 test/probes/probe-minccino-points.mjs 打包（esbuild，three 照 build.sh 的 alias）后塞进空白页。
import { Renderer3 } from "../../../src/minccino/providers/three/render3.ts";
import type { Mark, OverlayCtx, OverlayItem, PoolGeometry, SceneSource } from "../../../src/minccino/index.ts";
import { lookLeaves } from "../../../src/look/tree.ts";
import { resolveLook } from "../../../src/look/stored.ts";
import { OrbitCamera } from "../../../src/view/camera.ts";
import { lookFacts, translateUx, uxLookOf } from "../../../src/look/ux/index.ts";   // 2026-12-16 接口工单第 3 刀：点长什么样问画风的函数（没有本机的选中色）
import { editOverlayAux } from "../../../src/look/edit-overlay.ts";   // 接口工单第 4 刀：全部点、选中的点 = 交在 overlay 里的辅助几何（连同那一层的编辑线、软边淡线）

// 单位方块，摆在 x + 2 处（看点的位置是不是按摆放的矩阵换算）。点表的行号故意跳过 4（看行号对照）。
const C = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const ROWS = [0, 1, 2, 3, 5, 6, 7, 8];
const QUADS = [[0, 3, 2, 1, 0, 0, -1], [4, 5, 6, 7, 0, 0, 1], [0, 1, 5, 4, 0, -1, 0], [1, 2, 6, 5, 1, 0, 0], [2, 3, 7, 6, 0, 1, 0], [3, 0, 4, 7, -1, 0, 0]];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
function geometry(): PoolGeometry {
  const pos: number[] = [], nor: number[] = [], face: number[] = [];
  QUADS.forEach((q, f) => { for (const t of [[0, 1, 2], [0, 2, 3]]) for (const k of t) { pos.push(...C[q[k]]); nor.push(q[4], q[5], q[6]); } face.push(f, f); });
  const a: number[] = [], b: number[] = [], w: number[] = [], fl: number[] = [];
  for (const [i, j] of EDGES) { a.push(...C[i]); b.push(...C[j]); w.push(0, 0, 0); fl.push(0); }
  return {
    tris: { count: pos.length / 3, attributes: { position: { array: Float64Array.from(pos), size: 3 }, normal: { array: Float32Array.from(nor), size: 3 } }, face: Int32Array.from(face) },
    groups: [],
    lines: { count: EDGES.length, attributes: { a: { array: Float64Array.from(a), size: 3 }, b: { array: Float64Array.from(b), size: 3 }, w1: { array: Float32Array.from(w), size: 3 }, w2: { array: Float32Array.from(w), size: 3 }, flag: { array: Float32Array.from(fl), size: 1 }, seam: { array: Float32Array.from(fl), size: 1 } }, edge: Int32Array.from(EDGES.map((_, k) => k)) },
    points: { count: 8, attributes: { position: { array: Float64Array.from(C.flat()), size: 3 } }, point: Int32Array.from(ROWS) },
  };
}
const source: SceneSource = {
  cursor: () => ({ take: () => null, close: () => {} }),
  pools: () => ["cube"],
  geometry: () => geometry(),
  placements: () => ({ count: 1, ids: Float64Array.of(7), matrices: Float64Array.of(1, 0, 0, 2, 0, 1, 0, 0, 0, 0, 1, 0) }),
  placementOf: () => null,
  texture: () => null,
};

const canvas = document.getElementById("c") as HTMLCanvasElement;
const vp = { w: canvas.width, h: canvas.height };
const r = new Renderer3(canvas);
r.resize(vp, 1); r.setSource(source);
const cam = new OrbitCamera(); cam.target = { x: 2.5, y: 0.5, z: 0.5 }; cam.halfH = 1.2; cam.yaw = -0.55; cam.pitch = 0.5;   // 不对称的视角：被挡住的角不和别的角重合

/** 画一帧，交回像素（行序自上而下）、这一帧的选中色和点色、八个角在屏幕上的位置。 */
// 第 110 件起全部的点不是标记：探针里写着 material "point" 的那一条翻成「正在编辑的那一层」（FrameInput.editing）。
// 接口工单第 4 刀起点都不是引擎的标记：点的那几条（全部点、选中的点）经 editOverlayAux 交在 overlay 里；withLook = false = 不交（引擎里没有点的缺省样子）。
type PointMark = { pool: string; id: number; domain: "point"; rows?: readonly number[]; material: "point" | "pointSelected" | "pointActive" };
function run(preset: string, given: (Mark | PointMark)[], withLook = true, projection: "ortho" | "persp" = "ortho"): { px: number[]; w: number; h: number; selected: number; vert: number; at: { x: number; y: number }[] } {
  r.setLook(resolveLook(lookLeaves().find((l) => l.id === preset)!.look).look); cam.projection = projection;   // 画风工单第 2 刀：preset = 入口树叶子的 id
  let selected = -1, vert = -1;
  const ed = given.find((m) => m.material === "point"), marks = given.filter((m): m is Mark => m.domain !== "point"), pointMarks = given.filter((m): m is PointMark => m.domain === "point" && m.material !== "point");
  const editing = ed ? { pool: ed.pool, id: ed.id } : null;
  const overlay = (ctx: OverlayCtx): OverlayItem[] => {
    const ux = uxLookOf(lookFacts(ctx.look), { selection: null });
    selected = ux.answer({ word: "selected", primitive: "point" }).color; vert = ux.answer({ word: "edit_point", primitive: "point" }).color;
    return translateUx(editOverlayAux(editing, pointMarks), ctx, ux);
  };
  r.render({ camera: cam, viewport: vp, grid: null, marks: () => marks, editing: () => editing, ...(withLook ? { overlay } : {}) });
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true }) as WebGL2RenderingContext;
  const buf = new Uint8Array(vp.w * vp.h * 4); gl.readPixels(0, 0, vp.w, vp.h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const px: number[] = []; for (let y = vp.h - 1; y >= 0; y--) for (let x = 0; x < vp.w; x++) { const o = 4 * (y * vp.w + x); px.push((buf[o] << 16) | (buf[o + 1] << 8) | buf[o + 2]); }
  const at = C.map(([x, y, z]) => cam.project({ x: x + 2, y, z }, vp)!);
  return { px, w: vp.w, h: vp.h, selected, vert, at };
}
(globalThis as unknown as { __pts: unknown }).__pts = { run, held: () => r.held() };
