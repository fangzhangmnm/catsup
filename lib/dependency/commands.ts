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
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 2 段）：经登记册登记；参数的样子（字典、键、GUID 的样子、非空、不许重）登记册先查，
//   这里只剩样子之外的：在不在、旧的和新的是不是同一个。
import type { AssetWriter, Guid } from "../asset-workpiece/index.ts";
import type { CommandRegistry, Param } from "../command-registry/index.ts";
import type { WritePass } from "../undo/index.ts";
import { eachRefIn, repoint } from "./refs.ts";

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const GUIDS: Param = { shape: { kind: "list", of: { kind: "guid" }, unique: true }, doc: "Assets in this file." };

function bad(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }
/** 每样都在。 */
function present(cmd: string, w: AssetWriter, gs: readonly Guid[], what: string): Guid[] {
  for (const g of gs) if (!w.has(g)) bad(cmd, `${what}: ${g} is not in this file`);
  return [...gs];
}

/** 没给 within：从头数，谁的 JSON 里有指着 map 里旧的那些的引用。 */
function usersOf(w: AssetWriter, map: ReadonlyMap<Guid, Guid>): Guid[] {
  const out: Guid[] = [];
  for (const g of w.guids()) { let hit = false; eachRefIn(w.doc(g), (t) => { if (map.has(t)) hit = true; }); if (hit) out.push(g); }
  return out;
}

function removeAll(cmd: string) {
  return (w: AssetWriter, p: WritePass, a: { readonly [k: string]: unknown }): number => {
    const gs = present(cmd, w, a.guids as Guid[], "guids");
    for (const g of gs) w.remove(p, g);
    return gs.length;
  };
}

/** 经登记册登记。 */
export function registerDependencyCommands(reg: CommandRegistry<AssetWriter>): void {
  reg.define({ name: "asset.remove", doc: "Removes the given assets; whatever still points at them is left pointing at nothing.", params: { guids: GUIDS }, run: removeAll("asset.remove") });
  reg.define({ name: "asset.removeOrphans", doc: "Same as asset.remove, under a name for cleaning up assets nobody uses.", params: { guids: GUIDS }, run: removeAll("asset.removeOrphans") });
  reg.define({ name: "asset.repoint", doc: "Points references at old guids to new guids, in the given assets or in every asset that points at an old one.",
    params: {
      map: { shape: { kind: "map", keys: "guid", of: { kind: "guid" } }, doc: "Old guid to new guid; the old one may be gone, the new one must be in this file." },
      within: { ...GUIDS, optional: true, doc: "Only edit these assets (default: every asset that points at an old guid)." },
    },
    run(w: AssetWriter, p: WritePass, a): number {
      const cmd = "asset.repoint", m = a.map as { readonly [k: string]: Guid };
      const map = new Map<Guid, Guid>();
      for (const from of Object.keys(m) as Guid[]) {
        const to = m[from];
        if (from === to) bad(cmd, `map[${from}] points ${from} at itself`);
        if (!w.has(to)) bad(cmd, `map[${from}]: ${to} is not in this file`);
        map.set(from, to);
      }
      const within = has(a, "within") ? present(cmd, w, a.within as Guid[], "within") : usersOf(w, map);
      return repoint(w, p, map, within);
    },
  });
}
