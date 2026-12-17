// S9：doc 图层树 → 合成像素的**唯一生产面**（GL render-tree compositeOnce readback）。
// 旧 2D 规范合成器 layer-composite.ts 已归档为对拍参照（test/gl-smoke/reference-2d.ts）——
// display / 导出 / 缩略图 / mergedimage / PSD / 参考窗镜像从此同一个合成引擎，观感零漂移。
// app.ts 开机注入 board 后端；GL 不可用（无 WebGL2 / context lost）→ 返 null，调用方各自兜
// （导出=报错、autosave mergedimage=透明占位不阻塞落盘、镜像=保留上帧）。

type Bitmap = HTMLCanvasElement | OffscreenCanvas;

// 节点 = doc.ts 的 Layer|LayerGroup（结构化收：GL 侧只读 id/opacity/mode/clippingMask/visible/pixels/children）。
export type DocCompositorFn = (nodes: readonly unknown[], docW: number, docH: number, background?: string | null) => Bitmap | null;
/** background（ORA 4 工单第 4 刀）：给了 "#rrggbb" = 最底下垫这个颜色，结果不透明；不给 / null = 保留 alpha。
 *  给不给由调用方定：交出去的是「整幅画」（合成图、缩略图、导出图、镜像）= 给 shownBackgroundColor(doc.background)；
 *  要的是「这几个图层合起来的像素」（向下合并、组烤成一张图层、盖印）= 不给——背景不是图层的像素。
 *  rect（三维绘制返工工单第 22 刀，2026-12-17；可以不管它）：只要画布上的这一块。照办的交这一块（w、h = 它的大小），不管的照旧交整张（w、h = 画布）；收的人看 w、h。 */
export type DocCompositorBytesFn = (nodes: readonly unknown[], docW: number, docH: number, background?: string | null, rect?: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }) => { data: Uint8ClampedArray; w: number; h: number } | null;

let _fn: DocCompositorFn | null = null;
let _bytesFn: DocCompositorBytesFn | null = null;
export function setDocCompositor(fn: DocCompositorFn): void { _fn = fn; }
export function setDocCompositorBytes(fn: DocCompositorBytesFn | null): void { _bytesFn = fn; }
/** 现值读口（测试 save/restore 全局接缝用）。 */
export function getDocCompositorBytes(): DocCompositorBytesFn | null { return _bytesFn; }
// per-tenant 已落（C7 后棒）：WeebPaintBackend/LayersFace 各持 inject.compositorBytes（缺省回落本全局面）。
// 本全局接缝保留给**壳单租户消费者**（psd mergedimage / session 导出 / 参考窗镜像）——多 backend 并存时
// 它们只服务主 tab 的 board；embedding/MCP 面的合成恒走各自 backend 的注入面，不经这里。

/** nodes → 合成 canvas。background 的意思见 DocCompositorBytesFn（不给 = 透明底）。null = GL 不可用。 */
export function renderNodesToCanvas(nodes: readonly unknown[], docW: number, docH: number, background?: string | null): Bitmap | null {
  return _fn ? _fn(nodes, docW, docH, background ?? null) : null;
}

/** nodes → 合成 straight 字节（v0.6.39：merge-down 等「字节进出」op 用——同一 GL 引擎，零 canvas）。 */
/** background 的意思见 DocCompositorBytesFn（不给 = 保留 alpha，和以前逐字节一样）。 */
export function renderNodesToBytes(nodes: readonly unknown[], docW: number, docH: number, background?: string | null, rect?: Parameters<DocCompositorBytesFn>[4]): { data: Uint8ClampedArray; w: number; h: number } | null {
  return _bytesFn ? _bytesFn(nodes, docW, docH, background ?? null, rect) : null;
}
