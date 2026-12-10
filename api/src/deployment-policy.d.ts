import { type Deployment } from "./deployment.ts";
export interface DeploymentPolicy {
    /** 开局说一句官网在哪（网址 = src/config.ts 的 SITE_URL）。 */
    readonly siteHint: boolean;
    /** 这个浏览器存不住东西的时候，多说一句「这个浏览器里的备用版没测过」（规则书第 1 节第 12 条：双击打开在 Safari 里没验过）。 */
    readonly untestedWhenStorageFails: boolean;
    /** 网盘当图库（登录 OneDrive）。itch、备用版没有：不载登录的脚本，图库页指到官网。 */
    readonly cloud: boolean;
    /** 本地文件夹当图库。被套在 itch 的页面里弹不出选文件夹的框；浏览器给不给选文件夹另由 src/app/gallery-home.ts 的 canPickFolder 问。 */
    readonly folderGallery: boolean;
    /** 离线壳（service worker）：false = 不注册。只有官网注册（规则书第 2 节那张表「离线壳（SW）」一行）。 */
    readonly serviceWorker: boolean;
}
/** 表的一列。 */
export declare function policy(d: Deployment): DeploymentPolicy;
/** 这一页的开关。 */
export declare function currentPolicy(): DeploymentPolicy;
