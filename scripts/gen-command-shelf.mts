// scripts/gen-command-shelf.mts —— 生成 api/command-shelf.md：上架清单（每条命令从哪个不靠键盘的入口叫得到；UX 表第 5 件）。
// created 2026-11-30 by Claude Opus 5.5。
// user 11-30：「做成一条能机械查的规矩 红了不拦」。所以这不是测试：只生成一页给人看，缺入口的列出来，不拦任何东西。重跑：node scripts/gen-command-shelf.mts
// 命令从登记册来（同 scripts/gen-commands.mts：标准登记 + 自由建模）；入口从两张表来：src/user-space/command-shelf.ts 的 SHELF_ENTRIES（登记的现有入口）、
//   src/freeform/tools/context-menu.ts 的 FREEFORM_MENU_SHELF（右键菜单就是照它生成的；经 FREEFORM.shelf 拿）。不上架的组 = OFF_SHELF_GROUPS。
// 核两件，对不上的在清单里标出来：登记的命令名在登记册里有没有；登记的文件里写没写着这条命令的名字（文件改了、入口没了，登记还在 = 这里能看出来）。
import { CommandRegistry, type CommandInfo } from "../src/document-model/command-registry/index.ts";
import type { AssetWriter } from "../src/document-model/asset-workpiece/index.ts";
import { HISTORY_ACTIONS, STANDARD_REGISTRATIONS } from "../src/document-model/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { OFF_SHELF_GROUPS, SHELF_ENTRIES, type ShelfEntry } from "../src/user-space/command-shelf.ts";

export const OUT = "api/command-shelf.md";

export function shelfPage(readFile: (path: string) => string): string {
  const reg = new CommandRegistry<AssetWriter>();
  for (const r of [...STANDARD_REGISTRATIONS, FREEFORM.registration]) r.commands?.(reg);
  const list: readonly CommandInfo[] = reg.list();
  const names = new Set(list.map((c) => c.name));
  const entries: readonly ShelfEntry[] = [...SHELF_ENTRIES, ...FREEFORM.shelf];
  const texts = new Map<string, string>();
  const textOf = (f: string): string => { if (!texts.has(f)) { let t = ""; try { t = readFile(f); } catch { /* 文件没了 = 空，下面标出来 */ } texts.set(f, t); } return texts.get(f)!; };
  const problems: string[] = [];
  for (const e of entries) {
    if (!names.has(e.command)) problems.push(`- \`${e.command}\`（${e.path}）：登记册里没有这条命令`);
    else if (!textOf(e.file).includes(`"${e.command}"`)) problems.push(`- \`${e.command}\`（${e.path}）：\`${e.file}\` 里没写着这条命令的名字`);
  }
  const byCmd = new Map<string, ShelfEntry[]>();
  for (const e of entries) byCmd.set(e.command, [...(byCmd.get(e.command) ?? []), e]);
  const offShelf = list.filter((c) => OFF_SHELF_GROUPS.includes(c.group));
  const want = list.filter((c) => !OFF_SHELF_GROUPS.includes(c.group));
  const on = want.filter((c) => byCmd.has(c.name)), off = want.filter((c) => !byCmd.has(c.name));
  const firstLine = (doc: string): string => { const i = doc.indexOf(". "); return i < 0 ? doc : doc.slice(0, i + 1); };
  return [
    "# 上架清单",
    "",
    "<!-- 生成物：scripts/gen-command-shelf.mts 照命令登记册和上架登记写的，不手改；重跑 node scripts/gen-command-shelf.mts。不是测试，缺入口不拦。 -->",
    "",
    "每条命令从哪个不靠键盘的入口叫得到（UX 表第 5 件；user 11-30「小白模式争取可以不用键盘可以做全量操作」「做成一条能机械查的规矩 红了不拦」「先默认所有命令全部下架」）。键盘入口不在这一页。",
    `上架登记 = \`src/user-space/command-shelf.ts\`（现有入口）+ \`src/freeform/tools/context-menu.ts\`（自由建模的右键菜单，菜单照它生成）；不上架的组 = ${OFF_SHELF_GROUPS.map((g) => `\`${g}\``).join("、")}（只给程序和指令接口用）。`,
    "",
    `一共 ${list.length} 条命令：上架了 ${on.length} 条，没上架 ${off.length} 条，不上架 ${offShelf.length} 条。`,
    "",
    ...(problems.length ? ["## 登记对不上的", "", ...problems, ""] : []),
    `## 上架了（${on.length} 条）`,
    "",
    "| 命令 | 入口 |",
    "| --- | --- |",
    ...on.map((c) => `| \`${c.name}\` | ${byCmd.get(c.name)!.map((e) => `${e.surface}：${e.path}`).join("<br>")} |`),
    "",
    `## 没上架：还没有不靠键盘的入口（${off.length} 条）`,
    "",
    "| 命令 | 做什么 |",
    "| --- | --- |",
    ...off.map((c) => `| \`${c.name}\` | ${firstLine(c.doc).replace(/\|/g, "\\|")} |`),
    "",
    `## 不上架（${offShelf.length} 条）`,
    "",
    offShelf.map((c) => `\`${c.name}\``).join("、"),
    "",
    `## 历史（${HISTORY_ACTIONS.length} 个动作，不是命令）`,
    "",
    `${HISTORY_ACTIONS.map((h) => `\`${h.name}\``).join("、")}：页面上的撤销、重做钮。`,
    "",
  ].join("\n");
}

const proc = (globalThis as { process?: { argv: string[] } }).process;
if (proc?.argv[1]) {
  const { pathToFileURL } = (await import("node:url" as string)) as { pathToFileURL(p: string): URL };
  if (import.meta.url === pathToFileURL(proc.argv[1]).href) {
    const { readFileSync, writeFileSync } = (await import("node:fs" as string)) as { readFileSync(p: string, e: string): string; writeFileSync(p: string, s: string): void };
    const page = shelfPage((f) => readFileSync(f, "utf8"));
    writeFileSync(OUT, page);
    console.log(`[gen-command-shelf] ${OUT}`);
  }
}
