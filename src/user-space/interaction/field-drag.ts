// src/user-space/interaction/field-drag.ts —— 拖着改一格字段 = 一个开着的手势，松手落定成一步（UI 预制件工单第 2 刀）。
// created 2026-12-16 by Claude Opus 5.5。交互内核拿着它；各家（物件设置窗口的几节、清单的抽屉）不认识它：它们照旧在 set 里交一串调用（step），拖着时由交互内核把这一串转到这里。
// 规矩：
//   · set 带着「手还没松」进来、那一家交了一串调用 = 开一个手势、立记号、跑、发布一帧。同一格再来一下 = 先回到记号，再问那一家（它读到的永远是拖之前的文档），跑新的那一串。
//   · 「定了」= 同样再跑一遍，落定成一步；和拖之前一样 = 历史里不多一步。没有拖着、直接「定了」= 不经这里，照旧一步。
//   · 那一家没交调用（写配置、写视图的格）= 不开手势：那些本来就不进撤销。弹窗、马后炮有自己的并法，也不经 step。
//   · 没等到松手就要收口：Esc、关文档 = 取消，像没拖过；别的（点了别处、别的动作、改了别的格、回车）= 照最后的样子落定。
//     收口之后手可能还按着：这一格后面来的不算，直到它交「定了」（预制块和宿主保证一定交）。页面上新的一下按下不算松手：手指拖着滑条、笔又落在画布上时，
//     滑条后面来的值再开一个手势，笔那一下就被挡住了（Fable 12-16 审出来的）。
import type { ApiCall, ApiGesture } from "../../systems/api/index.ts";
import type { CommandComment } from "../../document-model/undo/index.ts";
import { isCanceledComment } from "../../systems/api/index.ts";
import type { DialogDoc } from "./dialog.ts";
import { sayAfterCommands } from "./command-say.ts";

export interface FieldDragDeps {
  readonly doc: DialogDoc & { lastComments(): readonly CommandComment[] };
  say(text: string): void;
  refuse(text: string): void;
}
export interface FieldStepSaid { readonly done?: string; readonly unchanged?: string; readonly refused?: string }
export interface FieldDrag {
  /** 有一格正拖着、手势开着。 */
  readonly open: boolean;
  /** 一下 set：go = 照老路走到那一家。 */
  set(group: string, key: string, changing: boolean, go: () => void): void;
  /** 那一家在 go 里交了一串调用。null = 这一下不归这里（没有拖着），照旧跑成一步；不然 = 跑成了没有。 */
  step(calls: readonly ApiCall[], label: string, said?: FieldStepSaid): boolean | null;
  /** 没等到松手就落定。没有拖着 = 什么都不做。 */
  settle(): void;
  /** 取消：像没拖过。 */
  cancel(): void;
}

export function openFieldDrag(d: FieldDragDeps): FieldDrag {
  const { doc } = d;
  /** label = 刚跑的那一步的名字（落定出错时说）。 */
  let cur: { readonly id: string; readonly step: ApiGesture; readonly mark: number; readonly label: string } | null = null;
  /** 正在走 go 的那一格（拖着的才记）。 */
  let running: string | null = null;
  /** 已经收口、手可能还按着的那一格。 */
  let ended: string | null = null;
  const commit = (): void => {
    const c = cur;
    if (!c) return;
    cur = null;
    try { c.step.commit(); }
    catch (e) { if (c.step.open) c.step.cancel(); d.refuse(`${c.label}：做不成`); console.warn(`${c.label} refused:`, e); }
  };
  const settle = (): void => { if (cur) { ended = cur.id; commit(); } };
  return {
    get open() { return cur !== null; },
    set(group, key, changing, go) {
      const id = JSON.stringify([group, key]);
      if (ended === id) { if (!changing) ended = null; return; }
      if (cur && cur.id !== id) settle();
      if (!cur && !changing) { go(); return; }
      if (cur) cur.step.rollbackToMark(cur.mark);
      running = id;
      try { go(); } finally { running = null; }
      if (!cur) return;
      if (changing) cur.step.publishFrame(); else commit();
    },
    step(calls, label, said = {}) {
      if (running === null || (cur === null && doc.gestureOpen)) return null;   // 别人的手势开着：照旧走，由文档拒
      if (!cur) { const step = doc.beginGesture(label); cur = { id: running, step, mark: step.insertMark(), label }; }
      const comments: CommandComment[] = [];
      try { for (const c of calls) { cur.step.appendCall(c); comments.push(...doc.lastComments()); } }
      catch (e) { cur.step.rollbackToMark(cur.mark); d.refuse(said.refused ?? `${label}：做不成`); console.warn(`${label} refused:`, e); return false; }
      const text = sayAfterCommands(label, comments, { ran: calls.length > 0, ...(said.done !== undefined ? { done: said.done } : {}), ...(said.unchanged !== undefined ? { unchanged: said.unchanged } : {}) });
      (comments.some(isCanceledComment) ? d.refuse : d.say)(text);
      return true;
    },
    settle,
    cancel() { if (!cur) return; const c = cur; ended = c.id; cur = null; c.step.cancel(); },
  };
}
