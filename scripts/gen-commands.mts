// scripts/gen-commands.mts —— 生成 api/commands.md：命令清单（大刀第十八刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md「第十八刀」）。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 3 段）。
// 照登记册的 list() 写：一条命令一节——名字、组、说明、每个参数的样子和可不可省。生成物，不手改，提交进仓；
// 测试（test/command-replay.test.ts）拿 commandsPage() 重新生成一遍和仓里那一份比，不一样 = 红（清单过期，重跑：node scripts/gen-commands.mts）。
// 登记哪几家的命令：照 src/document-model/document 自带的登记单（STANDARD_REGISTRATIONS），以后加一家加在那里。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 4 段）：多一家底层命令（src/document-model/asset-commands）；按级分两段，底层在前（施工单第二十刀第 5 节第 5 条）；
//   一条命令一节降成三级标题；页首的样子说明改成十种（union、list 的「可以空」）。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 4 段）：登记哪几家照 src/document-model/document 的 STANDARD_REGISTRATIONS（不再另抄一份）；
//   多第三段「历史（2 条）」，从 src/document-model/document 的 HISTORY_ACTIONS 来（施工单第二十一刀第 3 节）。
import { CommandRegistry, type CommandInfo, type Param, type Shape } from "../src/document-model/command-registry/index.ts";
import type { AssetWriter } from "../src/document-model/asset-workpiece/index.ts";
import { HISTORY_ACTIONS, STANDARD_REGISTRATIONS } from "../src/document-model/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";   // 第三十刀：自由建模那一家（不在标准登记里，命令照样进清单）

export const OUT = "api/commands.md";

/** 一个样子写成一行字。record 的键在下面一层另起几行（fieldLines）。 */
function shapeText(s: Shape): string {
  switch (s.kind) {
    case "guid": case "string": case "number": case "boolean": case "json": return s.kind;
    case "list": return `list of ${shapeText(s.of)}${s.unique ? "（不许重）" : ""}${s.allowEmpty ? "（可以空）" : ""}`;
    case "map": return `map ${s.keys} → ${shapeText(s.of)}${s.allowEmpty ? "（可以空）" : ""}`;
    case "tuple": return `tuple [${s.of.map(shapeText).join(", ")}]`;
    case "record": return `record { ${Object.keys(s.fields).map((k) => `${k}${s.fields[k].optional ? "?" : ""}`).join(", ")} }`;
    case "union": return s.of.map(shapeText).join(" | ");
    case "numbers": return `numbers<${s.of ?? "f64"}>${s.allowEmpty ? "（可以空）" : ""}`;
  }
}
function paramLines(name: string, p: Param, indent: string): string[] {
  const out = [`${indent}- \`${name}\`（${p.optional ? "可省" : "必有"}）：${shapeText(p.shape)}${p.doc ? ` — ${p.doc}` : ""}`];
  if (p.shape.kind === "record") for (const k of Object.keys(p.shape.fields)) out.push(...paramLines(k, p.shape.fields[k], indent + "  "));
  return out;
}
function section(c: CommandInfo): string[] {
  const ks = Object.keys(c.params);
  return [`### ${c.name}`, "", c.doc, "", `- 组：${c.group}`, ks.length ? "- 参数：" : "- 参数：没有", ...ks.flatMap((k) => paramLines(k, c.params[k], "  ")), ""];
}

/** 两段：级、标题、一句话（施工单第二十刀的三条规矩）。 */
const TIERS: readonly (readonly [CommandInfo["tier"], string, string])[] = [
  ["low", "底层命令", "照工件写的面一一对应，参数原样往下交，写的面抛什么就是什么。不变量不在命令里查，靠落定前的规矩。"],
  ["high", "上层命令", "一条做一件人能叫出名字的事；里面直接叫写的面，不经底层命令。里面的检查只为早一点、说得好懂一点地报错。"],
];

/** 整页的字。 */
export function render(list: readonly CommandInfo[]): string {
  return [
    "# 命令清单",
    "",
    "<!-- 生成物：scripts/gen-commands.mts 照 CommandRegistry.list() 写的，不手改；过期 = test/command-replay.test.ts 红。 -->",
    "",
    `一共 ${list.length} 条，按级分两段（底层在前），段里照名字排；第三段是历史的 ${HISTORY_ACTIONS.length} 个动作，不是命令。参数不是字典、多出来的键、少了必有的键、样子不对，登记册先拒（「<名字>: …」），什么都没写；样子之外的检查（在不在、重没重）在各条命令自己里。`,
    "",
    "参数的样子（十种）：guid = 小写 8-4-4-4-12；string = 非空的字符串；number；boolean；json = 任何 JSON；list = 清单，默认非空（「可以空」另写；「不许重」= 里面不许有一样的）；"
      + "map = 字典，键是 guid 或 string，默认非空（「可以空」另写）；tuple = 定长的清单，一格一种样子；record = 固定键的字典（多出来的键、少了必有的键都不对；带 ? 的键可省）；"
      + "a | b = 几种样子里合上一种就算对。",
    "",
    ...TIERS.flatMap(([tier, head, what]) => {
      const cs = list.filter((c) => c.tier === tier);
      return [`## ${head}（${cs.length} 条）`, "", what, "", ...cs.flatMap(section)];
    }),
    `## 历史（${HISTORY_ACTIONS.length} 条）`, "",
    "不是编辑命令：不在手势里跑、不进历史、不能预演。是 document 的 undo / redo 两个口。", "",
    ...HISTORY_ACTIONS.flatMap((h) => [`### ${h.name}`, "", h.doc, ""]),
  ].join("\n");
}

/** 照现在登记的命令生成这一页。 */
export function commandsPage(): string {
  const reg = new CommandRegistry<AssetWriter>();
  for (const r of [...STANDARD_REGISTRATIONS, FREEFORM.registration]) r.commands?.(reg);
  return render(reg.list());
}

const proc = (globalThis as { process?: { argv: string[] } }).process;
if (proc?.argv[1]) {
  const { pathToFileURL } = (await import("node:url" as string)) as { pathToFileURL(p: string): URL };
  if (import.meta.url === pathToFileURL(proc.argv[1]).href) {
    const { writeFileSync } = (await import("node:fs" as string)) as { writeFileSync(p: string, s: string): void };
    const page = commandsPage();
    writeFileSync(OUT, page);
    console.log(`[gen-commands] ${OUT} ← ${page.split("\n").filter((l) => l.startsWith("### ")).length - HISTORY_ACTIONS.length} 条命令 + 历史 ${HISTORY_ACTIONS.length} 个动作`);
  }
}
