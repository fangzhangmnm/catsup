// src/deployment-policy.ts —— 开关表：每种部署方式（官网、itch、备用版）下哪些事做、哪些不做。纯函数；test/deployment-guard.test.ts 逐格钉住。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。家族规则书 = 家族根 ai-docs/20261103-three-shapes-rulebook.md 第 2 节那张表的机械版；同家族别的仓同名同形（写歌仓 src/deployment-policy.ts）。
// 「装在哪」只在部署方式的叶子文件 src/deployment.ts 认；别处只问这里的「能不能」，不问「是哪种」。
// 每个开关都有真的消费者（守卫：每个键在这个文件以外至少被读到一次）。规则书那张表里现在的程序还用不上的几列不进来，进来就是没人读的开关：
//   · 网盘、文件夹图库 —— 2026-12-09 接库（上岸表第 137 件）时进来了：cloud、folderGallery，消费者 = src/app/library.ts；
//   · 记住口令、共用存储的披露 —— 等加密（上岸表第 139 件）；
//   · 离线壳 —— 2026-12-10 进来了：serviceWorker（键名和写歌仓同一个），消费者 = src/app/pwa-shell.ts（user 12-10：离线壳照画画软件、写歌软件的做法接）。
// 表里不是开关的行（作品的家、崩溃影子、存不住时降到内存）归各自的模块自己照浏览器给不给来挑：
//   存 = 写回原文件还是下载 = src/app/local-file.ts（问叶子文件「被套在别人页面里没有」）；本机键值存不住时留在内存 = src/app/device-kv.ts。
import { deployment, type Deployment } from "./deployment.ts";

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

const TABLE: Readonly<Record<Deployment, DeploymentPolicy>> = Object.freeze({
  site:  Object.freeze({ siteHint: false, untestedWhenStorageFails: false, cloud: true,  folderGallery: true,  serviceWorker: true }),
  itch:  Object.freeze({ siteHint: true,  untestedWhenStorageFails: false, cloud: false, folderGallery: false, serviceWorker: false }),
  local: Object.freeze({ siteHint: true,  untestedWhenStorageFails: true,  cloud: false, folderGallery: true,  serviceWorker: false }),
});

/** 表的一列。 */
export function policy(d: Deployment): DeploymentPolicy { return TABLE[d]; }
/** 这一页的开关。 */
export function currentPolicy(): DeploymentPolicy { return TABLE[deployment()]; }
