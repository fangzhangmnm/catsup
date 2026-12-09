// src/app/library-store-ui.ts —— 递给同步库的界面包（busy、文案、冲突面、报错、离线逃生口）。新程序的一份。
// created 2026-12-09 by Claude Fable 5.2（上岸表第 137 件「接库」）。形状照家族的同名文件（pwa-cloud-store skill §2）；冲突面的词汇表和措辞是家族统一的（2026-10-16 user 定）：
//   · 冲突必须给人看：真的面，不替人回答。三个词 = 云端覆盖本地 / 本地覆盖云端 / 取消；主按钮 = 云端覆盖本地。
//     措辞按云端那一侧的状态分四条；「会留底」那一句只在云端有别的版本、云端没变时说（云端没有这一份时选「云端覆盖本地」= 本机这一份进回收站，不是备份箱）。
//   · 自动保存撞上云端的新版本不弹面（user 2026-10-26「不弹模态，横幅 + 钮」）：交回同步库自己的默认值 cancel（两边一个字节不动），
//     另外说一条不会自己收的通知，上面一颗「处理…」= 人主动叫出同步库的面（conflictGate.onDeferred，由 src/app/library.ts 接到文档的生命周期）。
//   · 后台的节律（传、改名、拉、核对云端）不上全屏的罩子，走通知；人做的动作（回收站、建夹、删夹）才罩。
import type { StoreUI, StoreTextKey, StoreTextParams, ResolveChoice } from "./library-store.ts";
import { withBusy, openConfirmSheet, openGateChoiceSheet } from "./ui/sheets.ts";
import { showNotice, type NoticeHandle } from "./ui/notice.ts";
import { reportError } from "./error-funnel.ts";
import { note } from "./debug-log.ts";
import { bareName } from "./doc-names.ts";
import { noteRenewFailureLine } from "./cloud-gate.ts";

const STORE_TEXT: Record<StoreTextKey, (p?: StoreTextParams) => string> = {
  "sync.pushing": () => "正在同步到云端…",
  "file.renaming": (p) => `正在改名 ${p?.name ?? ""}…`,
  "file.uploading": (p) => `正在上传 ${p?.name ?? ""}…`,
  "file.pulling": (p) => `正在从云端拉取 ${p?.name ?? ""}…`,
  "cloud.checking": () => "正在检查云端…",
  "file.deleting": (p) => `正在删除 ${p?.name ?? ""}…`,
  "trash.restoring": () => "正在从回收站恢复…",
  "trash.purging": () => "正在彻底删除…",
  "trash.emptyTrash": () => "正在清空回收站…",
  "trash.emptyBackups": () => "正在清空备份箱…",
  "file.encrypting": () => "正在加密…",
  "file.decrypting": () => "正在解密…",
  "file.rekeying": () => "正在换密码…",
  "file.reuploading": () => "正在重新上传…",
  "folder.creating": () => "正在新建文件夹…",
  "folder.deleting": () => "正在删除文件夹…",
};

const QUIET_KEYS = new Set<StoreTextKey>(["sync.pushing", "file.renaming", "file.pulling", "cloud.checking"]);
let quietDepth = 0;
let quietNotice: NoticeHandle | null = null;
async function quietBusy<T>(label: string, fn: () => Promise<T>): Promise<T> {
  quietDepth++;
  quietNotice = showNotice({ id: "store-quiet-busy", level: "info", text: label, timeoutMs: null });
  try { return await fn(); }
  finally { quietDepth--; if (quietDepth <= 0) { quietDepth = 0; quietNotice?.close(); quietNotice = null; } }
}

const KEPT_SAFE = "被替换的版本会自动留底，不会丢失。";

/** 冲突面和 app 之间的几根线（由 src/app/library.ts 接）。 */
export const conflictGate = {
  /** 现在这一下存是自动保存。 */
  implicit: false,
  /** 自动保存撞上了云端的新版本，没弹面：app 说一句、给一颗「处理…」。 */
  onDeferred: null as ((name: string) => void) | null,
  /** 面弹出来了：人在看着，闸门的硬超时别打断。 */
  onFace: null as (() => void) | null,
  /** 闸门这一轮的逃生信号（罩子上的「先离线用」）；不在闸门里 = null。 */
  escapeProbe: null as (() => Promise<void> | null) | null,
};

export const storeUI: StoreUI = {
  busy: (label, fn, key) => (key && QUIET_KEYS.has(key) ? quietBusy(label, fn) : withBusy(label, fn)),
  text: (key: StoreTextKey, params?: StoreTextParams): string | undefined => STORE_TEXT[key]?.(params),

  resolveRenameOld: async ({ oldName, newName, reason }: { oldName: string; newName: string; reason: "diverged" | "unknown-lineage" }): Promise<"trash" | "keep" | "cancel"> => {
    const from = bareName(oldName), to = bareName(newName);
    note("store", `rename-old ask reason=${reason} ${from} → ${to}`);
    const why = reason === "diverged" ? `云端的「${from}」被别的设备改过、这台的改动还没传上去。` : "这台不知道自己这份是从云端哪一版改出来的。";
    const c = await openGateChoiceSheet<"trash" | "keep" | "cancel">(`「${from}」云端那份和这台的对不上`,
      `${why}新名字「${to}」会传上去；云端那份旧的要搬进回收站（能恢复），还是留着（两份都在）？取消 = 不改名，什么都不动。`,
      [{ label: "搬走旧的（进回收站）", value: "trash", primary: true }, { label: "留着旧的", value: "keep" }, { label: "取消", value: "cancel" }]);
    note("store", `rename-old → ${c ?? "cancel"}`);
    return c ?? "cancel";
  },
  resolveConflict: async ({ name, occasion, cloudState }): Promise<ResolveChoice> => {
    const n = bareName(name);
    note("store", `conflict occasion=${occasion} cloudState=${cloudState ?? "-"} name=${n}`);
    if (occasion === "push" && conflictGate.implicit) {
      note("store", "conflict deferred (autosave) → notice with a resolve button");
      conflictGate.onDeferred?.(name);
      return "cancel";
    }
    conflictGate.onFace?.();
    let choice: ResolveChoice | null;
    if (occasion === "open") {
      // 打开时两个按钮都不丢字节：打开本地 = 先开本机这份、存的时候再裁；云端覆盖本地 = 本机这份进备份箱、拉云端的
      choice = await openGateChoiceSheet<"cancel" | "takeCloud">("云端有新版本", `「${n}」本机还有未上传的改动。${KEPT_SAFE}`,
        [{ label: "打开本地", value: "cancel", primary: true }, { label: "云端覆盖本地", value: "takeCloud" }]);
    } else {
      const gone = cloudState === "absent" || cloudState === "never";
      const body = cloudState === "absent"
        ? `「${n}」在云端已经不在了（别的设备删了，或移进了回收站），本机还有一份没上传的。云端覆盖本地 = 跟着云端，本机这份移到回收站；本地覆盖云端 = 把本机的传回去。`
        : cloudState === "never"
          ? `「${n}」从没传到云端过。本地覆盖云端 = 第一次上传；云端覆盖本地 = 云端没有这份，本机这份移到回收站。`
          : cloudState === "unchanged"
            ? `「${n}」云端还是上次同步的那一版，本机有新改动没上传。${KEPT_SAFE}`
            : `「${n}」在云端和本机各有一版新改动。${KEPT_SAFE}`;
      choice = await openGateChoiceSheet<ResolveChoice>(gone ? "云端没有这份" : "云端有新版本", body,
        [{ label: "云端覆盖本地", value: "takeCloud", primary: true }, { label: "本地覆盖云端", value: "keepMine" }, { label: "取消", value: "cancel" }]);
    }
    note("store", `conflict resolved → ${choice ?? "cancel"}`);
    return choice ?? "cancel";
  },

  reportError: (err: unknown, level): void => {
    const msg = (err as { message?: string } | null)?.message ?? "";
    if (msg === "Not signed in") { reportError(err, "log"); return; }
    // 静默续签失败：库的诊断照旧进黑匣子，这里多记一行原因码给闸门用（只读库的日志行）
    const renew = noteRenewFailureLine(msg);
    if (renew) note("auth", `silent renewal failed where=${renew.where} code=${renew.code} sub=${renew.sub || "-"}`);
    // 登录回程裸的 server_error = 这个窗口登着多个微软身份（家族案卷 ai-docs/20260823-onedrive-new-consent-403-and-authority-mismatch.md §9.1）：原文进黑匣子，给人看处方
    if (msg.includes("handleRedirectPromise") && msg.includes("server_error")) {
      reportError(err, "log");
      showNotice({ id: "auth-server-error", level: "error", timeoutMs: null,
        text: "微软登录页把授权顶回来了（server_error）。这通常是浏览器会话状态：这个窗口登着多个微软身份。请开一个 InPrivate / 无痕窗口打开本页再登录，或清掉 login.live.com 的 cookie 后重试。" });
      return;
    }
    if ((err as { name?: string } | null)?.name === "CloudNetworkError") { reportError(err, "log"); reportError(new Error("云端暂时连不上（改动先留在这台设备上，稍后再传）"), level ?? "warning"); return; }
    reportError(err, level ?? "error");
  },

  onReplayStatus: ({ phase, name, done, total }): void => { note("store", `replay ${phase} ${name ? bareName(name) : ""} ${done ?? ""}/${total ?? ""}`); },
  confirmReplay: (count: number): Promise<boolean> => openConfirmSheet("补传到云端", `有 ${count} 个离线时保存的模型，现在同步到云端？`),

  offlineEscape: (): { probe: Promise<unknown>; settle: () => void } => {
    const gateProbe = conflictGate.escapeProbe?.();   // 闸门开着：同步库问云端和罩子上的「先离线用」赛跑，不另弹一条通知
    if (gateProbe) return { probe: gateProbe, settle: () => {} };
    let onSkip!: () => void;
    const probe = new Promise<unknown>((res) => { onSkip = () => res(undefined); });
    const h = showNotice({ id: "store-offline-escape", level: "info", text: "正在检查云端…", timeoutMs: null, actions: [{ label: "跳过，先开本机的", onClick: () => { note("store", "offline escape: user skipped cloud check"); onSkip(); } }] });
    return { probe, settle: () => h.close() };
  },
};
