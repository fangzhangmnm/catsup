// test/catsup-file-walk.test.ts —— 文件库的随机走（大刀第五刀第 8 节「随机走」）：二十个种子，每个三百步。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 5 段）。只经公开的面。
// 手上一直留着一张「路径 → 字节」的表当文件；每隔几步钉一份不给 full 的、applySnapshot、回话，然后对三样：
//   ① 这张表 = 同一刻 freeze({ full: true }) 的文件；② 把这张表重新打开，读的面上的样子和内存里一样；③ 回话之后 dirty 是 false。
// 中间夹着撤销、重做、取消。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc } from "../lib/asset-workpiece/index.ts";
import { applySnapshot, type CatsupFile } from "../lib/catsup-file/index.ts";
import { boxPack, gid, lookOf, mapDiff, materialPack, openClean } from "./catsup-file-kit.ts";
import { doCall } from "./gesture-kit.ts";

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TYPES = ["definitions", "textures", "layers"] as const;

async function walk(seed: number, steps: number): Promise<{ saves: number; done: number }> {
  const R = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(R() * xs.length)];
  let base = new Map([...boxPack(), ...materialPack()]);
  const f: CatsupFile = await openClean(base), aw = f.workpiece, r = aw.reader;
  const run = (name: string, args: Record<string, unknown>) => { try { doCall(aw.gestures, { name, args: args as never }); return true; } catch { return false; } };
  let saves = 0, done = 0;
  for (let i = 0; i < steps; i++) {
    const have = [...r.guids()], x = R();
    const ofType = (t: string) => have.filter((g) => (r.find(g, []) as AssetDoc | undefined)!._type === t);
    let ok = false;
    if (x < 0.12) { const g = gid(50 + Math.floor(R() * 12)); if (!r.has(g)) ok = run("add", { guid: g, type: pick(TYPES), props: { n: i } }); }
    else if (x < 0.2 && have.length) ok = run("remove", { guid: pick(have) });
    else if (x < 0.36 && have.length) ok = run("setProp", { guid: pick(have), name: pick(["a", "b", "名字"]), value: R() < 0.2 ? [i, { k: "v" }] : i });
    else if (x < 0.44) { const ds = ofType("definitions").filter((g) => !r.domains(g).includes("k")); if (ds.length) ok = run("addGeo", { guid: pick(ds), kind: "k", rows: 1 + Math.floor(R() * 3), cols: [{ name: "v", type: "f64", width: 2, fill: i }, { name: "o", type: "i32", optional: true }, { name: "s", type: "f64" }] }); }   // k.s 在夹具的 unstamped 清单里（第八刀：原来是 view: true）
    else if (x < 0.54) { const ds = ofType("definitions").filter((g) => r.domains(g).includes("k")); if (ds.length) ok = run("addRows", { guid: pick(ds), kind: "k", n: 1 + Math.floor(R() * 2), column: "v", value: i }); }
    else if (x < 0.6) {
      const ds = ofType("definitions").filter((g) => r.domains(g).includes("k"));
      if (ds.length) { const g = pick(ds), t = r.table(g, "k")!, live: number[] = []; for (let j = 0; j < t.end; j++) if (t.alive(j)) live.push(j); ok = run("churnRows", { guid: g, kind: "k", add: 1, remove: live.length > 1 ? [pick(live)] : [] }); }
    }
    else if (x < 0.66) { const ts = ofType("textures"); if (ts.length) ok = run("setBlob", { guid: pick(ts), tag: R() < 0.2 ? undefined : Math.floor(R() * 200) }); }
    else if (x < 0.7) { const ds = ofType("definitions").filter((g) => r.domains(g).includes("k")); if (ds.length) ok = run("touch", { guid: pick(ds), kind: "k", column: "s", rows: [0] }); }   // 清单里的列（原来是 setView）
    else if (x < 0.78) { aw.history.undo(); ok = true; }
    else if (x < 0.84) { aw.history.redo(); ok = true; }
    else if (x < 0.88 && have.length) {
      const s = aw.gestures.begin({ label: "取消的" });   // 第三十刀之前：直接写的手势退出这里，改走命令
      try { s.run({ name: "setIn", args: { guid: pick(have), at: [], name: "zz", value: i } as never }); } catch { /* 不在了 */ }
      s.cancel(); ok = true;
    }
    if (ok) done++;
    if (x >= 0.88 || i === steps - 1) {
      const s = f.freeze(); base = await applySnapshot(base, s); f.confirm(s); saves++;
      eq(f.dirty, false, `种子 ${seed} 第 ${i} 步：回话之后干净`);
      const full = f.freeze({ full: true }), fm = await full.files(); f.discard(full);
      const d = mapDiff(base, fm); assert(d === null, `种子 ${seed} 第 ${i} 步：手上的表 = 整份：${d}`);
      const again = await openClean(base);
      eq(await lookOf(again.workpiece.reader), await lookOf(r), `种子 ${seed} 第 ${i} 步：重新打开和内存一样`);
      again.close();
    }
  }
  f.close();
  return { saves, done };
}

describe("第五刀随机走：二十个种子 × 三百步", () => {
  it("每次钉了回话：表 = 整份、重新打开 = 内存、干净", async () => {
    let saves = 0, done = 0;
    for (let seed = 1; seed <= 20; seed++) { const w = await walk(seed * 7919, 300); saves += w.saves; done += w.done; }
    assert(saves > 20 * 10, `存得够多（${saves} 次）`); assert(done > 20 * 150, `做成的步够多（${done} 步）`);
  });
});
