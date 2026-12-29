// src/user-space/interaction/dialog.ts —— 弹窗模块：一条即时命令跑之前先填参数（绘制工单第 20 刀）。
// created 2026-12-12 by Claude Fable 5.2。设计 = ai-docs/20261209-paint-workorder.md 第四节「第 20 刀：弹窗」（user 12-12：「我们的设计最好是以后接weebpaint的adjust很方便」）。
// 弹窗 = editor 里面的模态、一次一扇，主人 = 交互内核的一个子状态（这个模块由交互内核拿着；底座、界面零件都不认识它）。
// 声明和马后炮的是同一个形状（LastStepEdit：标题、参数、现在的值、换了参数交哪串调用）；差别只在时刻：马后炮 = 落定之后改最上面那一步，弹窗 = 落定之前。
// 弹窗开着 = 一个开着的手势（golden《撤销和手势》：写进去的就是真相，不另留预演的数据）：
//   · 打开 = beginGesture + insertMark + 照声明里现在的值跑一遍、发布一帧。
//   · 改一格 = rollbackToMark → 换参数重跑 → publishFrame。声明的 changed 每次都是在「回到打开那一刻的样子」之后叫的，读到的是打开之前的文档。
//   · 确定 = 票的 commit（历史里一步）；取消 = 票的 cancel（像没做过）。
//   · 这组值做不成（changed 交回空、命令拒了、命令自己说做不了）= 回到记号、弹窗照旧开着、note 写为什么；这时按确定 = 不收，说一句。
//     （「命令自己说做不了」= 一条命令没交回东西、说的话里带「没做」的记号；2026-12-17 之前漏了这一种：什么都没变，按确定才说「什么都没变」。绘制工单第 89 刀，Claude Opus 5.5。）
//   · 这组值命令说「太大了，要做得明说」（consent-question.ts）= 不是做不成：question 写那一句，确定那颗钮变成「继续」；按了 = 带着「照做」再跑一遍、落定。改一格 = 照新的值重新来。
// 同一扇窗还有一种没有参数的：ask = 做之前问一句 yes / no（绘制工单第 66 刀，2026-12-17，Claude Opus 5.5）。不开手势、什么都不先跑；按「继续」= 关窗、跑交来的那个函数，取消 = 什么都没发生。
// 它开着时别的手势起不了、别的命令跑不了：由交互内核在输入和 act / set 的入口拦，这个模块不管。
import { englishUI } from "../../controller/ui-language.ts";
import { isCanceledComment, type ApiCall, type ApiGesture } from "../../systems/api/index.ts";
import type { CommandComment } from "../../document-model/undo/index.ts";
import { sayAfterCommands } from "./command-say.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import type { ComputedField, LastStepEdit, YesNoQuestion } from "../tools/tool.ts";
import { consented, consentQuestion } from "./consent-question.ts";

/** 弹窗用到的文档的口（都是文档现成的手势的口）。 */
export interface DialogDoc {
  readonly gestureOpen: boolean;
  /** 开一步，交回票：之后往里加命令、落定、取消都经它。 */
  beginGesture(label: string): ApiGesture;
  /** 上一条命令说的话。 */
  lastComments(): readonly CommandComment[];
}
/** 弹窗这一刻的样子（交互内核照它拼 display.dialog）。 */
export interface DialogNow {
  /** 每开一扇换一个数。 */
  readonly n: number;
  readonly title: string;
  readonly fields: LastStepEdit["fields"];
  readonly values: Readonly<Record<string, OptionValue>>;
  /** 照现在这组值做不成时的一句为什么；做得成 = null。 */
  readonly note: string | null;
  /** 要人点头才往下做的一句和那颗钮上的字（ask 开的；或者这组值太大）；没有 = null。有它时确定照收。 */
  readonly question: { readonly text: string; readonly yes: string } | null;
  /** 照现在这组值算出来、只给人看的几格；声明没写 = 空。 */
  readonly computed: readonly ComputedField[];
}
export interface DialogModule {
  /** 现在的样子；没开 = null。 */
  now(): DialogNow | null;
  /** 开一扇。交回 null = 开了；开不了 = 一句为什么（已经有手势开着、已经有一扇开着；这时 edit.release 不叫，归叫的人）。afterDone = 确定并且真的落定了一步之后叫一次。
   *  edit.release（LastStepEdit）：取消、确定了没落定、落定了但没给 afterDone = 这里叫；落定了又给了 afterDone = 这一份归 afterDone 接着拿（交给马后炮）。 */
  open(edit: LastStepEdit, afterDone?: () => void): string | null;
  /** 做之前问一句：按「继续」= 关窗、叫 run；取消 = 什么都没发生。已经有一扇开着 = 交回一句为什么。 */
  ask(q: YesNoQuestion, run: () => void): string | null;
  /** 人改了一格：回到记号、换参数重跑、发布一帧。没开、值没变 = 什么都不做。 */
  change(key: string, value: OptionValue): void;
  /** 确定。交回 { closed, said }：closed = 弹窗关了没有；said = 要在提示行说的一句（"" = 不说）。 */
  confirm(): { readonly closed: boolean; readonly said: string };
  /** 取消：像没做过。交回要在提示行说的一句。 */
  cancel(): string;
}

export function openDialogModule(doc: DialogDoc): DialogModule {
  let cur: { n: number; edit: LastStepEdit; step: ApiGesture; mark: number; values: Record<string, OptionValue>; note: string | null; question: YesNoQuestion | null; afterDone: (() => void) | null } | null = null;
  let asking: { readonly n: number; readonly q: YesNoQuestion; readonly run: () => void } | null = null;
  let shown: DialogNow | null = null, count = 0;
  const reshow = (): void => { shown = cur ? Object.freeze({ n: cur.n, title: cur.edit.title, fields: cur.edit.fields, values: Object.freeze({ ...cur.values }), note: cur.note, question: cur.question, computed: cur.edit.computed?.(cur.values) ?? [] }) : asking ? Object.freeze({ n: asking.n, title: asking.q.title, fields: [], values: {}, note: null, question: asking.q, computed: [] }) : null; };
  const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
  /** 回到记号、照 cur.values 跑一遍、发布一帧。agreed = 人点了「继续」。 */
  const rerun = (agreed = false): void => {
    const c = cur!;
    c.step.rollbackToMark(c.mark);
    c.note = null; c.question = null;
    let calls: readonly ApiCall[] | null = null;
    try { calls = c.edit.changed(c.values); } catch (e) { c.note = `按这组值做不成：${why(e)}`; }
    if (c.note === null && (!calls || !calls.length)) c.note = "按这组值做不成";
    if (c.note === null) {
      try {
        for (const call of agreed ? consented(calls!) : calls!) {
          const out = c.step.appendCall(call), said = doc.lastComments();
          if (out === undefined && said.some(isCanceledComment)) { c.step.rollbackToMark(c.mark); c.question = consentQuestion(c.edit.title, said); if (!c.question) c.note = sayAfterCommands("按这组值做不成", said); break; }
        }
      }
      catch (e) { c.step.rollbackToMark(c.mark); c.note = `按这组值做不成：${why(e)}`; }   // 一串里有一条被拒 = 整串不算（前面几条也退掉）
    }
    c.step.publishFrame();
    reshow();
  };
  return {
    now: () => shown,
    open(edit, afterDone) {
      if (shown) return `先确定或者取消「${shown.title}」`;
      if (doc.gestureOpen) return `${edit.title}：先把手上这一下做完`;
      const step = doc.beginGesture(edit.title);
      cur = { n: ++count, edit, step, mark: step.insertMark(), values: { ...edit.values }, note: null, question: null, afterDone: afterDone ?? null };
      rerun();
      return null;
    },
    ask(q, run) {
      if (shown) return `先确定或者取消「${shown.title}」`;
      asking = { n: ++count, q, run }; reshow();
      return null;
    },
    change(key, value) {
      if (!cur) return;
      if (!cur.edit.fields.some((f) => f.key === key)) throw new Error(`dialog.change: no field ${key}`);
      if (cur.values[key] === value) return;
      const next = { ...cur.values, [key]: value };
      cur.values = cur.edit.follow ? { ...cur.edit.follow(next, key) } : next;   // 别的格跟着变（宽高锁比例）
      rerun();
    },
    confirm() {
      if (asking) { const { run } = asking; asking = null; reshow(); run(); return { closed: true, said: "" }; }   // 做完说什么由 run 说
      if (cur?.question) rerun(true);
      if (!cur) return { closed: false, said: "" };
      const c = cur;
      if (c.note !== null) return { closed: false, said: `${c.edit.title}：${c.note}，没有落定` };
      let r: "committed" | "nothing";
      try { r = c.step.commit(); }
      catch (e) { if (c.step.open) c.step.cancel(); cur = null; reshow(); c.edit.release?.(); return { closed: true, said: `${c.edit.title}：没做成（${why(e)}）` }; }
      cur = null; reshow();
      if (r === "committed" && c.afterDone) c.afterDone();   // 落定了：这一份交给 afterDone（马后炮接着拿）
      else c.edit.release?.();
      return { closed: true, said: r === "committed" ? (englishUI ? `${c.edit.title} applied` : `${c.edit.title}：做了`) : (englishUI ? `${c.edit.title} unchanged` : `${c.edit.title}：什么都没变`) };
    },
    cancel() {
      if (asking) { const { title } = asking.q; asking = null; reshow(); return `${title}：没做`; }
      if (!cur) return "";
      const { title } = cur.edit, edit = cur.edit;
      cur.step.cancel();
      cur = null; reshow();
      edit.release?.();
      return `${title}：取消了`;
    },
  };
}
