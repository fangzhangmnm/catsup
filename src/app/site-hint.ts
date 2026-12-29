// src/app/site-hint.ts —— 开局照部署方式说的话：官网在哪；这个浏览器存不住东西。各说一次，不挡画面。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。家族规则书第 1 节第 6、12 条、第 4 节第 10 项；同家族的样板 = 画画仓 src/site-hint.ts。
// 只问开关表（src/deployment-policy.ts）「说不说」，不问装在哪；网址只从 src/config.ts 拿。总接线 src/app/boot.ts 开机叫一次。
// 现在的程序没有哪个入口在 itch、备用版里做不到（存 = 下载照样能用），所以没有画灰的入口；接库的时候（上岸表第 137 件）网盘入口画灰、副标题用 siteHost()。
import { englishUI, uiText } from "../controller/ui-language.ts";
import { ISSUES_URL, SITE_URL } from "../config.ts";
import { policy } from "../deployment-policy.ts";
import type { Deployment } from "../deployment.ts";
import { showNotice } from "./ui/notice.ts";

/** 官网的主机名（给人看的那一截）。 */
export const siteHost = (): string => new URL(SITE_URL).host;

export interface HintLine { readonly id: string; readonly text: string; readonly go: { readonly label: string; readonly url: string } }

/** 纯的：这一种部署方式、这个浏览器存不存得住 → 开局要说的话。 */
export function hintLines(d: Deployment, persistent: boolean): readonly HintLine[] {
  const p = policy(d), out: HintLine[] = [];
  if (p.siteHint) out.push({ id: "site-hint", go: { label: uiText("去官网", "Website"), url: SITE_URL },
    text: d === "itch" ? (englishUI ? `On itch.io, Save downloads a project file. Visit ${siteHost()} for the full app.` : `这一份装在 itch 的页面里：存 = 下载一份文件。官网：${siteHost()}`) : (englishUI ? `This is the offline copy. Website: ${siteHost()}` : `这一份是备用版（下载的文件夹）。官网：${siteHost()}`) });
  if (!persistent) out.push({ id: "storage-off", go: { label: uiText("报告问题", "Report an issue"), url: ISSUES_URL },
    text: (englishUI ? `${p.untestedWhenStorageFails ? "This offline copy is untested in this browser. " : ""}Storage unavailable. Settings and unsaved work will be lost on exit. Save and Export still work.` : `${p.untestedWhenStorageFails ? "这个浏览器里的备用版没测过。" : ""}这个浏览器现在存不住东西：设置下次打开就没了，没存就关掉、崩掉的找不回来。存和导出照常。`) });
  return out;
}

export function showHintLines(d: Deployment, persistent: boolean): void {
  for (const l of hintLines(d, persistent))
    showNotice({ id: l.id, level: l.id === "storage-off" ? "warning" : "info", timeoutMs: l.id === "storage-off" ? null : 15_000, text: l.text,
      actions: [{ label: l.go.label, onClick: () => { window.open(l.go.url, "_blank", "noopener"); } }, { label: uiText("知道了", "Got it"), onClick: () => {} }] });
}
