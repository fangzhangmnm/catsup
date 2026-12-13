/** 光标表里的一行：用哪个图标 + 热点（图标 24 格坐标）；或者用哪个图标 + 左上的定位记号（dot 一颗实心点 / plus 加号，热点在记号上；user 12-10 定的规律见图标库 CURSORS 的注释）。 */
export type CursorEntry = {
    readonly icon: string;
    readonly hot: readonly [number, number];
} | {
    readonly icon: string;
    readonly mark: "dot" | "plus";
};
/** 界面那一套：装成 CSS 变量的几个名字（styles.css 里 var(--cur-<名字>)）。 */
export declare const UI_CURSORS: readonly ["arrow", "text", "grab", "grabbing", "resize-ew", "resize-ns", "resize-nwse", "resize-nesw"];
/** 箭头 + 右下角标（纯函数）：arrow = 箭头图标里面的内容，hot = 箭头的热点，badge = 工具图标里面的内容。 */
export declare function badgeLayout(arrow: string, hot: readonly [number, number], badge: string): {
    readonly inner: string;
    readonly grid: number;
    readonly hot: readonly [number, number];
};
/** 一张光标要画的东西（纯函数）：画什么、多少格见方、热点在哪（格）。 */
export declare function cursorLayout(inner: string, e: CursorEntry): {
    readonly inner: string;
    readonly grid: number;
    readonly hot: readonly [number, number];
};
export declare function blockedLayout(L: {
    readonly inner: string;
    readonly grid: number;
    readonly hot: readonly [number, number];
}): {
    readonly inner: string;
    readonly grid: number;
    readonly hot: readonly [number, number];
    readonly over: string;
};
/** 一张光标的 SVG（纯函数，node 里能跑）：inner = 要画的东西；scale = 1 或 2（1x / 2x 那一张）；size = 画多大（SIZE）；grid = 多少格见方；over = 盖在上面的红的那一笔（打叉）。 */
export declare function cursorSvg(inner: string, scale: number, size?: number, grid?: number, over?: string): string;
/** 一条 CSS cursor 的值（纯函数）：两张图（image-set，浏览器不认 image-set 就只给 1x）+ 热点 + 认不出图时的关键字。 */
export declare function cursorCss(inner: string, e: CursorEntry, fallback: string, imageSet?: boolean, size?: number): string;
/** 拼好的一张 → CSS 值（纯函数）。 */
export declare function layoutCss(L: {
    readonly inner: string;
    readonly grid: number;
    readonly hot: readonly [number, number];
    readonly over?: string;
}, fallback: string, imageSet?: boolean, size?: number): string;
/** 热点表里有没有这个名字（工具的光标按图标名查）。 */
export declare const hasCursor: (name: string) => boolean;
export declare function cursorFor(name: string): string | null;
/** 浏览器里：箭头 + 这把工具的图标当角标（带把手的工具拿在手上时；user 12-10「变换的鼠标要不要带一个小变换」→「做」）。拼不出来 = null。 */
export declare function badgeCursorFor(icon: string): string | null;
/** 浏览器里：打了叉的那一张（绘制工单第 21 刀）。icon = 这把工具自己的光标（按图标名查表），没有 = badge 那把工具的「箭头 + 角标」，都没有 = 箭头；再在右下加红叉。拼不出来 = null。 */
export declare function blockedCursorFor(icon: string | null, badge: string | null): string | null;
/** 开机装界面那一套：根元素上的 --cur-<名字>。装不出来的那一个不设，styles.css 里 var() 的后备关键字顶上，控制台说一句。 */
export declare function installUiCursors(root?: HTMLElement): void;
