// src/user-space/ui-adapter/cursor-images.ts —— 鼠标光标全部自己画：图标 + 热点（或者左上的定位记号）→ 一条 CSS cursor 的值。
// created 2026-12-10 by Claude Opus 5.5。user 12-10：「我建议是全量鼠标都我们自己画，就是不会出现系统的光标」；
//   热点规则（user 12-10「可以」）：有尖的工具热点放在尖上；没有尖的画成对称的形状、热点放在正中。
// 每样知识的主人：
//   · 哪个光标用哪个图标、热点在哪 = 共享图标库的热点表（`20260708 SVG Icons/build.py` 的 CURSORS → 生成 cursors.json，拷到 src/user-space/ui-adapter/cursors.json（cp "../20260708 SVG Icons/cursors.json" src/user-space/ui-adapter/））。这里不写热点。
//   · 图标的样子 = 页面里内联的 sprite（<symbol id>，extract-icons.py 取进 assets/icons.svg）。
//   · 这里只管画：图标外面一圈白边（白的那一份用 feMorphology 撑大，不管图标里各条线自己写了多粗），里面深色；1x、2x 两张（image-set）。
//     白的那一份连图形里面一起填白（fill = 白，开口的线照浏览器的规矩按首尾连起来填），所以光标中间不透出底下的画面（2026-12-14 user：「很多鼠标光标中间不应该是空心的」）。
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

/** 角标：箭头照原样，工具图标缩到 BADGE_K 挂在右下（线宽按 1/BADGE_K 放回去，看上去和别的光标一样粗）。 */
const BADGE_K = 0.5, BADGE_X = 16, BADGE_Y = 15;   // 挂在箭头翅膀尖 (17.8,14.1) 和尾巴的右下，不叠
const thicken = (inner: string, k: number): string => inner.replace(/stroke-width="([0-9.]+)"/g, (_, w: string) => `stroke-width="${(Number(w) / k).toFixed(2)}"`);
/** 箭头 + 右下角标（纯函数）：arrow = 箭头图标里面的内容，hot = 箭头的热点，badge = 工具图标里面的内容。 */
export function badgeLayout(arrow: string, hot: readonly [number, number], badge: string): { readonly inner: string; readonly grid: number; readonly hot: readonly [number, number] } {
  return { inner: `${arrow}<g transform="translate(${BADGE_X} ${BADGE_Y}) scale(${BADGE_K})" stroke-width="${(LINE / BADGE_K).toFixed(2)}">${thicken(badge, BADGE_K)}</g>`, grid: Math.max(BADGE_X, BADGE_Y) + 24 * BADGE_K, hot };
}

/** 一张光标要画的东西（纯函数）：画什么、多少格见方、热点在哪（格）。 */
export function cursorLayout(inner: string, e: CursorEntry): { readonly inner: string; readonly grid: number; readonly hot: readonly [number, number] } {
  if ("mark" in e) return { inner: `${MARKS[e.mark]}<g transform="translate(${SHIFT} ${SHIFT})">${inner}</g>`, grid: 24 + SHIFT, hot: [MARK, MARK] };
  return { inner, grid: 24, hot: e.hot };
}

/** 光标打叉（绘制工单第 21 刀，2026-12-12）：手上的工具这一刻整把用不了时，在那张光标的右下加一个红叉；热点不动。叉画在 (grid − 5, grid − 5) 周围，画布比原来大 BLOCK_GROW 格。 */
const BLOCK_GROW = 3, BLOCK_INK = "#d92c2c";
export function blockedLayout(L: { readonly inner: string; readonly grid: number; readonly hot: readonly [number, number] }): { readonly inner: string; readonly grid: number; readonly hot: readonly [number, number]; readonly over: string } {
  const grid = L.grid + BLOCK_GROW, c = grid - 5, r = 3.6;
  return { inner: L.inner, grid, hot: L.hot, over: `<path d="M${c - r} ${c - r}L${c + r} ${c + r}M${c + r} ${c - r}L${c - r} ${c + r}" stroke-width="2.4"/>` };
}

/** 一张光标的 SVG（纯函数，node 里能跑）：inner = 要画的东西；scale = 1 或 2（1x / 2x 那一张）；size = 画多大（SIZE）；grid = 多少格见方；over = 盖在上面的红的那一笔（打叉）。 */
export function cursorSvg(inner: string, scale: number, size = 1, grid = 24, over = ""): string {
  const box = grid + PAD * 2, px = Math.round(box * scale * size);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${-PAD} ${-PAD} ${box} ${box}">`
    + `<defs><filter id="h" x="-20%" y="-20%" width="140%" height="140%"><feMorphology operator="dilate" radius="${HALO_R}"/></filter></defs>`
    + `<g filter="url(#h)" fill="${HALO}" stroke="${HALO}" color="${HALO}" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round">${inner}${over}</g>`
    + `<g fill="none" stroke="${INK}" color="${INK}" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`
    + (over ? `<g fill="none" stroke="${BLOCK_INK}" color="${BLOCK_INK}" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round">${over}</g>` : "") + `</svg>`;
}
const url = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** 一条 CSS cursor 的值（纯函数）：两张图（image-set，浏览器不认 image-set 就只给 1x）+ 热点 + 认不出图时的关键字。 */
export function cursorCss(inner: string, e: CursorEntry, fallback: string, imageSet = true, size = 1): string {
  return layoutCss(cursorLayout(inner, e), fallback, imageSet, size);
}
/** 拼好的一张 → CSS 值（纯函数）。 */
export function layoutCss(L: { readonly inner: string; readonly grid: number; readonly hot: readonly [number, number]; readonly over?: string }, fallback: string, imageSet = true, size = 1): string {
  const hx = Math.round((L.hot[0] + PAD) * size), hy = Math.round((L.hot[1] + PAD) * size);
  const one = url(cursorSvg(L.inner, 1, size, L.grid, L.over));
  return imageSet ? `image-set(${one} 1x, ${url(cursorSvg(L.inner, 2, size, L.grid, L.over))} 2x) ${hx} ${hy}, ${fallback}` : `${one} ${hx} ${hy}, ${fallback}`;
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

/** 浏览器里：箭头 + 这把工具的图标当角标（带把手的工具拿在手上时；user 12-10「变换的鼠标要不要带一个小变换」→「做」）。拼不出来 = null。 */
export function badgeCursorFor(icon: string): string | null {
  const key = `badge:${icon}`;
  if (made.has(key)) return made.get(key)!;
  const e = TABLE["arrow"], arrow = e ? document.getElementById(e.icon) : null, sym = document.getElementById(icon);
  let v: string | null = null;
  if (e && "hot" in e && arrow instanceof SVGSymbolElement && sym instanceof SVGSymbolElement) {
    const L = badgeLayout(arrow.innerHTML, e.hot, sym.innerHTML);
    const imageSet = typeof CSS !== "undefined" && CSS.supports("cursor", `image-set(url("data:,x") 1x) 1 1, default`);
    v = layoutCss(L, "default", imageSet, SIZE);
  }
  made.set(key, v);
  return v;
}

/** 浏览器里：打了叉的那一张（绘制工单第 21 刀）。icon = 这把工具自己的光标（按图标名查表），没有 = badge 那把工具的「箭头 + 角标」，都没有 = 箭头；再在右下加红叉。拼不出来 = null。 */
export function blockedCursorFor(icon: string | null, badge: string | null): string | null {
  const key = `blocked:${icon ?? ""}:${badge ?? ""}`;
  if (made.has(key)) return made.get(key)!;
  const sym = (id: string): string | null => { const el = document.getElementById(id); return el instanceof SVGSymbolElement ? el.innerHTML : null; };
  const own = icon !== null ? TABLE[icon] : undefined, ownInner = own ? sym(own.icon) : null, arrowE = TABLE["arrow"], arrow = arrowE ? sym(arrowE.icon) : null, badgeInner = badge !== null ? sym(badge) : null;
  const L = own && ownInner !== null ? cursorLayout(ownInner, own)
    : arrowE && "hot" in arrowE && arrow !== null ? (badgeInner !== null ? badgeLayout(arrow, arrowE.hot, badgeInner) : cursorLayout(arrow, arrowE)) : null;
  const imageSet = typeof CSS !== "undefined" && CSS.supports("cursor", `image-set(url("data:,x") 1x) 1 1, default`);
  const v = L ? layoutCss(blockedLayout(L), "not-allowed", imageSet, SIZE) : null;
  made.set(key, v);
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
