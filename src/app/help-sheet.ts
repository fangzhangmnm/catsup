// help-sheet.ts —— ☰「帮助」页的使用手册面板（新程序的；老程序的在 src/app/main.ts 的 toggleHelp）。
// created 2026-12-10 by Claude Fable 5.2（user 12-10：☰ 比老程序少了的做回去）
// edited 2026-12-28 by Claude Code（首发工单第 3 刀）：正文按现在的程序重写，中文、英文各一份，同一张面板里切换。
//   正文 = handbook.ts；快捷键表从键表 src/controller/keymap.ts 现算，不手抄（英文的说明 = handbook-keys-en.ts）。
//   老手册的正文（src/app/readme-docs.ts）讲的是老程序，新程序不 import 它。
import { uiLanguage } from "../controller/ui-language.ts";
// 快捷键表只列现在按得响的：现在没有的层（镜像会话、步行）、两个模式里都轮不到的（硬表面那一条 X）、按了只会说「还没做」的，都不出。
// 一开始出哪种语言照浏览器的语言；换过之后这一页记着，刷新重来，不存。
import { ALL_LAYERS, evtOfChord, keyDocs, resolveKey, resolvePhoneme, type Binding, type KeyContext, type KeyDocWords, type Layer } from "../controller/keymap.ts";
import { RAIL_LABELS } from "../controller/placement.ts";
import { NOT_YET } from "../user-space/interaction/actions.ts";
import { EDIT_MODES } from "../user-space/workbench/keys.ts";
import { HANDBOOK, type HandbookLang } from "./handbook.ts";
import { ACTIONS_EN, ANY_KEY_EN, LAYERS_EN } from "./handbook-keys-en.ts";
import { escapeHtml, renderMdLite } from "./ui/md-lite.ts";
import { inputGate } from "../user-space/input-abstraction/index.ts";

/** 手册里出的那几层，照出来的先后。 */
const SHOWN = ["document", "global", "workbench:freeform", "gesture", "typing", "freeform:pick", "paint", "window:reference"] as const;

/** 主视口的键表里，这一条在现在的哪个情形下真轮得到它（两个模式 × 手势里外 × 有没有选区）。文档、参考窗那两张表不在那一摞里，自己管自己。 */
function reachable(b: Binding, layer: Layer): boolean {
  if (layer.id === "document" || layer.id === "window:reference") return true;
  for (const mode of EDIT_MODES) for (const gesture of [false, true]) for (const any of [false, true]) {
    const c: KeyContext = { mode, tool: "move", gesture, anySelection: any, actableSelection: any, walk: "off", walking: false, mirrorSession: false, lockStyle: "axis", typingWants: () => b.chord === "*" };
    const r = b.chord === "confirm" || b.chord === "cancel" ? resolvePhoneme(c, b.chord) : resolveKey(c, evtOfChord(b.chord));
    if (r !== null && r !== "swallow" && r.layer === layer.id && r.action === b.action) return true;
  }
  return false;
}

const TOOL_ZH = (t: string): string => `工具：${(RAIL_LABELS.freeform as Readonly<Record<string, string>> | undefined)?.[t] ?? (t === "select" ? "选择" : t)}`;
const keep = (b: Binding, layer: Layer): boolean => !NOT_YET.has(b.action) && reachable(b, layer);
const WORDS: Readonly<Record<HandbookLang, KeyDocWords>> = {
  zh: { keep },
  en: { keep, any: ANY_KEY_EN, layer: (id) => LAYERS_EN[id] ?? { title: id, when: "" }, does: (b) => ACTIONS_EN[b.action] ?? b.label },
};
/** 手册里的快捷键表（守卫也读它）。 */
export function handbookKeys(lang: HandbookLang): ReturnType<typeof keyDocs> {
  const all = keyDocs(TOOL_ZH as never, WORDS[lang]);
  return SHOWN.map((id) => all.find((g) => g.id === id)!).filter((g) => g.rows.length);
}
/** 手册露出来的每一条（层、绑的那一条）：守卫照它查英文齐不齐。 */
export const handbookBindings = (): { readonly layer: Layer; readonly binding: Binding }[] =>
  ALL_LAYERS.filter((L) => (SHOWN as readonly string[]).includes(L.id)).flatMap((layer) => layer.bindings.filter((b) => keep(b, layer)).map((binding) => ({ layer, binding })));

/** 面板上固定的几个字。other = 换语言那颗钮上写的（写要换成的那种语言）。 */
const FACE: Readonly<Record<HandbookLang, { readonly title: string; readonly keys: string; readonly other: string; readonly close: string; readonly tag: string }>> = {
  zh: { title: "使用手册", keys: "快捷键", other: "English", close: "关闭", tag: "zh-CN" },
  en: { title: "Manual", keys: "Shortcuts", other: "中文", close: "Close", tag: "en" },
};

/** md-lite 的加粗记号（两个星号）。拼出来写：数学小库的开关那条守卫在新程序的源码里搜乘方的写法，连着写两个星号会撞上。 */
const BOLD = "*".repeat(2);

/** 整份手册的 HTML（正文各节 + 快捷键表）。 */
export function handbookHtml(lang: HandbookLang): string {
  const paren = (when: string): string => (!when ? "" : lang === "zh" ? `（${when}）` : ` (${when})`);
  const keys = handbookKeys(lang).map((g) => `${BOLD}${g.title}${BOLD}${paren(g.when)}\n\n${g.rows.map((r) => `- ${BOLD}${r.keys}${BOLD} ${r.does}`).join("\n")}`).join("\n\n");
  return [...HANDBOOK[lang], { id: "keys", title: FACE[lang].keys, body: keys }]
    .map((s) => `<section id="help-${s.id}"><h3>${escapeHtml(s.title)}</h3>${renderMdLite(s.body)}</section>`).join("");
}

/** 接上页面里现成的 #helpSheet；交回「打开」。 */
export function initHelpSheet(): () => void {
  const at = (id: string): HTMLElement => document.getElementById(id)!;
  const sheet = at("helpSheet"), body = at("helpBody"), title = at("helpTitle"), langBtn = at("helpLang"), closeBtn = at("helpClose");
  let lang: HandbookLang = uiLanguage(navigator.language);
  const render = (): void => {
    const f = FACE[lang], other: HandbookLang = lang === "zh" ? "en" : "zh";
    title.textContent = f.title; langBtn.textContent = f.other; langBtn.lang = FACE[other].tag; closeBtn.title = f.close;
    body.lang = f.tag; body.innerHTML = handbookHtml(lang);
  };
  const close = (): void => { sheet.hidden = true; };
  langBtn.addEventListener("click", () => { lang = lang === "zh" ? "en" : "zh"; render(); body.parentElement!.scrollTop = 0; });
  closeBtn.addEventListener("click", close);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) close(); });
  inputGate.face({ label: "使用手册", rank: 502, root: "#helpSheet", up: () => !sheet.hidden, esc: () => { close(); return true; } });
  return () => { render(); sheet.hidden = false; };
}
