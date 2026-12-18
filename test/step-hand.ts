// test/step-hand.ts —— 测试里「拿着票的那只手」（绘制返工工单第 6 刀，2026-12-16 Claude Opus 5.5）。
// 开一步交回票（DocumentGesture / ApiGesture），往里加命令、落定、取消都要它。乱走这类测试在一个地方开、在另一个地方加，
// 所以替每份文档（或者登记处）记着它最近开的那张票：handOf(x) 开、之后照名字转给票。只给测试用；产品的代码自己拿着票。
import type { Document, DocumentGesture, JoinRefused, OpenTables } from "../src/document-model/document/index.ts";
import type { ApiCall, ApiCommandMap, ApiGesture, APIRegistry } from "../src/systems/api/index.ts";
import type { Arg, StepParticipant } from "../src/document-model/undo/index.ts";

interface Opener<G> { beginGesture(label: string, opts?: { readonly joinTopHistoryStep?: false }): G; reopenGesture(): G | null }
interface AnyTicket { readonly open: boolean; insertMark(): number; rollbackToMark(m: number): void; publishFrame(): void; commit(): "committed" | "nothing"; cancel(): void }
const TICKETS = new WeakMap<object, AnyTicket>();

export class Hand<G extends AnyTicket> {
  protected readonly x: Opener<G>;
  constructor(x: Opener<G>) { this.x = x; }
  /** 手上的票。从来没开过 = 抛；开过、已经关了 = 照旧交那一张（它自己会抛）。 */
  get ticket(): G { const t = TICKETS.get(this.x) as G | undefined; if (!t) throw new Error("no gesture was opened by this hand"); return t; }
  beginGesture(label: string): void { TICKETS.set(this.x, this.x.beginGesture(label)); }
  reopenGesture(): boolean { const t = this.x.reopenGesture(); if (t) TICKETS.set(this.x, t); return t !== null; }
  insertMark(): number { return this.ticket.insertMark(); }
  rollbackToMark(m: number): void { this.ticket.rollbackToMark(m); }
  publishFrame(): void { this.ticket.publishFrame(); }
  commitGesture(): "committed" | "nothing" { return this.ticket.commit(); }
  cancelGesture(): void { this.ticket.cancel(); }
}
export class DocumentHand extends Hand<DocumentGesture> {
  appendCommand(name: string, args?: Arg): unknown { return this.ticket.appendCommand(name, args); }
  registerStepParticipant(p: StepParticipant): void { this.ticket.registerParticipant(p); }
  markGesture(): number { return this.ticket.mark(); }
  runOpen<T>(assets: readonly string[], program: (tables: OpenTables) => T): T { return this.ticket.runOpen(assets, program); }
}
export class ApiHand extends Hand<ApiGesture> {
  appendCommand<N extends keyof ApiCommandMap>(name: N, args: ApiCommandMap[N]): unknown { return this.ticket.appendCommand(name, args); }
  appendCall(call: ApiCall): unknown { return this.ticket.appendCall(call); }
}
export function handOf(d: Document): DocumentHand { return new DocumentHand(d); }
export function apiHandOf(api: Pick<APIRegistry, "beginGesture" | "reopenGesture">): ApiHand { return new ApiHand(api); }
export type { JoinRefused };
