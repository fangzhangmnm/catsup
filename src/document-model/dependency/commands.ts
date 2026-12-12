// src/document-model/dependency/commands.ts —— 引用这一组的命令：document.asset.remap_users（document.asset.delete 第二十刀搬到 src/document-model/asset-commands；大刀第十二刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十二刀第 2 段）。
// 每条命令先把参数查完（样子、在不在、重复）再写：查不过 = 抛，什么都没写。
// 不连删：删掉还被用着的东西，用它的那些照旧指着它（变成找不到）；「还有人在用」这个库不拦——强删 = 界面先问 usedBy、再发 document.asset.delete。
// 清孤儿不是一条命令（user 1.560）：界面用 orphans() 列出来，开一个手势自己起名字（begin({ label })），里面跑 document.asset.delete。
// document.asset.remap_users 的 map 是一个 JSON 字典：旧 guid → 新 guid（统筹 11-23 定）：
//   旧的可以不在（把指着已经不在的东西的引用改指到在的东西上，是正经用法），样子照查；新的必须在；
//   map 空的、旧的和新的同一个 = 抛。within 给了 = 只改这几样东西，每样都必须在。
// 出自己文件夹只拿类型（守卫 = 测试第 6 条）；查参数的几个小函数和走法那边的长得像，但不从那边拿。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）：改指用 ./refs.ts 的 repoint；within 没给 = 当场从头数指着 map 里旧的那些的东西。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 2 段）：经登记册登记；参数的 schema（字典、键、GUID 的样子、非空、不许重）登记册先查，
//   这里只剩样子之外的：在不在、旧的和新的是不是同一个。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 3 段）：asset.repoint 改名 document.asset.remapUsers（user 定；2026-12-11 起叫 document.asset.remap_users）；说明里「指着它的一方」一律叫 user（user 定的官方字典：asset = 被用的，user = 用着它的）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 3 段）：asset.removeOrphans 删掉（user 1.560：和 asset.remove 是同一样东西两份；撤销栏的名字是手势的 label）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 3 段）：asset.remove 是底层命令（照写的面 remove），搬到 src/document-model/asset-commands；这里只剩 document.asset.remapUsers（上层）。
//   上面第 1、4、5 行说的 document.asset.delete 现在住那边，意思不变。
// edited 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 9 刀）：document.asset.shallowCopy 从 src/document-model/expansion/part-commands.ts 搬来
//   （名字、参数不变；它只管引用，不认识部件），多一条要求：给的这一组得把每样东西沿归属的引用走到的、在的东西都带上，不全 = 不做，说缺哪几样（ownedNotCopied）。
//   依据 = user 12-10 批的第三句「抄一样东西时归属的引用指着的东西跟着抄一份、改指（新的 GUID 叫的人给）」：带全之后，原来就有的
//   「这一组里互相指着的改指新的」让新的一份归属新的一份；不带全，抄出来的那一刻同一样东西就有两个主人（规矩 one-owner 也会拒，这里先说清缺什么）。
//   底层的 document.asset.copy 不动（照工件写的面一一对应，不认识引用）：用它抄带着归属的引用的东西 = 被规矩当条拒。
import type { AssetDoc, AssetWriter, Guid } from "../asset-workpiece/index.ts";
import { CommandCanceled, type CommandRegistry } from "../command-registry/index.ts";
import type { WritePass } from "../undo/index.ts";
import { eachRefIn, remapUsers } from "./refs.ts";

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

function bad(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }
function badArg(cmd: string, what: string): never { throw new CommandCanceled({ code: "badArgs", why: `${cmd}: ${what}` }); }
function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never { throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` }); }
/** 每样都在。 */
function present(cmd: string, w: AssetWriter, gs: readonly Guid[], what: string): Guid[] {
  for (const g of gs) if (!w.has(g)) bad(cmd, `${what}: ${g} is not in this file`);
  return [...gs];
}

/** 没给 within：从头数，谁的 JSON 里有指着 map 里旧的那些的引用。 */
function usersOf(w: AssetWriter, map: ReadonlyMap<Guid, Guid>): Guid[] {
  const out: Guid[] = [];
  for (const g of w.guids()) { let hit = false; eachRefIn((w.find(g, []) as AssetDoc | undefined), (t) => { if (map.has(t)) hit = true; }); if (hit) out.push(g); }
  return out;
}

/** 经登记册登记。 */
export function registerDependencyCommands(reg: CommandRegistry<AssetWriter>): void {
  reg.define({ name: "document.asset.remap_users", run(w: AssetWriter, p: WritePass, a): number {
      const cmd = "document.asset.remap_users", m = a.map;
      const map = new Map<Guid, Guid>();
      for (const from of Object.keys(m)) {
        const to = m[from];
        if (from === to) bad(cmd, `map[${from}] points ${from} at itself`);
        if (!w.has(to)) bad(cmd, `map[${from}]: ${to} is not in this file`);
        map.set(from, to);
      }
      const within = has(a, "within") ? present(cmd, w, a.within!, "within") : usersOf(w, map);
      return remapUsers(w, p, map, within);
    },
  });

  /** pairs（[[旧 guid, 新 guid], …]）：每样抄一份；这一组里互相指着的改指新的（引用的两种写法都改，写法不变），指着外面的不动；里面部件的 guid 照抄。
   *  这一组里每样东西用归属的引用指着的、在的东西也得在这一组里（一层一层都是）：不全 = 不做，说缺哪几样。 */
  reg.define({ name: "document.asset.shallow_copy", run(w: AssetWriter, p: WritePass, a) {
    const C = "document.asset.shallow_copy";
    const map = new Map<Guid, Guid>(), news = new Set<Guid>();
    a.pairs.forEach(([o, n], i) => {
      if (!w.has(o)) cancel(C, "assetNotFound", { guid: o }, `pairs[${i}] old ${o} is not there`);
      if (w.has(n)) cancel(C, "guidAlreadyUsed", { guid: n }, `pairs[${i}] new ${n} is already there`);
      if (map.has(o)) badArg(C, `pairs names ${o} twice`);
      if (news.has(n)) badArg(C, `pairs uses new ${n} twice`);
      map.set(o, n); news.add(n);
    });
    const missing = new Set<Guid>();
    for (const o of map.keys()) eachRefIn(w.find(o, []) as AssetDoc | undefined, (t, owned) => { if (owned && !map.has(t) && w.has(t)) missing.add(t); });
    if (missing.size) {
      const list = [...missing].sort();
      cancel(C, "ownedNotCopied", { count: list.length, guids: list.join(" ") }, `pairs leaves out ${list.join(", ")}, which the listed assets own (an owned thing is copied with its owner: give it a new guid too)`);
    }
    for (const [o, n] of map) w.copy(p, o, n);
    remapUsers(w, p, map, [...news]);
  } });
}

// ---- 这一页两条命令的参数类型（给 API 加类型的工单第 3 刀，2026-12-12 Claude Opus 5.5）：登记进元婴的 DocumentModelCommandMap（../command-registry/index.ts）。只是契约，见那边的说明。
declare module "../command-registry/index.ts" {
  interface DocumentModelCommandMap {
    "document.asset.remap_users": { readonly map: { readonly [from: string]: Guid }; readonly within?: readonly Guid[] };
    "document.asset.shallow_copy": { readonly pairs: readonly (readonly [Guid, Guid])[] };
  }
}
