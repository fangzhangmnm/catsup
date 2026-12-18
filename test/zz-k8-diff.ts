// test/zz-one-ledger-diff.test.ts —— 元婴返工工单第 5 刀：三本账并成一本，新旧两套对着跑（临时；对完删，连 arrays-old.ts）。
// created 2026-12-18 by Claude Opus 5.5。同一串随机的动作（写、立记号、回到记号、发布一帧、落定、取消、撤销、重做、问「这一步 / 最近一个记号以来」）
// 各在一份工件上跑：一份挂第 5 刀之前的 Arrays（arrays-old.ts），一份挂新的。每一下之后比：表的样子、交回的每一份变动、历史的字节、cellsBefore（新的可以少报照旧没变的格）。
import { describe, it } from "node:test";
import * as U from "../src/document-model/undo/index.ts";
import { Arrays as OldArrays } from "../src/document-model/undo/arrays-old.ts";
import { arraysSubject } from "./undo-arrays-kit.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";

const ser = (x: unknown): string => JSON.stringify(x, (_k, v) => (ArrayBuffer.isView(v) ? Array.from(v as Int32Array) : v instanceof Map ? [...v] : v));
// 表那一格是 Map，先后没有意思（合起来看的那一份照段的先后插）：照名字排了再比
const rep = (c: U.Changes | null | undefined): string => {
  if (!c) return "null";
  const a = c.reports.get("a") as { tables: Map<string, unknown> } | undefined;
  return ser({ why: c.why, a: a ? { ...a, tables: [...a.tables].sort((x, y) => (x[0] < y[0] ? -1 : 1)) } : null });
};

function run(seed: number, steps: number): void {
  const ctl = seededRandom(seed);
  const so = arraysSubject("a", OldArrays as never), sn = arraysSubject("a");
  const wo = new U.Workpiece({ quotaBytes: seed % 3 === 0 ? 20000 : undefined } as never), wn = new U.Workpiece({ quotaBytes: seed % 3 === 0 ? 20000 : undefined } as never);
  const s0 = Math.floor(ctl() * 1e9);
  const ho = so.make(wo, seededRandom(s0)), hn = sn.make(wn, seededRandom(s0));
  let po: U.Step | null = null, pn: U.Step | null = null, marks = 0;
  const same = (what: string, x: string, y: string) => { if (x !== y) throw new Error(`seed ${seed} #${i} ${what}\n old ${x}\n new ${y}`); };
  let i = 0;
  for (; i < steps; i++) {
    const r = ctl();
    if (process.env.TRACE) console.log(i, r.toFixed(3), po ? 'open' : 'closed', marks);
    if (!po) {
      if (r < 0.15) { same("undo", rep(wo.history.undo()?.changes), rep(wn.history.undo()?.changes)); }
      else if (r < 0.25) { same("redo", rep(wo.history.redo()?.changes), rep(wn.history.redo()?.changes)); }
      else { po = wo.begin(); pn = wn.begin(); marks = 0; }
    } else if (r < 0.45) {
      const k = Math.floor(ctl() * 1e9);
      let ro: string, rn: string;
      try { ro = so.write(ho, po.pass, seededRandom(k)); } catch (e) { ro = "THROW " + (e as Error).message.slice(0, 60); }
      try { rn = sn.write(hn, pn!.pass, seededRandom(k)); } catch (e) { rn = "THROW " + (e as Error).message.slice(0, 60); }
      same("write", ro, rn);
    } else if (r < 0.55) { po.mark(); pn!.mark(); marks++; }
    else if (r < 0.65) { const m = Math.floor(ctl() * (marks + 1)); po.rewindTo(m); pn!.rewindTo(m); marks = m; }
    else if (r < 0.72) { same("flush", rep(po.flush()), rep(pn!.flush())); }
    else if (r < 0.76) { same("changed", rep(po.changed()), rep(pn!.changed())); same("sinceMark", rep(po.changedSinceMark()), rep(pn!.changedSinceMark())); }
    else if (r < 0.80) {
      // cellsBefore：新的可以少报（退回记号放回去、没变的格）；共同的行值一样；只有旧的报的行，旧值 = 现在的值
      for (const since of ["step", "mark"] as const) for (const t of ho.a.names()) for (const c of ho.a.table(t)!.columns()) {
        const o = ho.a.cellsBefore(since, t, c.name), n = hn.a.cellsBefore(since, t, c.name);
        const om = new Map<number, string>(), nm = new Map<number, string>();
        if (o) o.rows.forEach((row, x) => om.set(row, ser(Array.from(o.values.slice(x * o.width, x * o.width + o.width)))));
        if (n) n.rows.forEach((row, x) => nm.set(row, ser(Array.from(n.values.slice(x * n.width, x * n.width + n.width)))));
        const col = ho.a.table(t)!.column(c.name), w = c.tuple_size ?? 1;
        for (const [row, v] of nm) same(`cellsBefore ${since} ${t}.${c.name} row ${row}`, om.get(row) ?? "missing", v);
        for (const [row, v] of om) if (!nm.has(row)) same(`cellsBefore ${since} ${t}.${c.name} row ${row} (only old)`, v, ser(Array.from(col.slice(row * w, row * w + w))));
      }
    }
    else if (r < 0.93) {
      let co: string, cn: string;
      try { co = rep(po.commit()); } catch (e) { co = "THROW"; }
      try { cn = rep(pn!.commit()); } catch (e) { cn = "THROW"; }
      same("commit", co, cn); po = pn = null;
    } else { same("cancel", rep(po.cancel()), rep(pn!.cancel())); po = pn = null; }
    same("table", so.snap(ho), sn.snap(hn));
    same("history", ser(wo.history.entries().map((e) => [e.bytes])), ser(wn.history.entries().map((e) => [e.bytes])));
  }
}

describe("第 8 刀：少抄两遍的和第 5 刀的对着跑（临时）", () => {
  for (let seed = 1; seed <= 200; seed++) it(`种子 ${seed}`, () => run(seed, 600));
});
