// experiments/20261210-paint-14-shared-graphics/page.ts —— 绘制工单第 14 刀在真的显卡接口上验的那一半（无头浏览器里跑；run.mjs 打包、开页面、把结果打出来）。
// created 2026-12-10 by Claude Fable 5.2。
// 搭的是产品里的那一串：渲染引擎（Renderer3）→ 交出显卡画面 → 画的底座的显卡接口（src/paint-blob/painting-graphics.ts）→ 画的包装 → 绘制系统的两条命令；
//   显示入口（AssetSceneSource）和图的读法（openPaintImagePixels）照总接线那样接。产品页面上没有叫 paint.stroke 的入口（第 19 刀），所以另开这一页。
// 核的四件：
//   A 画一笔、撤销：渲染引擎画那一帧时没有往显卡传过带像素的二维贴图（数这块画面上 texImage2D / texSubImage2D 带数据的调用），屏幕跟着变、撤销之后回到原样。
//   B 共用的那条路画出来的 = 照字节走画出来的（同一个渲染引擎换一个只交字节的图的口，屏幕逐字节比）。
//   C 显卡画面丢了又恢复：恢复之后画出来的和丢之前一样；之后还能接着画。
//   D 渲染引擎手上那张贴图背后就是内核合成的那一张（没有第二份）。
import { Renderer3 } from "../../src/minccino/providers/three/render3.ts";
import type { ViewportSize } from "../../src/minccino/contract/view.ts";
import { AssetSceneSource, type DisplayImages } from "../../src/workpiece-view/scene-source.ts";
import { openPaintImagePixels } from "../../src/systems/paint/index.ts";
import { sharedPaintingGraphics } from "../../src/paint-blob/painting-graphics.ts";
import { Painting } from "../../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { APIRegistry, type ApiCall } from "../../src/systems/api/registry.ts";
import { texelOwnersOf } from "../../src/derived-data/of-document.ts";
import { TIP_STRIDE } from "../../src/utilities/tip-coverage/index.ts";
import { OrbitCamera } from "../../src/view/camera.ts";
import type { Guid } from "../../src/document-model/asset-workpiece/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../../scripts/gen-commands.mts";

const ROOT = "00000000-0000-4000-8000-000000000001" as Guid, IMAGE = "00000000-0000-4000-8000-000000000002" as Guid, COL = "UVMap";
const W = 384, H = 384, vp: ViewportSize = { w: W, h: H };
const result: Record<string, unknown> = {};
const tick = (ms = 0): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
const countDiff = (a: Uint8Array, b: Uint8Array): number => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };

async function main(): Promise<void> {
  const canvas = document.getElementById("view") as HTMLCanvasElement;
  canvas.width = W; canvas.height = H;
  const renderer = new Renderer3(canvas);
  renderer.resize(vp, 1);
  const gl = renderer.sharedGraphics()!.gl;
  // 数这块画面上带像素的二维上传（渲染引擎传贴图走的就是这两个口；内核的图块走三维的那两个，不在这里数）
  const uploads: string[] = [];
  let counting = false;
  const spy = <K extends "texImage2D" | "texSubImage2D">(name: K, dataAt: readonly number[], size: (a: unknown[]) => string): void => {
    const orig = (gl[name] as unknown as (...a: unknown[]) => void).bind(gl);
    (gl as unknown as Record<string, unknown>)[name] = (...a: unknown[]): void => { if (counting && dataAt.some((i) => a[i] != null && typeof a[i] === "object")) uploads.push(`${name} ${size(a)}`); orig(...a); };
  };
  spy("texImage2D", [5, 8], (a) => (a.length >= 9 ? `${a[3]}x${a[4]}` : "element"));
  spy("texSubImage2D", [6, 8], (a) => (a.length >= 9 ? `${a[4]}x${a[5]}` : "element"));

  const graphics = sharedPaintingGraphics(() => renderer.sharedGraphics(), (m) => console.warn(m));
  const doc = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(doc, PRODUCT_API_MODULES);
  const run = (call: ApiCall): unknown => api.runGesture([call])[0];
  run({ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } });
  run({ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } });

  const images = openPaintImagePixels(doc, (m) => console.warn(m));
  const source = new AssetSceneSource(doc, ROOT, images);
  renderer.setSource(source);
  const cam = new OrbitCamera();
  cam.projection = "persp"; cam.fovY = (45 * Math.PI) / 180; cam.yaw = Math.atan2(-1.4, 0.9); cam.pitch = Math.asin(1 / Math.hypot(0.9, 1.4, 1));
  const b = renderer.sceneBounds()!;
  cam.target = b.c; cam.halfH = Math.tan(cam.fovY / 2) * Math.max(2, b.r * 3.2);
  /** 画一帧，读回屏幕（画完马上读：这一帧还在默认的帧缓冲里）。交回屏幕和这一帧里带像素的二维上传。 */
  const frame = (): { screen: Uint8Array; uploads: string[] } => {
    uploads.length = 0; counting = true;
    renderer.render({ camera: cam, viewport: vp });
    counting = false;
    const px = new Uint8Array(4 * W * H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { screen: px, uploads: [...uploads] };
  };
  const dab = (k: number, color: readonly [number, number, number]): number => {
    const o = texelOwnersOf(doc).of(ROOT, COL)!, poly = o.polygonOn(o.blockFaces[k][0])!;
    let u = 0, v = 0;
    for (let i = 0; i < poly.length; i += 2) { u += poly[i]; v += poly[i + 1]; }
    const at = o.positionOn(o.blockFaces[k][0], u / (poly.length / 2), v / (poly.length / 2))!;
    const tips = new Float64Array(TIP_STRIDE); tips.set([at[0], at[1], at[2], 0.22, 1]);
    return ((run({ name: "paint.stroke", args: { asset: ROOT, tips, brush: { color, hardness: 0.6, accumulate: "max" } } }) as { cells: number } | undefined)?.cells ?? -1);
  };

  const bare = frame();
  result["白模那一帧（开始画之前）带像素的二维上传"] = bare.uploads;

  // ---------------- A
  run({ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 48 } });
  const started = frame();
  const A: Record<string, unknown> = {};
  A["开始画之后那一帧：带像素的二维上传（应该是空的：图已经在显卡上）"] = started.uploads;
  const cells: number[] = [];
  for (let k = 0; k < 6; k++) cells.push(dab(k, [0.9, 0.3 + 0.1 * k, 0.15]));   // 六块都点一笔：朝着相机的那几张面上看得到
  A["六笔各落了几格"] = cells;
  const painted = frame();
  A["画了之后那一帧：带像素的二维上传（应该是空的）"] = painted.uploads;
  A["画了之后屏幕上变了的格数（应该 > 0）"] = countDiff(started.screen, painted.screen);
  const again = frame();
  A["什么都没变再画一帧：屏幕一样"] = countDiff(painted.screen, again.screen) === 0;
  for (let k = 0; k < 6; k++) doc.undo();
  const undone = frame();
  A["撤销六笔之后那一帧：带像素的二维上传（应该是空的）"] = undone.uploads;
  A["撤销六笔之后屏幕回到开始画之后的样子（不一样的格数，应该 0）"] = countDiff(started.screen, undone.screen);
  for (let k = 0; k < 6; k++) doc.redo();
  const redone = frame();
  A["重做六笔之后屏幕回到画了之后的样子（不一样的格数，应该 0）"] = countDiff(painted.screen, redone.screen);
  result["A 画一笔渲染引擎不上传，屏幕跟着变"] = A;

  // ---------------- D
  const painting = doc.reader.blob(IMAGE) as Painting, onG = painting.pictureOnGraphics()!;
  const held = (renderer as unknown as { textures: Map<string, { tex: object; own: boolean; w: number; h: number } | null>; renderer: { properties: { get(o: object): Record<string, unknown> } } });
  const t = held.textures.get(IMAGE);
  result["D 渲染引擎手上的那一张"] = {
    "是上游交来的那一种（不是引擎自己上传的）": !!t && !t.own,
    "背后的贴图对象就是内核合成的那一张": !!t && held.renderer.properties.get(t.tex).__webglTexture === onG.onGraphics,
    "大小": t ? `${t.w}x${t.h}` : null, "画布": `${onG.width}x${onG.height}`,
  };

  // ---------------- B
  const bytesImages: DisplayImages = {
    pixels(image: Guid) { const blob = doc.reader.blob(image); if (!(blob instanceof Painting)) return null; const p = blob.picture(); return p ? { width: p.width, height: p.height, rgba: p.rgba.slice(), serial: p.serial } : null; },
    subscribe: () => images.subscribe(),
  };
  const bytesSource = new AssetSceneSource(doc, ROOT, bytesImages);
  renderer.setSource(bytesSource);
  const viaBytes = frame();
  renderer.setSource(source);
  const viaShared = frame();
  result["B 共用的那条路对照字节走"] = {
    "照字节走那一帧带像素的二维上传（应该有画布那么大的一次：探针数得到上传）": viaBytes.uploads,
    "两条路画出来的屏幕不一样的格数（应该 0）": countDiff(viaBytes.screen, viaShared.screen),
    "换回共用的那条路屏幕和之前一样": countDiff(viaShared.screen, redone.screen) === 0,
    "换回共用的那条路那一帧带像素的二维上传（应该是空的）": viaShared.uploads,
  };

  // ---------------- C
  const C: Record<string, unknown> = {};
  const lose = gl.getExtension("WEBGL_lose_context");
  if (!lose) C["这块显卡没有 WEBGL_lose_context"] = true;
  else {
    const lost = new Promise<void>((ok) => canvas.addEventListener("webglcontextlost", () => ok(), { once: true }));
    const restored = new Promise<void>((ok) => canvas.addEventListener("webglcontextrestored", () => ok(), { once: true }));
    lose.loseContext(); await lost; await tick(50);
    C["丢着的时候问这张图：交不出（null）"] = painting.pictureOnGraphics() === null;
    let threw = "";
    try { dab(0, [0.1, 0.2, 0.9]); } catch (e) { threw = e instanceof Error ? e.message : String(e); }
    C["丢着的时候画一笔：这一步不做（抛的话文档退回去）"] = threw || "没抛";
    lose.restoreContext(); await restored; await tick(100);
    const back = frame();
    C["恢复之后画出来的和丢之前不一样的格数（应该 0）"] = countDiff(back.screen, redone.screen);
    C["恢复之后那一帧带像素的二维上传（引擎自己的小贴图可以有；不该有画布那么大的）"] = back.uploads;
    const n = dab(1, [0.1, 0.2, 0.9]);
    const after = frame();
    C["恢复之后再画一笔：落了几格 / 屏幕变了的格数 / 带像素的二维上传"] = [n, countDiff(back.screen, after.screen), after.uploads];
    doc.undo();
    C["撤销那一笔：屏幕回到恢复之后的样子（不一样的格数，应该 0）"] = countDiff(frame().screen, back.screen);
  }
  result["C 显卡画面丢了又恢复"] = C;
  frame();
}
main().then(() => { (window as unknown as { __result: unknown }).__result = result; }, (e: unknown) => { result.error = e instanceof Error ? `${e.message}\n${e.stack}` : String(e); (window as unknown as { __result: unknown }).__result = result; });
