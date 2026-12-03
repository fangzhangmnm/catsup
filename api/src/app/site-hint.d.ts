import type { Deployment } from "../deployment.ts";
/** 官网的主机名（给人看的那一截）。 */
export declare const siteHost: () => string;
export interface HintLine {
    readonly id: string;
    readonly text: string;
    readonly go: {
        readonly label: string;
        readonly url: string;
    };
}
/** 纯的：这一种部署方式、这个浏览器存不存得住 → 开局要说的话。 */
export declare function hintLines(d: Deployment, persistent: boolean): readonly HintLine[];
export declare function showHintLines(d: Deployment, persistent: boolean): void;
