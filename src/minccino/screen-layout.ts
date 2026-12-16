// src/minccino/screen-layout.ts —— 屏：3D 的视口。窗口（画布）有多大只有这一个文件知道，别处只认屏。
// created 2026-12-16 by Claude Opus 5.5。user 12-16：「catsup 窗口大小不得进入任何3d。屏的大小是唯一真相」「包括gizmos，拾取，手感」
//   「你就是用一个 aspect ratio，然后就是屏幕的高度，这个是常识」「带壳的全屏……应该是整数像素，就是不要给我来一个像素裁到一半的情况」
//   「手感单位我们可以吧，就叫手感像素」「屏幕有一个裁下来的这个属性」。
// 两个单位，都只由屏决定：
//   · 渲染像素 = 画面上的一格（cols × rows）。画面有多少格、线多粗、看不看得清，照它。
//   · 手感像素 = 正常的屏高的 1/800（VR 是固定的角度，另一套）。把手多大、离多近算点中、挪多远算拖、视角转多快，照它。
// 窗口只定一件事：屏摆在画布的哪里、一个渲染像素放大成几个设备像素。放大永远是整数倍。
// 纯算术，不碰 DOM、不碰 three，node 里能跑（守卫 test/screen-viewport-guard.test.ts）。

/** 正常的屏高 = 这么多手感像素（手感表 src/controller/feel.ts 的 REF_VP_H 是同一个数）。 */
export const FEEL_PIXELS_HIGH = 800;

/** 屏的视口（手感像素）。full = 没裁之前那块正常的屏有多高：相机的竖直视场角、半高说的是它；屏不是裁下来的 = 和 h 一样。 */
export interface ScreenViewport { readonly w: number; readonly h: number; readonly full: number }

/** 屏的像素那一格（src/minccino/recipe 的 ScreenRecipe 里的三样）和带不带壳。 */
export interface ScreenSpec {
  readonly pixelate: number;
  readonly fixed: { readonly width: number; readonly height: number; readonly aspect: number; readonly fit: boolean; readonly cropped_from?: number } | null;
  readonly ratio: { readonly aspect: number } | null;
  readonly shell: boolean;
}

/** 屏在画布上的样子。x、y、w、h = 设备像素，y 从画布底边往上（GL）；kx、ky = 一个渲染像素横、竖各几个设备像素；cols、rows = 渲染像素。永远 w = cols × kx、h = rows × ky。 */
export interface ScreenLayout {
  readonly cols: number; readonly rows: number; readonly kx: number; readonly ky: number;
  readonly x: number; readonly y: number; readonly w: number; readonly h: number;
  /** 外面有壳或者黑边（不是铺满）。 */
  readonly inset: boolean;
  readonly viewport: ScreenViewport;
}

/** 壳的框至少这么多 CSS 像素宽；平常再加到画布短边的 5%（显像管的黑玻璃和壳的内沿要放得下），全屏只留至少的。 */
const SHELL_MIN_CSS = 12, SHELL_SHARE = 0.05;

/** 宽高比 → 视口。cropped_from = 这块屏是从这个宽高比的屏上裁下来的一条：宽度对齐，露中间那一段；比它还方 = 没有东西可裁。 */
export function viewportOf(aspect: number, cropped_from?: number): ScreenViewport {
  const full = FEEL_PIXELS_HIGH, h = cropped_from !== undefined && aspect > cropped_from ? (full * cropped_from) / aspect : full;
  return { w: h * aspect, h, full };
}

/** 固定屏放得下的最大整数倍。渲染像素不是方的（aspect = 高 ÷ 宽）时横竖各取整数：从大往小找比例差不到 2% 的，没有就取最准的。画布比屏还小 = 1 倍。 */
function wholeScale(W: number, H: number, width: number, height: number, aspect: number): readonly [number, number] {
  let best: readonly [number, number] = [1, Math.max(1, Math.round(aspect))], bestErr = Infinity;
  for (let kx = Math.max(1, Math.floor(W / width)); kx >= 1; kx--) {
    const ky = Math.max(1, Math.round(kx * aspect)); if (ky * height > H) continue;
    const err = Math.abs(ky / kx / aspect - 1);
    if (err <= 0.02) return [kx, ky];
    if (err < bestErr) { best = [kx, ky]; bestErr = err; }
  }
  return best;
}

/** 屏摆在 W × H 个设备像素的画布上。固定屏的视口只由屏自己的宽高定，不看放大了几倍（横竖取整差的那一点不进视口）。 */
export function layoutScreen(sc: ScreenSpec, W: number, H: number, dpr: number): ScreenLayout {
  const frame = !sc.shell ? 0 : Math.round(Math.max(SHELL_MIN_CSS * dpr, sc.fixed?.fit ? 0 : SHELL_SHARE * Math.min(W, H)));
  const iw = Math.max(1, W - 2 * frame), ih = Math.max(1, H - 2 * frame), inset = !!sc.fixed || !!sc.ratio || frame > 0;
  let cols: number, rows: number, kx: number, ky: number, viewport: ScreenViewport;
  if (sc.fixed) {
    const f = sc.fixed; [kx, ky] = wholeScale(iw, ih, f.width, f.height, f.aspect); cols = f.width; rows = f.height;
    viewport = viewportOf(cols / (rows * f.aspect), f.cropped_from);
  } else {
    kx = ky = Math.max(1, Math.round(sc.pixelate * dpr));
    const w = sc.ratio ? Math.min(iw, ih * sc.ratio.aspect) : iw, h = sc.ratio ? w / sc.ratio.aspect : ih;
    // 铺满没有框 = 往上取整（最右、最上一格可以伸出画布）；有框 = 往下取整，剩下的归框
    const cells = (n: number): number => Math.max(1, inset ? Math.floor(n / kx) : Math.ceil(n / kx));
    cols = cells(w); rows = cells(h);
    viewport = viewportOf(sc.ratio ? sc.ratio.aspect : cols / rows);
  }
  const w = cols * kx, h = rows * ky;
  return { cols, rows, kx, ky, w, h, x: inset ? Math.floor((W - w) / 2) : 0, y: inset ? Math.floor((H - h) / 2) : 0, inset, viewport };
}

/** 屏在页面上的矩形（CSS 像素，画布左上角起）和它的视口：页面坐标 ↔ 手感像素只在这里换。 */
export interface ScreenOnPage {
  readonly left: number; readonly top: number; readonly width: number; readonly height: number; readonly viewport: ScreenViewport;
  /** 画面几格（渲染像素）。 */
  readonly cols: number; readonly rows: number;
  /** 画布上的一点（CSS 像素）→ 屏上的一点（手感像素，屏的左上角起）。 */
  toScreen(x: number, y: number): { x: number; y: number };
  /** 屏上的一点 → 画布上的一点。 */
  toCanvas(x: number, y: number): { x: number; y: number };
  /** 一个手感像素有多少个 CSS 像素（长度换算；竖直为准）。 */
  cssPerFeelPixel(): number;
  /** 屏上的一点（手感像素）→ 盖着它的那个渲染像素的正中（手感像素）：那一格显示的就是正中那一点。画到、取到看见的那一格 = 照它打射线（texel 的映射第 4 刀）。
   *  格 = 左闭右开、上闭下开。格线照 toScreen 同一句算，再用比较号比：指针正好压在格线上（鼠标的坐标是整数，常有）也不会因为小数的尾巴落到隔壁一格。 */
  renderPixelCenter(x: number, y: number): { x: number; y: number };
}
export function onPage(l: ScreenLayout, canvasH: number, dpr: number): ScreenOnPage {
  const left = l.x / dpr, top = (canvasH - l.y - l.h) / dpr, width = l.w / dpr, height = l.h / dpr, v = l.viewport;
  const toScreen = (x: number, y: number): { x: number; y: number } => ({ x: ((x - left) / width) * v.w, y: ((y - top) / height) * v.h });
  /** 从左上角数第 c 列、第 r 行（可以带小数）那条线在屏上的哪里。 */
  const lineAt = (c: number, r: number): { x: number; y: number } => toScreen((l.x + c * l.kx) / dpr, (canvasH - l.y - l.h + r * l.ky) / dpr);
  return {
    left, top, width, height, viewport: v, cols: l.cols, rows: l.rows,
    toScreen,
    toCanvas: (x, y) => ({ x: left + (x / v.w) * width, y: top + (y / v.h) * height }),
    cssPerFeelPixel: () => height / v.h,
    renderPixelCenter: (x, y) => {
      let c = Math.floor((x / v.w) * l.cols), r = Math.floor((y / v.h) * l.rows);
      if (x < lineAt(c, 0).x) c--; else if (x >= lineAt(c + 1, 0).x) c++;
      if (y < lineAt(0, r).y) r--; else if (y >= lineAt(0, r + 1).y) r++;
      return lineAt(c + 0.5, r + 0.5);
    },
  };
}
