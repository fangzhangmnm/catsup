export declare const APP_ID = "catsup";
export declare const CLIENT_ID = "09719643-dc48-4c50-bf97-6dde1488f876";
export declare const AUTHORITY = "https://login.microsoftonline.com/consumers";
export declare const SCOPES: string[];
export declare const MSAL_URL = "./vendor/msal/msal-browser.min.js";
/** 官网网址只住这一处（家族规则书 §1 第 6 条；user 11-03「就catsup」）。开发版 = 它 + /dev/。 */
export declare const SITE_URL = "https://catsup.weebpaint.com";
/** 报告问题的入口（公开仓的 issues）。只住这一处，和官网网址一样。上岸表第 136 件（2026-12-02 Claude Fable 5.2）。 */
export declare const ISSUES_URL = "https://github.com/fangzhangmnm/catsup/issues";
/** 工程文件后缀（2026-10-28 账本 UX39 / 导出设计稿 §6：.catsup = glb 换皮，VRoid 的 .vrm 同款；身份 = `[夹/]<名>.catsup`，路径即身份）。
 *  新建 / 另存 / 导出工程文件都写它。为什么不是 .catsup.glb：别的软件开了再存会把 catsup 这个名字带走，一份烤过的模型顶着工程的名字。 */
export declare const DOC_EXT = ".catsup";
/** 老工程文件的后缀（≤ v0.16.7 写的 .glb 工程）：永远照开、不改名（改叫法不迁移旧数据）；认工程靠内容（CATSUP_document），不靠后缀。 */
export declare const LEGACY_DOC_EXT = ".glb";
/** 项目文件的后缀（契约第十一节第 6 条；和 lib/definition-graph/address.ts 的 PROJECT_SUFFIX 同一个字）：文件夹里有它 = 这个文件夹是项目根。
 *  只进云库的文档种类表（user 11-19 批了这一行）；不进 DOC_EXTS（打开 / 另存认的是模型）。edited by Claude Opus 5.5 2026-11-19 */
export declare const PROJECT_EXT = ".catsupproject";
/** 认得的工程后缀（新的在前）。 */
export declare const DOC_EXTS: readonly string[];
/** 图库里不当文档、也不当杂物显示的名字：写入方半成品。 */
export declare const HIDDEN_NAME_RE: RegExp;
/** 图库家文档的自动保存：编辑后空闲这么久落本地（并在线时推云）——WeebPaint 无地标准 T-crash 节律同值。 */
export declare const AUTOSAVE_IDLE_MS = 30000;
/** 点「有新版本」/ 强制更新前，推云端最多等多久（工单 C3；本地那步不设时限）。推不完就走，脏留给库。 */
export declare const RELOAD_PUSH_WAIT_MS = 5000;
/** 前台轮询云端新鲜度的周期（reconcilePolicy:"app-driven"）。 */
export declare const FOREGROUND_POLL_MS = 60000;
/** 缩略图：长边像素 / JPEG 质量（契约 §3：≈ 8–12 KB，BIN 首段供头片 peek）。 */
export declare const THUMB_LONG_EDGE = 192;
export declare const THUMB_JPEG_QUALITY = 80;
/** 家族四位十六进制码（没起名的东西就叫它，user 10-30「我们全家都是四位hex hash」「我很讨厌未命名1……而不是递增数列」）。 */
export declare function hex4(): string;
/** 新文档默认名（WeebPaint 惯例 yyyymmdd-hex4；禁「未命名」）。 */
export declare function defaultDocName(now?: Date): string;
/**
 * 导出 / 下载文件名里的时间（WeebPaint `src/naming.ts downloadStamp` 同款：本地时间 YYYYMMDD-HHMM）。
 * user 2026-10-28「导出的时候应该加一个导出时间，看一下weebpaint的导出命名规范」：导出名 = `模型名-YYYYMMDD-HHMM.扩展名`（另存 / 安家不加，那是文档自己的名字）。
 */
export declare function downloadStamp(now?: Date): string;
/** 导出 / 下载文件基名 = `名-YYYYMMDD-HHMM`（不含扩展名）。 */
export declare function downloadName(base: string, now?: Date): string;
/** 派生缓存 / 崩溃影子的独立 IDB（家规 2026-08-15：可再生派生缓存与 T-crash 附加层不进 store 的库、逐案批；user 2026-09-20「234批准」）。
 *  名字带 device-kv 同一 GUID 前缀（file:// 共桶防撞）；两个库全删无损（缩略图可再生、崩溃帧本就是附加层）。 */
export declare const THUMB_DB_NAME = "catsup-7c1f0d2e9a4b6c58.thumbs";
export declare const CRASH_DB_NAME = "catsup-7c1f0d2e9a4b6c58.crash";
/** 图库包这台设备的记事本（多库登记；gallery 0.8.7 起库名归宿主 `configureGalleryRegistry`，不配 = 包里写死的 WeebPaint GUID 名）。家族命名 `<app>-<guid>.<用途>`，GUID 同 device-kv 前缀。
 *  CatsUp 单库、0.4.0 时从没开过那个库 → 换名零迁移；四等（还原出厂一起删）。2026-10-25 Claude Fable 5.1 */
export declare const GALLERY_REGISTRY_DB = "catsup-7c1f0d2e9a4b6c58.gallery-registry";
/** 「在这台设备上记住口令」的本机库（@internal/encryption 0.2.x createPasswordKeeper；2026-10-29 周账 F-123）。同一 GUID 前缀 = 还原出厂一起删；没勾过的设备不会建它。 */
export declare const REMEMBER_DB = "catsup-7c1f0d2e9a4b6c58.remember";
/** 图库卡片的缩略图：纯云端（这台设备上没有）的模型最多拉多少字节来取缩略图（新的 .catsup 是 zip，缩略图在包的尾巴上，同步库只给从头拉）。
 *  比它大的纯云端模型卡片先不出图（显示云朵），开过一次、本机有了就出。2026-12-09 Claude Opus 5.5（上岸表第 140 件后一半）。 */
export declare const GALLERY_THUMB_CLOUD_MAX_BYTES: number;
/** 加密件的封面在加密外壳的最末尾：图库卡片从尾巴上取多少字节找它（缩略图 192 见方的 JPEG，几十 KB 以内）。2026-12-11 Claude Opus 5.5。 */
export declare const GALLERY_SEALED_PEEK_BYTES: number;
/** 封面头片 peek 首拉长度（契约 §3：JSON ≈ 2 KB + JPEG ≈ 5–12 KB 全在前 ~20 KB；不够按 JSON 长度补拉，最多三步）。 */
export declare const HEAD_PEEK_BYTES: number;
