// src/app/painting-graphics.ts —— 浏览器里画画内核的显卡接口：app 壳建，照口递给画的包装（src/paint-blob/painting.ts 的 PaintingGraphics）。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 11 刀）。
// edited 2026-12-10 by Claude Fable 5.2（绘制工单第 14 刀）：画画内核和渲染引擎共用一块显卡画面。原来这里自己建一块不上屏的画面（一个不挂进页面的 canvas），
//   内核在上面合成、读回字节、渲染引擎再上传一遍；现在内核建在渲染引擎交出来的那块画面上（RenderProvider.sharedGraphics()），合成好的图渲染引擎直接取样。
// 系统层和以下不碰浏览器的全局（无头骑士），所以这一个由 app 壳建：整页一份，第一次有画要落层、要合成时才建。
//   渲染引擎交不出显卡画面（不是 WebGL2）= null（画落不了层、面照白模画，画的包装自己说）。浏览器里没有第二条路：不另建自己的画面。
// 这块画面上有两家在画（渲染引擎、画画内核）加这个文件（传薄层）。分工：每一家碰显卡之前把自己依赖的状态设好——
//   渲染引擎把它记着的状态作废（它自己做）；画画内核设回它依赖的缺省（它自己做）；这个文件传贴图之前设好像素上传的那几样（下面的 store）。
// 薄层怎么交：真的显卡收的是显卡上的贴图。这里留一张和画布一样大的贴图（画布大小变了就重建），每次只传薄层的那个矩形；
//   用完把传过的那一块清回透明（下一张薄层的矩形外面要是透明的）。
//   留着的那一张正被包着（一格伪图层从第一次盖上包到清空；两个图层上可以同时各盖着一张）= 这一次另建一张，用完删。
// 显卡画面丢了又恢复：薄层的那一张贴图跟着没了，下一次要用时发现它不是这块画面上的贴图了（isTexture），重建；内核自己的东西由内核的显卡接口重建。
// 笔迹缓冲在显卡上的那一份（./stroke-coverage-graphics.ts；绘制返工工单第 4 刀）交的是已经画好的贴图：不传，wrapTexture 包一层就交给内核。像素笔、油漆桶照旧走上面那条传像素的路。
//   丢着的那一刻落层会抛，那一步被元婴退掉。
import { sharedPaintingPort, type PaintingGraphics, type PaintingRect } from "../paint-blob/painting.ts";

/** 整页一份的做法：context = 向渲染引擎要它的显卡画面（WebGL2；没有 = null）。交回的函数第一次被问才建，之后都是同一个。 */
export function sharedPaintingGraphics(context: () => unknown): () => PaintingGraphics | null {
  let made: PaintingGraphics | null | undefined;
  return (): PaintingGraphics | null => {
    if (made !== undefined) return made;
    const gl = context();
    if (typeof WebGL2RenderingContext === "undefined" || !(gl instanceof WebGL2RenderingContext)) { console.warn("painting graphics: the renderer has no WebGL2 to share with the paint kernel"); return (made = null); }
    let shared: ReturnType<typeof sharedPaintingPort>;
    try { shared = sharedPaintingPort(gl); } catch (e) { console.warn(`painting graphics: the paint kernel cannot use the renderer's WebGL2 (${e instanceof Error ? e.message : String(e)})`); return (made = null); }
    const port = shared.port;
    let layer: { readonly tex: WebGLTexture; readonly w: number; readonly h: number } | null = null;
    /** 留着的那一张现在被谁包着。 */
    let layerBusy = false;
    /** 传字节之前：像素上传的那几样设回缺省（渲染引擎会留下翻转、预乘、行长、像素缓冲区的绑定）。 */
    const store = (): void => {
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0);
    };
    /** 一张和画布一样大的、全透明的贴图。 */
    const blank = (w: number, h: number): WebGLTexture => {
      const tex = gl.createTexture();
      if (!tex) throw new Error("painting graphics: cannot make a texture");
      gl.bindTexture(gl.TEXTURE_2D, tex);
      store();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4 * w * h));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return tex;
    };
    const layerOf = (w: number, h: number): WebGLTexture => {
      if (layer && layer.w === w && layer.h === h && gl.isTexture(layer.tex)) return layer.tex;
      if (layer && gl.isTexture(layer.tex)) gl.deleteTexture(layer.tex);
      layer = null;
      const tex = blank(w, h);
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
      textureOf: shared.textureOf,
      wrapTexture: (texture: unknown, w: number, h: number) => port.wrapExternal({ gl: texture as WebGLTexture, w, h, prec: "u8" }),
      wrap(pixels: Uint8Array, rect: PaintingRect, canvasWidth: number, canvasHeight: number) {
        const own = layerBusy, tex = own ? blank(canvasWidth, canvasHeight) : layerOf(canvasWidth, canvasHeight);
        if (!own) layerBusy = true;
        put(tex, rect, pixels);
        let used: PaintingRect = rect, freed = false;   // 传过的那几块围着的矩形：用完清的是它
        return {
          tex: port.wrapExternal({ gl: tex, w: canvasWidth, h: canvasHeight, prec: "u8" }),
          put: (px: Uint8Array, r: PaintingRect): void => {
            put(tex, r, px);
            const x = Math.min(used.x, r.x), y = Math.min(used.y, r.y);
            used = { x, y, w: Math.max(used.x + used.w, r.x + r.w) - x, h: Math.max(used.y + used.h, r.y + r.h) - y };
          },
          free: (): void => {
            if (freed) return;
            freed = true;
            if (own) { if (gl.isTexture(tex)) gl.deleteTexture(tex); return; }
            layerBusy = false;
            if (gl.isTexture(tex)) put(tex, used, new Uint8Array(4 * used.w * used.h));
          },
        };
      },
    }));
  };
}
