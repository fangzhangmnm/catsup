// 测试用的「页面 ↔ 屏」：屏就是整张画布，一个手感像素 = 一个 CSS 像素。created 2026-12-16 by Claude Opus 5.5
import type { ScreenPlacement } from "../src/systems/pointer-frame/index.ts";
export const PLAIN_SCREEN: ScreenPlacement = { toScreen: (x, y) => ({ x, y }), toCanvas: (x, y) => ({ x, y }), cssPerFeelPixel: () => 1, renderPixelCenter: (x, y) => ({ x, y }), rev: () => 0 };
