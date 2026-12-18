// src/user-space/interaction/last-step-edit.ts —— 马后炮模块（lastStepEdit；名字 user 2026-12-02 定，以前代码里叫 afterthought）。UX 表第 43 件。
// created 2026-12-02 by Claude Opus 5.5。改参数的做法从工具的底座（src/user-space/tools/base.ts 的 changeAfterthought，第四十一、五十刀）原样搬来，行为不变。
// 只认三样：刚落定的那一步（文档的 HistoryStepId）、能改哪些参数（LastStepEdit：声明、现在的值）、换了参数之后交哪串调用（LastStepEdit.changed）。
// 不认识这一步是从哪条路来的：现在只有工具的底座落定时交（state.lastStepEdit，交互内核转交）；以后基于选区的即时命令（位置调整、合并……）上架时也往这里交。
// 交互内核拿着它；底座、界面零件都不认识它。
// 规矩：
//   · 人改一个值 = 历史最上面那一步还是记下的那一步 → 文档把它换成 changed 交回的那串重做（历史条数不变）；命令拒了 = 原来那一步原样回来、说一句为什么。
//   · 最上面不是记下的那一步了（撤销、重做、别人落定了一步）= 收起。交互内核在文档变了的时候叫 check()。
//   · 收起、换成别的一份 = 那一份不再有人拿着：叫它的 release（导入的原图在这里放；导入工单第一期第 3 刀，2026-12-18）。
//   · 开没开（展开「…」）住这里：马后炮的参数是 transient 的（user 12-01），不进配置。
//   · 落定后数字不自动进马后炮（user 11-30：「只有马中和回车马后才会override键盘」）：按 F9 = typeInto()，要界面打开条上第一格的输入框（11-30 定的是回车；12-07 user 定回车 = 确定，没有手势时回车 = dismiss）；
//     给上一步打数（反引号）不归这里：那是工具的底座把刚落定的手势重新打开（base.retypeLast），这个模块不认识打数；
//     打字框里的键归浏览器（键盘输入路由：焦点在能打字的控件上 = 给浏览器），打完回车 = 照常改值。UX 表第 44 件。
import type { ApiCall } from "../../systems/api/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import type { LastStepEdit, YesNoQuestion } from "../tools/tool.ts";
import { isCanceledComment } from "../../systems/api/index.ts";
import { consentedEdit, consentQuestion } from "./consent-question.ts";
import type { CommandComment } from "../../document-model/undo/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";

/** 马后炮用到的文档的四个口（都是文档现成的）。 */
export interface LastStepEditDoc {
  readonly gestureOpen: boolean;
  topHistoryStep(): number | null;
  /** 把历史最上面那一步换成这一串命令重做：交回新的那一步；重跑什么都没变 = null；命令拒了 = 抛。 */
  adjustLastGesture(step: number, commands: readonly ApiCall[]): number | null;
  lastComments(): readonly unknown[];
  /** 接一步新的（马后炮还没有那一步时用：按距离合并第一次什么都没并上）。 */
  runGesture(commands: readonly ApiCall[], opts: { readonly label: string }): unknown;
}
/** 马后炮这一刻的样子（交互内核照它拼 display.lastStepEdit）。 */
export interface LastStepEditNow {
  readonly title: string;
  readonly fields: LastStepEdit["fields"];
  readonly values: Readonly<Record<string, OptionValue>>;
  /** 「…」展开着没有。 */
  readonly open: boolean;
  /** 要界面打开第一格打字的记号：每要一次换一个更大的序号；0 = 这一份马后炮还没要过。 */
  readonly typing: number;
  /** 这一步做了什么的一句（来路的 LastStepEdit.note 照命令说的话写的）；没有 = null。 */
  readonly note: string | null;
}
export interface LastStepEditModule {
  /** 现在的样子；没有 = null。 */
  now(): LastStepEditNow | null;
  /** 刚落定了一步，来路交了这一份：换成它（折叠着）。step = null = 这一下什么都没变、没有那一步（按距离合并一个都没并上）：
   *  马后炮照样出，第一次改值 = 接一步新的；在那之前别人落定了一步 = 收起。 */
  offer(step: number | null, edit: LastStepEdit): void;
  /** 人做了别的事 / 点了关：收起。 */
  dismiss(): void;
  /** 文档变了：最上面不是记下的那一步了 = 收起。交回 true = 收了。 */
  check(): boolean;
  /** 展开 / 折叠「…」。没有马后炮 = 什么都不做。 */
  setOpen(open: boolean): void;
  /** F9：要界面打开条上第一格的输入框。没有马后炮 = false。 */
  typeInto(): boolean;
  /** 人改了一个值。交回要在提示行说的一句（"" = 清掉提示行；null = 不说）。 */
  change(key: string, value: OptionValue): string | null;
  /** 再做一次上一步（UX 表第 68 件，2026-12-02；Blender 的 Repeat Last，Shift+R）：历史最上面还是记下的那一步（来路交的、马后炮改过值的、上一次「再做一次」做出来的）
   *  = 问那一份的 repeat（现在的参数、现在在哪一层），交回的那串接一步新的。马后炮那一条收起（它的 changed 认的是原来那批图元），再按还是接着做。
   *  交回要在提示行说的一句。 */
  repeat(layer: Guid): string;
}

/** ask = 问人一句 yes / no，答应了叫 run（交互内核递；不给 = 要问的值当成没改成）。 */
export function openLastStepEdit(doc: LastStepEditDoc, ask?: (q: YesNoQuestion, run: () => string | null) => void): LastStepEditModule {
  /** step = null 时 anchor = 交来那一刻历史最上面是哪一步（它变了 = 别人落定了一步）。 */
  let cur: { edit: LastStepEdit; step: number | null; anchor: number | null; values: Record<string, OptionValue>; open: boolean; typing: number; note: string | null } | null = null;
  /** 刚跑的那一串说的话 → 来路写的那一句。 */
  const noteOf = (edit: LastStepEdit): string | null => (edit.note ? edit.note(doc.lastComments().filter((c): c is { readonly code: string } => typeof (c as { code?: unknown } | null)?.code === "string")) : null);
  /** 再做一次上一步要的那一份：和 cur 分开记——马后炮收起了（人点了关、起了新手势又取消）它还在；作不作数只看历史最上面还是不是 step。 */
  let rep: { edit: LastStepEdit; values: Readonly<Record<string, OptionValue>>; step: number } | null = null;
  let shown: LastStepEditNow | null = null, typingN = 0;   // typingN：回车要打字的序号，整个模块一直往上数
  /** 换掉 / 收起这一份：不再有人拿着的那一份叫 release（LastStepEdit.release；导入的原图在这里放）。rep 也拿着同一份时一起放掉（它只为「再做一次」留着，放了的那一份不能再做）。 */
  const drop = (next: typeof cur): void => {
    const old = cur?.edit;
    cur = next;
    if (old?.release && old !== next?.edit) { if (rep?.edit === old) rep = null; old.release(); }
  };
  const reshow = (): void => { shown = cur ? Object.freeze({ title: cur.edit.title, fields: cur.edit.fields, values: Object.freeze({ ...cur.values }), open: cur.open, typing: cur.typing, note: cur.note }) : null; };
  const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
  /** 改一个值。agreed = 人已经答应过 askFirst 那一句。 */
  function change(key: string, value: OptionValue, agreed: boolean): string | null {
    if (!cur || doc.gestureOpen) return null;
    const c = cur, title = c.edit.title;
    if (!c.edit.fields.some((f) => f.key === key)) throw new Error(`lastStepEdit.change: no field ${key}`);
    if (c.values[key] === value) return null;
    const raw = { ...c.values, [key]: value }, next = c.edit.follow ? { ...c.edit.follow(raw, key) } : raw;   // 别的格跟着变（宽高锁比例）
    let calls: readonly ApiCall[] | null;
    try { calls = c.edit.changed(next); } catch (e) { return `没改成：${why(e)}`; }
    if (!calls || !calls.length) return `${title}：按这个值做不成，没改`;
    const first = agreed || !ask ? null : c.edit.askFirst?.(next) ?? null;
    if (first) { ask!(first, () => { if (cur === c) return change(key, value, true); return null; }); return null; }
    if (doc.topHistoryStep() !== (c.step ?? c.anchor)) { drop(null); reshow(); return `${title}：刚才那一步已经不在历史最上面了，没改`; }
    if (c.step === null) {   // 还没有那一步：接一步新的
      try { doc.runGesture(calls, { label: title }); } catch (e) { return `${title}：没改成（${why(e)}）`; }
      const top = doc.topHistoryStep();
      c.values = next;
      if (top === c.anchor) { reshow(); return `${title}：按这个值做出来还是什么都没变`; }
      c.step = top; c.note = noteOf(c.edit); if (top !== null) rep = { edit: c.edit, values: next, step: top }; reshow(); return "";
    }
    let r: number | null;
    const step = c.step;
    try { r = doc.adjustLastGesture(step, calls); }
    catch (e) { return `${title}：没改成，还是原来那样（${why(e)}）`; }
    // 重跑什么都没变（r === null）：命令说过话 = 没改成（任何代号都算，统筹 11-26：不看是不是 badArgs）；lastComments = 新那一串每一条说的（2026-12-07 起整串）
    const q = r === null && ask ? consentQuestion(title, (doc.lastComments() as readonly CommandComment[]).filter(isCanceledComment)) : null;
    if (q) { ask!(q, () => { if (cur !== c) return null; c.edit = consentedEdit(c.edit); return change(key, value, true); }); return null; }   // 答应了 = 这一份之后改别的值不再问同一句
    if (r === null) return doc.lastComments().length > 0 ? `${title}：没改成，还是原来那样` : `${title}：按这个值做出来什么都没变，刚才那一步原样留着`;
    c.step = r; c.values = next; c.note = noteOf(c.edit); rep = { edit: c.edit, values: next, step: r }; reshow();
    return "";
  }
  return {
    now: () => shown,
    offer(step, edit) { drop({ edit, step, anchor: step === null ? doc.topHistoryStep() : null, values: { ...edit.values }, open: false, typing: 0, note: noteOf(edit) }); rep = step === null ? null : { edit, values: { ...edit.values }, step }; reshow(); },
    dismiss() { if (cur) { drop(null); reshow(); } },
    check() {
      if (!cur || doc.gestureOpen || doc.topHistoryStep() === (cur.step ?? cur.anchor)) return false;
      drop(null); reshow(); return true;
    },
    typeInto() { if (!cur || doc.gestureOpen) return false; cur.typing = ++typingN; reshow(); return true; },
    setOpen(open) { if (cur && cur.open !== open) { cur.open = open; reshow(); } },
    change: (key, value) => change(key, value, false),
    repeat(layer) {
      if (doc.gestureOpen) return "再做一次：先把手上这一下做完";
      if (!rep || doc.topHistoryStep() !== rep.step || !rep.edit.repeat) return "再做一次：上一步不能再做一次";
      const r = rep, title = r.edit.title;
      let calls: readonly ApiCall[] | null;
      try { calls = r.edit.repeat!(r.values, layer); } catch (e) { return `再做一次（${title}）：没做成（${why(e)}）`; }
      if (!calls || !calls.length) return `再做一次（${title}）：现在没有能做的选区`;
      try { doc.runGesture(calls, { label: title }); } catch (e) { return `再做一次（${title}）：没做成（${why(e)}）`; }
      const top = doc.topHistoryStep();
      if (top === r.step || top === null) return `再做一次（${title}）：什么都没变`;
      rep = { ...r, step: top }; drop(null); reshow();
      return `又做了一次：${title}`;
    },
  };
}
