// test/open-command-whole.test.ts —— 元婴返工工单第 4 刀：开着的命令的第二条写的路，整列抄和比（writable）。
// created 2026-12-18 by Claude Opus 5.5。设计 = ai-docs/20261218-yuanying-rework-workorder.md 第十一节；做出来的样子 = 第十四节。
// 只经 src/document-model/undo/index.ts。两样：
//   ① 随机对拍：同一串写（夹着加行、删行、先留够地方、坏数、死行），一份走逐格那一条（第 3 刀，已经和表的 set 对拍过），一份走整列那一条；
//      每一下之后两份的表、发布出去的变动、历史的字节、记号数、撤销重做之后的样子都一样。算出来的对照，没有手抄的期望值。
//   ② 每条规矩一条红线：一列只走一条路、整列时反查不许问、坏数和死行关的时候抛并整段退回、程序抛了放回去、往过期的数组里写（开发检查）、
//      写一千遍和写一遍一样大、行号列比完反查对上、开着的命令之后 lastComments 是空的。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../src/document-model/undo/index.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";

const N = 12;
const COLS: readonly U.ColumnSpec[] = [
  { name: "p", type: "generic_float", tuple_size: 3 },
  { name: "i", type: "index", of: "t" },
  { name: "e", type: "enum", names: ["a", "b", "c"] },
  { name: "b", type: "bool" },
  { name: "n", type: "generic_float", default_value: [null] },
];
const WIDTH: Record<string, number> = { p: 3, i: 1, e: 1, b: 1, n: 1 };
/** 这个数进不进得了这一列（只给对拍挑「坏数」用）。 */
const okFor = (c: string, x: number): boolean => c === "p" ? Number.isFinite(x) : c === "i" ? Number.isInteger(x) && x >= -1 : c === "e" ? Number.isInteger(x) && x >= 0 && x < 3 : c === "b" ? x === 0 || x === 1 : x === x ? Number.isFinite(x) : true;
function mk(devChecks = true) {
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks });
  a.loadTable("t", N, [
    { spec: COLS[0], data: Array.from({ length: N * 3 }, (_, k) => k / 4) },
    { spec: COLS[1], data: Array.from({ length: N }, (_, r) => (r + 1) % N) },
    { spec: COLS[2], data: Array.from({ length: N }, (_, r) => r % 3) },
    { spec: COLS[3], data: Array.from({ length: N }, (_, r) => r % 2) },
    { spec: COLS[4], data: Array.from({ length: N }, () => 0) },
  ]);
  const table = new U.CommandTable<null>();
  table.define("say", { run(_w, _p, _a, comment) { comment({ code: "hello" }); return null; } });
  const gs = new U.Gestures(wp, table, null);
  return { wp, a, gs, t: a.table("t")! };
}
function opened<T>(a: U.Arrays, program: (s: U.OpenArrays) => T): (w: null, pass: U.WritePass) => T {
  return (_w, pass) => {
    const s = a.open(pass);
    let out: T;
    try { out = program(s); } catch (e) { s.close(false); throw e; }
    s.close(true);
    return out;
  };
}
type Op =
  | { readonly k: "w"; readonly col: string; readonly row: number; readonly v: readonly number[] }
  | { readonly k: "add"; readonly n: number }
  | { readonly k: "rm"; readonly row: number }
  | { readonly k: "reserve"; readonly n: number };
/** 跑一串：cell = 逐格那一条；whole = 整列那一条（每一下写都重新拿 writable：表那一级动过之后旧的过期）。 */
function program(ops: readonly Op[], whole: boolean) {
  return (s: U.OpenArrays) => {
    const t = s.table("t")!;
    for (const op of ops) {
      if (op.k === "add") t.addRows(op.n);
      else if (op.k === "rm") t.removeRows([op.row]);
      else if (op.k === "reserve") t.reserve(op.n);
      else {
        const col = t.column(op.col);
        if (whole) { const d = col.writable(), w = col.width; for (let j = 0; j < w; j++) d[op.row * w + j] = op.v[j]; }
        else if (op.v.length === 1) col.set(op.row, op.v[0]); else col.setRow(op.row, op.v);
      }
    }
    return null;
  };
}
const snap = (t: U.ArrayTable) => JSON.stringify({ end: t.end, alive: Array.from({ length: t.end }, (_, r) => t.alive(r)), cols: t.columns().map((c) => [c.name, Array.from(t.column(c.name)).slice(0, t.end * (c.tuple_size ?? 1)).map((x) => (Number.isNaN(x) ? "NaN" : x))]) });
function threw(f: () => unknown): Error | null { try { f(); return null; } catch (e) { return e as Error; } }
const said = (c: U.Changes | null): string => (c ? JSON.stringify([...c.reports].map(([k, v]) => [k, JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Int32Array ? Array.from(x).sort((p, q) => p - q) : x instanceof Map ? [...x].sort() : x)))])) : "null");

describe("元婴返工工单第 4 刀：开着的命令的整列那一条路", () => {
  it("随机对拍：同一串写，逐格和整列两条路每一下之后一样（表、发布、字节、记号、撤销重做）", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const rnd = seededRandom(seed), A = mk(), B = mk();
      let ga: U.Gesture<null> | null = null, gb: U.Gesture<null> | null = null;
      const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
      const value = (c: string, end: number): number => {
        const bad = rnd() < 0.03;
        if (c === "p") return bad ? Infinity : Math.round(rnd() * 100) / 8;
        if (c === "i") return bad ? -2 : Math.floor(rnd() * (end + 1)) - 1;
        if (c === "e") return bad ? 3 : Math.floor(rnd() * 3);
        if (c === "b") return bad ? 2 : Math.floor(rnd() * 2);
        return rnd() < 0.3 ? NaN : bad ? -Infinity : rnd();
      };
      for (let step = 0; step < 300; step++) {
        const at = `seed ${seed} step ${step}`;
        const x = rnd();
        if (!ga) {
          if (x < 0.15 && A.wp.history.canUndo()) { A.wp.history.undo(); B.wp.history.undo(); }
          else if (x < 0.25 && A.wp.history.canRedo()) { A.wp.history.redo(); B.wp.history.redo(); }
          else { ga = A.gs.begin({ label: "x" }); gb = B.gs.begin({ label: "x" }); }
        } else if (x < 0.55) {
          // 一串：同一行常常写好几遍；夹着加行、删行、先留够地方；偶尔一个坏数、一个死行（删过的行、末尾以外容量以内的行）
          const ops: Op[] = [];
          let end = A.t.end;
          const alive = new Set<number>(); for (let r = 0; r < end; r++) if (A.t.alive(r)) alive.add(r);
          const n = 1 + Math.floor(rnd() * 14), bad = new Set<string>();
          for (let k = 0; k < n; k++) {
            const y = rnd();
            if (y < 0.08) { const m = 1 + Math.floor(rnd() * 3); ops.push({ k: "add", n: m }); for (let r = end; r < end + m; r++) alive.add(r); end += m; }
            else if (y < 0.14 && alive.size > 2) { const r = pick([...alive]); ops.push({ k: "rm", row: r }); alive.delete(r); }
            else if (y < 0.18) ops.push({ k: "reserve", n: Math.floor(rnd() * 20) });
            else {
              const r = rnd() < 0.03 ? end : Math.floor(rnd() * end);
              // 写进死行：整列那一条只看得见变了的格（写进去的和原来一样 = 什么都没变，不算错）；对拍时死行一律写一个别处不会有的数
              if (!alive.has(r)) { const c = pick(["p", "i", "n"]); ops.push({ k: "w", col: c, row: r, v: Array.from({ length: WIDTH[c] }, () => (c === "i" ? 5000 : 1000.5)) }); continue; }
              // 坏数：整列那一条只查比的那一刻的值（关的时候、表那一级动之前），中途写过又改好的看不见；对拍时坏数写下去就不再盖它
              const c = pick(["p", "i", "e", "b", "n"]);
              if (bad.has(`${c}:${r}`)) continue;
              const v = Array.from({ length: WIDTH[c] }, () => value(c, end));
              if (threw(() => { for (const x of v) if (!okFor(c, x)) throw 0; }) !== null) bad.add(`${c}:${r}`);
              ops.push({ k: "w", col: c, row: r, v });
            }
          }
          // 末尾以外的那一行：整列那一条只在容量以内看得见（数组之外的写 JavaScript 自己丢掉）；对拍只写容量以内的
          const cap = A.t.column("b").length;
          const usable = ops.every((o) => o.k !== "w" || o.row < cap);
          if (!usable) continue;
          const ea = threw(() => ga!.runOpen(opened(A.a, program(ops, false)))), eb = threw(() => gb!.runOpen(opened(B.a, program(ops, true))));
          eq(ea === null, eb === null, `${at}：两份要么都做成、要么都抛（${ea?.message} / ${eb?.message}）`);
        } else if (x < 0.65) { const k = Math.floor(rnd() * (ga.count + 1)); ga.backTo(k); gb!.backTo(k); }
        else if (x < 0.75) eq(said(ga.flush()), said(gb!.flush()), `${at}：发布一帧`);
        else if (x < 0.9) { ga.commit(); gb!.commit(); ga = gb = null; }
        else { ga.cancel(); gb!.cancel(); ga = gb = null; }
        eq(snap(A.t), snap(B.t), `${at}：表`);
        eq(ga?.count ?? -1, gb?.count ?? -1, `${at}：记号数`);
        eq(A.wp.history.usageBytes(), B.wp.history.usageBytes(), `${at}：历史的字节`);
      }
    }
  });

  it("一列在一段里只走一条路：写过一格再要整列 = 抛；要过整列再写一格 = 抛", () => {
    const { a, gs } = mk(), g = gs.begin({ label: "x" });
    const e1 = threw(() => g.runOpen(opened(a, (s) => { const p = s.table("t")!.column("p"); p.setRow(0, [1, 2, 3]); p.writable(); return null; })));
    assert(e1 !== null && /one way of writing/.test(e1.message), `逐格之后整列：${e1?.message}`);
    const e2 = threw(() => g.runOpen(opened(a, (s) => { const p = s.table("t")!.column("p"); p.writable(); p.set(0, 1); return null; })));
    assert(e2 !== null && /one way of writing/.test(e2.message), `整列之后逐格：${e2?.message}`);
    // 别的列不受影响；下一段重新选
    g.runOpen(opened(a, (s) => { const t = s.table("t")!; t.column("p").writable()[0] = 5; t.column("e").set(0, 1); return null; }));
    g.runOpen(opened(a, (s) => { s.table("t")!.column("p").set(0, 6); return null; }));
    g.commit();
  });

  it("行号列走整列时这一段里反查不许问（先拿到的绑定的反查也一样）；关了之后反查对上", () => {
    const { a, gs } = mk(), g = gs.begin({ label: "x" });
    const e1 = threw(() => g.runOpen(opened(a, (s) => { const i = s.table("t")!.column("i"); i.writable(); return i.referrers; })));
    assert(e1 !== null && /stale/.test(e1.message), `整列之后取反查：${e1?.message}`);
    const e2 = threw(() => g.runOpen(opened(a, (s) => { const i = s.table("t")!.column("i"), ref = i.referrers!; ref.first(0); i.writable(); ref.first(0); return null; })));
    assert(e2 !== null && /stale/.test(e2.message), `先拿到的反查：${e2?.message}`);
    // 先把反查建好，再整列改，关了之后 a.referrers 和从头数的一样
    const count = (target: number): string => { const out: number[] = []; for (let r = 0; r < a.table("t")!.end; r++) if (a.table("t")!.alive(r) && a.table("t")!.column("i")[r] === target) out.push(r); return out.join(" "); };
    a.referrers("t", 0, () => {});
    g.runOpen(opened(a, (s) => { const d = s.table("t")!.column("i").writable(); for (let r = 0; r < N; r++) d[r] = r % 3; return null; }));
    for (let target = 0; target < N; target++) { const mine: number[] = []; a.referrers("t", target, (_t, col, r) => { if (col === "i") mine.push(r); }); eq(mine.sort((p, q) => p - q).join(" "), count(target), `指着第 ${target} 行的`); }
    g.commit();
  });

  it("坏数、死行关的时候抛，整段退回（表回到这一段之前、记号数不变）", () => {
    for (const [what, prog] of [
      ["不是有限的数", (s: U.OpenArrays) => { const d = s.table("t")!.column("p").writable(); d[0] = 7; d[4] = Infinity; }],
      ["enum 装不下", (s: U.OpenArrays) => { s.table("t")!.column("e").writable()[2] = 3; }],
      ["删过的行", (s: U.OpenArrays) => { const t = s.table("t")!; t.removeRows([5]); t.column("b").writable()[5] = 1 - (t.column("b").data[5] as number); }],
      ["末尾以外", (s: U.OpenArrays) => { const t = s.table("t")!; t.reserve(4); t.column("n").writable()[N] = 3; }],
      ["表那一级动之前比出来的坏数", (s: U.OpenArrays) => { const t = s.table("t")!; t.column("p").writable()[1] = NaN; t.addRows(1); }],
    ] as const) {
      const { a, gs, t } = mk(), g = gs.begin({ label: "x" });
      g.runOpen(opened(a, (s) => { s.table("t")!.column("p").setRow(3, [1, 1, 1]); return null; }));
      const before = snap(t), marks = g.count;
      const e = threw(() => g.runOpen(opened(a, (s) => { prog(s); return null; })));
      assert(e !== null, `${what}：抛`);
      eq(snap(t), before, `${what}：表回到这一段之前`);
      eq(g.count, marks, `${what}：记号数不变`);
      g.commit();
    }
  });

  it("程序抛了：原生写进去的放回去；表那一级动过之前已经进账的由退回放回去", () => {
    const { a, gs, t } = mk(), g = gs.begin({ label: "x" }), before = snap(t);
    const e = threw(() => g.runOpen(opened(a, (s) => {
      const tt = s.table("t")!, d = tt.column("p").writable();
      d[0] = 99; tt.addRows(2); tt.column("p").writable()[3] = 42;
      throw new Error("boom");
    })));
    eq(e?.message, "boom", "原样往外抛");
    eq(snap(t), before, "表回到这一段之前");
    g.commit();
  });

  it("往过期的数组里写（容量长了之后还用旧的）= 开发检查抛", () => {
    const { a, gs, t } = mk(), g = gs.begin({ label: "x" }), before = snap(t);
    const e = threw(() => g.runOpen(opened(a, (s) => { const tt = s.table("t")!, d = tt.column("p").writable(); tt.addRows(40); d[0] = 1; return null; })));
    assert(e !== null && /stale/.test(e.message), `过期的数组：${e?.message}`);
    eq(snap(t), before, "整段退回");
    // 先留够地方：不换内存，拿到手的不过期
    g.runOpen(opened(a, (s) => { const tt = s.table("t")!; tt.reserve(40); const d = tt.column("p").writable(); tt.addRows(40); d[(N + 39) * 3] = 8; return null; }));
    eq(t.column("p")[(N + 39) * 3], 8, "留够地方之后加的行写得进去");
    g.commit();
  });

  it("写一千遍和写一遍一样大：账、记录都不随写的次数涨", () => {
    const run = (times: number) => {
      const { wp, a, gs } = mk(false), g = gs.begin({ label: "x" });
      let booked = 0;
      g.runOpen(opened(a, (s) => {
        const t = s.table("t")!, p = t.column("p");
        for (let k = 0; k < times; k++) { const d = p.writable(); for (let r = 0; r < N; r++) { d[r * 3] = k; d[r * 3 + 1] = r; d[r * 3 + 2] = k + r; } if (k % 100 === 0) t.reserve(0); }
        return null;
      }));
      booked = a._bookedRowsForTest();
      g.commit();
      return { booked, bytes: wp.history.usageBytes() };
    };
    const one = run(1), many = run(1000);
    eq(many.bytes, one.bytes, "记录");
    assert(many.booked <= one.booked, `账：一遍 ${one.booked}，一千遍 ${many.booked}`);
  });

  it("开着的命令之后「上一条命令说了什么」是空的", () => {
    const { a, gs } = mk(), g = gs.begin({ label: "x" });
    g.run({ name: "say" });
    eq(gs.lastComments.length, 1, "say 说了一句");
    g.runOpen(opened(a, () => null));
    eq(gs.lastComments.length, 0, "开着的命令之后是空的");
    g.run({ name: "say" });
    threw(() => g.runOpen(opened(a, () => { throw new Error("x"); })));
    eq(gs.lastComments.length, 0, "抛了也是空的");
    g.commit();
  });
});

// 第 11 刀（元婴返工工单第二十三节，第 9 刀体检出来的缺口 1、2、3），2026-12-18 Claude Opus 5.5。
describe("元婴返工工单第 11 刀：整列那一条路的三处缺口", () => {
  it("缺口 1：行号列正在整列写，通用的反查（Arrays.referrers）也抛；关了之后照答、和从头数的一样", () => {
    const { a, gs } = mk(), g = gs.begin({ label: "x" });
    a.referrers("t", 0, () => {});   // 先建好反查
    const e = threw(() => g.runOpen(opened(a, (s) => { s.table("t")!.column("i").writable()[0] = 5; a.referrers("t", 0, () => {}); return null; })));
    assert(e !== null && /being written whole/.test(e.message), `整列写当中问通用的反查：${e?.message}`);
    // 别的列整列写、逐格写这一列：通用的反查照答
    g.runOpen(opened(a, (s) => { const t = s.table("t")!; t.column("p").writable()[0] = 5; t.column("i").set(0, 4); const who: number[] = []; a.referrers("t", 4, (_t, c, r) => { if (c === "i") who.push(r); }); assert(who.includes(0), "逐格写的这一下当场就在反查里"); return null; }));
    g.runOpen(opened(a, (s) => { s.table("t")!.column("i").writable()[1] = 7; return null; }));
    const who: number[] = []; a.referrers("t", 7, (_t, c, r) => { if (c === "i") who.push(r); });
    assert(who.includes(1), "关了之后照答");
    g.commit();
  });

  it("缺口 2：整列写 0 → −0 和逐格写一样（发布、落定不抛；格里留着 −0；记录一样）", () => {
    const run = (whole: boolean) => {
      const { wp, a, gs, t } = mk(), g = gs.begin({ label: "x" });
      g.runOpen(opened(a, (s) => { const c = s.table("t")!.column("n"); if (whole) c.writable()[2] = -0; else c.set(2, -0); return null; }));
      g.flush();
      const done = g.commit();
      return { done, negZero: Object.is(t.column("n")[2], -0), bytes: wp.history.usageBytes() };
    };
    eq(JSON.stringify(run(true)), JSON.stringify(run(false)), "两条路一样");
    // 0 → −0 又写回 0：比的时候照位比，第二下也算变了，不抛
    const { a, gs, t } = mk(), g = gs.begin({ label: "x" });
    g.runOpen(opened(a, (s) => { const tt = s.table("t")!, d = tt.column("n").writable(); d[0] = -0; tt.reserve(0); d[0] = 0; return null; }));
    g.flush(); g.commit();
    assert(Object.is(t.column("n")[0], 0), "写回 0");
  });

  it("缺口 3：整列写交出去的数组关了之后作废——再写写不进真相；开发检查开着时那一块是毒值；撤销重做照常", () => {
    for (const dev of [true, false]) {
      const { wp, a, gs, t } = mk(dev), g = gs.begin({ label: "x" });
      let kept: Float64Array | null = null;
      const readBefore = t.column("p");
      g.runOpen(opened(a, (s) => { const d = s.table("t")!.column("p").writable() as Float64Array; d[0] = 10; kept = d; return null; }));
      eq(t.column("p")[0], 10, `${dev}：写进去了`);
      const current = t.column("p");
      if (!ArrayBuffer.isView(current)) throw new Error("p 列应返回带缓冲区的视图");
      assert(current.buffer !== kept!.buffer, `${dev}：关了之后这一列换了一块内存`);
      if (dev) { assert(Number.isNaN(kept![0]) && Number.isNaN(readBefore[1]), "作废的那一块是毒值（交出去的、之前读出来的）"); }
      g.commit();
      const done = snap(t);
      kept![3] = 99;   // 一步之外往留着的数组里写
      eq(snap(t), done, `${dev}：表里读不到`);
      const g2 = gs.begin({ label: "y" }); g2.flush(); g2.cancel();   // 开发检查开着也不抛（照片对得上）
      assert(wp.history.undo() !== undefined, `${dev}：撤得了`);
      eq(t.column("p")[0], 0, `${dev}：撤销回到开头`);
      wp.history.redo();
      eq(snap(t), done, `${dev}：重做回来`);
    }
  });

  it("缺口 3：程序抛了、关的时候查不过（放回去之后）也换内存", () => {
    for (const bad of [false, true]) {
      const { a, gs, t } = mk(), g = gs.begin({ label: "x" }), before = snap(t);
      let kept: Float64Array | null = null;
      threw(() => g.runOpen(opened(a, (s) => { const d = s.table("t")!.column("p").writable() as Float64Array; kept = d; d[0] = bad ? Infinity : 3; if (!bad) throw new Error("boom"); return null; })));
      eq(snap(t), before, `${bad ? "查不过" : "程序抛了"}：表回到这一段之前`);
      const current = t.column("p");
      if (!ArrayBuffer.isView(current)) throw new Error("p 列应返回带缓冲区的视图");
      assert(current.buffer !== kept!.buffer, `${bad ? "查不过" : "程序抛了"}：换了一块内存`);
      g.commit();
    }
  });
});
