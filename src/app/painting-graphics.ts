// src/app/painting-graphics.ts —— 浏览器里画画内核的显卡接口：app 壳建，照口递给画的包装（src/paint-blob/painting.ts 的 PaintingGraphics）。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 11 刀）。
// 系统层和以下不碰浏览器的全局（无头骑士），所以这一个由 app 壳建：一块自己的、不上屏的画面（一个不挂进页面的 canvas）上的 WebGL2，
//   整页一份，第一次有画要落层、要合成时才建。拿不到 WebGL2 = null（画落不了层、面照白模画，画的包装自己说）。
// 这一刀照字节走：内核在这块画面上合成，读回变了的那一块，交给渲染引擎重传那一块。和渲染引擎共用一块画面（不读回、不重传）是第 14 刀。
// 薄层怎么交：真的显卡收的是显卡上的贴图。这里留一张和画布一样大的贴图（画布大小变了就重建），每次只传薄层的那个矩形；
//   用完把那个矩形清回透明（下一张薄层的矩形外面要是透明的）。
// 没做的：显卡画面丢了之后重建这张贴图（内核自己的东西由内核的显卡接口重建；丢了的那一刻落层会抛，那一步被元婴退掉）。
import { browserPaintingPort, type PaintingGraphics, type PaintingRect } from "../paint-blob/painting.ts";

let made: PaintingGraphics | null | undefined;

/** 整页一份。第一次问才建。 */
export function browserPaintingGraphics(): PaintingGraphics | null {
  if (made !== undefined) return made;
  const canvas = document.createElement("canvas");
  canvas.width = 1; canvas.height = 1;
  let port: PaintingGraphics["port"];
  try { port = browserPaintingPort(canvas); } catch (e) { console.warn(`painting graphics: no WebGL2 for the paint kernel (${e instanceof Error ? e.message : String(e)})`); return (made = null); }
  const gl = canvas.getContext("webgl2") as WebGL2RenderingContext | null;
  if (!gl) { console.warn("painting graphics: no WebGL2 for the paint kernel"); return (made = null); }
  let layer: { readonly tex: WebGLTexture; readonly w: number; readonly h: number } | null = null;
  const store = (): void => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); };
  /** 一张和画布一样大的、全透明的贴图。 */
  const layerOf = (w: number, h: number): WebGLTexture => {
    if (layer && layer.w === w && layer.h === h && gl.isTexture(layer.tex)) return layer.tex;
    if (layer) gl.deleteTexture(layer.tex);
    const tex = gl.createTexture();
    if (!tex) throw new Error("painting graphics: cannot make a texture");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    store();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4 * w * h));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    layer = { tex, w, h };
    return tex;
  };
  const put = (tex: WebGLTexture, r: PaintingRect, pixels: Uint8Array): void => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    store();
    gl.texSubImage2D(gl.TEXTURE_2D, 0, r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.bindTexture(gl.TEXTURE_2D, null);
  };
  return (made = Object.freeze({
    port,
    wrap(pixels: Uint8Array, rect: PaintingRect, canvasWidth: number, canvasHeight: number) {
      const tex = layerOf(canvasWidth, canvasHeight);
      put(tex, rect, pixels);
      return { tex: port.wrapExternal({ gl: tex, w: canvasWidth, h: canvasHeight, prec: "u8" }), free: (): void => { if (gl.isTexture(tex)) put(tex, rect, new Uint8Array(4 * rect.w * rect.h)); } };
    },
  }));
}
