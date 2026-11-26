// test/undo-gestures-kit.ts —— 大刀第三刀的例子命令（施工单第三刀第 7 节）；不叫 .test.ts 的工具文件，几个测试共用。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。只经 lib/undo/index.ts。
// 一份工件 = 内容的 JsonStore「doc」、看法的 JsonStore「view」、一个 Arrays「arr」（一张表 pt，一列 pos 宽 3）；w = 装着这几个组件的对象。
// 老的十二条例子命令（test/commands-examples.ts）照意思重写在这上面：部件 = doc 里的键 p:<号> → 位置；材质的属性 = doc 里 mat 那个对象的一格；
//   素材 = doc 里的键 i:<号>；点 = pt 表的行；选区 = view 里的 selection。老的 stroke（重放不出来的那条）换成直接写的手势：strokeDirect。
import * as U from "../lib/undo/index.ts";

export const PT = "pt";
export interface W {
  readonly doc: U.JsonStore; readonly view: U.JsonStore; readonly arr: U.Arrays;
  /** 越权测试用：把核心的工件漏给命令（第四刀里 w 不许这么做；这里故意漏，好造越权的命令）。 */
  readonly leak?: U.Workpiece;
}
export interface Kit { readonly wp: U.Workpiece; readonly w: W; readonly table: U.CommandTable<W>; readonly g: U.Gestures<W>; look(): string }

/** 一份新的：p:1 摆在原点、mat 是空对象、pt 四个点。同一个调法交出一样的。 */
export function fresh(opts: { leak?: boolean; quotaBytes?: number; table?: U.CommandTable<W> } = {}): Kit {
  const wp = new U.Workpiece(opts.quotaBytes !== undefined ? { quotaBytes: opts.quotaBytes } : {});
  const doc = new U.JsonStore(wp, "doc"), view = new U.JsonStore(wp, "view"), arr = new U.Arrays(wp, "arr");
  doc.load("p:1", [0, 0, 0]); doc.load("mat", {});
  arr.loadTable(PT, 4, [{ spec: { name: "pos", type: "f64", width: 3 }, data: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0] }]);
  const w: W = opts.leak ? { doc, view, arr, leak: wp } : { doc, view, arr };
  const table = opts.table ?? examples();
  if (opts.leak) abusers(table);
  return { wp, w, table, g: new U.Gestures(wp, table, w), look: () => look(w) };
}

/** 这一份现在的样子：doc、view 的每个键（排好）和值；pt 每个活着的行和它的位置。 */
export function look(w: W): string {
  const kv = (j: U.JsonStore) => [...j.keys()].sort().map((k) => [k, j.get(k)]);
  const t = w.arr.table(PT)!, pos = t.column("pos"), pts: number[][] = [];
  for (let r = 0; r < t.end; r++) if (t.alive(r)) pts.push([r, pos[r * 3], pos[r * 3 + 1], pos[r * 3 + 2]]);
  return JSON.stringify({ doc: kv(w.doc), view: kv(w.view), pt: pts });
}
export const key = (id: number): string => `p:${id}`;
export function posOf(w: W, id: number): number[] { const v = w.doc.get(key(id)); if (!Array.isArray(v)) throw new Error(`no part ${id}`); return v as number[]; }
/** 历史那一头每条：标签、命令、直接写、会话。 */
export const hist = (wp: U.Workpiece): string => JSON.stringify(wp.history.entries().map((e) => { const m = U.gestureMeta(e); return m ? [e.id, m.label, m.calls, m.direct, m.session ?? null] : [e.id, "(not a gesture)"]; }));

type A = Record<string, U.Json>;
const arg = (a: U.Json | undefined): A => (a ?? {}) as A;
const table = (w: W): U.ArrayTable => w.arr.table(PT)!;

/** 十二条例子命令。 */
export function examples(): U.CommandTable<W> {
  const t = new U.CommandTable<W>();
  // 摆一个部件（已经有了 = 抛）
  t.define("place", { run: (w, p, a) => { const k = key(arg(a).id as number); if (w.doc.has(k)) throw new Error(`${k} is already placed`); w.doc.put(p, [], [k], [[arg(a).x as number, 0, 0]]); return k; } });
  // 把部件挪到某处
  t.define("moveTo", { run: (w, p, a) => { const k = key(arg(a).id as number); if (!w.doc.has(k)) throw new Error(`no part ${k}`); w.doc.put(p, [], [k], [arg(a).to as number[]]); return k; } });
  // 把部件挪一段：读现在的位置再加（专门抓漏回去）
  t.define("moveBy", { run: (w, p, a) => { const id = arg(a).id as number, d = arg(a).d as number[], q = posOf(w, id); w.doc.put(p, [], [key(id)], [[q[0] + d[0], q[1] + d[1], q[2] + d[2]]]); return key(id); } });
  // 刷一串部件
  t.define("brush", { run: (w, p, a) => (arg(a).ids as number[]).map((id, i) => { w.doc.put(p, [], [key(id)], [[i, 1, 0]]); return key(id); }) });
  // 改一个值（mat 里的一格）
  t.define("setProp", { run: (w, p, a) => { w.doc.put(p, ["mat"], [arg(a).name as string], [arg(a).value]); } });
  // 加一万行（或者 count 行）
  t.define("addRows", { run: (w, p, a) => { const n = arg(a).count as number; return table(w).addRows(p, n, { pos: new Float64Array(n * 3) }); } });   // 第二十六刀：pos 不可空，值明着递
  // 把某几行挪到位
  t.define("moveRows", { run: (w, p, a) => { const rows = arg(a).rows as number[], x = arg(a).x as number; table(w).set(p, "pos", rows, rows.flatMap((r) => [x, r, 0])); } });
  // 加行和删行
  t.define("addRemoveRows", { run: (w, p, a) => { const n = arg(a).add as number, got = table(w).addRows(p, n, { pos: new Float64Array(n * 3) }); table(w).removeRows(p, arg(a).remove as number[]); return got; } });
  // 加、删一个（已经有了 / 没有 = 抛）
  t.define("addItem", { run: (w, p, a) => { const k = `i:${arg(a).id as number}`; if (w.doc.has(k)) throw new Error(`${k} is already there`); w.doc.put(p, [], [k], [{ name: arg(a).name as string }]); } });
  t.define("removeItem", { run: (w, p, a) => { const k = `i:${arg(a).id as number}`; if (!w.doc.has(k)) throw new Error(`no ${k}`); w.doc.delete(p, [], [k]); } });
  // 选区换成这些（只写看法）
  t.define("select", { run: (w, p, a) => { w.view.put(p, [], ["selection"], [arg(a).rows as number[]]); } });
  // 写一半再抛
  t.define("throwHalf", { run: (w, p) => { w.doc.put(p, ["mat"], ["half"], [1]); w.view.put(p, [], ["half"], [true]); throw new Error("half done"); } });
  return t;
}
/** 老的 stroke：直接写的手势，拿 pass 写 JSON 和数组。 */
export function strokeDirect(g: U.Gesture, w: W, n: number): void {
  w.doc.put(g.pass, ["mat"], ["stroke"], [n]);
  table(w).set(g.pass, "pos", [0], [n, n, n]);
}
/** 越权的命令：经 w.leak 拿到核心那一步，落定、取消、立记号、回到记号；叫撤销；吞掉核心抛的错。每条先写一下。 */
export function abusers(t: U.CommandTable<W>): void {
  const step = (w: W) => w.leak!.open!;
  const pre = (w: W, p: U.WritePass) => w.doc.put(p, ["mat"], ["x"], [1]);
  t.define("abuse-commit", { run: (w, p) => { pre(w, p); step(w).commit(); } });
  t.define("abuse-cancel", { run: (w, p) => { pre(w, p); step(w).cancel(); } });
  t.define("abuse-mark", { run: (w, p) => { pre(w, p); step(w).mark(); } });
  t.define("abuse-rewind", { run: (w, p) => { pre(w, p); step(w).rewindTo(0); } });
  t.define("abuse-commit-empty", { run: (w) => { step(w).commit(); } });
  t.define("abuse-undo", { run: (w, p) => { pre(w, p); w.leak!.history.undo(); } });
  t.define("abuse-swallow-undo", { run: (w, p) => { pre(w, p); try { w.leak!.history.undo(); } catch { /* 吞掉 */ } } });
  t.define("abuse-swallow-commit", { run: (w, p) => { pre(w, p); try { step(w).commit(); } catch { /* 吞掉 */ } } });
}
