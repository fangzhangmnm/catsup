// src/user-space/ui-adapter/cursor-images.ts —— 鼠标光标全部自己画：图标 + 热点（或者左上的定位记号）→ 一条 CSS cursor 的值。
// created 2026-12-10 by Claude Opus 5.5。user 12-10：「我建议是全量鼠标都我们自己画，就是不会出现系统的光标」；
//   热点规则（user 12-10「可以」）：有尖的工具热点放在尖上；没有尖的画成对称的形状、热点放在正中。
// 每样知识的主人：
//   · 哪个光标用哪个图标、热点在哪 = 共享图标库的热点表（`20260708 SVG Icons/build.py` 的 CURSORS → 生成 cursors.json，拷到 src/user-space/ui-adapter/cursors.json（cp "../20260708 SVG Icons/cursors.json" src/user-space/ui-adapter/））。这里不写热点。
//   · 图标的样子 = 页面里内联的 sprite（<symbol id>，extract-icons.py 取进 assets/icons.svg）。
//   · 这里只管画：图标外面一圈白边（白的那一份用 feMorphology 撑大，不管图标里各条线自己写了多粗），里面深色；1x、2x 两张（image-set）。
// 界面那一套（箭头、文字竖线、抓手、改大小）装成根元素上的 CSS 变量 --cur-<名字>，styles.css 用 var() 取；工具的光标由 canvas-cursor.ts 按名字要。
import CURSORS from "./cursors.json" with { type: "json" };

/** 光标表里的一行：用哪个图标 + 热点（图标 24 格坐标）；或者用哪个图标 + 左上的定位记号（dot 一颗实心点 / plus 加号，热点在记号上；user 12-10 定的规律见图标库 CURSORS 的注释）。 */
export type CursorEntry = { readonly icon: string; readonly hot: readonly [number, number] } | { readonly icon: string; readonly mark: "dot" | "plus" };
const TABLE: Readonly<Record<string, CursorEntry>> = CURSORS as unknown as Record<string, CursorEntry>;
/** 界面那一套：装成 CSS 变量的几个名字（styles.css 里 var(--cur-<名字>)）。 */
export const UI_CURSORS = ["arrow", "text", "grab", "grabbing", "resize-ew", "resize-ns", "resize-nwse", "resize-nesw"] as const;

/** 图标四周留给白边的格数。 */
const PAD = 1.5;
const INK = "#1c1c1c", HALO = "#ffffff";
/** 线多粗、白边撑出去多宽（图标 24 格里的单位）。图标里自己写了线宽的那几笔照它自己的。2026-12-10 调细过一次（1.3 / 0.75）又退回：user「其实胖胖的鼠标蛮舒服，只要放小一点就行了」。 */
const LINE = 1.7, HALO_R = 1.15;
/** 所有光标画多大（几格画成几 CSS px 的几成）。2026-12-10 user（4K 电视 150%）：「其实胖胖的鼠标蛮舒服，只要放小一点就行了」。 */
const SIZE = 0.85;
/** 定位记号：画在左上 (MARK, MARK)，工具图标照原来大小往右下挪 SHIFT 格（user 12-10「有小点的反而需要图标大一点，就是和原来一样大」）。 */
const MARK = 3, SHIFT = 5.5;
const MARKS: Readonly<Record<"dot" | "plus", string>> = {
  dot: `<circle cx="${MARK}" cy="${MARK}" r="2.4" fill="currentColor" stroke="none"/>`,
  plus: `<path d="M${MARK} ${MARK - 2.9}V${MARK + 2.9}M${MARK - 2.9} ${MARK}H${MARK + 2.9}" stroke-width="2"/>`,
};

/** 一张光标要画的东西（纯函数）：画什么、多少格见方、热点在哪（格）。 */
export function cursorLayout(inner: string, e: CursorEntry): { readonly inner: string; readonly grid: number; readonly hot: readonly [number, number] } {
  if ("mark" in e) return { inner: `${MARKS[e.mark]}<g transform="translate(${SHIFT} ${SHIFT})">${inner}</g>`, grid: 24 + SHIFT, hot: [MARK, MARK] };
  return { inner, grid: 24, hot: e.hot };
}

/** 一张光标的 SVG（纯函数，node 里能跑）：inner = 要画的东西；scale = 1 或 2（1x / 2x 那一张）；size = 画多大（SIZE）；grid = 多少格见方。 */
export function cursorSvg(inner: string, scale: number, size = 1, grid = 24): string {
  const box = grid + PAD * 2, px = Math.round(box * scale * size);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${-PAD} ${-PAD} ${box} ${box}">`
    + `<defs><filter id="h" x="-20%" y="-20%" width="140%" height="140%"><feMorphology operator="dilate" radius="${HALO_R}"/></filter></defs>`
    + `<g filter="url(#h)" fill="none" stroke="${HALO}" color="${HALO}" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`
    + `<g fill="none" stroke="${INK}" color="${INK}" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
}
const url = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** 一条 CSS cursor 的值（纯函数）：两张图（image-set，浏览器不认 image-set 就只给 1x）+ 热点 + 认不出图时的关键字。 */
export function cursorCss(inner: string, e: CursorEntry, fallback: string, imageSet = true, size = 1): string {
  const L = cursorLayout(inner, e);
  const hx = Math.round((L.hot[0] + PAD) * size), hy = Math.round((L.hot[1] + PAD) * size);
  const one = url(cursorSvg(L.inner, 1, size, L.grid));
  return imageSet ? `image-set(${one} 1x, ${url(cursorSvg(L.inner, 2, size, L.grid))} 2x) ${hx} ${hy}, ${fallback}` : `${one} ${hx} ${hy}, ${fallback}`;
}

/** 热点表里有没有这个名字（工具的光标按图标名查）。 */
export const hasCursor = (name: string): boolean => name in TABLE;

/** 浏览器里：按名字拼出 CSS 值（图标从页面的 sprite 取；表里没有、sprite 里没有 = null）。拼过的记着。 */
const made = new Map<string, string | null>();
export function cursorFor(name: string): string | null {
  if (made.has(name)) return made.get(name)!;
  const e = TABLE[name], sym = e ? document.getElementById(e.icon) : null;
  const imageSet = typeof CSS !== "undefined" && CSS.supports("cursor", `image-set(url("data:,x") 1x) 1 1, default`);
  const v = e && sym instanceof SVGSymbolElement ? cursorCss(sym.innerHTML, e, "default", imageSet, SIZE) : null;
  made.set(name, v);
  return v;
}

/** 开机装界面那一套：根元素上的 --cur-<名字>。装不出来的那一个不设，styles.css 里 var() 的后备关键字顶上，控制台说一句。 */
export function installUiCursors(root: HTMLElement = document.documentElement): void {
  for (const n of UI_CURSORS) {
    const v = cursorFor(n);
    if (v) root.style.setProperty(`--cur-${n}`, v);
    else console.warn(`cursor-images: no cursor "${n}" (not in cursors.json or its icon is not in the sprite)`);
  }
}
