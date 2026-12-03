import { type Deployment } from "./deployment.ts";
export interface DeploymentPolicy {
    /** 开局说一句官网在哪（网址 = src/config.ts 的 SITE_URL）。 */
    readonly siteHint: boolean;
    /** 这个浏览器存不住东西的时候，多说一句「这个浏览器里的备用版没测过」（规则书第 1 节第 12 条：双击打开在 Safari 里没验过）。 */
    readonly untestedWhenStorageFails: boolean;
}
/** 表的一列。 */
export declare function policy(d: Deployment): DeploymentPolicy;
/** 这一页的开关。 */
export declare function currentPolicy(): DeploymentPolicy;
