// help-sheet.ts —— ☰「帮助」页的使用手册面板（新程序的；老程序的在 src/app/main.ts 的 toggleHelp）。
// created 2026-12-10 by Claude Fable 5.2（user 12-10：☰ 比老程序少了的做回去）
// 现在只出快捷键表：从键表 src/controller/keymap.ts 现算，不手抄。老手册的正文（src/app/readme-docs.ts）讲的是老程序（硬表面、油漆桶、工作台下拉），
//   照原样放出来是错的，新程序不 import 它；正文按新程序重写之前，面板上写明只有快捷键表。
// 键表里新程序没接的几层（镜像会话、步行）不出。
import { keyDocs } from "../controller/keymap.ts";
import { RAIL_LABELS } from "../controller/placement.ts";
import { escapeHtml, renderMdLite } from "./ui/md-lite.ts";
import { inputGate } from "../user-space/input-abstraction/index.ts";

/** 键表里新程序接着的那几层的标题（LAYER_DOCS 的 title）；别的层不出。 */
const SHOWN = new Set(["文件", "参考窗", "到处都在", "自由建模", "建模 · 手势进行中（硬表面 / 自由建模）", "打数", "自由建模 · 拾取范围"]);

/** md-lite 的加粗记号（两个星号）。拼出来写：数学小库的开关那条守卫在新程序的源码里搜乘方的写法，连着写两个星号会撞上。 */
const BOLD = "*".repeat(2);

/** 接上页面里现成的 #helpSheet；交回「打开」。 */
export function initHelpSheet(): () => void {
  const sheet = document.getElementById("helpSheet")!, body = document.getElementById("helpBody")!, closeBtn = document.getElementById("helpClose")!;
  const toolName = (t: string): string => `工具：${(RAIL_LABELS.freeform as Readonly<Record<string, string>> | undefined)?.[t] ?? (t === "select" ? "选择" : t)}`;
  const render = (): void => {
    const groups = keyDocs(toolName as never).filter((g) => g.rows.length && SHOWN.has(g.title));
    const md = groups.map((g) => `${BOLD}${g.title}${BOLD}${g.when ? `（${g.when}）` : ""}\n\n${g.rows.map((r) => `- ${BOLD}${r.keys}${BOLD} ${r.does}`).join("\n")}`).join("\n\n");
    body.innerHTML = `<p class="sheet-message">${escapeHtml("手册的正文还没有按现在的程序重写，这里只有快捷键表（从键表生成）。")}</p><section id="help-keys"><h3>快捷键</h3>${renderMdLite(md)}</section>`;
  };
  const close = (): void => { sheet.hidden = true; };
  closeBtn.addEventListener("click", close);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) close(); });
  inputGate.face({ kind: "face", label: "使用手册", rank: 502, root: "#helpSheet", up: () => !sheet.hidden, esc: () => { close(); return true; } });
  return () => { render(); sheet.hidden = false; };
}
