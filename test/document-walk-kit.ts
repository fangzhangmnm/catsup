// test/document-walk-kit.ts —— 公共的对拍底座（大刀第二十二刀第 3 节；施工单 ai-docs/20261121-big-knife-workorder.md「第二十二刀」和「补」第 5 件）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 3 段）。以后每一刀都用它。只经 document 的口。
// 收一个造文档的函数（底座递进去它自己的一张登记单，造的人照自己要的登记单再加上它）、几组种子、每组几下；可以再收几种额外的动作。
// 随机做：手势的八个口和 runGesture、重新打开最上面那一条（第二十四刀）（命令从清单里有的命令随机挑，参数有对的也有乱写的）、撤销、重做、存一次再确认（或者不要）。
// 乱写的有：指着不在的东西；摆出圈；同一张清单里重号；非数；参数的样子不对；一条写了一半就抛的命令（底座自己那张登记单登记的 walkKit.halfWrite）。
// 每一下之后查三样：① 名单上每张表两张照片逐字一样、拍的时候没抛；② 没有手势开着时 checkRules() 是空的（手势里的样子可以暂时摆出圈，
//   规矩是落定前才查；施工单「补」第 6 件）；③ 没有手势开着时（隔几下查一次）撤到头 = 开头的样子，
//   再重做回来（撤了几步就重做几步）= 刚才的样子。
// 比照片在发布之后（补第 5 件）：有手势开着就先 publishFrame()，听发布的表才跟得上。
// 新表一上名单就自动被这套查到。哪一下不对 = 抛，错里写着种子、第几下、做的是什么、哪张表。
import type { Call, Json } from "../lib/undo/index.ts";
import type { AssetDoc } from "../lib/asset-workpiece/index.ts";
import type { Document, Registration } from "../lib/document/index.ts";

export interface WalkAction { readonly name: string; run(d: Document, rnd: () => number): void }
export interface WalkOptions {
  /** 造一份文档。extra = 底座自己的登记单（写了一半就抛的那条命令），造的人要把它加进 registrations。 */
  readonly make: (extra: readonly Registration[]) => Document;
  readonly seeds: readonly number[];
  readonly steps: number;
  /** 额外的动作，和底座自己的混在一起随机挑。 */
  readonly actions?: readonly WalkAction[];
  /** 额外的命令（第二十三刀第 3 节）：底座自己的 appendCommand / modifyPreviousCommand / runGesture 每要一条命令，一半从这里取（照文档现在的样子挑）。 */
  readonly calls?: (d: Document, rnd: () => number) => Call;
  /** 撤到头再重做到底：隔几下查一次（默认 10）。 */
  readonly roundTripEvery?: number;
}
export interface WalkReport { readonly steps: number; readonly threw: number; readonly done: Readonly<Record<string, number>> }

const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const pid = (n: number): string => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
const J = (v: unknown) => JSON.stringify(v);
function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** 底座自己的登记单：一条写了一半就抛的命令（先加一样东西，再抛）。 */
const KIT_REG: Registration = {
  name: "walk-kit",
  commands: (reg) => reg.define({
    name: "walkKit.halfWrite", tier: "low", doc: "Test only: adds an asset, then throws halfway.",
    params: { guid: { shape: { kind: "guid" }, doc: "The new asset's guid." } },
    run(w, p, a) { w.add(p, a.guid as string, "definitions", { name: "half" }); throw new Error("walkKit.halfWrite: thrown halfway on purpose"); },
  }),
};
export const WALK_KIT_REGISTRATION: Registration = Object.freeze(KIT_REG);

/** 一条随机的命令：对的、乱写的都有。 */
function baseCommand(rnd: () => number): Call {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const G = () => gid(1 + Math.floor(rnd() * 6)), NOBODY = gid(0x99), Pd = () => pid(1 + Math.floor(rnd() * 5));
  const item = (): Json => ({ guid: Pd(), asset: { ref: rnd() < 0.85 ? G() : NOBODY } });
  const list = (): Json[] => { const n = Math.floor(rnd() * 3); const out: Json[] = []; for (let i = 0; i < n; i++) out.push(item()); return out; };
  const v = (): Json => pick<Json>([1, 2, "a", null, [1, 2], { k: 1 }]);
  switch (Math.floor(rnd() * 28)) {
    case 0: case 1: case 24: case 25: return { name: "asset.add", args: { guid: G(), type: rnd() < 0.8 ? "definitions" : pick(["materials", "nonsense-type"]), properties: rnd() < 0.6 ? { parts: list(), name: "n" } : { name: "m" } } };
    case 26: case 27: return { name: "part.add", args: { owner: G(), part: { guid: Pd(), asset: G() } } };
    case 2: return { name: "asset.copy", args: { from: G(), to: G() } };
    case 3: { const g = G(); return { name: "asset.delete", args: { guids: rnd() < 0.15 ? [g, g] : [g] } }; }                       // 重号
    case 4: return { name: "asset.setPropertyValues", args: { guid: G(), at: [], ids: ["name"], values: [v()] } };
    case 5: return { name: "asset.setPropertyValues", args: { guid: G(), at: [], ids: ["parts"], values: [rnd() < 0.3 ? [item(), { guid: pid(1), asset: { ref: G() } }, { guid: pid(1), asset: { ref: G() } }] : list()] } };   // 同一张清单里重号
    case 6: return { name: "asset.setPropertyValues", args: { guid: G(), at: ["parts"], by: "guid", ids: [Pd()], sub: ["asset", "ref"], value: G() } };   // 摆出圈也从这里来
    case 7: return { name: "asset.deletePropertyValues", args: rnd() < 0.5 ? { guid: G(), at: [], ids: ["name"] } : { guid: G(), at: ["parts"], by: "guid", ids: [Pd()] } };
    case 8: return { name: "asset.insertPropertyItems", args: { guid: G(), at: ["parts"], by: "guid", items: [item()], ...(rnd() < 0.3 ? { before: Pd() } : {}) } };
    case 9: return { name: "asset.remapUsers", args: { map: { [G()]: G() } } };
    case 10: return { name: "asset.shallowCopy", args: { pairs: [[G(), G()]] } };
    case 11: case 12: return { name: "part.add", args: { owner: G(), part: { guid: Pd(), asset: rnd() < 0.9 ? G() : NOBODY }, ...(rnd() < 0.3 ? { before: Pd() } : {}) } };
    case 13: return { name: "part.delete", args: { owner: G(), parts: [Pd()] } };
    case 14: return { name: "part.makeUnique", args: { owner: G(), parts: [Pd()], guid: G() } };
    case 15: return { name: "part.reorder", args: { owner: G(), part: Pd(), ...(rnd() < 0.5 ? { before: Pd() } : {}) } };
    case 16: return { name: "part.revertProperty", args: { owner: G(), parts: [Pd()], name: "color" } };
    case 17: return { name: "part.setAsset", args: { owner: G(), parts: [Pd()], asset: G() } };            // 摆出圈
    case 18: return { name: "part.setOwner", args: { owner: G(), part: Pd(), to: G() } };
    case 19: return { name: "part.setProperty", args: { owner: G(), parts: [Pd()], name: "color", value: v() } };
    case 20: return { name: "asset.setPropertyValues", args: { guid: G(), at: [], ids: ["name"], values: [NaN as unknown as Json] } };   // 非数
    case 21: return pick<Call>([                                                                                                    // 参数的样子不对
      { name: "asset.add", args: 42 as unknown as Json },
      { name: "part.add", args: { owner: G(), part: "not a part" } },
      { name: "asset.delete", args: { guids: "x" } },
      { name: "asset.setPropertyValues", args: { guid: G(), at: [], ids: ["name"] } },
      { name: "no.suchCommand", args: {} },
    ]);
    case 22: return { name: "walkKit.halfWrite", args: { guid: G() } };                                     // 写了一半就抛
    default: return { name: "asset.setPropertyValues", args: { guid: G(), at: [], ids: ["parts"], values: [[{ guid: pid(7), asset: { ref: G() } }]] } };
  }
}

/** 文档的样子：经读的面倒出全部东西（含戳和表的种类）。 */
export function look(d: Document): string {
  const r = d.reader;
  return J([...r.guids()].sort().map((g) => [g, (r.find(g, []) as AssetDoc | undefined), r.domains(g)]));
}

/** 跑一遍。哪一下不对 = 抛（错里有种子、第几下、动作、哪张表）。交回做了多少下、抛了几次、每种动作几次。 */
export function walkDocument(opts: WalkOptions): WalkReport {
  const every = opts.roundTripEvery ?? 10;
  const done: Record<string, number> = {};
  let steps = 0, threw = 0;
  for (const seed of opts.seeds) {
    const rnd = rng(seed), d = opts.make([WALK_KIT_REGISTRATION]);
    let marks: number[] = [];
    const command = (r: () => number): Call => (opts.calls && r() < 0.5 ? opts.calls(d, r) : baseCommand(r));
    const startLook = look(d);
    // 开头先落定一组合法的：1 摆 2、2 摆 3、3 空的、4 空的（部件图上一开始就有东西可查）
    d.runGesture([1, 2, 3, 4].map((k): Call => ({ name: "asset.add", args: { guid: gid(k), type: "definitions", properties: k < 3 ? { parts: [{ guid: pid(k), asset: { ref: gid(k + 1) } }] } : { name: `leaf${k}` } } })));
    const fail = (i: number, what: string, why: string): never => { throw new Error(`walk seed ${seed} step ${i} (${what}): ${why}`); };
    const own: WalkAction[] = [
      { name: "beginGesture", run: (x) => { x.beginGesture("walk"); marks = []; } },
      { name: "appendCommand", run: (x, r) => { const c = command(r); x.appendCommand(c.name, c.args); } },
      { name: "modifyPreviousCommand", run: (x, r) => { const c = command(r); x.modifyPreviousCommand(c.name, c.args); } },
      { name: "insertMark", run: (x) => { marks.push(x.insertMark()); } },
      { name: "rollbackToMark", run: (x, r) => { const m = marks.length && r() < 0.8 ? marks[Math.floor(r() * marks.length)] : Math.floor(r() * 6) - 1; x.rollbackToMark(m); } },
      { name: "publishFrame", run: (x) => { x.publishFrame(); } },
      { name: "commitGesture", run: (x) => { x.commitGesture(); } },
      { name: "cancelGesture", run: (x) => { x.cancelGesture(); } },
      { name: "runGesture", run: (x, r) => { const n = 1 + Math.floor(r() * 3), cs: Call[] = []; for (let k = 0; k < n; k++) cs.push(command(r)); x.runGesture(cs); } },
      { name: "undo", run: (x) => { x.undo(); } },
      { name: "redo", run: (x) => { x.redo(); } },
      // 第二十四刀第 0 节：重新打开最上面那一条；打开了 = 每条命令后面一个记号（0 到 n 都是能回到的记号）
      { name: "reopenGesture", run: (x) => { if (x.reopenGesture()) marks = Array.from({ length: x.gestureCommands!.length + 1 }, (_, k) => k); } },
      { name: "saveAndConfirm", run: (x, r) => { const s = x.file.freeze({ full: r() < 0.3 }); if (r() < 0.85) x.file.confirm(s); else x.file.discard(s); } },
    ];
    const all = [...own, ...(opts.actions ?? [])];
    for (let i = 0; i < opts.steps; i++) {
      // 手势开着时多半做手势里的口，关着时多半开一个或者 runGesture
      let a: WalkAction;
      if (d.gestureOpen) a = rnd() < 0.85 ? own[1 + Math.floor(rnd() * 7)] : all[Math.floor(rnd() * all.length)];
      else a = rnd() < 0.6 ? pickOf(own, ["beginGesture", "runGesture", "runGesture", "undo", "redo", "saveAndConfirm"], rnd) : all[Math.floor(rnd() * all.length)];
      done[a.name] = (done[a.name] ?? 0) + 1;
      steps++;
      try { a.run(d, rnd); } catch { threw++; }
      // ① 照片：比之前，有手势开着就先发布一帧（听发布的表才跟得上）
      if (d.gestureOpen) d.publishFrame();
      for (const p of d.tables.photos()) {
        if (p.error !== null) fail(i, a.name, `table ${p.name}: taking its photos threw ${String((p.error as Error)?.message ?? p.error)}`);
        if (J(p.snapshot) !== J(p.scratch)) fail(i, a.name, `table ${p.name}: its snapshot differs from a recount from scratch\n  snapshot ${J(p.snapshot)}\n  scratch  ${J(p.scratch)}`);
      }
      // ② 规矩从头查是空的：只在没有手势开着时查（手势里的样子可以暂时不合规矩，规矩是落定前才查）
      if (!d.gestureOpen) { const ps = d.checkRules(); if (ps.length) fail(i, a.name, `checkRules() is not empty: ${J(ps)}`); }
      // ③ 撤到头 = 开头的样子，重做到底 = 刚才的样子
      if (!d.gestureOpen && (i + 1) % every === 0) {
        const now = look(d);
        let n = 0;
        while (d.canUndo()) { d.undo(); n++; }
        const h = look(d);
        if (h !== startLook) fail(i, a.name, `undoing to the start does not give the start: ${firstDiff(startLook, h)}`);
        for (let k = 0; k < n; k++) d.redo();   // 撤了几步就重做几步（走之前可能还有可以重做的，不越过去）
        const back = look(d);
        if (back !== now) fail(i, a.name, `redoing to the end does not give what was there before undoing: ${firstDiff(now, back)}`);
      }
    }
  }
  return Object.freeze({ steps, threw, done: Object.freeze({ ...done }) });
}
/** 两个样子第一处不一样的地方（给错用）。 */
function firstDiff(a: string, b: string): string {
  const A = JSON.parse(a) as [string, unknown, unknown][], B = JSON.parse(b) as [string, unknown, unknown][];
  const m = new Map(B.map((x) => [x[0], x] as const));
  for (const x of A) { const y = m.get(x[0]); if (!y) return `${x[0]} is gone`; if (J(x) !== J(y)) return `${x[0]} was ${J(x)}, now ${J(y)}`; }
  for (const y of B) if (!A.some((x) => x[0] === y[0])) return `${y[0]} appeared: ${J(y)}`;
  return "same assets, different order";
}
function pickOf(xs: readonly WalkAction[], names: readonly string[], rnd: () => number): WalkAction {
  const n = names[Math.floor(rnd() * names.length)];
  return xs.find((x) => x.name === n)!;
}
