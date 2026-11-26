// scripts/json-in-place-measure.mts —— 大刀第七刀第 6 节的量法（不进 npm test；数写进施工记录）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第七刀）。
// 没有经 document 装配，规矩是手递的——这个脚本一条规矩也没递（直接 new AssetWorkpiece）。大刀第二十一刀第 5 节：这一刀不搬，户口守卫点名放过。edited 2026-11-25 by Claude Opus 5.5（Catsup小弟）
// 场景：三维的工件里一样东西，带一个五千项的带身份的清单（按 id），每项一个三个数的位置。
// 一个走命令的手势，每帧 preview 一条命令再 flush，跑六十帧取平均。两种：每帧改全部五千项的位置；每帧只改一项。
// 用法：node scripts/json-in-place-measure.mts [项数=5000] [帧数=60]；只量字典删键那一种：DICT_ONLY=1，次数 DICT_REPS（默认 5）
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, type AssetWriter } from "../lib/asset-workpiece/index.ts";

const N = Number(process.argv[2] ?? 5000), FRAMES = Number(process.argv[3] ?? 60), WARM = 5;
const G = "00000000-0000-4000-8000-000000000001";

function make(): AssetWorkpiece {
  let n = 0;
  const t = new U.CommandTable<AssetWriter>();
  const ids = Array.from({ length: N }, (_, i) => i);
  t.define("moveAll", { run: (w, p, a) => { const f = (a as { f: number }).f; w.put(p, G, ["parts"], ids, ids.map((i) => [f, i, 0.5]), { by: "id", sub: ["at"] }); } });
  t.define("moveOne", { run: (w, p, a) => { const f = (a as { f: number }).f; w.put(p, G, ["parts"], [f % N], [[f, 1, 0.5]], { by: "id", sub: ["at"] }); } });
  const aw = new AssetWorkpiece({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, types: ["thing"], commands: t });
  aw.load.asset(G, { _type: "thing", _etag: "e0", _timestamp: "t0", name: "城", parts: ids.map((id) => ({ id, at: [id, 0, 0] })) });
  return aw;
}

function run(name: "moveAll" | "moveOne"): { mean: number; median: number; max: number; commit: number } {
  const aw = make();
  const g = aw.gestures.begin({ label: name });
  const ms: number[] = [];
  for (let f = 0; f < WARM + FRAMES; f++) {
    const t0 = performance.now();
    g.preview({ name, args: { f } }); g.flush();
    const dt = performance.now() - t0;
    if (f >= WARM) ms.push(dt);
  }
  const t1 = performance.now(); g.commit(); const commit = performance.now() - t1;
  const s = [...ms].sort((a, b) => a - b);
  return { mean: ms.reduce((a, b) => a + b, 0) / ms.length, median: s[s.length >> 1], max: s[s.length - 1], commit };
}

const fmt = (x: number) => x.toFixed(3);
console.log(`项数 ${N}，帧数 ${FRAMES}（前 ${WARM} 帧热身不算），node ${process.version}`);
if (!process.env.DICT_ONLY) for (const name of ["moveAll", "moveOne"] as const) {
  const r = run(name);
  console.log(`${name === "moveAll" ? "每帧改全部" : "每帧改一项"}：平均 ${fmt(r.mean)} ms / 中位 ${fmt(r.median)} / 最慢 ${fmt(r.max)}；落定 ${fmt(r.commit)} ms`);
}

// 第七刀第 5½ 节加的一种：一个十万个键的字典，一条指令删其中一千个键（隔着删开），落定、撤销、重做各多久（各跑五次取中位）。
function dictDelete(keys = 100000, del = 1000, reps = Number(process.env.DICT_REPS ?? 5)): { del: number; commit: number; undo: number; redo: number } {
  const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
  const r = { del: [] as number[], commit: [] as number[], undo: [] as number[], redo: [] as number[] };
  for (let k = 0; k < reps; k++) {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), d: Record<string, U.Json> = {};
    for (let i = 0; i < keys; i++) d[`key${i}`] = i;
    j.load("d", d);
    const gone = Array.from({ length: del }, (_, i) => `key${Math.floor((i * keys) / del) + 7}`);
    const s = wp.begin();
    let t = performance.now(); j.delete(s.pass, ["d"], gone); r.del.push(performance.now() - t);
    t = performance.now(); s.commit(); r.commit.push(performance.now() - t);
    t = performance.now(); wp.history.undo(); r.undo.push(performance.now() - t);
    t = performance.now(); wp.history.redo(); r.redo.push(performance.now() - t);
  }
  return { del: med(r.del), commit: med(r.commit), undo: med(r.undo), redo: med(r.redo) };
}
{
  const r = dictDelete();
  console.log(`十万个键的字典一条指令删一千个键：指令 ${fmt(r.del)} ms / 落定 ${fmt(r.commit)} / 撤销 ${fmt(r.undo)} / 重做 ${fmt(r.redo)}（${process.env.DICT_REPS ?? 5} 次中位）`);
}
// 第七刀的补第二步加的一种（edited 2026-11-22 by Claude Opus 5.5）：十万个键的字典里加一个键（加在最后），落定、撤销、重做各多久（五次中位）。
function dictAdd(keys = 100000, reps = Number(process.env.DICT_REPS ?? 5)): { add: number; commit: number; undo: number; redo: number } {
  const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
  const r = { add: [] as number[], commit: [] as number[], undo: [] as number[], redo: [] as number[] };
  for (let k = 0; k < reps; k++) {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), d: Record<string, U.Json> = {};
    for (let i = 0; i < keys; i++) d[`key${i}`] = i;
    j.load("d", d);
    const s = wp.begin();
    let t = performance.now(); j.put(s.pass, ["d"], ["new"], [1]); r.add.push(performance.now() - t);
    t = performance.now(); s.commit(); r.commit.push(performance.now() - t);
    t = performance.now(); wp.history.undo(); r.undo.push(performance.now() - t);
    t = performance.now(); wp.history.redo(); r.redo.push(performance.now() - t);
  }
  return { add: med(r.add), commit: med(r.commit), undo: med(r.undo), redo: med(r.redo) };
}
{
  const r = dictAdd();
  console.log(`十万个键的字典加一个键：指令 ${fmt(r.add)} ms / 落定 ${fmt(r.commit)} / 撤销 ${fmt(r.undo)} / 重做 ${fmt(r.redo)}（${process.env.DICT_REPS ?? 5} 次中位）`);
}
