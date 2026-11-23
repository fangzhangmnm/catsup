// lib/dependency/commands.ts —— 引用这一组的三条命令：asset.remove、asset.repoint、asset.removeOrphans（大刀第十二刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十二刀第 2 段）。
// 每条命令先把参数查完（样子、在不在、重复）再写：查不过 = 抛，什么都没写。
// 不连删：删掉还被用着的东西，用它的那些照旧指着它（变成找不到）；「还有人在用」这个库不拦——强删 = 界面先问 usedBy、再发 asset.remove。
// asset.removeOrphans 和 asset.remove 做的事一样，只是名字不同（撤销栏里写得出「清理没人用的」）；删哪几样由参数定，命令不现算孤儿。
// asset.repoint 的 map 是一个 JSON 字典：旧 guid → 新 guid（统筹 11-23 定）：
//   旧的可以不在（把指着已经不在的东西的引用改指到在的东西上，是正经用法），样子照查；新的必须在；
//   map 空的、旧的和新的同一个 = 抛。within 给了 = 只改这几样东西，每样都必须在。
// 出自己文件夹只拿类型（守卫 = 测试第 6 条）；查参数的几个小函数和走法那边的长得像，但不从那边拿。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）：改指用 ./refs.ts 的 repoint；within 没给 = 当场从头数指着 map 里旧的那些的东西。
import type { AssetWriter, Guid } from "../asset-workpiece/index.ts";
import type { CommandTable, Json, WritePass } from "../undo/index.ts";
import { eachRefIn, repoint } from "./refs.ts";

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Args = { [k: string]: Json };
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: unknown): v is Args => !!v && typeof v === "object" && !Array.isArray(v);

function bad(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }
function argsOf(cmd: string, x: Json | undefined, keys: readonly string[], optional: readonly string[] = []): Args {
  if (!isObj(x)) bad(cmd, "args is a dictionary");
  for (const k of Object.keys(x)) if (!keys.includes(k) && !optional.includes(k)) bad(cmd, `unknown arg ${JSON.stringify(k)}`);
  for (const k of keys) if (!has(x, k)) bad(cmd, `missing arg ${k}`);
  return x;
}
function guidArg(cmd: string, v: unknown, what: string): Guid {
  if (typeof v !== "string" || !GUID_RE.test(v)) bad(cmd, `${what} ${JSON.stringify(v)} is not a lowercase 8-4-4-4-12 GUID`);
  return v as Guid;
}
/** 一串在的东西：非空、样子对、不重复、每样都在。 */
function presentList(cmd: string, w: AssetWriter, v: Json | undefined, what: string): Guid[] {
  if (!Array.isArray(v) || v.length === 0) bad(cmd, `${what} is a non-empty list of GUIDs`);
  const out = (v as Json[]).map((x, i) => guidArg(cmd, x, `${what}[${i}]`));
  if (new Set(out).size !== out.length) bad(cmd, `${what} names a GUID twice`);
  for (const g of out) if (!w.has(g)) bad(cmd, `${what}: ${g} is not in this file`);
  return out;
}

/** 没给 within：从头数，谁的 JSON 里有指着 map 里旧的那些的引用。 */
function usersOf(w: AssetWriter, map: ReadonlyMap<Guid, Guid>): Guid[] {
  const out: Guid[] = [];
  for (const g of w.guids()) { let hit = false; eachRefIn(w.doc(g), (t) => { if (map.has(t)) hit = true; }); if (hit) out.push(g); }
  return out;
}

function removeAll(cmd: string) {
  return {
    run(w: AssetWriter, p: WritePass, args: Json | undefined): number {
      const gs = presentList(cmd, w, argsOf(cmd, args, ["guids"]).guids, "guids");
      for (const g of gs) w.remove(p, g);
      return gs.length;
    },
  };
}

/** 登记进命令表。 */
export function registerDependencyCommands(table: CommandTable<AssetWriter>): void {
  table.define("asset.remove", removeAll("asset.remove"));
  table.define("asset.removeOrphans", removeAll("asset.removeOrphans"));
  table.define("asset.repoint", {
    run(w: AssetWriter, p: WritePass, args: Json | undefined): number {
      const cmd = "asset.repoint", a = argsOf(cmd, args, ["map"], ["within"]);
      if (!isObj(a.map)) bad(cmd, "map is a dictionary from old GUID to new GUID");
      const map = new Map<Guid, Guid>();
      for (const k of Object.keys(a.map)) {
        const from = guidArg(cmd, k, "map key"), to = guidArg(cmd, a.map[k], `map[${k}]`);
        if (from === to) bad(cmd, `map[${k}] points ${k} at itself`);
        if (!w.has(to)) bad(cmd, `map[${k}]: ${to} is not in this file`);
        map.set(from, to);
      }
      if (!map.size) bad(cmd, "map is empty");
      const within = has(a, "within") ? presentList(cmd, w, a.within, "within") : usersOf(w, map);
      return repoint(w, p, map, within);
    },
  });
}
