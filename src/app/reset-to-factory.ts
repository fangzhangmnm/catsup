// src/app/reset-to-factory.ts —— 还原出厂设置（新程序；2026-12-09 Claude Opus 5.5，持久化整理页第五节乙第 10 条）。
// 语义照家族根 CLAUDE.md「命名与共享规矩」第 2½ 条（user 2026-10-21：「全家swipe的语义统一，然后full swipe应该有二次确定护栏，而且是开发者菜单里面」）：
//   这台设备上三维自己的命名空间整个清成新装——同步库的命名空间（库自己的口 wipeAppNamespace，逐字确认在库里再比一次）、本机键值（`catsup-<guid>:*`）、
//   自家前缀的四个库（缩略图、崩溃影子、图库名册、记住的口令）、管着当前页面的那一个 service worker、`catsup-` 前缀的缓存 → 带标记刷新。
//   不碰：云端（正本在网盘、本地文件夹里；还原出厂不是删模型）、家族共享的 `pwa-models`、同一个域名下兄弟 app 的任何东西。
// 护栏两步、不硬拦（app 不许硬拦：上限是警告、可以取消）：① 说明的面板，有 N 份没传上去的会一起删、不另存副本；② 逐字输入「还原出厂」。
// 被占着的库（本页开过图库 = 缩略图库还连着；崩溃影子的库开机就开着）这一页删不掉：刷新带 `?factory=<时刻>`，开机第一件事（谁都还没开库之前）再删一遍。
// 老程序的 src/app/factory-reset.ts 不进编译、没转正，这里照同一个语义新写。
// 这个文件可以删浏览器里的库（indexedDB.deleteDatabase，只删上面四个自家前缀的）、注销管着这一页的 service worker、删 `catsup-` 前缀的缓存（clearOwnShell）：
//   守卫 test/deployment-guard.test.ts、test/redline-guard.test.mjs 登记了。新程序没有接 PWA 的壳（src/app/pwa-shell.ts 注册 service worker，不进新程序）：
//   老程序装过的 service worker 和它的缓存还在的话，这一下一起清掉。
import { APP_ID, CRASH_DB_NAME, GALLERY_REGISTRY_DB, REMEMBER_DB, THUMB_DB_NAME } from "../config.ts";
import { APP_VERSION } from "../version.ts";
import { disposeLibrary, library, scanAppNamespace, wipeAppNamespace } from "./library-store.ts";
import { deviceKvCount, deviceKvWipeAll } from "./device-kv.ts";
import { openConfirmSheet, openInputSheet } from "./ui/sheets.ts";
import { showNotice } from "./ui/notice.ts";
import { reportError } from "./error-funnel.ts";
import { note } from "./debug-log.ts";

/** 自家前缀的四个库（都全删无损：缩略图再生得出、崩溃影子是附加层、名册三维只有一个家、记住的口令要用时再输）。同步库自己的库归 wipeAppNamespace。 */
const OWN_DBS: readonly string[] = [THUMB_DB_NAME, CRASH_DB_NAME, GALLERY_REGISTRY_DB, REMEMBER_DB];
const PHRASE = "还原出厂";
const MARKER = "factory";
/** 标记多久之内才认（免得旧书签把真的崩溃影子删了）。 */
const MARKER_MAX_AGE_MS = 2 * 60_000;
const BLOCKED_WAIT_MS = 2000;
/** 本 app 壳的缓存名前缀（同 src/app/pwa-shell.ts 的 SHELL_CACHE_PREFIX、service-worker.js 的 `catsup-<hash>`）。只动这个前缀。 */
const SHELL_CACHE_PREFIX = "catsup-";

/** 只注销管着这一页的那一个 service worker、只删自家前缀的缓存（同域名下兄弟 app 的、家族共享的 `pwa-models` 不碰）。 */
async function clearOwnShell(): Promise<void> {
  if (navigator.serviceWorker) { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.unregister().catch(() => {}); }
  if (typeof caches !== "undefined") for (const k of await caches.keys()) { if (k.startsWith(SHELL_CACHE_PREFIX)) await caches.delete(k).catch(() => {}); }
}

function deleteDb(name: string): Promise<"deleted" | "blocked"> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (r: "deleted" | "blocked"): void => { if (!settled) { settled = true; resolve(r); } };
    const timer = setTimeout(() => done("blocked"), BLOCKED_WAIT_MS);
    try {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => { clearTimeout(timer); done("deleted"); };
      req.onerror = () => { clearTimeout(timer); done("blocked"); };
    } catch { clearTimeout(timer); done("deleted"); }   // 没有 indexedDB 的环境：没东西可删
  });
}

/** ☰ →「开发者」→「还原出厂设置…」。全程用页面里的面板；做成了 = 带标记刷新，不在这一页说做成了。 */
export async function resetToFactory(d: { /** 清之前：手上的先落（图库里的一份落本机；崩溃影子不再拍）。 */ beforeWipe(): Promise<void> }): Promise<void> {
  if (navigator.onLine === false) { showNotice({ level: "warning", text: "还原出厂要联网：清掉缓存之后要重新下载这个 app。" }); return; }
  const store = library();
  const unsynced = store ? await store.files.dirty.count().catch((e) => { reportError(e, "log"); return 0; }) : 0;
  const intro = "这台设备上这个 app 的全部数据会被清掉，变成刚装好的样子。网盘里、本地文件夹图库里的模型不动，重新登录、重新选文件夹就回来。"
    + (unsynced > 0 ? `有 ${unsynced} 份模型还没传上去：会一起删掉，不另存副本。想留的话先取消，去图库里那一份的「处理…」传上去。` : "现在没有只在这台设备上的模型。");
  if (!(await openConfirmSheet("还原出厂设置", intro, { danger: true, okLabel: "继续" }))) return;
  const typed = await openInputSheet("还原出厂设置", { placeholder: PHRASE, message: `输入「${PHRASE}」确认。`, okLabel: "还原出厂设置" });
  if (typed == null) return;
  if (typed.trim() !== PHRASE) { showNotice({ level: "warning", text: "输入的不一样，什么都没动。" }); return; }   // 同步库里还会再比一次
  note("app", `factory reset: start unsynced=${unsynced} library=${store ? "yes" : "no"}`);
  try {
    await d.beforeWipe().catch((e) => reportError(e, "log"));
    await disposeLibrary();
    const r = await wipeAppNamespace({ appId: APP_ID, consent: { expected: PHRASE, typed: typed.trim() } });
    const own = await Promise.all(OWN_DBS.map(deleteDb));
    const keys = deviceKvWipeAll();
    await clearOwnShell().catch((e) => reportError(e, "log"));
    console.info(`[reset-to-factory] store dbs deleted=${r.deletedDatabases.length} blocked=${r.blockedDatabases.length} keys=${r.localStorageKeysRemoved}; own=[${own.join(",")}]; device-kv keys=${keys}`);
    const target = `${location.pathname}?${MARKER}=${Date.now()}`;
    setTimeout(() => location.replace(target), 150);
    setTimeout(() => { location.href = target; }, 2500);   // 第一脚没走再踢一次
  } catch (e) {
    if ((e as { name?: string } | null)?.name === "WipeConsentError") { showNotice({ level: "warning", text: "输入的不一样，什么都没动。" }); return; }
    reportError(e instanceof Error ? e : new Error(String(e)));
    setTimeout(() => location.reload(), 1500);   // 同步库可能已经放掉了，留在这一页只会一路报错
  }
}

/** 开机第一件事（谁都还没开自家的库之前）：网址带着两分钟内的标记 = 上一页刚还原出厂，自家的四个库再删一遍（删的请求排在之后的打开前面）。
 *  交回一个等着的结果：说一句剩没剩、把标记从地址栏拿掉。没有标记 = null。 */
export function finishResetAtBoot(): Promise<void> | null {
  const v = new URLSearchParams(location.search).get(MARKER), ts = v ? Number(v) : NaN;
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) >= MARKER_MAX_AGE_MS) return null;
  const own = Promise.all(OWN_DBS.map(deleteDb));
  return (async () => {
    const left = await own;
    const scan = await scanAppNamespace(APP_ID).catch(() => null);
    const residue = (scan ? scan.databases.length + scan.localStorageKeys : 0) + left.filter((x) => x === "blocked").length;
    note("app", `factory reset: boot finish own=[${left.join(",")}] storeDbs=${scan?.databases.length ?? "?"} storeKeys=${scan?.localStorageKeys ?? "?"} deviceKv=${deviceKvCount()}`);
    showNotice(residue === 0 ? { level: "info", text: `还原出厂设置做完了 · ${APP_VERSION}` } : { level: "warning", text: `还原出厂做完了，但这台设备上还剩 ${residue} 样没清干净（可能被别的标签页占着）。关掉这个 app 的别的标签页再做一次。` });
    try { history.replaceState(null, "", location.pathname); } catch { /* 地址栏留着标记也无妨：两分钟之后不认 */ }
  })();
}
