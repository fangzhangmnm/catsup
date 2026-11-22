// lib/gesture-policy/index.ts —— 小表：开着的手势碰上撤销键、重做键、被打断、要存盘时怎么收口（大刀第三刀第 5 节；老的 lib/commands 第三段 3.4 搬出来单独住）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。只 import lib/undo/index.ts。
// 行为照老的 lib/commands/index.ts 第三段一格不改（老的不 import，只照着读）。两处换了调法：
//   撤销重做叫 gestures.workpiece.history 的；老的「规矩拒了、手势还开着」= 现在的「落定抛了、手势还开着」（落定之前的门不让）。
// 手势不带小表：哪个手势用哪张，记在这里（按手势对象认）；不是经这里开的手势 = HELD。

import type { Gesture, Gestures } from "../undo/index.ts";

/** 五格。 */
export interface GesturePolicy {
  readonly undo: { readonly close: "cancel" | "commit" | "back" | "none"; readonly thenUndo: boolean };
  readonly redo: "cancel-then-redo" | "ignore";
  readonly interrupted: "cancel" | "stay" | "commit";
  readonly idleSave: "wait" | "cancel";
  readonly explicitSave: "commit" | "cancel" | "ask";
}
const frozen = (p: GesturePolicy): GesturePolicy => Object.freeze({ ...p, undo: Object.freeze({ ...p.undo }) });
/** 按住拖的（拖着时按撤销 = 取消这一下）。 */
export const HELD: GesturePolicy = frozen({ undo: { close: "cancel", thenUndo: false }, redo: "ignore", interrupted: "cancel", idleSave: "wait", explicitSave: "cancel" });
/** 悬着预演的（撤销 = 悬着的取消、再退一条）。 */
export const HOVER: GesturePolicy = frozen({ undo: { close: "cancel", thenUndo: true }, redo: "cancel-then-redo", interrupted: "cancel", idleSave: "cancel", explicitSave: "cancel" });
/** 面板开着改参数的。 */
export const PANEL: GesturePolicy = frozen({ undo: { close: "cancel", thenUndo: false }, redo: "ignore", interrupted: "stay", idleSave: "wait", explicitSave: "commit" });
/** 一下一下的小步。 */
export const MICRO: GesturePolicy = frozen({ undo: { close: "commit", thenUndo: true }, redo: "ignore", interrupted: "commit", idleSave: "wait", explicitSave: "commit" });

function problem(p: unknown): string | null {
  if (!p || typeof p !== "object") return "a policy is an object";
  const q = p as Record<string, unknown>, u = q.undo as Record<string, unknown> | undefined;
  if (!u || typeof u !== "object") return "policy.undo is { close, thenUndo }";
  if (!["cancel", "commit", "back", "none"].includes(u.close as string)) return `policy.undo.close is cancel | commit | back | none, got ${JSON.stringify(u.close)}`;
  if (typeof u.thenUndo !== "boolean") return "policy.undo.thenUndo is a boolean";
  if (u.close === "none" && u.thenUndo) return "policy.undo: close none cannot thenUndo";
  if (!["cancel-then-redo", "ignore"].includes(q.redo as string)) return `policy.redo is cancel-then-redo | ignore, got ${JSON.stringify(q.redo)}`;
  if (!["cancel", "stay", "commit"].includes(q.interrupted as string)) return `policy.interrupted is cancel | stay | commit, got ${JSON.stringify(q.interrupted)}`;
  if (!["wait", "cancel"].includes(q.idleSave as string)) return `policy.idleSave is wait | cancel, got ${JSON.stringify(q.idleSave)}`;
  if (!["commit", "cancel", "ask"].includes(q.explicitSave as string)) return `policy.explicitSave is commit | cancel | ask, got ${JSON.stringify(q.explicitSave)}`;
  return null;
}
/** 记下的一份：已经冻住的（四张预设）照原样，别的拷一份冻住（之后调的人改手上那份不影响）。 */
const kept = (p: GesturePolicy): GesturePolicy => (Object.isFrozen(p) && Object.isFrozen(p.undo) ? p : frozen(p));

export class GesturePolicies<W> {
  readonly #g: Gestures<W>;
  readonly #pol = new WeakMap<Gesture, GesturePolicy>();
  readonly #deferred = new WeakMap<Gesture, number>();
  constructor(gestures: Gestures<W>) { this.#g = gestures; }

  /** 小表不给 = HELD。小表不合法 = 抛，什么都没动。 */
  begin(opts: { readonly label: string; readonly session?: string; readonly direct?: boolean; readonly policy?: GesturePolicy }): Gesture {
    if (!opts || typeof opts !== "object") throw new Error("begin: opts is { label, session?, direct?, policy? }");
    const pol = opts.policy === undefined ? HELD : opts.policy, p = problem(pol);
    if (p) throw new Error(`begin: ${p}`);
    const g = this.#g.begin({ label: opts.label, ...(opts.session !== undefined ? { session: opts.session } : {}), ...(opts.direct !== undefined ? { direct: opts.direct } : {}) });
    this.#pol.set(g, kept(pol));
    return g;
  }
  /** 重新打开最上面那一条（小表不给 = HELD；小表不合法 = 抛，什么都没动）。打不开 = null。 */
  reopen(policy: GesturePolicy = HELD): Gesture | null {
    const p = problem(policy);
    if (p) throw new Error(`reopen: ${p}`);
    const g = this.#g.reopen();
    if (g) this.#pol.set(g, kept(policy));
    return g;
  }
  /** 不是经这里开的手势 = HELD。 */
  policyOf(g: Gesture): GesturePolicy { return this.#pol.get(g) ?? HELD; }
  /** 这个手势让空闲时的存盘等过几次。 */
  deferredOf(g: Gesture): number { return this.#deferred.get(g) ?? 0; }

  undo(): { readonly closed: "cancel" | "commit" | "back" | null; readonly undone: boolean } {
    const g = this.#g.open, h = this.#g.workpiece.history;
    if (!g) return { closed: null, undone: h.undo() !== null };
    const { close, thenUndo } = this.policyOf(g).undo;
    let closed: "cancel" | "commit" | "back" | null = null;
    if (close === "cancel") { g.cancel(); closed = "cancel"; }
    else if (close === "commit") { g.commit(); closed = "commit"; }   // 落定抛了 = 原样抛、手势还开着、没有撤销
    else if (close === "back") {
      if (g.marks >= 1) { g.backTo(g.marks - 1); return { closed: "back", undone: false }; }
      g.cancel(); closed = "cancel";
    } else return { closed: null, undone: false };
    return { closed, undone: g.closed && thenUndo ? h.undo() !== null : false };
  }
  redo(): { readonly closed: "cancel" | null; readonly redone: boolean } {
    const g = this.#g.open, h = this.#g.workpiece.history;
    if (!g) return { closed: null, redone: h.redo() !== null };
    if (this.policyOf(g).redo === "ignore") return { closed: null, redone: false };
    g.cancel();
    return { closed: "cancel", redone: h.redo() !== null };
  }
  interrupt(): "cancel" | "commit" | "stay" | null {
    const g = this.#g.open;
    if (!g) return null;
    const how = this.policyOf(g).interrupted;
    if (how === "cancel") { g.cancel(); return "cancel"; }
    if (how === "stay") return "stay";
    try { g.commit(); return "commit"; } catch (e) { if (!g.closed) return "stay"; throw e; }
  }
  beforeSave(kind: "idle" | "explicit" | "leaving"): "go" | "wait" | "ask" {
    if (kind !== "idle" && kind !== "explicit" && kind !== "leaving") throw new Error(`beforeSave: idle | explicit | leaving, got ${JSON.stringify(kind)}`);
    const g = this.#g.open;
    if (!g) return "go";
    if (kind === "leaving") { g.cancel(); return "go"; }
    const pol = this.policyOf(g);
    if (kind === "idle") {
      if (pol.idleSave === "wait") { this.#deferred.set(g, this.deferredOf(g) + 1); return "wait"; }
      g.cancel(); return "go";
    }
    if (pol.explicitSave === "ask") return "ask";
    if (pol.explicitSave === "cancel") { g.cancel(); return "go"; }
    try { g.commit(); return "go"; } catch (e) { if (!g.closed) return "ask"; throw e; }
  }
}
