import type { ScreenPt, Viewport } from "../pointer-frame/index.ts";
import type { ScreenArea } from "./index.ts";
export declare function faceAreaTest(area: ScreenArea, vp: Viewport): {
    contains: (p: ScreenPt) => boolean;
    encloses(r: readonly ScreenPt[]): boolean;
    crosses(projected: readonly ScreenPt[]): boolean;
};
