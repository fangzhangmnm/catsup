import { type LookShading } from "./render-engine.ts";
import type { StoredLine } from "./stored.ts";
/** 一个渲染策略填的两格（和 RENDER_BLOCKS 一一对上）。 */
export interface RenderFill {
    readonly shading: LookShading;
    readonly line: StoredLine;
}
/** 渲染策略填的几格（文件里的键）。 */
export declare const RENDER_BLOCKS: readonly ["shading", "line"];
export declare const RENDER_STRATEGIES: readonly {
    readonly id: string;
    readonly name: string;
    readonly note: string;
    readonly fill: RenderFill;
}[];
export declare const renderFill: (id: string) => RenderFill | null;
export declare const renderStrategyName: (id: string) => string;
