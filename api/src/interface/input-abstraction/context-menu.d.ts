/** 这个目标要不要浏览器自己的右键菜单：能打字的地方 + 标了 data-native-menu 的（含祖先）。 */
export declare function wantsNativeMenu(target: EventTarget | null): boolean;
/** 装到 window 上（冒泡阶段 = 排在所有元素自己的右键处理之后）；交回拆掉的口。 */
export declare function attachContextMenuGuard(win: Window): {
    dispose(): void;
};
