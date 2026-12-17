import type { LookCell, LookCutout, LookGlow, LookPalette, LookPanel, LookPixel, LookShell } from "./render-engine.ts";
/** 壳在设备表和文件里的样子：圆角、屏上盖着的几块可以不写 = 方的、什么都不盖（look 子模块 2.9.0 加的这两格；2.8.0 以前存的壳都是方的、没有盖着的，所以不写读成那个样子，resolveLook 明写进引擎收的值）。 */
export type DeviceShell = Omit<LookShell, "corner" | "cutouts"> & {
    readonly corner?: number;
    readonly cutouts?: readonly LookCutout[];
};
/** 缺省的视场角 45°：「不模拟」、这个程序不认识的屏；新文档的相机也是它。 */
export declare const DEFAULT_FOV_Y: number;
/** 只定比例的屏推荐的竖直视场角：短边看到 45°；竖着的屏竖直最多 60°，横着的屏横向最多 75°（再宽，两边的东西拉得太长）。取整到度。 */
export declare const ratioFovY: (aspect: number) => number;
export interface DeviceFill {
    /** 这块屏是从这个宽高比的屏上裁下来的一条（user 2026-12-16：「屏幕有一个裁下来的这个属性」）：特别矮的字符屏照正常的屏算取景和手感，只露中间一段。
     *  跟着屏走，改了几字几行也在；改到比它还方 = 没有东西可裁。不写 = 不是裁下来的（带鱼屏也不是）。 */
    readonly cropped_from?: number;
    /** 一个渲染像素横竖各分成几个鼠标位置的子像素（正整数；不写 = 1）：格子很大的屏上，光标指得比画面的一格细，小东西才点得中（user 2026-12-16：「大屏的时候，鼠标位置的像素可以比渲染的像素要密。但是必须是整数倍的关系」）。
     *  数是 tentative 的，原则 = 一个鼠标位置的子像素大约 2 到 4 个手感像素。只管指着谁；画、取颜色照旧是看见的那一格。 */
    readonly pointer_subpixels?: number;
    /** 推荐的竖直视场角（弧度；裁下来的一条 = 没裁之前那块屏的）：画风的「摄像机」那一格不写 = 照它；人换屏、换画风时相机换成它。每块屏都明写，依据见文件头「推荐的视场角」。
     *  user 2026-12-16：「推荐fov属于画风，相机跟着动。不是写相机，而是用户自定画风的规矩，也可以一起存模版」「你把设备推荐给填了」。 */
    readonly fov_y_recommendation: number;
    readonly tones: {
        readonly levels: number | null;
        readonly bits_per_channel: number | null;
    };
    /** 量化的色板（屏幕能显示哪几色）：不写 = 不限（2026-12-15 从画风搬来，屏幕和画风工单第 74 件；现在只有「1-bit 纸」「PICO-8」写了）。带影子表（第 85 件）：每个颜色的影子是第几个颜色；几档灰（tones.levels）不用写，引擎往暗走一档。 */
    readonly palette?: LookPalette | null;
    readonly pixel: LookPixel;
    readonly panel: LookPanel;
    readonly cell: LookCell;
    /** 屏自己的四角暗（0 = 不暗，1 = 四角暗一半；壳的压暗是 shell 的 depth）。 */
    readonly vignette: number;
    readonly bloom: LookGlow | null;
    readonly ghost_seconds: number;
    readonly shell: DeviceShell | null;
}
export interface Device {
    readonly id: string;
    readonly name: string;
    readonly note: string;
    readonly fill: DeviceFill;
    /** 模拟屏幕下拉里归哪一类（DEVICE_CATEGORIES 的 id；不写 = 放在最上面，不分类：「无」）。屏幕和画风分开之后屏也要分类（user 12-14）。 */
    readonly category?: string;
}
/** 模拟屏幕的分类（下拉里的先后；分类不进文件，文件里只存设备的 id）。2026-12-14 照 user 改成四类（「就叫复古啊不是有专业词的」「反正就是单片机那一系的」「移动设备之类的。然后电脑怎么办」）：
 *  复古 = 老游戏机和老电脑（DOS、VGA 并进来）；幻想主机 = fantasy console，没有真机的游戏机（2026-12-16 user 要的一栏）；嵌入式 = 单片机那一系的显示模块，卡西欧、文曲星这类不算正式游戏机的也在这里；移动设备 = 只定比例的手机、平板、手表、掌机；桌面 = 只定比例的显示器。 */
export declare const DEVICE_CATEGORIES: readonly {
    readonly id: string;
    readonly name: string;
    readonly short: string;
}[];
/** 「无」：现在的屏，原生像素，什么都不加。 */
export declare const NO_DEVICE: DeviceFill;
/** 设备表（先后 = 下拉里的先后 = 照分辨率从小到大；user 12-14「按屏幕大小排的整理思路你忘了」）。 */
export declare const DEVICES: readonly Device[];
export declare const deviceName: (id: string) => string;
