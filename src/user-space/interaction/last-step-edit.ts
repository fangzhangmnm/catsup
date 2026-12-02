// src/user-space/interaction/last-step-edit.ts —— 马后炮模块（lastStepEdit；名字 user 2026-12-02 定，以前代码里叫 afterthought）。UX 表第 43 件。
// created 2026-12-02 by Claude Opus 5.5。改参数的做法从工具的底座（src/user-space/tools/base.ts 的 changeAfterthought，第四十一、五十刀）原样搬来，行为不变。
// 只认三样：刚落定的那一步（文档的 HistoryStepId）、能改哪些参数（LastStepEdit：声明、现在的值）、换了参数之后交哪串调用（LastStepEdit.changed）。
// 不认识这一步是从哪条路来的：现在只有工具的底座落定时交（state.lastStepEdit，交互内核转交）；以后基于选区的即时命令（位置调整、合并……）上架时也往这里交。
// 交互内核拿着它；底座、界面零件都不认识它。
// 规矩：
//   · 人改一个值 = 历史最上面那一步还是记下的那一步 → 文档把它换成 changed 交回的那串重做（历史条数不变）；命令拒了 = 原来那一步原样回来、说一句为什么。
//   · 最上面不是记下的那一步了（撤销、重做、别人落定了一步）= 收起。交互内核在文档变了的时候叫 check()。
//   · 开没开（展开「…」）住这里：马后炮的参数是 transient 的（user 12-01），不进配置。
//   · 落定后数字不自动进马后炮（user 11-30：「只有马中和回车马后才会override键盘」）：没有手势时按回车 = typeInto()，要界面打开条上第一格打字；
//     打字框里的键归浏览器（键盘输入路由：焦点在能打字的控件上 = 给浏览器），打完回车 = 照常改值。UX 表第 44 件。
import type { Call } from "../../document-model/undo/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import type { LastStepEdit } from "../tools/tool.ts";

/** 马后炮用到的文档的四个口（都是文档现成的）。 */
export interface LastStepEditDoc {
  readonly gestureOpen: boolean;
  topHistoryStep(): number | null;
  /** 把历史最上面那一步换成这一串命令重做：交回新的那一步；一个字没变 = 原来那一步；重跑什么都没变 = null；命令拒了 = 抛。 */
  adjustLastGesture(step: number, commands: readonly Call[]): number | null;
  lastComments(): readonly unknown[];
  /** 接一步新的（马后炮还没有那一步时用：按距离合并第一次什么都没并上）。 */
  runGesture(commands: readonly Call[], opts: { readonly label: string }): unknown;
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
  /** 回车：要界面打开条上第一格打字。没有马后炮 = false。 */
  typeInto(): boolean;
  /** 人改了一个值。交回要在提示行说的一句（"" = 清掉提示行；null = 不说）。 */
  change(key: string, value: OptionValue): string | null;
}

export function openLastStepEdit(doc: LastStepEditDoc): LastStepEditModule {
  /** step = null 时 anchor = 交来那一刻历史最上面是哪一步（它变了 = 别人落定了一步）。 */
  let cur: { edit: LastStepEdit; step: number | null; anchor: number | null; values: Record<string, OptionValue>; open: boolean; typing: number } | null = null;
  let shown: LastStepEditNow | null = null, typingN = 0;   // typingN：回车要打字的序号，整个模块一直往上数
  const reshow = (): void => { shown = cur ? Object.freeze({ title: cur.edit.title, fields: cur.edit.fields, values: Object.freeze({ ...cur.values }), open: cur.open, typing: cur.typing }) : null; };
  const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
  return {
    now: () => shown,
    offer(step, edit) { cur = { edit, step, anchor: step === null ? doc.topHistoryStep() : null, values: { ...edit.values }, open: false, typing: 0 }; reshow(); },
    dismiss() { if (cur) { cur = null; reshow(); } },
    check() {
      if (!cur || doc.gestureOpen || doc.topHistoryStep() === (cur.step ?? cur.anchor)) return false;
      cur = null; reshow(); return true;
    },
    typeInto() { if (!cur || doc.gestureOpen) return false; cur.typing = ++typingN; reshow(); return true; },
    setOpen(open) { if (cur && cur.open !== open) { cur.open = open; reshow(); } },
    change(key, value) {
      if (!cur || doc.gestureOpen) return null;
      const c = cur, title = c.edit.title;
      if (!c.edit.fields.some((f) => f.key === key)) throw new Error(`lastStepEdit.change: no field ${key}`);
      if (c.values[key] === value) return null;
      const next = { ...c.values, [key]: value };
      let calls: readonly Call[] | null;
      try { calls = c.edit.changed(next); } catch (e) { return `没改成：${why(e)}`; }
      if (!calls || !calls.length) return `${title}：按这个值做不成，没改`;
      if (doc.topHistoryStep() !== (c.step ?? c.anchor)) { cur = null; reshow(); return `${title}：刚才那一步已经不在历史最上面了，没改`; }
      if (c.step === null) {   // 还没有那一步：接一步新的
        try { doc.runGesture(calls, { label: title }); } catch (e) { return `${title}：没改成（${why(e)}）`; }
        const top = doc.topHistoryStep();
        c.values = next;
        if (top === c.anchor) { reshow(); return `${title}：按这个值做出来还是什么都没变`; }
        c.step = top; reshow(); return "";
      }
      let r: number | null;
      const step = c.step;
      try { r = doc.adjustLastGesture(step, calls); }
      catch (e) { return `${title}：没改成，还是原来那样（${why(e)}）`; }
      if (r === step) { c.values = next; reshow(); return null; }   // 换了值、命令一个字没变：原来那一步原样
      // 重跑什么都没变（r === null）：命令说过话 = 没改成（任何代号都算，统筹 11-26：不看是不是 badArgs）；lastComments = 新那一串最后跑的那条说的
      if (r === null) return doc.lastComments().length > 0 ? `${title}：没改成，还是原来那样` : `${title}：按这个值做出来什么都没变，刚才那一步原样留着`;
      c.step = r; c.values = next; reshow();
      return "";
    },
  };
}
