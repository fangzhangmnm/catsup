// src/app/library.ts —— 图库接到网页上：挂哪一个家（网盘 / 本地文件夹）、图库页、登录、网盘掉登录和没网时的闸门、回来时没传的怎么办。
// created 2026-12-09 by Claude Fable 5.2（上岸表第 137 件「接库」）。新程序的一份；老程序的同一摊（src/app/main.ts、session.ts、gallery-host.ts）不进编译。
// 每样知识的主人：
//   · 一份文档怎么存进图库、什么时候自动存、撞上云端之后重读 = 家（src/systems/document-lifecycle/home.ts）和文档的生命周期（src/systems/document-lifecycle/document-lifecycle.ts）；这里只把同步库的口递给它们（deps）。
//   · 同步库怎么建、现在挂着哪一种家 = src/app/library-store.ts（唯一接缝）。同步库的界面包 = src/app/library-store-ui.ts。
//   · 闸门的状态机 = src/app/cloud-gate.ts（纯逻辑，家族设计稿 ai-docs/20261103-cloud-gate-design.md）；这里只接它的口（续签、问云端、罩子、离线条）。
//   · 回来时没传的分两类怎么办 = src/app/cloud-return.ts（纯函数，家族规则书第 15 条）；这里只照它交回的办。
//   · 图库的家有哪几种、文件夹的名册和权限 = src/app/gallery-home.ts。每种部署方式有没有网盘、文件夹图库 = 开关表 src/deployment-policy.ts。
//   · 文件的列举、卡片、回收站、备份箱、改名、挪夹 = 图库包 @internal/gallery（这里只递依赖，不手写文件管理界面）。
// 规矩：
//   · 库必须有家（家族规则书第 13 条）：网盘或者本地文件夹；没有家 = 文件模式（存 = 存成文件 / 下载）。这台浏览器不是家：没登录、没选文件夹的设备不建库。
//   · 换家（选了文件夹、不再用文件夹）= 记到名册、刷新页面；开机只有一条挂库的路。
//   · 开机顺序：这台设备挂过网盘（本机键值 gallery-attached）或者网址带着登录回程的碎片 = 先建库、再问登录（闸门的续签里）。从没挂过的设备不建库、不载登录的脚本。
//   · 传的时机（规则书第 15 条，建模 = 心跳）：自动保存就是同意传。例外 = 从没传过的（没登录、离线时新建的）：第一次把东西放进某个账号是人的决定，
//     回来时问一次；人没答应之前，这些身份的自动保存只落本机（held）。文件夹这一个家没有这个问题：都是续传。
//   · 冲突只在同步库的面里三选一；app 不替人回答、不绕开面换字节。「处理…」唯一的后端 = 同步库的 resolve（经文档的生命周期）。
//   · itch、备用版里做不到的（开关表说没有）：图库页说一句、指到官网，不载登录的脚本。
//   · 接线的一摊（2026-12-09 Claude Opus 5.5）：
//     修改锁库的一半（上岸表第 138 件）：deps.locks = 同步库的锁（lockByDefault）+ 图库包的「存一版」「存一版再改」；解锁只在文档的生命周期的 unlock 里叫（人点的那一下）。
//       星、收起的界面归图库包（同步库开了 fileMarks）。图库包「存一版」要先落开着的那一份 = VerbDoc.flush（只落本机，不把人踢回图库）。
//     加密（上岸表第 139 件）：deps.read 遇到加密件先问口令（src/app/passwords.ts）；deps.crypt = 同步库的 encrypt / decrypt；图库包的卡片菜单经 encryption 那一组口；
//       图库页关上时问一次开着的那一份加没加密（卡片菜单里加、解的那一下文档的生命周期不知道）。
//     开机回到上次开着的那一份：本机键值 last-open 记图库里的身份（deps.remember，文档的生命周期在换家的那一下叫）；挂上图库之后照它打开（reopenLast）。
//     卡片的缩略图（上岸表第 140 件后一半）：包的尾巴上那一张。本机有 = 从本机那一份读；纯云端 = 不超过 GALLERY_THUMB_CLOUD_MAX_BYTES 的整份拉来读、不落本机，
//       大的先不出图；加密的 = 加密外壳末尾那一格封面（同步库 makePeek 存的那张缩略图的密文），记着口令就解出图，没口令画锁（2026-12-11，同画画）。缓存 = 图库包的缩略图库 THUMB_DB_NAME（老程序同一个库，user 2026-09-20 批的）。
import * as Vue from "../../vendor/vue/vue.esm-browser.prod.js";
import { createGallery, configureGalleryRegistry, snapshotFolderOnce, walkLibrary, type CreateGalleryDeps, type Gallery, type GalleryDocHost, type GItem, type VerbStore, type DataFaceStore, type VueRuntime } from "@internal/gallery";
import { iconHtml } from "@internal/workbench-elements";
import { DOC_EXT, FOREGROUND_POLL_MS, GALLERY_REGISTRY_DB, GALLERY_SEALED_PEEK_BYTES, GALLERY_THUMB_CLOUD_MAX_BYTES, SITE_URL, THUMB_DB_NAME } from "../config.ts";
import { appEncryption } from "../encryption.ts";
import { getPassword, isUnlocked, onLockChange, setPassword } from "../crypto-state.ts";
import { ensureNewPassword, ensureUnlocked, hasPasswordFor, isFreshPasswordSetup, restorePasswordAtBoot, rollbackFreshPassword } from "./passwords.ts";
import { packageThumbnailOf } from "../systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "./zip-codec.ts";
import { currentPolicy } from "../deployment-policy.ts";
import { attachCloud, attachFolder, auth, canPushNow, cloudReachable, folderLabel, folderOnline, library, libraryId, libraryKind, requestStoragePersistence, requireLibrary, setActiveIdentifier, setFolderOnline, setStoreUi } from "./library-store.ts";
import { conflictGate, storeUI } from "./library-store-ui.ts";
import { CloudGate, GATE_COPY, takeRenewFailureCode, type RenewResult } from "./cloud-gate.ts";
import { neverUploadedIds, planReturn } from "./cloud-return.ts";
import { bootFolderEntry, canPickFolder, ensureFolderPermission, forgetFolderHome, pickFolderEntry, rememberFolderHome } from "./gallery-home.ts";
import { browserOnline, cloudOnline, isUserOffline, setUserOffline } from "./user-offline.ts";
import { deviceKvGet, deviceKvSet } from "./device-kv.ts";
import { bareName } from "./doc-names.ts";
import { reportError } from "./error-funnel.ts";
import { note } from "./debug-log.ts";
import { inputGate } from "../user-space/input-abstraction/index.ts";
import { closeNotice, showNotice } from "./ui/notice.ts";
import { lockSyncGate, openChoiceSheet, openConfirmSheet, openInputSheet, openSyncGate, withBusy } from "./ui/sheets.ts";
import type { GateHandle } from "./ui/gate-stack.ts";
import type { DocumentLifecycle, LibraryDeps } from "../systems/document-lifecycle/document-lifecycle.ts";

/** 本机键值：这台设备挂过网盘（老程序用的同一个键，接着用）；图库上次开着的夹。 */
const KV_ATTACHED = "gallery-attached", KV_FOLDER = "gallery-folder", KV_LAST_OPEN = "last-open";
const OFFLINE_BAR_ID = "offline-bar", UNSYNCED_ID = "unsynced", CONFLICT_ID = "library-conflict";
const $ = <T extends HTMLElement>(id: string): T => { const el = document.getElementById(id); if (!el) throw new Error(`library: #${id} is missing from the page`); return el as T; };
const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
/** 没传上去的原因（同步库说的代号 → 一句话）。 */
const WHY_NOT_PUSHED: Readonly<Record<string, string>> = {
  "not-attempted": "这一下只落在这台设备上", "offline-or-error": "云端现在连不上", deferred: "云端还没确认", unresolved: "撞上了云端的新版本，还没处理", cancelled: "撞上了云端的新版本，还没处理",
};

export interface LibraryHost {
  /** 递给文档的生命周期的口。 */
  readonly deps: LibraryDeps;
  /** 文档的生命周期装好之后叫一次：开机挂库、闸门、回前台和回线的事件。 */
  start(lifecycle: DocumentLifecycle): void;
}

export function mountLibrary(): LibraryHost {
  const pol = currentPolicy();
  const cloudAllowed = pol.cloud && auth.isAuthConfigured(), folderAllowed = pol.folderGallery && canPickFolder();
  setStoreUi(storeUI);
  configureGalleryRegistry({ dbName: GALLERY_REGISTRY_DB });   // 图库包这台设备的名册的库名归宿主（不配 = 包里写死的别家的名字）
  let lifecycle: DocumentLifecycle | null = null;
  const life = (): DocumentLifecycle => { if (!lifecycle) throw new Error("library: start() has not been called"); return lifecycle; };
  const funnel = (e: unknown, level: "error" | "warning" | "log" = "warning"): void => reportError(e instanceof Error ? e : new Error(String(e)), level);

  // ---------- 传不传：从没传过的身份，人答应之前只落本机 ----------
  /** 这一页人答应过「现在传」没有；说过「稍后」没有；压着不传的身份。 */
  let consented = false, saidLater = false;
  const held = new Set<string>();
  /** 闸门这一轮问云端时递进来的：迟到的结果作不作数、人在等的时候别超时。 */
  let gateGuard: { abandoned(): boolean; onLongWait(): void } | null = null;

  // ---------- 递给文档的生命周期的口 ----------
  const stemOf = (identifier: string): string => library()?.identifiers.parse(identifier)?.stem ?? bareName(identifier);
  const deps: LibraryDeps = {
    attached: () => libraryKind() !== "none",
    folder: () => gallery?.handle.getFolder() ?? deviceKvGet(KV_FOLDER) ?? "",
    join: (folder, stem) => requireLibrary().identifiers.join({ folder, stem, suffix: DOC_EXT }),
    stemOf,
    occupied: (identifier) => requireLibrary().files.occupied(identifier),
    async write(identifier, bytes, o) {
      const store = requireLibrary();
      if (o.create && libraryKind() === "cloud" && !canPushNow() && !consented) held.add(identifier);   // 没登录、离线时新建的：第一次传要问人
      const tryPush = o.push && canPushNow() && !held.has(identifier);
      conflictGate.implicit = o.implicit;
      try {
        const r = await store.file(identifier, { mode: o.create ? "new" : "existing" }).save(bytes, { tryPush });
        if (r.pushed) closeNotice(CONFLICT_ID);
        return { pushed: r.pushed, ...(r.pushed ? {} : { why: held.has(identifier) ? "从没传过，等人说传" : WHY_NOT_PUSHED[r.reason ?? ""] ?? r.reason ?? "" }), ...(r.resolution === "takeCloud" ? { tookCloud: true } : {}) };
      } finally { conflictGate.implicit = false; gallery?.handle.refresh(); }
    },
    async rename(from, to) {
      const r = await requireLibrary().file(from, { mode: "existing" }).tryMove(to) as { ok: boolean; reason?: string; oldKept?: boolean };
      gallery?.handle.refresh();
      if (r.ok) { if (held.delete(from)) held.add(to); return { ok: true, ...(r.oldKept ? { oldKept: true } : {}) }; }
      return { ok: false, why: r.reason === "cancelled" ? "cancelled" : "taken" };
    },
    active: (identifier) => setActiveIdentifier(identifier),
    async read(identifier, o = {}) {
      const f = requireLibrary().file(identifier, { mode: "existing" });
      // 加密的：手上的口令先试，不对就问人（开机回到上次那一份 = 不问人）。纯云端的这台设备上还没有字节，先 open 一次再看
      const unlock = async (): Promise<void> => {
        if (o.quiet ? !(hasPasswordFor(identifier) && (await f.verifyPassword(getPassword(identifier)!))) : !(await ensureUnlocked(identifier, (pw) => f.verifyPassword(pw))))
          throw new Error(o.quiet ? "它是加密的，手上没有口令：到图库里点开、输口令" : "它是加密的，没有口令");
      };
      if (await f.isEncrypted()) await unlock();
      let blob = await f.open();
      if (!blob && (await f.isEncrypted())) { await unlock(); blob = await f.open(); }
      return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
    },
    locks: {
      byDefault: () => library()?.files.lockByDefault ?? false,
      unlocked: (identifier) => !!library()?.files.unlockOf(identifier),
      unlock: async (identifier) => { await requireLibrary().files.unlock(identifier); },   // 只由文档的生命周期在人点「接着改」的那一下叫
      lock: (identifier) => requireLibrary().files.lock(identifier),
      saveVersion: (identifier) => ensureGallery().handle.saveVersion(identifier, "new"),
      saveVersionThenUnlock: (identifier) => ensureGallery().handle.saveVersionThenUnlock(identifier),
      watch: (changed) => { unlockWatcher = changed; },
    },
    crypt: {
      encrypted: (identifier) => requireLibrary().file(identifier, { mode: "existing" }).isEncrypted(),
      async encrypt(identifier) {
        const r = await requireLibrary().file(identifier, { mode: "existing" }).encrypt({ isOnline: canPushNow });
        afterCrypt(identifier);
        return r.status === "offline" ? "offline" : r.status === "locked" ? "locked" : r.status === "cloud-deferred" ? "deferred" : "done";
      },
      async decrypt(identifier) {
        const r = await requireLibrary().file(identifier, { mode: "existing" }).decrypt({ isOnline: canPushNow });
        afterCrypt(identifier);
        return r.status === "offline" ? "offline" : r.status === "locked" ? "locked" : "done";
      },
    },
    remember: (identifier) => { deviceKvSet(KV_LAST_OPEN, identifier); },
    async pull(identifier, o) {
      const g = gateGuard, probe = conflictGate.escapeProbe?.() ?? null;
      const r = await requireLibrary().file(identifier, { mode: "existing" }).pullIfClean({
        localDirty: () => o.dirty() || !!g?.abandoned(),   // 同步库只知道存过的字节：内存里落了笔、人点了「先离线用」之后，迟到的云端结果不许换字节
        ...(probe ? { probe } : {}),
        onReplaceStart: () => g?.onLongWait(),
        trustHints: false,   // 回前台、登录落地正是怀疑自己过期的时刻：一定问一趟云端
      });
      if (r.status && r.status !== "in-sync" && r.status !== "fast-forwarded") note("doc", `refresh ${bareName(identifier)}: ${r.status}${r.reason ? " " + r.reason : ""}`);
      return r.status === "fast-forwarded";
    },
    async resolve(identifier) {
      const n = bareName(identifier), r = await requireLibrary().file(identifier, { mode: "existing" }).resolve();
      note("doc", `resolve ${n}: ${r.status}`);
      gallery?.handle.refresh();
      if (r.status === "took-cloud") { closeNotice(CONFLICT_ID); return { tookCloud: true, said: `「${n}」换成了云端的那一版（这台的那一份在图库的备份箱里）` }; }
      if (r.status === "pushed") closeNotice(CONFLICT_ID);
      const said = r.status === "pushed" ? `「${n}」传上去了` : r.status === "clean" ? `「${n}」没有没传的改动` : r.status === "offline" ? "云端现在连不上，没处理"
        : r.status === "cancelled" ? "没处理：两边都没动" : r.status === "no-local" ? `这台设备上没有「${n}」` : `「${n}」没处理成（${"reason" in r && r.reason ? r.reason : r.status}）`;
      return { tookCloud: false, said };
    },
    show: () => { void openPage(); },
  };

  /** 新程序的 .catsup（同步库里登记成 zip 包的那一行）才有封面；老的 .glb、.catsupproject 没有。 */
  const isPackage = (identifier: string): boolean => identifier.toLowerCase().endsWith(DOC_EXT.toLowerCase());
  /** 加密件外壳末尾那一格封面的密文（不解密）。没有 = null。 */
  async function sealedPeek(identifier: string, source: "local" | "cloud"): Promise<Blob | null> {
    if (!isPackage(identifier)) return null;
    return requireLibrary().zip(identifier, { mode: "existing" }).getPeek({ bytesLength: GALLERY_SEALED_PEEK_BYTES, zipEntry: "thumbnail.jpg", source });
  }
  /** 加、解密之后：这一张卡的缩略图作废（加密的不出图），图库重画。 */
  function afterCrypt(identifier: string): void {
    void gallery?.thumbs?.invalidate(identifier).catch((e) => funnel(e, "log"));
    gallery?.handle.refresh();
  }
  /** 解锁变了（同步库叫）：告诉文档的生命周期（它订的那一个）。 */
  let unlockWatcher: (() => void) | null = null, unwatchUnlocks: (() => void) | null = null;
  function watchUnlocks(): void {
    unwatchUnlocks?.();
    const store = library();
    unwatchUnlocks = store?.files.lockByDefault ? store.files.watchUnlocks(() => unlockWatcher?.()) : null;
  }

  // ---------- 图库页 ----------
  const fullEl = $("galleryFull"), mountEl = $("galleryMount"), homeBar = $("galleryHomeBar"), homeBarText = $("galleryHomeBarText");
  const btnConnect = $<HTMLButtonElement>("galleryConnect"), btnPickFolder = $<HTMLButtonElement>("galleryPickFolder"), btnRegrant = $<HTMLButtonElement>("galleryRegrant");
  const btnCloud = $<HTMLButtonElement>("galleryCloudBtn"), btnRefresh = $<HTMLButtonElement>("galleryRefreshBtn"), btnTrash = $<HTMLButtonElement>("galleryTrashBtn"), trashBar = $("galleryTrashBar");
  let gallery: Gallery | null = null;
  const isOpen = (): boolean => !fullEl.hidden;
  inputGate.face({ kind: "face", label: "图库", rank: 30, up: isOpen, esc: () => { closePage(); return true; } });   // 不写 root：图库的菜单带和通知在它自己的 DOM 外面，门口不吞

  function ensureGallery(): Gallery {
    if (gallery) return gallery;
    const doc: GalleryDocHost = {
      open: async (item: GItem) => { const out = await life().openFromLibrary(item.identifier); if (out?.k === "opened") closePage(); },
      renameActive: async () => { await life().rename(); const s = life().state(); return s.home === "library" ? activeIdentifier() : null; },
      setIdentifier: (identifier) => { const from = activeIdentifier(); if (from !== null) life().libraryMoved(from, identifier); },
      // 图库包 0.8.1 起不叫 push（「推送到云端」不在词汇表上；没同步好的行走同步库的 resolve）。真被叫到就抛，不静默
      push: async (item: GItem) => { throw new Error(`gallery push(${item.identifier}) is not a sync verb (use resolve)`); },
      unload: async (item: GItem) => { await requireLibrary().file(item.identifier, { mode: "existing" }).offload(); },
      exit: async () => { await life().libraryFlush(); },
      flush: async () => { await life().libraryFlush(); },   // 图库包「存一版」之前：开着的那一份只落本机，不关、不传（0.9.1）
      dropCheckpoint: () => {},
    };
    const galleryDeps: CreateGalleryDeps = {
      vue: Vue as unknown as VueRuntime,
      store: () => library() as unknown as (VerbStore & DataFaceStore) | null,
      doc,
      host: {
        signedIn: () => libraryKind() === "folder" || auth.isSignedIn(),
        online: () => (libraryKind() === "folder" ? folderOnline() : cloudOnline()),
        activeIdentifier,
        confirm: (title, msg) => openConfirmSheet(title, msg),
        input: (title, def, opts) => openInputSheet(title, { defaultValue: def, ...(opts?.placeholder ? { placeholder: opts.placeholder } : {}) }),
        chooseFolder: (title, msg, options) => openChoiceSheet<string>(title, msg, options.map((o) => ({ label: o.label, value: o.value }))),
        status: (msg, isError) => showNotice({ id: "gallery-status", level: isError ? "error" : "info", text: msg }),
        busy: (label, fn) => withBusy(label, fn),
      },
      ui: { iconHtml: (name, opts) => iconHtml(name as never, opts), tilePlaceholderHtml: () => iconHtml("object" as never) },
      policy: {
        isImage: () => false,
        // 卡片的缩略图（上岸表第 140 件后一半）：包的尾巴上那一张。null = 确定没有（进缓存）；抛 = 不知道（不进缓存，纯云端的显示云朵）
        thumbs: {
          kinds: ["glb"],   // 同步库的种类表里新老 .catsup 都标 glb（老程序那一行，身份不变）；老程序的 glb 容器读不出 zip = 没有缩略图
          dbName: THUMB_DB_NAME,
          galleryId: () => libraryId(),
          fetch: async (identifier, source) => {
            const f = requireLibrary().file(identifier, { mode: "existing" });
            // 加密的 = 外壳末尾那一格封面的密文（同步库取，不解密）：图库包认出是密文封面，记着口令就解这一小格出图，没有口令画锁（同画画）
            if (await f.isEncrypted()) return sealedPeek(identifier, source);
            // 本机有 = 整份本机那一份（Blob，只读尾巴上的目录和那一张）；只看云端、纯云端 = 从头拉不超过上限的一段，不落本机；拉满了 = 可能没拉全，不知道
            let whole: Blob | null;
            if (source === "local" && (await f.isKeptOffline())) whole = await f.open();
            else {
              whole = await f.getHead({ bytesLength: GALLERY_THUMB_CLOUD_MAX_BYTES, source });
              if (whole && whole.size >= GALLERY_THUMB_CLOUD_MAX_BYTES) throw new Error("thumbnail: the cloud-only model is larger than the thumbnail fetch limit");
            }
            if (!whole) throw new Error("thumbnail: the model is not on this device and the cloud gave nothing");
            const t = await packageThumbnailOf(whole, streamZipCodec);
            return t ? new Blob([t.bytes as unknown as BlobPart], { type: t.type }) : null;
          },
        },
      },
      tile: { aspect: 1, layout: "cards" },
      folderMemory: { get: () => deviceKvGet(KV_FOLDER) ?? "", set: (p) => deviceKvSet(KV_FOLDER, p || null) },
      isGalleryVisible: isOpen,
      reportError: (e, level) => reportError(e, level ?? "error"),
      reloadApp: () => location.reload(),
      text: { lang: "zh" as never, t: (key) => (key === "gal.empty.none" ? "还没有模型。回到编辑器里做一点东西，它会自己存进这里。" : undefined) },
      deviceKv: { get: deviceKvGet, set: deviceKvSet },
      // 加密件（上岸表第 139 件）：卡片上的锁、卡片菜单里的加密 / 解除、开加密件先问口令。
      //   封面（2026-12-11）：本机的 = 取外壳末尾的密文封面、用记着的口令解；纯云端的 = 卡片的 fetch 拉来的密文封面，解它。没口令 = null（图库包画锁，不弹框）
      encryption: {
        isUnlocked, onLockChange: (cb) => { onLockChange(cb); },
        isEncryptedPeekBlob: (b) => appEncryption.isEncryptedPeekBlob(b),
        localPeekThumb: async (id) => { const p = await sealedPeek(id, "local"); return p ? requireLibrary().zip(id, { mode: "existing" }).decryptPeek(p) : null; },
        decryptCloudPeekThumb: async (id, encBlob) => (isPackage(id) ? requireLibrary().zip(id, { mode: "existing" }).decryptPeek(encBlob) : null),
        isEncrypted: (id) => requireLibrary().file(id, { mode: "existing" }).isEncrypted(),
        ensureUnlocked: (id) => ensureUnlocked(id, (pw) => requireLibrary().file(id, { mode: "existing" }).verifyPassword(pw)),
        ensureNewPassword, isFreshPasswordSetup, rollbackFreshPassword,
        setPassword: (pw) => setPassword(pw),
      },
    };
    gallery = createGallery(mountEl, galleryDeps);
    return gallery;
  }
  /** 开着的是图库里的哪一份（不是图库里的 = null）。 */
  let activeId: string | null = null;
  const activeIdentifier = (): string | null => activeId;
  const depsActive = deps.active;
  deps.active = (identifier) => { activeId = identifier; depsActive(identifier); };

  /** 图库页顶上那一条：没有家、没登录、文件夹的权限掉了时说清楚，给出口。 */
  function paintHomeBar(): void {
    const kind = libraryKind();
    $("galleryExportAll").hidden = true; $("galleryPutBack").hidden = true; $("galleryMenuBtn").hidden = true;
    const show = (text: string, b: { connect?: string; pick?: string; regrant?: boolean }): void => {
      homeBar.hidden = false; homeBarText.textContent = text;
      btnConnect.hidden = !b.connect; if (b.connect) btnConnect.textContent = b.connect;
      btnPickFolder.hidden = !b.pick; if (b.pick) btnPickFolder.textContent = b.pick;
      btnRegrant.hidden = !b.regrant;
    };
    if (kind === "none") {
      if (!cloudAllowed && !folderAllowed) show(pol.cloud || pol.folderGallery ? "这个浏览器里用不了图库（不能登录网盘，也选不了文件夹）。存 = 存成文件 / 下载。" : `图库要在官网用：${SITE_URL}。这里存 = 存成文件 / 下载。`, {});
      else show("图库要有一个家：登录网盘，或者选一个本地文件夹。没有家的时候存 = 存成文件 / 下载。", { ...(cloudAllowed ? { connect: "登录网盘" } : {}), ...(folderAllowed ? { pick: "选一个文件夹当图库" } : {}) });
    } else if (kind === "cloud" && !auth.isSignedIn()) show("网盘没登录：这台设备上的模型看得到；改了先留在这台设备上，登录之后再传。", { connect: "登录网盘" });
    else if (kind === "folder" && !folderOnline()) show(`文件夹「${folderLabel() ?? ""}」的权限要重新给一次：给之前改动先留在这台设备上。`, { regrant: true });
    else homeBar.hidden = true;
    mountEl.hidden = kind === "none";
    btnRefresh.hidden = kind === "none"; btnTrash.hidden = kind === "none";
    btnCloud.hidden = !(cloudAllowed || kind !== "none");
    btnCloud.dataset.cloudState = kind === "folder" ? "folder" : auth.isSignedIn() ? (cloudOnline() ? "in" : "offline") : "out";
    btnCloud.title = kind === "folder" ? `图库在文件夹「${folderLabel() ?? ""}」里` : auth.isSignedIn() ? "网盘：已登录" : "网盘：没登录";
  }
  async function openPage(attention = false): Promise<void> {
    if (libraryKind() !== "none") {
      await life().libraryFlush().catch((e) => funnel(e, "log"));
      const g = ensureGallery();
      const dir = deviceKvGet(KV_FOLDER) ?? "";
      if (dir !== g.handle.getFolder()) g.handle.setFolder(dir);
      g.handle.setView("files");
      g.handle.setAttentionOnly(attention);
      g.handle.refresh();
    }
    trashBar.hidden = true;
    fullEl.hidden = false; fullEl.setAttribute("aria-hidden", "false");
    document.body.dataset.mode = "gallery";
    paintHomeBar();
  }
  function closePage(): void {
    if (fullEl.hidden) return;
    fullEl.hidden = true; fullEl.setAttribute("aria-hidden", "true");
    delete document.body.dataset.mode;
    // 卡片菜单里给开着的那一份加、解了密：文档的生命周期跟着改
    const id = activeId;
    if (id && library()) void requireLibrary().file(id, { mode: "existing" }).isEncrypted().then((v) => life().libraryCrypt(id, v)).catch((e) => funnel(e, "log"));
  }
  const repaint = (): void => { if (isOpen()) { paintHomeBar(); gallery?.handle.refresh(); } };

  /** 登录网盘：在点击的同步栈里起跳（会离开这一页）。 */
  function signIn(): void {
    if (!cloudAllowed) { showNotice({ level: "warning", text: `网盘要在官网用：${SITE_URL}` }); return; }
    note("auth", `sign-in click: library=${libraryKind()} online=${String(browserOnline())}`);
    if (libraryKind() === "folder") { showNotice({ level: "warning", text: "现在的图库在本地文件夹里。要换成网盘，先在图库页的云朵钮里选「不再用这个文件夹」。" }); return; }
    try { const fresh = libraryKind() === "none"; attachCloud(); if (fresh) wired(); } catch (e) { funnel(e, "error"); return; }
    deviceKvSet(KV_ATTACHED, "1");
    void requestStoragePersistence().catch(() => {});   // 挂上图库的这一下手势：请浏览器别随手清这一份本机的库
    void life().shadowFlush().catch(() => {}); void life().libraryFlush().catch(() => {});   // 要离开这一页：没存的先拍一帧
    auth.signIn({ prompt: "select_account" }).catch((e) => { note("auth", "signIn rejected (still on page)"); funnel(e, "error"); gate.reshowBlocked(); });
  }
  /** 选一个本地文件夹当图库（选文件夹的框要在点击里开）：记到名册、刷新。 */
  function pickFolder(): void {
    void pickFolderEntry().then(async (entry) => {
      if (!entry) return;
      await rememberFolderHome(entry);
      await life().shadowFlush().catch(() => {});
      location.reload();
    }).catch((e) => funnel(e, "error"));
  }
  btnConnect.addEventListener("click", signIn);
  btnPickFolder.addEventListener("click", pickFolder);
  btnRegrant.addEventListener("click", () => { void regrantFolder(); });
  $("galleryBack").addEventListener("click", closePage);
  $("galleryNew").addEventListener("click", () => { void life().newDocument().then(closePage); });
  btnRefresh.addEventListener("click", () => { gallery?.handle.refresh(); void afterReachable("refresh"); });
  btnTrash.addEventListener("click", () => { ensureGallery().handle.setView("trash"); trashBar.hidden = false; });
  $("galleryTrashBack").addEventListener("click", () => { gallery?.handle.setView("files"); trashBar.hidden = true; });
  btnCloud.addEventListener("click", () => { void cloudMenu(); });
  async function cloudMenu(): Promise<void> {
    const kind = libraryKind();
    if (kind === "folder") {
      const v = await openChoiceSheet<"backup" | "forget">(`图库在文件夹「${folderLabel() ?? ""}」里`, "不再用这个文件夹 = 下次开机不挂它；文件夹里的文件一个字节不动，以后再选同一个文件夹就接着用。", [{ label: "备份箱", value: "backup" }, { label: "不再用这个文件夹", value: "forget", danger: true }]);
      if (v === "backup") { ensureGallery().handle.setView("backup"); trashBar.hidden = false; }
      if (v === "forget") { await forgetFolderHome(); await life().libraryFlush().catch(() => {}); location.reload(); }
      return;
    }
    if (!auth.isSignedIn()) {
      const v = await openChoiceSheet<"in" | "folder">("网盘：没登录", "登录之后，模型存进网盘里这个 app 自己的文件夹，别的设备打得开。", [{ label: "登录网盘", value: "in", primary: true, onPick: signIn }, ...(folderAllowed && kind === "none" ? [{ label: "选一个文件夹当图库", value: "folder" as const, onPick: pickFolder }] : [])]);
      void v; return;
    }
    const v = await openChoiceSheet<"backup" | "out">("网盘：已登录", "退出登录 = 这台设备不再往网盘传；这台设备上的那一份留着。", [{ label: "备份箱", value: "backup" }, { label: "退出登录", value: "out", danger: true }]);
    if (v === "backup") { ensureGallery().handle.setView("backup"); trashBar.hidden = false; }
    if (v === "out") {
      // 退出登录 = 拆库（照老程序和写歌的做法）：这台设备上的那一份留着；没有没传的 = 下次开机不再挂网盘（没有家 = 文件模式），有没传的 = 照旧挂着、看得到。
      await life().libraryFlush().catch(() => {});
      const left = await (library()?.files.dirty.count().catch(() => 1) ?? Promise.resolve(0));
      await auth.signOut().catch((e) => funnel(e, "error"));
      if (left <= 0) deviceKvSet(KV_ATTACHED, null);
      if (life().state().dirty) life().libraryGone(null);   // 手上的没落进本机：变成一份还没有家的，拍一帧崩溃影子，刷新之后问恢复
      await life().shadowFlush().catch(() => {});
      location.reload();
    }
  }
  async function regrantFolder(): Promise<void> {
    const entry = folderEntry;
    if (!entry) return;
    const ok = await ensureFolderPermission(entry, { request: true });
    setFolderOnline(ok);
    closeNotice("folder-permission");
    repaint(); life().libraryAttached();
    if (ok) void afterReachable("folder");
  }

  // ---------- 登录、闸门 ----------
  let authInited = false, accountExpected = false;
  const noteInit = (st: { signedIn: boolean; probing?: boolean }): void => { authInited = true; accountExpected = st.signedIn || !!st.probing; note("auth", `init signedIn=${st.signedIn} probing=${!!st.probing}`); };
  async function renewSilently(): Promise<RenewResult> {
    if (auth.isSignedIn()) return { kind: "ok" };
    if (!authInited) { const st = await auth.initAuth(); noteInit(st); if (st.signedIn) return { kind: "ok" }; }
    if (!accountExpected) return { kind: "no-account" };
    takeRenewFailureCode();
    const ok = await auth.retrySilentSignIn();
    const code = ok ? null : takeRenewFailureCode();
    note("auth", `silent renew → ${ok ? "ok" : "failed"}${code ? " code=" + code : ""}`);
    return ok ? { kind: "ok" } : { kind: "failed", code };
  }
  let gateCover: GateHandle<string> | null = null;
  function showGateCover(view: Parameters<typeof openSyncGate<string>>[0], onPick: (v: string) => void): void {
    gateCover?.close();
    const h = openSyncGate<string>(view);
    gateCover = h;
    void h.result.then((v) => { if (gateCover === h) gateCover = null; if (v != null) onPick(v); });
  }
  let barPainting = false;
  function paintOfflineBar(): void {
    if (!isUserOffline() || barPainting) return;
    barPainting = true;
    void (library()?.files.dirty.count().catch(() => 0) ?? Promise.resolve(0)).then((n) => {
      barPainting = false;
      if (!isUserOffline()) return;
      showNotice({ id: OFFLINE_BAR_ID, level: "info", timeoutMs: null, text: GATE_COPY.bar(n), actions: [{ label: GATE_COPY.barOpenList, onClick: () => { void openPage(true); } }] });
    });
  }
  const gate = new CloudGate({
    attached: () => libraryKind() === "cloud",   // 文件夹这一个家和网盘无关：不闸
    browserOnline,
    renew: renewSilently,
    check: async (g) => { gateGuard = g; try { await life().libraryRefresh(); } finally { gateGuard = null; } },
    signInInteractive: signIn,
    ui: {
      showChecking: (onEscape) => showGateCover({ title: GATE_COPY.checkingTitle, showSpinner: true, actions: [{ label: GATE_COPY.escape, value: "escape" }] }, () => onEscape()),
      showBlocked: (reason, h) => showGateCover({ title: GATE_COPY.blockedTitle, message: GATE_COPY.reason[reason], actions: [{ label: GATE_COPY.signIn, value: "signin", primary: true, onPick: () => h.signIn() }, { label: GATE_COPY.offline, value: "offline" }] }, (v) => {
        if (v === "offline") { h.offline(); return; }
        gate.reshowBlocked();   // 重新登录在点击里起跳了；没跳走（没网、被拒）= 回到这一张
      }),
      hide: () => { gateCover?.close(); gateCover = null; },
    },
    bar: {
      show: paintOfflineBar,
      reconnecting: () => showNotice({ id: OFFLINE_BAR_ID, level: "info", timeoutMs: null, text: GATE_COPY.barReconnecting }),
      hide: () => closeNotice(OFFLINE_BAR_ID),
    },
    setUserOffline,
    userOffline: isUserOffline,
    reachable: cloudReachable,
    pageVisible: () => document.visibilityState !== "hidden",
    catchUp: async () => { await life().libraryFlush().catch((e) => funnel(e, "log")); await afterReachable("online"); },
    afterPass: () => { void afterReachable("signin"); },
    note: (m) => note("auth", m),
  });
  conflictGate.escapeProbe = () => gate.escapeProbe();
  conflictGate.onFace = () => gate.pauseHardTimer();
  conflictGate.onDeferred = (name) => {
    showNotice({ id: CONFLICT_ID, level: "warning", timeoutMs: null, text: `「${bareName(name)}」自动保存时撞上了云端的新版本：改动留在这台设备上，没有传、也没有盖掉云端的。`,
      actions: [{ label: "处理…", primary: true, onClick: () => { void life().libraryResolve(); } }] });
  };

  // ---------- 回来（登录好了、网回来了、文件夹的权限回来了）：没传的怎么办（规则书第 15 条） ----------
  let returning = false;
  async function afterReachable(reason: string): Promise<void> {
    const store = library();
    if (!store || returning || !canPushNow() || gate.isRunning()) return;
    returning = true;
    try {
      repaint();
      if (reason !== "signin") await life().libraryRefresh();   // 闸门放行的那一下已经问过云端
      const files = store.files;
      const count = (): Promise<number> => files.dirty.count().catch((e) => { funnel(e, "log"); return 0; });
      const dirty = await count();
      if (dirty <= 0) { closeNotice(UNSYNCED_ID); return; }
      let never = new Set<string>();
      if (libraryKind() === "cloud") {   // 文件夹：东西本来就往自己的文件夹写，没有「第一次放进某个账号」，都算续传
        try { never = neverUploadedIds((await walkLibrary((d) => snapshotFolderOnce((f, cb) => files.watchFolder(f, cb as never), d))).files); }
        catch (e) { funnel(e, "log"); return; }
        if (!consented) for (const id of never) held.add(id);
      }
      const inList = (n: number): void => { showNotice({ id: UNSYNCED_ID, level: "info", timeoutMs: null, text: `${n} 份没传上去，在图库的「要处理」里`, actions: [{ label: "去处理", onClick: () => { closeNotice(UNSYNCED_ID); void openPage(true); } }] }); };
      const plan = planReturn({ dirty, neverUploaded: never.size, consented, saidLater });
      note("sync", `back after ${reason}: ${JSON.stringify(plan)}`);
      if (plan.kind === "none") return;
      if (plan.kind === "list") { inList(plan.total); return; }
      if (plan.kind === "ask") {
        const v = await lockSyncGate<"now" | "later">({
          title: `有 ${plan.neverUploaded} 份只在这台设备，现在传上去？`,
          message: "别的设备改过的不会被盖掉，会留给你选。",
          actions: [{ label: "现在传", value: "now", primary: true }, { label: "稍后", value: "later" }],
          escValue: "later",
        });
        note("sync", `push ask → ${v ?? "closed"}`);
        if (v !== "now") { saidLater = true; inList(await count()); return; }
        consented = true; held.clear();
      }
      const r = await files.dirty.pushAll().catch((e) => { funnel(e, "warning"); return null; });   // 自动续传：每个文件带 If-Match，撞上云端的留在本机、不弹面、不覆盖
      const left = await count();
      note("sync", `pushAll: pushed=${r?.pushed ?? "-"} failed=${r?.failed.length ?? "-"} left=${left}`);
      gallery?.handle.refresh();
      if (left <= 0) { closeNotice(UNSYNCED_ID); if (plan.kind === "ask") showNotice({ level: "info", text: `${r?.pushed ?? plan.neverUploaded} 份都传上去了` }); }
      else {
        const names = (r?.failed ?? []).slice(0, 3).map(bareName).join("、");
        showNotice({ id: UNSYNCED_ID, level: "warning", timeoutMs: null, text: `传上去 ${r?.pushed ?? 0} 份，还有 ${left} 份没传成${names ? `（${names}${left > 3 ? " 等" : ""}）` : ""}：别的设备改过的要你选，网络问题的之后再试。`,
          actions: [{ label: "去处理", onClick: () => { closeNotice(UNSYNCED_ID); void openPage(true); } }] });
      }
    } catch (e) { funnel(e, "warning"); }
    finally { returning = false; }
  }

  /** 同步库刚建好：身份改了（图库里改名、挪夹，或者家自己改名）= 压着不传的名单和开着的那一份跟着换。身份的事只听同步库这一个入口。 */
  function wired(): void {
    requireLibrary().files.onRenamed((from, to) => { if (held.delete(from)) held.add(to); lifecycle?.libraryMoved(from, to); });
    watchUnlocks();
  }
  /** 挂上图库之后（开机）：试记着的口令，再照上次记下的打开图库里的那一份（开着的还是那一份一笔没动的新文档才开）。 */
  async function reopenLast(): Promise<void> {
    await restorePasswordAtBoot();
    const last = deviceKvGet(KV_LAST_OPEN);
    if (last) await life().reopenLast(last).catch((e) => funnel(e, "warning"));
  }
  // ---------- 开机 ----------
  let folderEntry: Awaited<ReturnType<typeof bootFolderEntry>> = null;
  async function boot(): Promise<void> {
    const oauthReturn = /[#&?](code|error|state)=/.test(location.hash);
    if (pol.folderGallery) folderEntry = await bootFolderEntry((e) => funnel(e, "log"));
    if (folderEntry) {
      const granted = await ensureFolderPermission(folderEntry, { request: false });
      attachFolder(folderEntry, granted); wired();
      life().libraryAttached();
      await reopenLast();
      if (granted) void afterReachable("folder");
      else showNotice({ id: "folder-permission", level: "warning", timeoutMs: null, text: `图库的文件夹「${folderLabel() ?? ""}」要重新给一次权限。给之前改动先留在这台设备上。`, actions: [{ label: "重新授权", primary: true, onClick: () => { void regrantFolder(); } }] });
      return;
    }
    if (!cloudAllowed || !(deviceKvGet(KV_ATTACHED) === "1" || oauthReturn)) return;   // 从没挂过图库：不建库、不载登录的脚本
    attachCloud(); wired();
    deviceKvSet(KV_ATTACHED, "1");
    life().libraryAttached();
    await reopenLast();   // 先摆出本机的那一份，再进闸门（闸门问云端时快进它）
    const out = await gate.run("boot");
    note("auth", `boot gate → ${out}`);
    if (out === "no-login") repaint();
  }
  function start(l: DocumentLifecycle): void {
    lifecycle = l;
    void boot().catch((e) => funnel(e, "warning"));
    auth.onAuthChanged((st) => {
      note("auth", `changed signedIn=${st.signedIn} reason=${st.reason ?? "-"}`);
      if (st.signedIn) { authInited = true; accountExpected = true; } else if (st.reason === "signOut") accountExpected = false;
      repaint(); l.libraryAttached();
      if (st.signedIn) { gate.onCloudMaybeBack(); if (!gate.isRunning() && !isUserOffline()) void afterReachable("signin"); }
    });
    window.addEventListener("online", () => { gate.onCloudMaybeBack(); if (!gate.isRunning() && !isUserOffline()) void afterReachable("online"); });
    const wake = (why: string): void => {
      if (libraryKind() === "cloud") void gate.run("wake").then((o) => { if (o !== "no-gate" && o !== "recent") note("auth", `wake (${why}) → ${o}`); }).catch((e) => funnel(e, "warning"));
      else if (libraryKind() === "folder" && folderEntry) void ensureFolderPermission(folderEntry, { request: false }).then((ok) => { if (ok !== folderOnline()) { setFolderOnline(ok); repaint(); if (ok) void afterReachable("folder"); } });
    };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void l.libraryFlush(); else wake("visible"); });
    window.addEventListener("pageshow", (e) => { if (e.persisted) wake("pageshow"); });
    window.setInterval(() => { void l.libraryTick(); }, 1000);
    window.setInterval(() => { if (document.visibilityState !== "hidden" && canPushNow() && !gate.isRunning()) void l.libraryRefresh(); }, FOREGROUND_POLL_MS);
  }
  return { deps, start };
}
