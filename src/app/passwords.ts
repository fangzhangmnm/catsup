// src/app/passwords.ts —— 口令接到新程序的网页上（上岸表第 139 件「加密」，2026-12-09 Claude Opus 5.5）：问口令的面板、解锁的循环、设新口令、
//   在这台设备上记住、加密的容器怎么包和解（文档的生命周期的 SealPorts）、☰ 里「口令」那一段。
// 老程序的同一摊（src/app/unlock.ts、main.ts 里的那几段）不进编译、没转正，这里照它的规矩新写；转正的三个文件照旧是主人：
//   · 口令只在内存里、统一图库口令 + 个别文件自己的口令 = src/crypto-state.ts（政策；零 DOM）。
//   · 图库口令的验证器 = src/password-verifier.ts（存取面由 src/app/library-store.ts 接到同步库的 collection "app-state"）。
//   · 在这台设备上记住（最多 30 天）= src/remember-password.ts（本机的库 catsup-<guid>.remember 由 src/encryption.ts 的 passwordKeeper 建）。
// 规矩（照老程序，user 10-15、10-17、10-21 定的）：
//   · 整个图库一个口令；设过（验证器在）= 只许输入、校验，绝不再走「设新口令」（重装之后设错一个 = 两套口令并存）。
//   · 设新口令输两遍；第一次设的口令一份都没加密成 = 撤掉（验证器、内存一起）。
//   · 问口令的面板是真表单（密码管理器记得住）；「在这台设备上记住」的勾只出现在问统一口令的最后一个面板上，默认不勾。
//   · 弹面板的都不在忙的遮罩里（遮罩盖住面板 = 死锁）。
// 加密的容器（硬盘上的、下载、导出、崩溃影子）：文件名去掉末尾的 .zip 当钥匙——同一个文件打开时验过的口令，包的时候还用它（不悄悄换成别的口令）。
import { getPassword, isUnlocked, lock as lockPasswords, onLockChange, onPasswordVerified, promptPassword, setPassword, setPasswordPrompt, type PromptOpts } from "../crypto-state.ts";
import { checkVerifier, clearVerifier, createVerifier, hasVerifier } from "../password-verifier.ts";
import { forgetRemembered, onRememberChange, rememberAvailable, rememberChoice, rememberedUntil, restoreRemembered, setRememberChoice, wireRememberPassword } from "../remember-password.ts";
import { appEncryption, passwordKeeper } from "../encryption.ts";
import { assertSevenZip } from "../crypto/sevenzip.ts";
import { verifierReady } from "./library-store.ts";
import { openPasswordSheet } from "./ui/sheets.ts";
import { showNotice } from "./ui/notice.ts";
import { reportError } from "./error-funnel.ts";
import type { SealPorts } from "../systems/document-lifecycle/document-lifecycle.ts";

const MSG_ENTER = "输入图库口令。口令只在内存里，关页就忘；可以勾「在这台设备上记住」。";
const MSG_WRONG = "口令不对，再试一次";
const funnel = (e: unknown): void => reportError(e instanceof Error ? e : new Error(String(e)), "warning");
const dayText = (t: number): string => new Date(t).toLocaleDateString("zh-CN", { month: "long", day: "numeric" });
/** 加密的容器的钥匙：文件名去掉末尾的 .zip。 */
const keyOf = (fileName: string): string => fileName.replace(/\.zip$/i, "");
const u8 = async (b: Blob): Promise<Uint8Array> => new Uint8Array(await b.arrayBuffer());

let wired = false;
/** 开机叫一次：问口令的面板、在这台设备上记住。 */
export function wirePasswords(): void {
  if (wired) return;
  wired = true;
  setPasswordPrompt(async (o: PromptOpts) => {
    const offer = !!o.offerRemember && rememberAvailable();
    const r = await openPasswordSheet(o.title ?? "输入口令", { ...(o.message ? { message: o.message } : {}), ...(o.purpose ? { purpose: o.purpose } : {}), account: "catsup",
      ...(offer ? { checkbox: { label: "在这台设备上记住 30 天（能解锁这台设备的人就能打开你的加密模型）", checked: rememberChoice() } } : {}) });
    setRememberChoice(offer ? !!r?.checked : false);   // 不给勾的面板一律清掉勾态（流程里只有最后一个面板给勾）
    return r ? r.value : null;
  });
  wireRememberPassword({
    enabled: true,   // 三维同源的只有自己（itch、备用版各在自己的源上）
    keeper: passwordKeeper, hasVerifier, checkVerifier, setPassword: (pw) => setPassword(pw),
    onError: funnel,
    onRemembered: (until) => { showNotice({ level: "info", text: `这台设备会记住口令到 ${dayText(until)}（☰ 里「口令」那一段能忘记）` }); },
  });
}

/** 开机、挂上图库之后：试这台设备记着的口令（对了 = 不用再输；对不上 = 忘掉、说一句）。 */
export async function restorePasswordAtBoot(): Promise<void> {
  try {
    await verifierReady();
    const r = await restoreRemembered();
    if (r === "stale") showNotice({ level: "warning", text: "这台设备记着的口令对不上（别的设备改过？），已经忘掉；要用的时候再输一次" });
  } catch (e) { funnel(e); }
}

/** 用一个验法解锁：手上的口令先试，不对就问人（错了再问，取消 = false）。name = 这份文件（个别文件自己的口令记在它名下）。 */
export async function ensureUnlocked(name: string, verify: (pw: string) => Promise<boolean>, title = "解锁加密的模型"): Promise<boolean> {
  const cur = getPassword(name);
  if (cur && (await verify(cur))) return true;
  for (let attempt = 0; ; attempt++) {
    const pw = await promptPassword({ title, message: attempt > 0 ? MSG_WRONG : MSG_ENTER, offerRemember: getPassword(null) == null });   // 统一口令还空着 = 这次问的就是它，给勾
    if (pw == null) return false;
    if (await verify(pw)) {
      onPasswordVerified(name, pw);
      if (getPassword(null) === pw && !hasVerifier()) void createVerifier(pw);   // 老账号：真文件验过的统一口令回填验证器
      return true;
    }
  }
}

/** 这次要口令会不会走「设新的」：没解锁、也没有验证器。要在 ensureNewPassword 之前取。 */
export const isFreshPasswordSetup = (): boolean => !isUnlocked() && !hasVerifier();
/** 第一次设的口令一份都没加密成：验证器、内存一起撤掉。只在 isFreshPasswordSetup() 是真的时候叫。 */
export function rollbackFreshPassword(): void { clearVerifier(); setPassword(null); }
/** 要一个用来加密的口令：手上有 = 用它；验证器在 = 输入并校验；都没有 = 设新的（输两遍，设成了就落验证器）。null = 取消。 */
export async function ensureNewPassword(): Promise<string | null> {
  await verifierReady();
  if (isUnlocked()) return getPassword(null);
  if (hasVerifier()) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const pw = await promptPassword({ title: "输入图库口令", message: attempt > 0 ? MSG_WRONG : "图库已经设过口令（跟账号走）。输入原来的口令；忘了 = 内容永久找不回。", offerRemember: true });
      if (pw == null) return null;
      if ((await checkVerifier(pw)) === "ok") return pw;
    }
    return null;
  }
  for (let round = 0; round < 3; round++) {
    const p1 = await promptPassword({ title: "设置图库口令", message: round > 0 ? "两次输入不一样，重新设" : "整个图库共用这一个口令。忘了 = 内容永久找不回（没有任何后门）；太短的口令可以被暴力破解。加密的文件用 7-Zip 输这个口令也能打开。", purpose: "new" });
    if (p1 == null) return null;
    const p2 = await promptPassword({ title: "再输一遍", message: "两次要一样", offerRemember: true, purpose: "new" });   // 勾放在流程的最后一个面板
    if (p2 == null) return null;
    if (p1 === p2) { await createVerifier(p1); return p1; }
  }
  return null;
}

/** 文档的生命周期要的加密的容器的口（硬盘上的文件、下载、导出、崩溃影子；图库里的一份由同步库自己包）。 */
export const sealPorts: SealPorts = {
  isContainer: (bytes) => appEncryption.isEncryptedBlob(bytes),
  async open(bytes, fileName) {
    const key = keyOf(fileName), blob = new Blob([bytes as unknown as BlobPart]);
    let plain: Blob | null = null;
    const ok = await ensureUnlocked(key, async (pw) => { await assertSevenZip(); plain = await appEncryption.tryDecryptEncryptedBlob(blob, pw); return plain !== null; }, "打开加密的文件");
    return ok && plain ? u8(plain) : null;
  },
  async pack(plain, fileName) {
    const key = keyOf(fileName), pw = getPassword(key);
    if (!pw) return null;
    return u8(await appEncryption.packContainer({ dataBytes: plain, fileName: key, ext: "catsup", password: pw }));
  },
  has: (name) => getPassword(keyOf(name)) != null,
  async ensure() {
    if (isUnlocked()) return true;
    const pw = await ensureNewPassword();
    if (pw == null) return false;
    setPassword(pw);
    return true;
  },
  async begin() {
    await verifierReady();
    const fresh = isFreshPasswordSetup();   // 这一次会设新口令：一份都没加密成就撤掉
    const pw = await ensureNewPassword();
    if (pw == null) return null;
    setPassword(pw);   // 同步库加密时不问人，口令要先在内存里
    return { done(used: boolean) { if (fresh && !used) rollbackFreshPassword(); } };
  },
};
/** 手上有没有这一份的口令（不问人）。 */
export const hasPasswordFor = (name: string): boolean => getPassword(name) != null;

// ---------- ☰ 里「口令」那一段 ----------
const PW_LOCK = "page.passwordLock", PW_FORGET = "page.passwordForget";
let menuVersion = 0;
onLockChange(() => { menuVersion++; });
onRememberChange(() => { menuVersion++; });
/** ☰ 里的项：手上有口令 = 「忘掉口令」；这台设备记着 = 「忘记这台设备记着的口令」。 */
export function passwordMenuItems(): readonly { id: string; label: string; icon?: string; hint?: string; sectionBefore?: string }[] {
  const out: { id: string; label: string; icon?: string; hint?: string; sectionBefore?: string }[] = [];
  if (isUnlocked()) out.push({ id: PW_LOCK, label: "忘掉口令", icon: "lock", hint: "加密的模型锁回去；要用时再输" });
  const until = rememberedUntil();
  if (until != null) out.push({ id: PW_FORGET, label: "忘记这台设备记着的口令", hint: `记到 ${dayText(until)}` });
  if (out.length) out[0] = { ...out[0]!, sectionBefore: "口令" };
  return out;
}
export const passwordMenuVersion = (): number => menuVersion;
/** 点了「口令」那一段的一项。不是这一段的 = false。 */
export function passwordMenuAct(id: string): boolean {
  if (id === PW_LOCK) { lockPasswords(); showNotice({ level: "info", text: "忘掉了口令：加密的模型锁回去了，要用时再输" }); return true; }
  if (id === PW_FORGET) { void forgetRemembered().then(() => showNotice({ level: "info", text: "这台设备不再记着口令" })).catch(funnel); return true; }
  return false;
}
