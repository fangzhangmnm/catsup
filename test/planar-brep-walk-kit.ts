// test/planar-brep-walk-kit.ts —— planar-brep 的公共随机乱走：叫的人只说「这份几何上下一步做什么」，每一步查什么都在这里。不叫 .test.ts。
// created 2026-12-25 by Claude Code（BRep 工单第 32 刀）。规矩 = ai-docs/20261222-planar-brep-engine-proposal.md 第十节第 3 条。
//
// 每一步：
//   ① 试一遍再取消：候选换成全扫的（活着的全交、先后打乱）。取消之后每一格和之前一样。
//   ② 正式做一遍、落定。拒了 = 每一格和之前一样。结果和 ① 是同一份几何（定义页 D7）。
//   ③ 几何类型的规矩「只查碰过的行」和「整份查」结论一样；整份自检（定义页 D3）过；产品的候选盖得住全扫。
//   ④ 换一份从头写出来的表再做一遍：行号、边的两头、圈从哪数起、整面反着存、同一批输入的先后都打乱。一半在写表的同一步里接着做（表里有删掉的行）。结果是同一份几何。
//   ⑤ 撤销一步 = 之前的每一格，重做 = 之后的每一格，两头的候选都再查一次。
// 同一串在每个原点各走一遍，每一步挪回来都是同一份几何。走完：存了再开，每一格一样；一路撤销到开头、再一路重做到最后，每一格一样。
// 哪一条不对就抛，说明是哪个种子、哪个原点、第几步、叫什么；④ 不一样还会单独换行号、单独换输入再试，说是哪一样引起的。
import type { Document, DocumentGesture, Registration } from "../src/document-model/document/index.ts";
import { STANDARD_REGISTRATIONS } from "../src/document-model/document/index.ts";
import { PLANAR_BREP_GRID } from "../src/document-model/geometry-type/index.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { faceBoxesOf, spatialIndexOf } from "../src/derived-data/of-document.ts";
import type { Grid, PlanarBrepWrite, Segment } from "../src/systems/planar-brep/index.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import type { Candidates } from "../ai-docs/20261222-planar-brep-engine-proposal.d.ts";
import { inspectDocument, savedFiles } from "./document-file-kit.ts";
import { bench, G, photo, samePhoto, step as stepOn, type Bench } from "./planar-brep-base-kit.ts";
import { reworded, rewording, type Op, type Rewording, type Verbs } from "./planar-brep-compare-kit.ts";
import { covers, fullScan } from "./planar-brep-full-scan.ts";
import { report, selfCheck } from "./planar-brep-self-check.ts";
import { brepOf, difference, EMPTY, gridText, locate, moved, shuffle, sub, writeBrep, type Brep, type Random } from "./planar-brep-shape.ts";

/** 做一步的时候手边有的。每一遍（试、正式、换一份表）各是一份，所以一步里不许留着上一遍的行号。 */
export interface Stand extends Rewording {
  readonly b: Bench;
  readonly g: DocumentGesture;
  /** 递给结算机的候选。叫命令的步用不着：命令自己读这份文档的派生数据。 */
  readonly candidates: Candidates;
  // mix、turned（Rewording）：先后不算数的一批输入、两头不算数的一批线段，交出去之前各过一道，换一份表做的时候就会打乱。先后算数的不要过。
  /** 开一段写表。at = 照位置找这一刻的行（散几何）。 */
  segment<T>(program: (w: PlanarBrepWrite, at: ReturnType<typeof locate>) => T): T;
}
/** 一步。东西一律照位置点名（targets、locate），不带行号。拒 = 命令说做不了，或者抛 CommandCanceled。 */
export interface WalkStep { readonly name: string; run(s: Stand): void }
/** 挑下一步：一个种子一个原点叫一次，交回来的那个函数每一步叫一次。只许用给的随机数，位置只许从几何和原点来。null = 这一步不做。 */
export type Picker = (rnd: Random, origin: Grid) => (b: Brep, step: number) => WalkStep | null;

const L = PLANAR_BREP_GRID.coordinateLimit, ROOM = 1_000_000_000;
/** 原点，和贴着坐标范围两头的两处（留 1 千米，走不出去）。 */
export const ORIGINS: readonly Grid[] = [[0, 0, 0], [L - ROOM, ROOM - L, L - ROOM], [ROOM - L, ROOM - L, L - ROOM]];

export interface WalkOptions {
  readonly seeds: readonly number[];
  readonly steps: number;
  readonly pick: Picker;
  /** 从哪一份走起（写在头一个原点上的样子）。默认空的。 */
  readonly start?: Brep;
  readonly origins?: readonly Grid[];
  readonly registrations?: readonly Registration[];
  /** 产品的候选。默认 = 这份文档的点边索引和面包围盒。 */
  readonly candidates?: (d: Document) => Candidates;
}
export interface Walked { /** 真做了的步数（拒的也算），几个原点合计。 */ readonly steps: number; /** 每一种：「名字 成」「名字 拒」几次。 */ readonly met: Readonly<Record<string, number>> }

const AS_GIVEN: Rewording = { mix: (xs) => [...xs], turned: (xs) => [...xs] };
export const productCandidates = (d: Document): Candidates => ({ points: (asset) => spatialIndexOf(d).get(asset), faces: (asset) => faceBoxesOf(d).get(asset) });
/** 拒的话里带着位置和行号，只比是哪一种（command-registry 的 code）。 */
const kindOf = (said: string | null): string | null => (said === null ? null : said.split(": ")[0]);
const saying = (said: string | null): string => (said === null ? "做了" : `拒了（${said}）`);
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function walkBrep(options: WalkOptions): Promise<Walked> {
  const { seeds, steps, pick, start = EMPTY, origins = ORIGINS, registrations = [], candidates = productCandidates } = options, met: Record<string, number> = {};
  let done = 0;
  const stand = (b: Bench, g: DocumentGesture, c: Candidates, inputs?: Random): Stand => ({
    b, g, candidates: c,
    ...(inputs ? rewording(inputs) : AS_GIVEN),
    segment: (program) => g.runOpen([G], (tables) => { const w = b.writing(tables); return program(w, locate(w)); }),
  });

  /** ④：换一份表做同一步。对 = null。 */
  const otherwise = (step: WalkStep, before: Brep, want: { readonly said: string | null; readonly after: Brep }, rnd: Random, change: { readonly rows: boolean; readonly inputs: boolean }): string | null => {
    const b = bench({ registrations }), write = (w: PlanarBrepWrite): void => writeBrep(w, before, change.rows ? rnd : undefined), sameStep = rnd() < 0.5;
    if (!sameStep) b.run(write);
    let said: string | null;
    try {
      said = stepOn(b.d, step.name, (g) => {
        if (sameStep) g.runOpen([G], (tables) => write(b.writing(tables)));
        step.run(stand(b, g, candidates(b.d), change.inputs ? rnd : undefined));
      });
    } catch (e) { return `抛了 ${message(e)}`; }
    if (kindOf(said) !== kindOf(want.said)) return `原来${saying(want.said)}，这一份${saying(said)}`;
    if (b.seen.disagreed.length) return `规矩两种查法结论不一样：${b.seen.disagreed.join("；")}`;
    if (said !== null) return null;
    return difference(want.after, brepOf(b.read()), { names: ["原来的", "换过的"] }) ?? (report(selfCheck(b.read())) || null);
  };
  const blame = (step: WalkStep, before: Brep, want: { readonly said: string | null; readonly after: Brep }, rnd: Random): string => {
    const tried = (change: { rows: boolean; inputs: boolean }): boolean => Array.from({ length: 8 }).some(() => otherwise(step, before, want, rnd, change) !== null);
    const alone = [...(tried({ rows: false, inputs: false }) ? ["什么都不换，从头写一份表"] : []), ...(tried({ rows: true, inputs: false }) ? ["只换行号和存法"] : []), ...(tried({ rows: false, inputs: true }) ? ["只换输入的先后和线段的两头"] : [])];
    return alone.length ? `单独试：${alone.join("、")}也不对` : "单独换一样试不出来";
  };

  for (const seed of seeds) {
    const first: { said: string | null; after: Brep }[] = [];
    for (const [nth, origin] of origins.entries()) {
      const by = sub(origin, origins[0]), next = pick(seededRandom(seed), origin), vary = seededRandom(7919 * seed + nth);
      const b = bench({ registrations }), offered = candidates(b.d);
      b.run((w) => writeBrep(w, moved(start, by)));
      const shots = [photo(b.d)], covered = (where: string): void => { const lack = covers(offered, b.d.reader, G, [PLANAR_BREP_GRID.snapRadius, 1000]); if (lack !== null) throw new Error(`${where}：候选 ${lack}`); };
      let taken = 0;
      for (let k = 0; k < steps; k++) {
        const before = brepOf(b.read()), step = next(before, k);
        if (!step) continue;
        const where = `种子 ${seed}、原点 ${gridText(origin)}、第 ${k} 步「${step.name}」`, shot = shots[shots.length - 1], fail = (what: string): never => { throw new Error(`${where}：${what}`); };
        const go = (what: string, run: (g: DocumentGesture) => void, end?: "cancel"): string | null => { try { return stepOn(b.d, step.name, run, end); } catch (e) { throw new Error(`${where}：${what}抛了 ${message(e)}`, { cause: e }); } };
        // ①
        let tried: Brep = before;
        const trying = go("候选换成全扫的，试一遍，", (g) => { step.run(stand(b, g, fullScan(b.d.reader, { wide: true, mix: (xs) => shuffle(xs, vary) }))); tried = brepOf(b.read()); }, "cancel");
        samePhoto(photo(b.d), shot, `${where}：取消之后，照片`);
        // ②
        const top = b.d.topHistoryStep(), said = go("", (g) => step.run(stand(b, g, offered))), after = brepOf(b.read()), now = photo(b.d);
        done++; met[`${step.name} ${said === null ? "成" : "拒"}`] = (met[`${step.name} ${said === null ? "成" : "拒"}`] ?? 0) + 1;
        if (said !== null) samePhoto(now, shot, `${where}：拒了（${said}）之后，照片`);
        const byCandidates = kindOf(said) !== kindOf(trying) ? `产品的候选：${saying(said)}；全扫的：${saying(trying)}` : said === null ? difference(after, tried, { names: ["产品的候选", "全扫的"] }) : null;
        if (byCandidates !== null) fail(`候选多几个、换了先后，结果不一样。${byCandidates}`);
        // ③
        if (b.seen.disagreed.length) fail(`规矩两种查法结论不一样：${b.seen.disagreed.join("；")}`);
        const broken = report(selfCheck(b.read()));
        if (broken) fail(broken);
        covered(where);
        // ④
        const want = { said, after }, apart = otherwise(step, before, want, vary, { rows: true, inputs: true });
        if (apart !== null) fail(`换一份表做同一步，结果不一样。${apart}\n        ${blame(step, before, want, vary)}`);
        // 几个原点
        if (nth === 0) first.push(want);
        else {
          const one = first[taken];
          if (!one) fail("头一个原点上没有这一步");
          const shifted = kindOf(one.said) !== kindOf(said) ? `头一个原点上${saying(one.said)}，这里${saying(said)}` : difference(moved(one.after, by), after, { names: ["头一个原点上做的，挪过来", "这里做的"] });
          if (shifted !== null) fail(`挪到这里做，结果不一样。${shifted}`);
        }
        taken++;
        // ⑤
        if (b.d.topHistoryStep() === top) { samePhoto(now, shot, `${where}：没有进历史，照片`); continue; }
        b.d.undo(); samePhoto(photo(b.d), shot, `${where}：撤销之后，照片`); covered(`${where}：撤销之后`);
        b.d.redo(); samePhoto(photo(b.d), now, `${where}：重做之后，照片`); covered(`${where}：重做之后`);
        shots.push(now);
      }
      const end = `种子 ${seed}、原点 ${gridText(origin)}、走完`;
      if (nth > 0 && taken !== first.length) throw new Error(`${end}：头一个原点上做了 ${first.length} 步，这里 ${taken} 步`);
      let n = 0;
      const door = await inspectDocument(memoryFiles(await savedFiles(b.d)), { registrations: [...STANDARD_REGISTRATIONS, ...registrations], sources: { mintEtag: () => `r${++n}`, now: () => "now" } });
      if (door.blocking.length + door.droppable.length) throw new Error(`${end}：存了再开，有 ${door.blocking.length + door.droppable.length} 处读不了`);
      samePhoto(photo(door.open()), shots[shots.length - 1], `${end}：存了再开，照片`);
      for (let i = shots.length - 2; i >= 0; i--) { b.d.undo(); samePhoto(photo(b.d), shots[i], `${end}：一路撤销到第 ${i} 份，照片`); }
      for (let i = 1; i < shots.length; i++) { b.d.redo(); samePhoto(photo(b.d), shots[i], `${end}：一路重做到第 ${i} 份，照片`); }
    }
  }
  return { steps: done, met };
}

/** 和老内核对标用的那一串操作（compare-kit 的 Op、Verbs）也能拿来走：同一份动词表，两头都用。 */
export const opsAsSteps = (verbs: Verbs, ops: (rnd: Random, origin: Grid) => (b: Brep, step: number) => Op | null): Picker => (rnd, origin) => {
  const next = ops(rnd, origin);
  return (b, step) => {
    const op = next(b, step);
    if (!op) return null;
    const verb = verbs[op.op] as ((g: DocumentGesture, op: Op, b: Bench) => void) | undefined;
    if (!verb) throw new Error(`还没有动词 ${op.op}`);
    return { name: op.op, run: (s) => verb(s.g, reworded(op, s), s.b) };
  };
};
