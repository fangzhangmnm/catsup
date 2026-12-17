// test/step-participant-contract.ts —— 参与者的合同测试：一套别家能拿去跑的（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 2 刀，8.5）。
// created 2026-12-16 by Claude Opus 5.5。第一个用户 = 绘制系统的「一笔」（test/paint-23-stroke-gesture.test.ts）。
// 合同 = src/document-model/undo/core.ts 的 StepParticipant。这里不看参与者里面，只经文档和 API 登记处的手势的口走，看外面的样子：
//   · 回到任何一个记号 = 那一刻的样子；从那里接着走、收尾、落定 = 和没退过一样（随机的走法，种子固定）。
//   · 走的当中看到的样子，和中间发布不发布无关。
//   · 取消 = 零痕迹，历史不多一步。
//   · 收尾了落定 = 历史里一步；撤一次回到开头，重做逐个数一样。
//   · 没收尾就落定 = 整步取消，说出是谁。
// 拿来用：写一个 ParticipantSubject 的造法（每次交一份全新的），在 describe 里叫 checkParticipantContract。
import { apiHandOf } from "./step-hand.ts";
import { it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import type { APIRegistry } from "../src/systems/api/registry.ts";
import { UnfinishedParticipantError } from "../src/document-model/undo/index.ts";

/** 一份全新的场面。 */
export interface ParticipantSubject {
  readonly d: Document;
  readonly api: APIRegistry;
  /** 这一家的参与者在名册上的名字。 */
  readonly name: string;
  /** 往前走第 i 步（0 到 steps − 1）：一条或几条命令。走了第 0 步之后参与者在名册上、没收尾。 */
  step(i: number): void;
  /** 收尾（一条命令）。 */
  finish(): void;
  /** true = 有一部分样子是记号不记的（一笔的尾巴：回到记号之后是空的）。这时「回到记号」只比接着走完的结果，不比退回那一刻；那一刻是什么样由这一家自己另测。 */
  readonly momentary?: true;
  /** 现在的样子：看得见的和真相都拍进一串数里。 */
  look(): ArrayLike<number>;
}

export const sameNumbers = (a: ArrayLike<number>, b: ArrayLike<number>, what: string): void => {
  eq(a.length, b.length, `${what}：长度`);
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) { assert(false, `${what}：第 ${i} 个数：${a[i]} ≠ ${b[i]}`); return; }
};
export const historyLength = (d: Document): number => { let n = 0; while (d.undo()) n++; for (let i = 0; i < n; i++) d.redo(); return n; };
/** 固定种子的随机数（mulberry32）。 */
export const seeded = (seed: number) => (): number => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function checkParticipantContract(what: string, steps: number, make: () => ParticipantSubject, seeds: readonly number[] = [1, 2, 3]): void {
  /** 一步不退地走完：开头的样子、每走一步之后的样子、落定之后的样子。 */
  const straight = () => {
    const s = make(), start = Array.from(s.look()), at: number[][] = [start];
    apiHandOf(s.api).beginGesture(what);
    for (let i = 0; i < steps; i++) { s.step(i); apiHandOf(s.api).publishFrame(); at.push(Array.from(s.look())); }
    s.finish();
    eq(apiHandOf(s.api).commitGesture(), "committed");
    return { s, start, at, end: Array.from(s.look()) };
  };
  it(`${what}：收尾了落定 = 历史里一步；撤一次回到开头，重做一样`, () => {
    const before = historyLength(make().d), { s, start, end } = straight();
    eq(historyLength(s.d), before + 1);
    assert(end.length !== start.length || end.some((v, i) => !Object.is(v, start[i])), "走完和开头不一样");
    eq(s.d.undo(), true); sameNumbers(s.look(), start, "撤");
    eq(s.d.redo(), true); sameNumbers(s.look(), end, "重做");
  });
  it(`${what}：回到任何一个记号 = 那一刻的样子；接着走、收尾 = 和没退过一样`, () => {
    const want = straight();
    for (const seed of seeds) {
      const s = make(), rnd = seeded(seed), marks: number[] = [];
      apiHandOf(s.api).beginGesture(what);
      let i = 0, back = 0;
      while (i < steps || back < 4) {
        if (i > 0 && (i === steps || rnd() < 0.35)) {   // 退：有时先收了尾再退
          if (rnd() < 0.3) s.finish();
          const to = Math.floor(rnd() * (i + 1));
          apiHandOf(s.api).rollbackToMark(to === 0 ? 0 : marks[to - 1]);
          i = to; back++; marks.length = to;
          if (rnd() < 0.7) { apiHandOf(s.api).publishFrame(); if (!s.momentary) sameNumbers(s.look(), want.at[i], `种子 ${seed}：退到第 ${i} 步之后`); }
        } else { s.step(i); i++; marks.push(apiHandOf(s.api).insertMark()); if (rnd() < 0.5) { apiHandOf(s.api).publishFrame(); sameNumbers(s.look(), want.at[i], `种子 ${seed}：走到第 ${i} 步`); } }
      }
      while (i < steps) s.step(i++);
      s.finish();
      eq(apiHandOf(s.api).commitGesture(), "committed");
      sameNumbers(s.look(), want.end, `种子 ${seed}：落定`);
      eq(s.d.undo(), true); sameNumbers(s.look(), want.start, `种子 ${seed}：撤`);
    }
  });
  it(`${what}：取消 = 零痕迹；没收尾就落定 = 整步取消，说出是谁`, () => {
    for (const how of ["cancel", "commit", "finish then cancel"] as const) {
      const s = make(), start = Array.from(s.look()), before = historyLength(s.d);
      apiHandOf(s.api).beginGesture(what);
      for (let i = 0; i < steps; i++) { s.step(i); if (i % 2) apiHandOf(s.api).publishFrame(); }
      assert(!!s.d.stepParticipant(s.name), "在名册上");
      if (how === "commit") {
        let got: unknown;
        try { apiHandOf(s.api).commitGesture(); } catch (e) { got = e; }
        assert(got instanceof UnfinishedParticipantError, `落定抛的是 ${String(got)}`);
        eq((got as UnfinishedParticipantError).who.map((w) => w.name).join(), s.name);
      } else { if (how !== "cancel") s.finish(); apiHandOf(s.api).cancelGesture(); }
      eq(s.api.gestureOpen, false); eq(s.d.stepParticipant(s.name), undefined);
      sameNumbers(s.look(), start, how); eq(historyLength(s.d), before, `${how}：历史`);
    }
  });
}
