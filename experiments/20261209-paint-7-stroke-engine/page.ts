// experiments/20261209-paint-7-stroke-engine/page.ts —— 绘制工单第 7 刀探路，无头浏览器里的那一半（run.mjs 打包、开页面、取结果）。
// created 2026-12-09 by Claude Fable 5.2。
//   T1  显卡版的一笔的引擎和标准答案（小库 tip-coverage）逐位对拍：自己的显卡画面上、three 的显卡画面上各一遍。
//   T1f 对照：照小数的写法（距离、曲线全用小数）的显卡版，和 CPU 上照 32 位小数一步一步算的差多少。
//   T2  画画内核建在浏览器的显卡接口上（自己的画面）：落一张薄层、合成、读回，和软件的显卡接口（Node 里用的那一个）逐字节比。
//   T3  画画内核和 three 共用一个显卡画面：内核落层、合成之后 three 照常画（状态没被弄坏）；three 直接拿内核合成的那张图当贴图（不读回、不重传）；
//       再落一笔，three 不做任何上传就看到新的；另试：照字节走时只重传改到的那一块。
import * as THREE from "three";
import { TIP_STRIDE, prepareTips, COVERAGE_ONE, type TipShape } from "../../src/utilities/tip-coverage/index.ts";
import { coverageUnits, groupCells, type CoverageCells } from "../../test/tip-coverage-kit.ts";
import { openGpuTipCoverage, floatGpu, floatCpu } from "./gpu-tip-coverage.ts";
import { SoftGl2Port } from "../../src/paint/kernel/src/backend/soft-gl2-port.ts";
import { BrowserGl2Port } from "../../src/paint/kernel/src/shell/browser-gl2-port.ts";
import { GLBoard } from "../../src/paint/kernel/src/shell/gl-board.ts";
import { StrokeSession, type StrokeSessionDeps } from "../../src/paint/kernel/src/backend/stroke-session.ts";
import { PaintingWorkpiece } from "../../src/paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import { PaintingView } from "../../src/paint/kernel/src/backend/workpiece/painting-view.ts";
import { UndoStack } from "../../src/paint/kernel/src/backend/workpiece/undo-stack.ts";
import type { Gl2Port, PooledFBO, ExternalTexture } from "../../src/paint/kernel/src/common/gl2-port.ts";
import type { DocNode } from "../../src/paint/kernel/src/backend/gl/gl-doc-bridge.ts";

const result: Record<string, unknown> = {};
const rng = (seed: number): (() => number) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const firstDiff = (a: ArrayLike<number>, b: ArrayLike<number>): number => { if (a.length !== b.length) return -2; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return i; return -1; };
const countDiff = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
/** 两张 RGBA：不一样的字节数、最多差多少、不透明度不一样的格数、不一样的字节所在的格里不透明度最小和最大是多少。 */
const byteDiff = (a: Uint8Array, b: Uint8Array): Record<string, number> => { let differ = 0, worst = 0, alpha = 0, aMin = 255, aMax = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { differ++; worst = Math.max(worst, Math.abs(a[i] - b[i])); if ((i & 3) === 3) alpha++; const al = a[i | 3]; aMin = Math.min(aMin, al); aMax = Math.max(aMax, al); } return { differ, worst, alphaDiffer: alpha, alphaMinWhereDiffer: differ ? aMin : -1, alphaMaxWhereDiffer: differ ? aMax : -1 }; };

// ---------------------------------------------------------------- 场景
function sheet(cols: number, rows: number, k: number, mirror: boolean, bend: number): CoverageCells {
  const cell: number[] = [], position: number[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const u = (x + 0.5) / cols, v = (y + 0.5) / rows, p = [0.3 + 1.1 * u + 0.2 * v, -0.4 + 0.9 * v, 0.25 * u - 0.15 * v + 0.6 + bend * Math.sin(7 * u) * Math.cos(5 * v)];
    cell.push(x, y); position.push(p[0] * k, p[1] * k, p[2] * k);
    if (mirror && (x + y) % 3 !== 0) { cell.push(x, y); position.push((1.7 - p[0]) * k, p[1] * k, p[2] * k); }
  }
  return { count: cell.length / 2, cell: Int32Array.from(cell), position: Float64Array.from(position) };
}
function tipsOn(n: number, rnd: () => number, k: number, r0: number, r1: number): Float64Array {
  const t = new Float64Array(n * TIP_STRIDE);
  for (let i = 0; i < n; i++) { const u = rnd(), v = rnd(); t.set([(0.3 + 1.1 * u + 0.2 * v) * k, (-0.4 + 0.9 * v) * k, (0.25 * u - 0.15 * v + 0.6 + 0.08 * (rnd() - 0.5)) * k, (r0 + (r1 - r0) * rnd()) * k, 0.05 + 0.95 * rnd()], i * TIP_STRIDE); }
  return t;
}

// ---------------------------------------------------------------- T1
function t1(gl: WebGL2RenderingContext, label: string): void {
  const gpu = openGpuTipCoverage(gl), rows: unknown[] = [];
  let cells = 0, cellTips = 0, mismatched = 0, partial = 0;
  let seed = 100;
  for (const k of [1, 2 ** -10, 2 ** 12, 3.7e3, 1.3e-5])
    for (const hardness of [0, 0.5, 0.95, 0.999])
      for (const mode of ["max", "over"] as const)
        for (const pixel of [false, true]) {
          if (pixel && (mode === "over" || hardness !== 0.5)) continue;
          for (const [cols, rws, n, r0, r1, mirror] of [[64, 48, 40, 0.02, 0.3, true], [200, 160, 300, 0.005, 0.12, false], [31, 17, 3, 0.4, 2.5, true]] as const) {
            const shape: TipShape = { hardness, accumulate: mode, pixel }, rnd = rng(seed++);
            const g = groupCells(sheet(cols, rws, k, mirror, 0.05)), p = prepareTips(tipsOn(n, rnd, k, r0, r1), shape);
            const want = coverageUnits(g, p, shape), got = gpu.units(g, p, shape), bad = countDiff(want, got);
            cells += g.count; cellTips += g.count * p.count; mismatched += bad;
            for (let i = 0; i < want.length; i++) if (want[i] > 0 && want[i] < COVERAGE_ONE) partial++;
            if (bad) rows.push({ k, hardness, mode, pixel, cols, rws, n, bad, first: firstDiff(want, got) });
          }
        }
  gpu.close();
  result[`T1 ${label}`] = { cells, cellTips, partlyEaten: partial, mismatched, failures: rows.slice(0, 10) };
}

// ---------------------------------------------------------------- T1f
function t1f(gl: WebGL2RenderingContext): void {
  let n = 0, bits = 0, q15 = 0, q8 = 0, worst = 0;
  for (let s = 0; s < 6; s++) {
    const rnd = rng(900 + s), c = sheet(160, 120, [1, 3.7e3, 1.3e-5][s % 3], false, 0.05), count = c.count, pos = new Float32Array(4 * count), nt = 60, tips = new Float32Array(8 * nt), raw = tipsOn(nt, rnd, [1, 3.7e3, 1.3e-5][s % 3], 0.02, 0.3), hard = [0, 0.5, 0.95][s % 3];
    for (let i = 0; i < count; i++) pos.set(c.position.subarray(3 * i, 3 * i + 3), 4 * i);
    for (let k = 0; k < nt; k++) { const r = Math.fround(raw[5 * k + 3]); tips.set([raw[5 * k], raw[5 * k + 1], raw[5 * k + 2], r, Math.fround(hard * r), raw[5 * k + 4]], 8 * k); }
    const a = floatGpu(gl, pos, tips), b = floatCpu(pos, tips);
    for (let i = 0; i < count; i++) {
      if (!(a[i] > 0 || b[i] > 0)) continue;
      n++;
      if (a[i] !== b[i]) bits++;
      if (Math.round(a[i] * 32768) !== Math.round(b[i] * 32768)) q15++;
      if (Math.round(a[i] * 255) !== Math.round(b[i] * 255)) q8++;
      worst = Math.max(worst, Math.abs(a[i] - b[i]));
    }
  }
  result["T1f 小数的写法（对照）"] = { eatenCells: n, differInFloatBits: bits, differAfterRoundingTo15Bits: q15, differAfterRoundingTo8Bits: q8, worstAbsoluteDifference: worst };
}

// ---------------------------------------------------------------- 画画内核的一套（一张画 + 一块只合成的画板）
const W = 128, H = 128, COLOR: readonly [number, number, number] = [0.9, 0.35, 0.2];
const CANVAS_CELLS = ((): CoverageCells => {
  const cell = new Int32Array(2 * W * H), position = new Float64Array(3 * W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; cell[2 * i] = x; cell[2 * i + 1] = y; position.set([(x + 0.5) * 0.01, (y + 0.5) * 0.01, 0.002 * x - 0.001 * y], 3 * i); }
  return { count: W * H, cell, position };
})();
const SHAPE: TipShape = { hardness: 0.5, accumulate: "max", pixel: false };
function strokeTips(x0: number, y0: number, x1: number, y1: number, n: number, radius: number, alpha: number): Float64Array {
  const t = new Float64Array(n * TIP_STRIDE);
  for (let i = 0; i < n; i++) { const k = n === 1 ? 0 : i / (n - 1), x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; t.set([(x + 0.5) * 0.01, (y + 0.5) * 0.01, 0.002 * x - 0.001 * y, radius, alpha], i * TIP_STRIDE); }
  return t;
}
/** 吃多少（整数的那一份，照画布的行列）→ 薄层的字节（预乘、8 位）和碰到的范围。 */
function thinLayer(units: Uint16Array): { px: Uint8Array; box: { bx: number; by: number; bw: number; bh: number } } {
  const px = new Uint8Array(4 * W * H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let i = 0; i < W * H; i++) {
    if (!units[i]) continue;
    const v = units[i] / COVERAGE_ONE, x = i % W, y = (i - x) / W;
    px[4 * i] = Math.round(COLOR[0] * v * 255); px[4 * i + 1] = Math.round(COLOR[1] * v * 255); px[4 * i + 2] = Math.round(COLOR[2] * v * 255); px[4 * i + 3] = Math.round(v * 255);
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { px, box: { bx: x0, by: y0, bw: x1 - x0 + 1, bh: y1 - y0 + 1 } };
}
interface Rig { readonly port: Gl2Port; readonly wp: PaintingWorkpiece; readonly board: GLBoard; readonly undo: UndoStack; land(px: Uint8Array, box: { bx: number; by: number; bw: number; bh: number }, erase?: boolean): void; composite(): PooledFBO; read(): Uint8Array }
function rig(port: Gl2Port, wrap: (px: Uint8Array) => ExternalTexture, after: () => void = () => {}): Rig {
  const undo = new UndoStack({ maxQuotaBytes: 1 << 28 } as never), wp = new PaintingWorkpiece({ undo, tree: { width: W, height: H } } as never), board = new GLBoard(port, 64);
  const nodes = (): DocNode[] => (wp.layerTree!.view().nodes as unknown as { id: number; opacity: number; mode: string; clippingMask: boolean; visible: boolean; pixelsRef: number }[]).map((n) => ({ isGroup: false, id: n.id, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, visible: n.visible, pixels: wp.layerTiles.tilesetPixels(n.pixelsRef)! }) as DocNode);
  const composite = (): PooledFBO => { board.markContentDirty(); const f = board.composite({ layers: nodes(), width: W, height: H }, null); after(); if (!f) throw new Error("composite returned null"); return f; };
  return {
    port, wp, board, undo, composite,
    read: () => { const f = composite(), px = port.readPixels(f, 0, 0, W, H); after(); return px; },
    land(px, box, erase = false) {
      const view = new PaintingView(wp), leaf = view.layers.find((l) => !("children" in l) && l.id === view.activeId) as unknown as { id: number; pixels: never; applyRegionDiff(x: number, y: number, w: number, h: number, b: Uint8ClampedArray): { tx: number; ty: number }[] };
      const deps: StrokeSessionDeps = {
        begin: (label) => wp.begin(label), tokenChanged: (id) => wp.layerTiles.tokenChanged(id), tokenBeforeImage: (id) => wp.layerTiles.tokenBeforeImage(id), getSelection: () => null,
        commitStamps: () => false, invalidate: () => {}, setShadows: () => {}, openRegion: () => { throw new Error("no region"); }, setRegions: () => {}, commitRegion: () => false,
        setHostOverlays: () => {},
        commitHost: (ov) => board.commitBrushStroke(ov.layerId, leaf.pixels, ov, W, H, (b, x, y, w, h) => leaf.applyRegionDiff(x, y, w, h, b)),
      };
      const session = new StrokeSession(deps, { extendStroke() {}, endStroke() { return null; }, cancelStroke() {}, flushDirty() { return null; } }, [leaf as never], { historyType: "stroke", finalize: true }, "host");
      try { session.setHostLayers([{ tex: wrap(px), ...box, layerId: leaf.id, opacity: 1, erase, blendMode: "source-over" }]); session.end(); }
      catch (e) { session.cancel(); throw e; }
      finally { after(); }
    },
  };
}
function glTextureOf(gl: WebGL2RenderingContext, px: Uint8Array): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return t;
}
const STROKES = [strokeTips(20, 16, 100, 90, 40, 0.11, 0.8), strokeTips(100, 20, 30, 110, 30, 0.07, 1), strokeTips(64, 64, 64, 64, 1, 0.3, 0.4)];
const unitsOf = (tips: Float64Array): Uint16Array => coverageUnits(groupCells(CANVAS_CELLS), prepareTips(tips, SHAPE), SHAPE);

// ---------------------------------------------------------------- T2
function t2(): void {
  const softPort = new SoftGl2Port(), soft = rig(softPort, (px) => softPort.wrapExternal({ pixels: px, w: W, h: H, prec: "u8" }));
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const port = new BrowserGl2Port(canvas), gl = canvas.getContext("webgl2") as WebGL2RenderingContext;
  const real = rig(port, (px) => port.wrapExternal({ gl: glTextureOf(gl, px), w: W, h: H, prec: "u8" }));
  const steps: unknown[] = [];
  const compare = (what: string): void => { const a = soft.read(), b = real.read(); steps.push({ what, nonZero: countDiff(a, new Uint8Array(a.length)), ...byteDiff(a, b) }); };
  STROKES.forEach((tips, i) => { const { px, box } = thinLayer(unitsOf(tips)); soft.land(px, box, i === 2); real.land(px, box, i === 2); compare(i === 2 ? "擦一笔" : `画第 ${i + 1} 笔`); });
  soft.undo.undo(); real.undo.undo(); compare("撤一步");
  soft.undo.undo(); real.undo.undo(); soft.undo.undo(); real.undo.undo(); compare("撤到头");
  soft.undo.redo(); real.undo.redo(); compare("重做一步");
  soft.undo.redo(); real.undo.redo(); soft.undo.redo(); real.undo.redo();
  OWN_AFTER_ALL = real.read();
  result["T2 内核在浏览器的显卡接口上（自己的画面）对软件的显卡接口"] = { lost: port.isLost, steps };
}
/** 自己的画面上三笔都落了之后的读回（T3 拿共用画面上的同样三笔来比）。 */
let OWN_AFTER_ALL: Uint8Array | null = null;

// ---------------------------------------------------------------- T3
function t3(): void {
  THREE.ColorManagement.enabled = false;
  const canvas = document.getElementById("view") as HTMLCanvasElement;
  canvas.width = W; canvas.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setClearColor(0x202830, 1);
  const gl = renderer.getContext() as WebGL2RenderingContext;
  // 一个铺满画面的面（贴图一格对屏幕一格），外加一个转着的方块（另一种材质、带深度：让 three 的状态缓存有东西可坏）
  const checker = new Uint8Array(4 * W * H);
  for (let i = 0; i < W * H; i++) { const x = i % W, y = (i - x) / W, c = ((x >> 3) + (y >> 3)) % 2 ? 200 : 90; checker.set([c, c, 255 - c, 255], 4 * i); }
  const tex0 = new THREE.DataTexture(checker, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex0.magFilter = tex0.minFilter = THREE.NearestFilter; tex0.needsUpdate = true;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 5;
  const planeMat = new THREE.MeshBasicMaterial({ map: tex0 }), plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), planeMat);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshNormalMaterial());
  box.position.set(0.7, 0.7, 1); box.rotation.set(0.5, 0.6, 0);
  scene.add(plane, box);
  const shot = (): Uint8Array => { renderer.render(scene, camera); const px = new Uint8Array(4 * W * H); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); renderer.resetState(); return px; };
  /** 屏幕读回是从下往上的；翻成从上往下，并只留铺满的那个面上、方块没挡着的格（左下四分之三）。 */
  const planePart = (screen: Uint8Array, texelRowsTopDown: boolean): Uint8Array => { const out = new Uint8Array(4 * W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (x > 0.7 * W && y > 0.7 * H) continue; const sy = texelRowsTopDown ? y : y; out.set(screen.subarray(4 * (sy * W + x), 4 * (sy * W + x) + 4), 4 * (y * W + x)); } return out; };
  const out: Record<string, unknown> = {};

  const f0 = shot();
  out["three 自己画两次一样"] = firstDiff(f0, shot()) === -1;

  // 同一个画面上：一笔的引擎的显卡版（整数定义）对标准答案
  t1(gl, "在 three 的显卡画面上");
  renderer.resetState();
  out["显卡版在 three 的画面上跑过之后 three 画的和之前一样"] = firstDiff(f0, shot()) === -1;

  // 同一个画面上：画画内核
  const port = BrowserGl2Port.fromContext(gl), reset = (): void => { renderer.resetState(); };
  const k = rig(port, (px) => port.wrapExternal({ gl: glTextureOf(gl, px), w: W, h: H, prec: "u8" }), reset);
  const softPort = new SoftGl2Port(), soft = rig(softPort, (px) => softPort.wrapExternal({ pixels: px, w: W, h: H, prec: "u8" }));
  const gpu = openGpuTipCoverage(gl);
  const landBoth = (i: number): void => {
    const g = groupCells(CANVAS_CELLS), p = prepareTips(STROKES[i], SHAPE), units = gpu.units(g, p, SHAPE);   // 吃多少：在 three 的画面上用显卡版算
    renderer.resetState();
    const { px, box: b } = thinLayer(units);
    k.land(px, b, i === 2); soft.land(px, b, i === 2);
  };
  landBoth(0);
  out["内核在共用的画面上落层、合成，读回对软件的显卡接口"] = byteDiff(k.read(), soft.read());
  out["内核落层、合成之后（叫过 resetState）three 画的和之前一样"] = firstDiff(f0, shot()) === -1;

  // three 直接拿内核合成的那张图当贴图：不读回、不重传
  const shared = new THREE.Texture();
  const adopt = (f: PooledFBO): void => { const props = (renderer as unknown as { properties: { get(o: object): Record<string, unknown> } }).properties.get(shared); props.__webglTexture = port.glTextureOf(f); props.__webglInit = true; };
  const showKernel = (): { screen: Uint8Array; kernel: Uint8Array } => {
    const f = k.composite(); adopt(f); planeMat.map = shared; planeMat.needsUpdate = true;
    const screen = shot(), kernel = port.readPixels(f, 0, 0, W, H); renderer.resetState();
    return { screen, kernel };
  };
  // 屏幕上第 sy 行（从下往上数）画的是贴图的哪一行：平面的 v 从下到上 0→1，贴图第 0 行 = v 0 → 屏幕最下面一行 = 贴图第 0 行。所以屏幕读回的第 r 行 = 贴图第 r 行。
  const cmp = (s: { screen: Uint8Array; kernel: Uint8Array }): { differ: number; painted: number } => {
    const a = planePart(s.screen, true), b = planePart(s.kernel, true);
    let differ = 0, painted = 0;
    for (let i = 0; i < W * H; i++) { if (b[4 * i + 3]) painted++; for (let c = 0; c < 3; c++) if (a[4 * i + c] !== b[4 * i + c]) { differ++; break; } }
    return { differ, painted };
  };
  const s1 = showKernel();
  out["three 采样内核合成的那张图：屏幕上的每一格和内核读回的（颜色三个通道）不一样的格数 / 画到的格数"] = cmp(s1);
  out["内核合成图读回的一格（画到的地方，RGBA）"] = Array.from(s1.kernel.subarray(4 * (50 * W + 55), 4 * (50 * W + 55) + 4));
  landBoth(1);
  const s2 = showKernel();
  out["再落一笔，three 没有上传任何东西：屏幕跟着变了"] = { changedFromBefore: countDiff(s1.screen, s2.screen) > 0, ...cmp(s2) };
  k.undo.undo(); soft.undo.undo(); reset();
  const s3 = showKernel();
  out["内核撤销一步，再合成：屏幕回到第一笔之后"] = firstDiff(planePart(s3.screen, true), planePart(s1.screen, true)) === -1;

  k.undo.redo(); soft.undo.redo(); reset(); landBoth(2);
  out["同样三笔：共用的画面上读回对自己的画面上读回（两边都是真的显卡接口）"] = byteDiff(k.read(), OWN_AFTER_ALL!);
  // 照字节走的那条路（现在产品里的）：只重传改到的那一块
  planeMat.map = tex0; planeMat.needsUpdate = true;
  out["换回 three 自己的贴图，画的和最开始一样"] = firstDiff(f0, shot()) === -1;
  const block = new Uint8Array(4 * 16 * 16).fill(255);
  const handle = (renderer as unknown as { properties: { get(o: object): Record<string, unknown> } }).properties.get(tex0).__webglTexture as WebGLTexture;
  gl.bindTexture(gl.TEXTURE_2D, handle); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 8, 24, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, block); gl.bindTexture(gl.TEXTURE_2D, null); renderer.resetState();
  const f4 = shot();
  let inside = 0, outside = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 4 * (y * W + x), changed = f4[i] !== f0[i] || f4[i + 1] !== f0[i + 1] || f4[i + 2] !== f0[i + 2]; if (x >= 8 && x < 24 && y >= 24 && y < 40) { if (f4[i] === 255 && f4[i + 1] === 255 && f4[i + 2] === 255) inside++; } else if (changed) outside++; }
  out["只重传一块 16 × 16：块里变白的格数（应该 256）/ 块外变了的格数（应该 0）"] = { inside, outside };
  out["显卡画面丢过没有"] = port.isLost;
  gpu.close();
  result["T3 画画内核和 three 共用一个显卡画面"] = out;
}

function main(): void {
  const own = document.createElement("canvas").getContext("webgl2") as WebGL2RenderingContext;
  if (!own) throw new Error("no WebGL2");
  const dbg = own.getExtension("WEBGL_debug_renderer_info");
  result["显卡"] = dbg ? own.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : own.getParameter(own.RENDERER);
  t1(own, "在自己的显卡画面上");
  t1f(own);
  t2();
  t3();
}
try { main(); (window as unknown as { __result: unknown }).__result = result; }
catch (e) { (window as unknown as { __result: unknown }).__result = { ...result, error: String((e as Error)?.stack ?? e) }; }
