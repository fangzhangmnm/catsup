import type { LookFacts, SelectionSet } from "./facts.ts";
import type { UxFacePart, UxLinePart, UxSolidPart, UxState, UxTier, UxTierGroup, UxWhich, UxWord } from "./words.ts";
/** 图元：交来的几何是哪一种（screen_line = 屏幕坐标的折线）。 */
export type UxPrimitive = "line" | "point" | "face" | "solid" | "screen_line";
export interface UxQuery {
    readonly word: UxWord;
    readonly primitive: UxPrimitive;
    readonly part?: UxLinePart | UxSolidPart | UxFacePart;
    readonly which?: UxWhich;
    readonly state?: UxState;
    /** 一个渲染像素有几个手感像素（屏的事，不是画风的事实，所以跟着问法进来）；不给 = 当作没有像素化。 */
    readonly feel_per_render_pixel?: number;
    /** 闪到哪一半：rest 原样（不给 = 这个）/ flip 翻过去。只有会闪的屏看它（blinks）。 */
    readonly phase?: "rest" | "flip";
}
/** 画风答的几格。 */
export interface UxAnswer {
    /** 颜色（sRGB）、涂多浓（不写 = 1）。 */
    readonly color: number;
    readonly alpha?: number;
    /** 线的粗细（渲染像素；画面没有像素化 = CSS 像素）、点的大小（手感像素）。不写 = 这一样多大不归这一格：实心的零件是 UX 给的世界长度；指着一份摆放的边 = 跟线稿粗细走（视图里那一格，不是画风的值）。 */
    readonly size_px?: number;
    /** 形状。线：solid 实线 / dashed 虚线（dash_px = 画几个 CSS 像素、空几个）；点：disc 平的圆点 / ball 小球；面：fill 涂 / outline 不涂、画它那一圈边（这时别的几格说的是那一圈边）；零件：cone / box / half_sphere / plane / pixel_square 正对屏幕的实心方块 / hollow_square 正对屏幕的空心方块，边长 size_cells 个画面像素；面的 dots 隔几格一个点 / invert 每一格都翻（两样都照底下的深浅挑最深或者最浅，不看 color）；none 这一刻不画。 */
    readonly shape: "solid" | "dashed" | "disc" | "ball" | "fill" | "outline" | "cone" | "box" | "half_sphere" | "plane" | "pixel_square" | "hollow_square" | "dots" | "invert" | "none";
    readonly size_cells?: number;
    readonly dash_px?: readonly [number, number];
    /** 被挡住时：hide 不画 / same 照画 / faint 被挡住的那一段淡淡地画（涂多浓 = occluded_alpha，颜色和粗细跟没挡住的一样）。 */
    readonly occluded: "hide" | "same" | "faint";
    readonly occluded_alpha?: number;
    /** 叠放次序（大的压在上面）；不写 = 引擎的缺省（盖在面上的：垫在网格、坐标轴和线底下）。 */
    readonly layer?: number;
    /** 画在这一帧的哪一步：with_content 跟内容一起（描边、量化、抖动都过）/ after_quantize 量化之后（还在画面的像素上，残影、面板、像素形状、壳都过）/ after_screen 屏幕之后（画布的分辨率，什么都不过）。 */
    readonly pass: "with_content" | "after_quantize" | "after_screen";
    /** 点往相机拉多少（现在的引擎画点要的数；深度的做法在点上也收干净之后拿掉）。 */
    readonly nudge?: number;
    /** 外面镶一格相反的颜色（偏浅的镶最深、偏深的镶最浅）。 */
    readonly rim?: boolean;
    /** 指着一份摆放的边才有意思：true = 这一样画着的那份摆放上，画风的线不画，由这一样顶替（user 12-14：那一层两样都要画时画编辑线）。不写 = 两样都画，这一样盖在上面。 */
    readonly replaces_look_lines?: boolean;
    /** 盖在面上的才有意思：画上的洞（透明的地方）盖不盖。true = 洞里也涂（选中的是整张面，user 12-16）；不写 = 只盖画出来的地方。 */
    readonly covers_holes?: boolean;
}
/** 本机的偏好：本机的选中色（整组换掉画风推荐的那一套；scrub、warn = 将删、检查让开到的颜色，不给 = 用画风的警示色）。 */
export interface DeviceSelection extends Omit<SelectionSet, "warn" | "keep"> {
    readonly scrub?: number;
    readonly warn?: number;
}
export interface UxPreferences {
    readonly selection: DeviceSelection | null;
}
/** 视图的编辑辅助里函数要知道的：reveals_occluded = 哪些词的线、点被挡住的那一段也画（X 光；哪几族归它管在 src/user-space/interaction/edit-aids.ts 的表里）。淡成什么样在这里答。 */
export interface UxSwitches {
    readonly reveals_occluded: readonly UxWord[];
    /** 这个词跟哪一组换档；null = 不分档（样子表里写着画在哪一步）。 */
    readonly tier_group: (word: UxWord) => UxTierGroup | null;
    /** 每一组照哪一档画：一档 = 人选的；auto = 这里照这块屏定。 */
    readonly tiers: Readonly<Record<UxTierGroup, UxTier | "auto">>;
}
/** 这个画风的函数（一份事实、一份偏好、一组开关一个）。key = 换了其中一样就变的缓存键。 */
export interface UxLook {
    answer(q: UxQuery): UxAnswer;
    readonly key: string;
    /** 这个词在这块屏上靠不靠闪（总接线照它定要不要接着画；没有一样在闪 = 不用重画）。 */
    blinks(word: UxWord): boolean;
    /** auto 在这块屏上是哪一档（feel_per_render_pixel = 一个渲染像素有多少个手感像素）；画面没有像素化、三档一个样子 = null。 */
    auto_tier(feel_per_render_pixel: number): Readonly<Record<UxTierGroup, UxTier>> | null;
}
/** 闪的节奏（毫秒）：原样停多久、翻过去停多久（user 2026-12-16：「闪试一下零点七秒」）。 */
export declare const BLINK_MS: {
    readonly rest: 700;
    readonly flip: 200;
};
/** 这个画风的函数。 */
export declare function uxLookOf(facts: LookFacts, prefs: UxPreferences, switches?: UxSwitches): UxLook;
