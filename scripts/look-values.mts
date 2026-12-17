// scripts/look-values.mts —— 比值：全部画风（入口树的每片叶子）交给渲染引擎的值，和某个提交的逐格比，交回「哪几片变了、变的是哪一格」。
// created 2026-12-16 by Claude Opus 5.5（画风的数据工单第 103 件）。不开浏览器；开发时用，不进常驻的测试，不是必过的关卡。
// 用法：node scripts/look-values.mts [提交] [--out=<文件夹>]
//   提交 = 和谁比；不写 = 上一个提交（src、lib 里有没提交的改动 = 和 HEAD 比；没有 = 和 HEAD~1 比）。
//   --out = 两边的值留一份：before / after 各一份 look.json（交给引擎的画风的值）、knobs.json（翻成的引擎旋钮）。不写 = 不留。
// 一片叶子比三样：look = resolveLook 填满的画风（引擎的 setLook 收的就是它）；knobs = compileLook 翻成的旋钮和画不出来的几样；fov_y = 画风推荐给相机的视场角（不在 look 里）。
// 看不见的：引擎里面和 shader 的改动、把手和叠加层的颜色、环境和表面的配方里面的数（look 里只有配方的名字）。动了那几样 = 拍牵到的那几片看：node scripts/probe-screen-preview.mts --compare <画风> …
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { atCommit, pickCommit, runScriptAt } from "./at-commit.mjs";

export interface LeafValues { readonly name: string; readonly look: unknown; readonly knobs: unknown; readonly fov_y: number | null }
export type LookValues = Readonly<Record<string, LeafValues>>;   // 键 = 叶子的 id
/** 一处变了的：at = 哪一格；leaves = 哪几片（同一格变成同一个值的并成一条）。 */
export interface ValueChange { readonly at: string; readonly was: string; readonly now: string; readonly leaves: string[] }

/** 现在这份源码里每片叶子的值。源码在这里面才载：比的时候这个文件也在要比的那个提交里跑。 */
export async function lookValues(): Promise<LookValues> {
  const { lookLeaves } = await import("../src/look/tree.ts"), stored = await import("../src/look/stored.ts"), { compileLook } = await import("../src/minccino/recipe/compile.ts");
  const fov = stored.lookFovYRecommendation ?? (stored as { lookFovY?: typeof stored.lookFovYRecommendation }).lookFovY;   // 2026-12-17 之前叫 lookFovY，2026-12-16 之前没有这一样
  return Object.fromEntries(lookLeaves().map((l) => {
    const r = stored.resolveLook(l.look);
    return [l.id, { name: l.name, look: { ...r.look, notes: r.notes }, knobs: compileLook(r.look), fov_y: fov ? fov(l.look) : null }];
  }));
}
/** JSON 写不下的几种数照写出来，不让它们悄悄变成 null、或者整格没了。 */
const toJson = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => {
  if (x === undefined || (typeof x === "number" && !Number.isFinite(x))) return `(${String(x)})`;
  if (typeof x === "function") throw new Error("look-values: 值里有函数，比不了");
  return x;
}, 1);

const NONE = "（没有这一格）";
const isTree = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object";
function walk(a: unknown, b: unknown, at: string, out: (at: string, was: string, now: string) => void): void {
  if (isTree(a) && isTree(b) && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const p = at ? `${at}.${k}` : k;
      if (!(k in a)) out(p, NONE, JSON.stringify(b[k])); else if (!(k in b)) out(p, JSON.stringify(a[k]), NONE); else walk(a[k], b[k], p, out);
    }
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out(at, JSON.stringify(a), JSON.stringify(b));
}
/** 两边逐格比。键的先后不算。 */
export function compareValues(was: LookValues, now: LookValues): { readonly changes: ValueChange[]; readonly changed: string[]; readonly added: string[]; readonly removed: string[] } {
  const changes = new Map<string, ValueChange>(), changed: string[] = [];
  for (const id of Object.keys(now)) if (id in was) {
    let any = false;
    const { name: _a, ...a } = was[id]!, { name: _b, ...b } = now[id]!;   // 名字改了不算画面变了
    walk(a, b, "", (at, x, y) => {
      any = true;
      const k = JSON.stringify([at, x, y]), c = changes.get(k);
      if (c) c.leaves.push(id); else changes.set(k, { at, was: x, now: y, leaves: [id] });
    });
    if (any) changed.push(id);
  }
  return { changes: [...changes.values()], changed, added: Object.keys(now).filter((id) => !(id in was)), removed: Object.keys(was).filter((id) => !(id in now)) };
}
/** 要比的那个提交里的值（dir = 检出它的临时 worktree）。 */
export function valuesAt(dir: string): LookValues {
  const file = path.join(dir, "look-values.json");
  runScriptAt(dir, ["look-values.mts", "at-commit.mjs"], [`--dump=${file}`]);
  return JSON.parse(readFileSync(file, "utf8")) as LookValues;
}
export const valuesNow = async (): Promise<LookValues> => JSON.parse(toJson(await lookValues())) as LookValues;

export function report(was: LookValues, now: LookValues): string {
  const r = compareValues(was, now), both = Object.keys(now).length - r.added.length, name = (id: string): string => `${(now[id] ?? was[id])!.name}（${id}）`;
  const lines = [r.changed.length ? `${both} 片画风里 ${r.changed.length} 片的值变了：${r.changed.map(name).join("、")}` : `${both} 片画风的值都没变`];
  for (const c of r.changes) lines.push(`  ${c.at}：${c.was} → ${c.now}${c.leaves.length === r.changed.length ? "" : `　｜ ${c.leaves.join("、")}`}`);
  if (r.added.length) lines.push(`多出来的画风：${r.added.map(name).join("、")}`);
  if (r.removed.length) lines.push(`没有了的画风：${r.removed.map(name).join("、")}`);
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const flag = (n: string): string | undefined => process.argv.slice(2).find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const dump = flag("dump"), out = flag("out"), rest = process.argv.slice(2).filter((a) => !/^--(dump|out)=./.test(a));
  if (rest.length > 1 || rest[0]?.startsWith("-")) throw new Error("用法：node scripts/look-values.mts [提交] [--out=<文件夹>]");
  if (dump) writeFileSync(dump, toJson(await lookValues()));   // 只写出这一份源码的值（在要比的那个提交里就是这么跑的）
  else {
    const at = pickCommit(rest[0]), now = await valuesNow(), was = await atCommit(at.sha, (dir: string) => valuesAt(dir));
    console.log(`和 ${at.says} 比`); console.log(report(was, now));
    if (out) for (const [side, v] of [["before", was], ["after", now]] as const) {
      const d = path.join(out, side); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true });
      const part = (f: (l: LeafValues) => unknown): string => JSON.stringify(Object.fromEntries(Object.entries(v).map(([id, l]) => [id, f(l)])), null, 1);
      writeFileSync(path.join(d, "look.json"), part((l) => ({ look: l.look, fov_y: l.fov_y }))); writeFileSync(path.join(d, "knobs.json"), part((l) => l.knobs));
    }
  }
}
