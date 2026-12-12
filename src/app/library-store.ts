// src/app/library-store.ts —— 新程序里 @internal/store 的**唯一** value-level import（单一接缝；守卫 test/redline-guard.test.mjs + build.sh lint）。
// created 2026-12-09 by Claude Fable 5.2（上岸表第 137 件「接库」）。老程序的接缝 src/app-store.ts 不进编译、留给老程序；这里是照同一份表态新写的。
// 只做三样：建同步库（表态全在 buildStore 一处）、登录的转口（auth）、现在挂着的是哪一种家。文档怎么存、什么时候存不在这里（src/systems/document-lifecycle/home.ts、src/systems/document-lifecycle/document-lifecycle.ts）。
//
// 表态（pwa-cloud-store skill §2；每条都是决定，和老程序的接缝同值的写「同」）：
//   provider   OneDrive personal only（authority /consumers，家族硬规则 #7）+ AppFolder（硬规则 #6）；或者一个本地文件夹（folder provider = 另一朵云）。同。
//              Graph 传输层三个开关（超时、分块续传、提交前再核 eTag）开着。同（user 10-21、10-25 批过）。
//   appId      "catsup"（同一个库：这台设备上老程序留下的本机副本、没传的改动都还在里面，接着用）。
//   docKinds   同老程序的三行（.catsup、老的 .glb、.catsupproject；kind 标签 "glb"）：身份、云端名一个字节不变。
//              新程序存的 .catsup 是 zip 包，老程序存的是 glb 容器；同步库不看内容（零内容格式知识），分辨在打开那一刻（文档的生命周期）。
//              容器：.catsup 那一行 "zip"（2026-12-11 Claude Opus 5.5，user「开worktree做，做好合」）——同步库只拿它放开 store.zip() 的 getPeek / decryptPeek，
//              加密件的封面靠它取（下面 crypt.makePeek）；字节、身份、云端名都不变，文件格式的号不动。老的 .glb、.catsupproject 照旧 "raw"。
//   persistence "app-managed"：挂上图库的那一下人的手势里叫 requestStoragePersistence()。同。
//   encryption  真的编码器（src/encryption.ts，老程序接的那一份）：图库里已经有加密的模型，同步库要认得出它们是加密件（云端名多一个 .zip）。
//              口令（上岸表第 139 件，2026-12-09 Claude Opus 5.5）：crypt.getPassword = 口令的政策模块 src/crypto-state.ts 的那一个口（只在内存里，关页就忘）。
//              图库口令的验证器住同步库的 collection "app-state" 的 galleryPasswordVerifier（跟账号走；src/password-verifier.ts），和老程序同一项。
//              封面（2026-12-11 Claude Opus 5.5）：crypt.makePeek = 包里的那张缩略图（同画画、写歌）。加密外壳末尾本来就有一格封面（以前三维交空的），
//              同步库用同一个口令单独加密它；图库卡片记着口令时只解这一小格出图（src/app/library.ts 的 encryption 那一组口）。外壳格式不变。
//   reconcilePolicy "app-driven"：回前台、登录落地、前台 60 秒一次，由 app 叫。同。
//   validateAdopt 只看字节头：zip 包（PK\x03\x04，新程序的 .catsup）或者 glb 容器（"glTF"，老程序的）。挡的是 captive-portal 的 HTML 之类。
//   autoCacheOpenedFile true。readOnlyFiles false。offlineUploadReplay "manual"（回来怎么传由 src/app/library.ts 照家族规则书第 15 条办，不让库另弹一张面）。同。
//   uploads.resumable true（user 10-25 批）。同。
//   signedIn = 登录了没有（文件夹 = 恒真）；isOnline = 浏览器有网 ∧ 人没选「离线继续」（文件夹 = 权限在不在）。同。
//   activeIdentifier = 开着的那一份（家的 setHome 经 LibraryPorts.active 告诉这里）。hidden = 写入方的半成品。同。
//   lockByDefault true、fileMarks true（上岸表第 138 件「修改锁：库的一半」，2026-12-09 Claude Opus 5.5；家族「源文件原则上只读」迁移）：
//              图库里的作品默认锁着，人点「接着改」才解（一天、跟设备、一直在改就往后推）；锁着时 save 抛 LockedError = 文档的生命周期那一道之外的第二片奶酪。
//              星（加了星的拒绝进回收站）、收起（纯显示）记在同步库自己的一份同步文件里（云端 `.catsup/store.file-marks.json`）；界面归图库包。
// 开机顺序（skill §2 Boot order，CatsUp 2026-09-22 的教训）：这台设备挂过图库、或者网址带着登录回程的碎片 = 先 attachCloud() 再 initAuth()，
//   不然登录回程失败的诊断没有地方报。从没挂过图库的设备不建库、不 initAuth。
import { createStore, createOneDriveProvider, createFolderProvider, requestStoragePersistence, DEFAULT_GRAPH_TIMEOUTS } from "@internal/store";
import type { Store, DocKind, GraphTransportOptions, StoreUI } from "@internal/store";
import { getPassword } from "../crypto-state.ts";
import { isVerifierRecord, wireVerifierStore } from "../password-verifier.ts";
import { APP_ID, AUTHORITY, CLIENT_ID, DOC_EXT, HIDDEN_NAME_RE, LEGACY_DOC_EXT, MSAL_URL, PROJECT_EXT, SCOPES } from "../config.ts";
import { appEncryption } from "../encryption.ts";
import { cloudOnline } from "./user-offline.ts";
import { packageThumbnailOf } from "../systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "./zip-codec.ts";

export const DOC_KINDS: readonly DocKind[] = [{ kind: "glb", suffix: DOC_EXT, container: "zip" }, { kind: "glb", suffix: LEGACY_DOC_EXT, container: "raw" }, { kind: "glb", suffix: PROJECT_EXT, container: "raw" }];
/** 加密件的封面：明文的包 → 包里那张缩略图的字节（没有、不是 zip 包 = null = 外壳里那一格空着）。 */
export async function peekOfPackage(plain: Blob): Promise<Uint8Array | null> { return (await packageThumbnailOf(plain, streamZipCodec))?.bytes ?? null; }
const GRAPH_TRANSPORT: GraphTransportOptions = { timeouts: DEFAULT_GRAPH_TIMEOUTS, chunkResume: true, verifyChunkedCommit: true };

const od = createOneDriveProvider({ clientId: CLIENT_ID, scopes: SCOPES, authority: AUTHORITY, msalUrl: MSAL_URL, transport: GRAPH_TRANSPORT });
export const auth = od.auth;
/** 问云端一次、真走一趟网（闸门「离线继续」期间静默再试用）：名字不存在 = 云端答了，也算通；不通 = 抛。不经同步库：选了离线时同步库不出网。 */
export async function cloudReachable(): Promise<void> { await od.provider.getItemByPath(".reachable-probe"); }

/** 开头的字节像不像一份模型：zip 包或者 glb 容器。 */
export function looksLikeModel(head: Uint8Array): boolean {
  const zip = head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  const glb = head.length >= 4 && head[0] === 0x67 && head[1] === 0x6c && head[2] === 0x54 && head[3] === 0x46;
  return zip || glb;
}

interface FolderEntryLike { label?: string; dbId: string; handle?: unknown }
let _store: Store | null = null;
let _folder: { label: string; dbId: string; online: boolean } | null = null;
let _active: string | null = null;
let _ui: StoreUI | null = null;

/** 同步库的界面包（src/app/library-store-ui.ts）：建库之前递一次。这个文件不 import 它（界面包要用这里的东西）。 */
export function setStoreUi(ui: StoreUI): void { _ui = ui; }
/** 现在挂着哪一种家：没有 / 网盘 / 本地文件夹。 */
export function libraryKind(): "none" | "cloud" | "folder" { return !_store ? "none" : _folder ? "folder" : "cloud"; }
export function library(): Store | null { return _store; }
export function requireLibrary(): Store { if (!_store) throw new Error("library-store: no library is attached"); return _store; }
export function folderLabel(): string | null { return _folder?.label ?? null; }
export function folderOnline(): boolean { return _folder?.online ?? false; }
export function setFolderOnline(v: boolean): void { if (_folder) _folder.online = v; }
/** 缩略图这类按家分的东西用：同名的模型在两个家是两份。 */
export function libraryId(): string { return _folder?.dbId ?? "default"; }
/** 这个家现在传得上去吗：文件夹 = 有权限；网盘 = 登录了、有网、人没选离线。 */
export function canPushNow(): boolean { return !_store ? false : _folder ? _folder.online : od.auth.isSignedIn() && cloudOnline(); }
/** 开着的是图库里的哪一份（云端那一份没了时，同步库的收敛不碰它）。 */
export function setActiveIdentifier(identifier: string | null): void { _active = identifier; }

/** createStore 的唯一调用点。 */
function buildStore(o: { provider: Parameters<typeof createStore>[0]["provider"]; signedIn: () => boolean; isOnline: () => boolean; databaseId?: string }): Store {
  if (!_ui) throw new Error("library-store: setStoreUi() must be called before a library is attached");
  return createStore({
    provider: o.provider,
    ...(o.databaseId ? { databaseId: o.databaseId } : {}),   // 文件夹 = 名册条目的 dbId（一源一库，MASTER §A 修订 5）；网盘 = 默认库
    ui: _ui,
    appId: APP_ID,
    persistence: "app-managed",
    encryption: appEncryption,
    crypt: { getPassword, makePeek: peekOfPackage },   // 口令只在内存里（src/crypto-state.ts）；没有 = 加密件 locked，读不出、也不会被写成明文
    lockByDefault: true,
    fileMarks: true,
    reconcilePolicy: "app-driven",
    docKinds: DOC_KINDS,
    uploads: { resumable: true },
    validateAdopt: async (plain) => looksLikeModel(new Uint8Array(await plain.slice(0, 8).arrayBuffer())),
    autoCacheOpenedFile: true,
    offlineUploadReplay: "manual",
    readOnlyFiles: false,
    signedIn: o.signedIn,
    isOnline: o.isOnline,
    activeIdentifier: () => _active,
    hidden: (id) => HIDDEN_NAME_RE.test(id),
  });
}
const VERIFIER_KEY = "galleryPasswordVerifier";
let _verifierReady: Promise<void> = Promise.resolve();
/** 图库口令的验证器接上了没有（没挂图库 = 立刻）。问口令、第一次加密之前先等它（不然会把真的验证器当成没设过）。 */
export function verifierReady(): Promise<void> { return _verifierReady; }
/** 同步库刚建好：验证器接到 collection "app-state" 的那一项上。写了马上落本机（collection 本机写有防抖：设完口令马上关页也不丢）。 */
function wireVerifier(store: Store): void {
  const col = store.collection("app-state");
  _verifierReady = col.init().then(() => {
    wireVerifierStore({
      get: () => { const v = col.getItem(VERIFIER_KEY); return isVerifierRecord(v) ? v : null; },
      set: async (rec) => { col.setItem(VERIFIER_KEY, rec); const r = await col.flushLocal().catch((e: unknown) => ({ ok: false, error: e })); if (!r.ok) _ui?.reportError(r.error instanceof Error ? r.error : new Error(`[app-state] password verifier not written locally: ${String((r as { error?: unknown }).error)}`), "warning"); },
    });
  }).catch(() => { /* 接不上 = 当作没有验证器；同步库已经报过 */ });
}
/** 挂上网盘这一个家（已经挂着网盘 = 原样交回）。挂着文件夹时不许叫：换家走刷新。 */
export function attachCloud(): Store {
  if (_store && !_folder) return _store;
  if (_store) throw new Error("library-store: a folder library is attached (switching homes goes through a reload)");
  _store = buildStore({ provider: od.provider, signedIn: () => od.auth.isSignedIn(), isOnline: cloudOnline });
  wireVerifier(_store);
  return _store;
}
/** 开机挂上文件夹这一个家（online = 权限在不在）。 */
export function attachFolder(entry: FolderEntryLike, online: boolean): Store {
  if (_store) throw new Error("library-store: a library is already attached (switching homes goes through a reload)");
  if (!entry.handle) throw new Error("library-store: the folder entry has no handle");
  const label = entry.label || (entry.handle as { name?: string }).name || "文件夹";
  _folder = { label, dbId: entry.dbId, online };
  _store = buildStore({ provider: createFolderProvider(entry.handle as Parameters<typeof createFolderProvider>[0]), signedIn: () => true, isOnline: () => _folder?.online ?? false, databaseId: entry.dbId });
  wireVerifier(_store);
  return _store;
}
/** 放掉同步库的实例（还原出厂之前）。之后只能刷新。 */
export async function disposeLibrary(): Promise<void> {
  const s = _store;
  _store = null; _folder = null; _active = null;
  wireVerifierStore(null); _verifierReady = Promise.resolve();
  if (s) await s.dispose();
}

export { requestStoragePersistence };
export { LockedError, StarredError } from "@internal/store";
export { wipeAppNamespace, scanAppNamespace } from "@internal/store";
export type { Store };
export type { StoreUI, StoreTextKey, StoreTextParams, ResolveChoice, Item, SyncState } from "@internal/store";
