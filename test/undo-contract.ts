// test/undo-contract.ts —— 组件的合同测试（大刀第一刀第 4 节；不叫 .test.ts 的工具文件）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。只经 lib/undo/index.ts。
// 给它一个或几个组件的「怎么造、怎么随机写一下、怎么拍一张能逐样比的照片、两张照片差在哪」，它就随机地走：
//   开一步、写、立记号、回到记号、发布一帧、落定、取消、撤销、重做；每走一下对着笨办法比。
// edited 2026-11-27 by Claude Opus 5.5（第五十六刀前的元婴修）：立记号 / 回到记号各叫组件一下（marked / rewound），照片外面的账跟着记号退。
// 笨办法 = 要紧的时刻整份拍照存着（这一步的开头、每个记号、上一次发布、每一条历史的前后）。
// 每个组件还带一个影子（subject 自己维护的平的模型）：写的时候组件和影子一起写，于是「现在的样子」每一下都能对。
import * as U from "../lib/undo/index.ts";

export interface Subject<H = unknown> {
  /** 组件的名字（也是 reports 的键）。 */
  readonly name: string;
  /** 造出来、挂上（构造器里 attach），放好开头的数据。 */
  make(wp: U.Workpiece, rnd: () => number): H;
  /** 一步里随机写一下：组件和影子一起改。写法不合规矩的那种也可以出：交回 "threw" = 预期它抛、什么都没动（影子不改）。 */
  write(h: H, pass: U.WritePass, rnd: () => number): "ok" | "threw";
  /** 组件现在的样子拍一张（字符串，逐样比）。 */
  snap(h: H): string;
  /** 影子现在的样子拍一张（和 snap 同一个格式）。 */
  shadow(h: H): string;
  /** 把影子换成这张照片。 */
  restore(h: H, s: string): void;
  /** 两张照片差在哪，整理成和 norm 一样的格式；没差 = null。 */
  diff(a: string, b: string): { readonly key: string } | null;
  /** 组件报的「变了什么」整理成同一个格式。 */
  norm(reported: object): { readonly key: string };
  /** 开了新的一步（影子里只在一步之内有效的东西在这里清；第二十四刀：这一步里删过的行号）。没有就不叫。 */
  stepBegan?(h: H): void;
  /** 立了一个记号 / 回到第 k 个记号（影子里照片外面的、要跟着记号退的账在这里存和换回；第五十六刀：这一步里删过的行号）。没有就不叫。 */
  marked?(h: H): void;
  rewound?(h: H, k: number): void;
  /** 活着的记录有几条（组件自己数 seal / swap / dispose 的，测 dispose 用；没有就不查）。 */
  liveRecords?(h: H): number;
  /** 塞一个会抛的：true = 下一次 swap 抛。 */
  arm?(h: H, on: boolean): void;
  /** 塞一个会抛的：下一次 seal 抛（只抛一次）。 */
  armSeal?(h: H): void;
}

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface WalkReport { readonly moves: Record<string, number>; readonly entriesMax: number; readonly evicted: number; readonly flipErrors: number; readonly threw: number }

class Fail extends Error {}
const must = (ok: boolean, msg: () => string) => { if (!ok) throw new Fail(msg()); };

/** 随机地走 steps 下。subjects 同挂一份工件。quotaBytes 给了 = 用小额度逼出驱逐。 */
export function walk(subjects: readonly Subject[], seed: number, steps: number, opts: { quotaBytes?: number } = {}): WalkReport {
  const rnd = rng(seed);
  const wp = new U.Workpiece(opts.quotaBytes ? { quotaBytes: opts.quotaBytes } : {});
  const hs = subjects.map((s) => s.make(wp, rnd));
  const snaps = () => subjects.map((s, i) => s.snap(hs[i]));
  const moves: Record<string, number> = {};
  let entriesMax = 0, flipErrors = 0, threw = 0;
  let heard: U.Changes[] = [];
  wp.onChanges((c) => heard.push(c));

  let lastPub = snaps();
  let stepStart: string[] | null = null;
  let marks: string[][] = [];
  let step: U.Step | null = null;
  /** 历史的每一条：前后的照片、它里面有哪些组件。 */
  const hist = new Map<number, { before: string[]; after: string[]; has: boolean[] }>();
  let at = "";

  const restoreAll = (s: string[]) => subjects.forEach((x, i) => x.restore(hs[i], s[i]));
  const same = (a: string[], b: string[]) => a.every((x, i) => x === b[i]);
  const checkNow = () => subjects.forEach((x, i) => {
    const got = x.snap(hs[i]), want = x.shadow(hs[i]);
    must(got === want, () => `${at}: ${x.name} 现在的样子不对\n 组件 ${got}\n 影子 ${want}`);
  });
  /** 一份 Changes 对着两张照片的差。 */
  const checkChanges = (c: U.Changes, from: string[], to: string[], why: U.Changes["why"]) => {
    must(c.why === why, () => `${at}: why = ${c.why}，应该是 ${why}`);
    subjects.forEach((x, i) => {
      const want = x.diff(from[i], to[i]);
      const got = c.reports.get(x.name);
      if (!want) { must(!got, () => `${at}: ${x.name} 没变，却报了 ${JSON.stringify(got && x.norm(got))}`); return; }
      must(!!got, () => `${at}: ${x.name} 变了 ${want.key}，没报`);
      const n = x.norm(got!);
      must(n.key === want.key, () => `${at}: ${x.name} 报的不对\n 报 ${n.key}\n 应 ${want.key}`);
    });
    must(c.reports.size === [...c.reports.keys()].filter((k) => subjects.some((s) => s.name === k)).length, () => `${at}: reports 里有不认识的组件`);
  };
  /** 发布了一份：对上一次发布的照片，订阅的人听到的就是它（空的不叫）。 */
  const published = (c: U.Changes, why: U.Changes["why"]) => {
    const now = snaps();
    checkChanges(c, lastPub, now, why);
    if (c.reports.size) must(heard.length === 1 && heard[0] === c, () => `${at}: 订阅的人听到 ${heard.length} 份（应该是交回的那一份）`);
    else must(heard.length === 0, () => `${at}: 空的清单也叫了订阅的人`);
    heard = [];
    lastPub = now;
  };
  const quiet = () => { must(heard.length === 0, () => `${at}: 不该发布的时候发布了`); };
  const checkHistory = () => {
    const es = wp.history.entries();
    entriesMax = Math.max(entriesMax, es.length);
    let prev = 0;
    for (const e of es) { must(hist.has(e.id) && e.id > prev, () => `${at}: 历史里有一条不认识或者乱序的 ${e.id}`); prev = e.id; }
    const pos = wp.history.position;
    must(pos >= 0 && pos <= es.length, () => `${at}: 游标 ${pos} 出界`);
    must(wp.history.canUndo() === pos > 0 && wp.history.canRedo() === pos < es.length, () => `${at}: canUndo / canRedo 和游标对不上`);
    const u = wp.history.usageBytes();
    must(Number.isFinite(u) && (es.length ? u > 0 : u === 0), () => `${at}: 占的字节 ${u}（${es.length} 条）`);
    subjects.forEach((x, i) => {
      if (!x.liveRecords) return;
      const want = es.filter((e) => hist.get(e.id)!.has[i]).length;
      const got = x.liveRecords(hs[i]);
      must(got === want, () => `${at}: ${x.name} 活着的记录 ${got} 条，历史里该有 ${want} 条（丢掉的没 dispose，或者多 dispose 了）`);
    });
  };
  const expectThrow = (f: () => unknown, what: string): unknown => { let e: unknown = null; try { f(); } catch (y) { e = y; } must(e instanceof Error, () => `${at}: ${what} 应该抛`); return e; };

  for (let n = 0; n < steps; n++) {
    const r = rnd();
    if (!step) {
      if (r < 0.5) {
        at = `#${n} begin`; moves.begin = (moves.begin ?? 0) + 1;
        step = wp.begin(); stepStart = snaps(); marks = [];
        subjects.forEach((x, i) => x.stepBegan?.(hs[i]));
        must(wp.open === step && step.state === "open" && step.marks === 0, () => `${at}: 开的一步不对`);
        expectThrow(() => wp.begin(), "开着一步时再开一步");
      } else if (r < 0.62 && wp.history.canUndo() && subjects.some((x) => x.arm)) {
        // 塞一个会抛的组件：撤销或重做到一半出错 = 全部回到没动、游标不动
        const dir = rnd() < 0.5 ? "undo" : "redo";
        if (dir === "redo" && !wp.history.canRedo()) continue;
        at = `#${n} ${dir} 带炸弹`;
        const before = snaps(), pos = wp.history.position;
        subjects.forEach((x, i) => x.arm?.(hs[i], true));
        let e: unknown = null, res: ReturnType<U.History["undo"]> = null;
        const peeked = wp.history.peek(dir);
        try { res = wp.history[dir](); } catch (y) { e = y; }
        subjects.forEach((x, i) => x.arm?.(hs[i], false));
        if (e) {
          must(e instanceof U.FlipError, () => `${at}: 抛的不是 FlipError：${String(e)}`);
          flipErrors++; moves.flipError = (moves.flipError ?? 0) + 1;
          must(same(snaps(), before) && wp.history.position === pos, () => `${at}: 对调到一半出错之后没有全部回去`);
          quiet();
        } else {
          // 这一条里没有那个会抛的组件：照普通的撤销 / 重做对
          must(!!res && res.entry === peeked, () => `${at}: 交回的不是 peek 的那一条`);
          const h = hist.get(peeked!.id)!;
          restoreAll(dir === "undo" ? h.before : h.after);
          checkNow();
          published(res!.changes, dir);
        }
      } else if (r < 0.8) {
        at = `#${n} undo`; moves.undo = (moves.undo ?? 0) + 1;
        const top = wp.history.peek("undo");
        const got = wp.history.undo();
        if (!top) { must(got === null, () => `${at}: 没得撤却交回了东西`); quiet(); }
        else {
          must(!!got && got.entry === top, () => `${at}: 撤的不是 peek 的那一条`);
          const h = hist.get(top.id)!;
          restoreAll(h.before); checkNow(); published(got!.changes, "undo");
        }
      } else {
        at = `#${n} redo`; moves.redo = (moves.redo ?? 0) + 1;
        const top = wp.history.peek("redo");
        const got = wp.history.redo();
        if (!top) { must(got === null, () => `${at}: 没得重做却交回了东西`); quiet(); }
        else {
          must(!!got && got.entry === top, () => `${at}: 重做的不是 peek 的那一条`);
          const h = hist.get(top.id)!;
          restoreAll(h.after); checkNow(); published(got!.changes, "redo");
        }
      }
      checkHistory();
      continue;
    }
    // 一步开着
    if (r < 0.5) {
      const i = Math.floor(rnd() * subjects.length);
      at = `#${n} write ${subjects[i].name}`; moves.write = (moves.write ?? 0) + 1;
      const before = subjects[i].snap(hs[i]);
      const res = subjects[i].write(hs[i], step.pass, rnd);
      if (res === "threw") { threw++; must(subjects[i].snap(hs[i]) === before, () => `${at}: 抛了却动了东西`); }
      checkNow(); quiet();
      expectThrow(() => wp.history.undo(), "一步开着时撤销");
    } else if (r < 0.6) {
      at = `#${n} mark`; moves.mark = (moves.mark ?? 0) + 1;
      const k = step.mark();
      marks.push(snaps());
      subjects.forEach((x, i) => x.marked?.(hs[i]));
      must(k === marks.length && step.marks === k, () => `${at}: 记号是第 ${k} 个，应该是第 ${marks.length} 个`);
      quiet();
    } else if (r < 0.72) {
      const k = Math.floor(rnd() * (marks.length + 1));
      at = `#${n} rewindTo ${k}/${marks.length}`; moves.rewind = (moves.rewind ?? 0) + 1;
      expectThrow(() => step!.rewindTo(marks.length + 1), "回到不存在的记号");
      expectThrow(() => step!.rewindTo(-1), "回到 -1");
      step.rewindTo(k);
      const want = k === 0 ? stepStart! : marks[k - 1];
      marks.length = k;
      subjects.forEach((x, i) => x.rewound?.(hs[i], k));
      must(step.marks === k, () => `${at}: 回到之后 marks = ${step!.marks}`);
      restoreAll(want); checkNow(); quiet();
    } else if (r < 0.78) {
      at = `#${n} changed`; moves.changed = (moves.changed ?? 0) + 1;
      checkChanges(step.changed(), stepStart!, snaps(), "step"); quiet();
    } else if (r < 0.85) {
      at = `#${n} flush`; moves.flush = (moves.flush ?? 0) + 1;
      published(step.flush(), "frame");
    } else if (r < 0.95) {
      at = `#${n} commit`; moves.commit = (moves.commit ?? 0) + 1;
      const now = snaps(), len0 = wp.history.entries().length, pos0 = wp.history.position;
      const diffs = subjects.map((x, i) => x.diff(stepStart![i], now[i]));
      const changed = diffs.some((d) => d);
      const meta = { n };
      const bomb = rnd() < 0.15 ? subjects.findIndex((x) => x.armSeal) : -1;
      if (bomb >= 0) {
        // 落定到一半有组件抛：整步取消、历史不动、每个组件回到这一步开头、活着的记录对得上
        at = `#${n} commit（seal 抛）`; moves.commitFail = (moves.commitFail ?? 0) + 1;
        subjects[bomb].armSeal!(hs[bomb]);
        let err: unknown = null;
        try { step.commit(meta); } catch (e) { err = e; }
        must(err instanceof U.CommitError && err.who === subjects[bomb].name, () => `${at}: 抛的不是那个组件的 CommitError：${String(err)}`);
        must(step.state === "closed" && wp.open === null, () => `${at}: 抛了之后一步没关`);
        restoreAll(stepStart!); checkNow();
        published((err as U.CommitError).changes, "cancel");
        must(wp.history.entries().length === len0 && wp.history.position === pos0, () => `${at}: 落定失败却动了历史`);
        step = null; stepStart = null; marks = [];
        checkHistory();
        continue;
      }
      const c = step.commit(meta);
      must(step.state === "closed" && wp.open === null, () => `${at}: 落定之后一步没关`);
      published(c, "commit");
      const es = wp.history.entries();
      if (changed) {
        const top = es[es.length - 1];
        must(!!top && !hist.has(top.id) && wp.history.position === es.length, () => `${at}: 真变了却没进历史（或者游标不在顶上）`);
        must(top.meta === meta && top.note === undefined, () => `${at}: 这一条的 meta / note 不对（没装 beforeSeal，note 应该是 undefined，是 ${String(top.note)}）`);
        hist.set(top.id, { before: stepStart!, after: now, has: diffs.map((d) => !!d) });
      } else {
        must(es.length === len0 && wp.history.position === pos0, () => `${at}: 没变却动了历史`);
      }
      expectThrow(() => step!.mark(), "关了的一步立记号");
      step = null; stepStart = null; marks = [];
      checkHistory();
    } else {
      at = `#${n} cancel`; moves.cancel = (moves.cancel ?? 0) + 1;
      const len0 = wp.history.entries().length;
      const c = step.cancel();
      restoreAll(stepStart!); checkNow();
      published(c, "cancel");
      must(wp.history.entries().length === len0, () => `${at}: 取消动了历史`);
      expectThrow(() => step!.commit(), "关了的一步落定");
      step = null; stepStart = null; marks = [];
      checkHistory();
    }
  }
  return { moves, entriesMax, evicted: wp.history.evicted, flipErrors, threw };

}

// —— 一个最小的测试组件：一个整数。每条记录是一个小对象，seal / swap 造新的、dispose 还掉，数得出活着几条；能塞炸弹。——
export function counterSubject(name: string): Subject<{ c: Counter; shadow: number }> {
  return {
    name,
    make: (wp) => ({ c: new Counter(wp, name), shadow: 0 }),
    write: (h, pass, rnd) => { const d = Math.floor(rnd() * 3) - 1; h.c.add(pass, d); h.shadow += d; return "ok"; },
    snap: (h) => String(h.c.value),
    shadow: (h) => String(h.shadow),
    restore: (h, s) => { h.shadow = Number(s); },
    diff: (a, b) => (a === b ? null : { key: `${a}→${b}` }),
    norm: (r) => { const x = r as { from: number; to: number }; return { key: `${x.from}→${x.to}` }; },
    liveRecords: (h) => h.c.live.size,
    arm: (h, on) => { h.c.armed = on; },
    armSeal: (h) => { h.c.sealBomb = true; },
  };
}
interface CRec { readonly id: number; readonly other: number }
export class Counter implements U.WorkpieceComponent<CRec> {
  readonly name: string; value = 0; armed = false; sealBomb = false;
  readonly live = new Set<CRec>();
  private readonly _wp: U.Workpiece;
  private _start = 0; private _marks: number[] = []; private _pub: number | null = null; private _n = 0; private _open = false;
  constructor(wp: U.Workpiece, name: string) { this.name = name; this._wp = wp; wp.attach(this); }
  add(pass: U.WritePass, d: number): void {
    this._wp.beforeWrite(this, pass, "value", `counter ${this.name} add`);
    if (!this._open) { this._open = true; this._start = this.value; }
    this._set(this.value + d);
  }
  private _set(v: number): void { if (this._pub === null) this._pub = this.value; this.value = v; }
  markRefusal(): string | null { return null; }
  mark(): void { if (!this._open) { this._open = true; this._start = this.value; } this._marks.push(this.value); }
  rewindTo(k: number): void { if (!this._open) return; this._set(k === 0 ? this._start : this._marks[k - 1]); this._marks.length = k; }
  seal(): { rec: CRec } | null {
    if (this.sealBomb) { this.sealBomb = false; throw new Error(`counter ${this.name}: seal bomb`); }
    const was = this._open ? this._start : this.value;
    this._open = false; this._marks = [];
    if (was === this.value) return null;
    const rec = { id: ++this._n, other: was }; this.live.add(rec); return { rec };
  }
  swap(rec: CRec): CRec {
    if (this.armed) throw new Error(`counter ${this.name}: armed`);
    if (!this.live.has(rec)) throw new Error(`counter ${this.name}: swap of a dead record`);
    const back = { id: ++this._n, other: this.value };
    this._set(rec.other); this.live.delete(rec); this.live.add(back); return back;
  }
  bytes(_r: CRec): number { return 40; }
  dispose(rec: CRec): void { if (!this.live.delete(rec)) throw new Error(`counter ${this.name}: dispose of a dead record`); }
  changes(since: "step" | "publish"): { from: number; to: number } | null {
    const from = since === "step" ? (this._open ? this._start : this.value) : (this._pub ?? this.value);
    if (since === "publish") this._pub = null;
    return from === this.value ? null : { from, to: this.value };
  }
}
