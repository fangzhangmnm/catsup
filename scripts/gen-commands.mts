// scripts/gen-commands.mts —— 生成 api/commands.md：命令清单（大刀第十八刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md「第十八刀」）。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 3 段）。
// 照登记册的 list() 写：一条命令一节——名字、组、说明、每个参数的 schema 和可不可省。生成物，不手改，提交进仓；
// 测试（test/command-replay.test.ts）拿 commandsPage() 重新生成一遍和仓里那一份比，不一样 = 红（清单过期，重跑：node scripts/gen-commands.mts）。
// 登记哪几家的命令：照 src/document-model/document 自带的登记单（STANDARD_REGISTRATIONS），以后加一家加在那里。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 4 段）：多一家底层命令（src/document-model/asset-commands）；按级分两段，底层在前（施工单第二十刀第 5 节第 5 条）；
//   一条命令一节降成三级标题；页首的样子说明改成十种（union、list 的「可以空」）。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 4 段）：登记哪几家照 src/document-model/document 的 STANDARD_REGISTRATIONS（不再另抄一份）；
//   多第三段「历史（2 条）」，从 src/document-model/document 的 HISTORY_ACTIONS 来（施工单第二十一刀第 3 节）。
// edited 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）：照 APIRegistry 写——每条命令的说明和参数的 schema 现在住 API 那边（src/systems/api）；
//   按「程序在哪一层」分段（文件模型 API / adapter / 系统层）；页首多一节「模块和号」（API 总的号、每个模块的号）。
//   号的快照就是这一页（user 2026-12-05「可以考虑，试行」）：升 app 的版本号时 scripts/api-out-the-door.mts 拿这一页和上一次升号时的那一页比。
import type { ApiOutsideSurface, OutsideModulesMatchCommandMap } from "../src/systems/api/index.ts";
import { DOC_SURFACE } from "../src/systems/document-lifecycle/api.ts";
import { APIRegistry, DOCUMENT_MODEL_API, type ApiCommandInfo, type ModulesMatchCommandMap, type CommandLayer, type Param, type ParameterSchema } from "../src/systems/api/index.ts";
import { PARTS_API } from "../src/systems/parts/index.ts";
import { MODIFIERS_API, MODIFIERS_REGISTRATION, modifierClipPlanes } from "../src/systems/modifiers/index.ts";
import { ASSET_API } from "../src/systems/assets/index.ts";   // asset 系统：清理没人用的定义和图（asset.delete_orphans；2026-12-17）
import { UV_API } from "../src/systems/uv/index.ts";
import { AUTO_UV_API, AUTO_UV_REGISTRATION } from "../src/systems/auto-uv/index.ts";
import { PAINT_API, PAINT_REGISTRATION } from "../src/systems/paint/index.ts";
import { paintingRegistration, type PaintingGraphics } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { SELECTION_API } from "../src/systems/selection-broadcasting/index.ts";
import { STANDARD_REGISTRATIONS, STANDARD_TYPES, createDocument, type Document, type DocumentOptions, type Registration } from "../src/document-model/document/index.ts";
import { formatVersion } from "../src/backward-compatibility/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";   // 第三十刀：自由建模那一家（不在标准登记里，命令照样进清单）

export const OUT = "api/commands.md";

/** 一个 schema 写成一行字。record 的键在下面一层另起几行（fieldLines）。 */
function schemaText(s: ParameterSchema): string {
  switch (s.kind) {
    case "guid": case "string": case "number": case "boolean": case "json": case "buffers": return s.kind;
    case "list": return `list of ${schemaText(s.of)}${s.unique ? "（不许重）" : ""}${s.allowEmpty ? "（可以空）" : ""}`;
    case "map": return `map ${s.keys} → ${schemaText(s.of)}${s.allowEmpty ? "（可以空）" : ""}`;
    case "tuple": return `tuple [${s.of.map(schemaText).join(", ")}]`;
    case "record": return `record { ${Object.keys(s.fields).map((k) => `${k}${s.fields[k].optional ? "?" : ""}`).join(", ")} }`;
    case "union": return s.of.map(schemaText).join(" | ");
    case "numbers": return `numbers<${s.of ?? "f64"}>${s.allowEmpty ? "（可以空）" : ""}`;
  }
}
function paramLines(name: string, p: Param, indent: string): string[] {
  const out = [`${indent}- \`${name}\`（${p.optional ? "可省" : "必有"}）：${schemaText(p.schema)}${p.doc ? ` — ${p.doc}` : ""}`];
  if (p.schema.kind === "record") for (const k of Object.keys(p.schema.fields)) out.push(...paramLines(k, p.schema.fields[k], indent + "  "));
  return out;
}
function section(c: ApiCommandInfo): string[] {
  const ks = Object.keys(c.params);
  return [`### ${c.name}`, "", c.doc, "", `- 模块：${c.module}`, ks.length ? "- 参数：" : "- 参数：没有", ...ks.flatMap((k) => paramLines(k, c.params[k], "  ")), ""];
}

/** 三段：程序在哪一层、标题、一句话。 */
const LAYERS: readonly (readonly [CommandLayer, string, string])[] = [
  ["document-model", "文件模型 API", "元婴对外的一层：正确性由元婴保证（写的面当场拒、每条命令之后查规矩）。用户态、MCP 可以直接叫。"],
  ["adapter", "adapter", "系统层的东西，程序却登记在元婴的登记里、拿着元婴的写入口（现在只有自由建模的 mesh.*）。要慢慢消灭：新写的系统层的命令不许这么登记。"],
  ["system", "系统层", "一条系统层的命令 = 一段只叫已登记命令的程序：拿到的只有读的入口和「叫一条命令」，拿不到元婴的写入口。"],
];
const LAYER_NAME: Readonly<Record<CommandLayer, string>> = { "document-model": "文件模型 API", adapter: "adapter", system: "系统层" };

/** 整页的字。 */
export function render(api: APIRegistry, outside: readonly ApiOutsideSurface[] = PRODUCT_OUTSIDE): string {
  const list = api.commands(), modules = api.modules(), actions = modules.flatMap((m) => m.actions);
  const outsideEntries = outside.flatMap((m) => m.entries.map((e) => ({ ...e, module: m.prefix, layer: "system" as const })));
  return [
    "# 命令清单",
    "",
    "<!-- 生成物：scripts/gen-commands.mts 照 APIRegistry 写的，不手改；过期 = test/command-replay.test.ts 红。 -->",
    "",
    `一共 ${list.length} 条，按程序在哪一层分三段，段里照名字排；最后一段是历史的 ${actions.length} 个动作，不是命令。参数不是字典、多出来的键、少了必有的键、样子不对，APIRegistry 先拒（说一句 badArgs，「<名字>: …」），什么都没写；样子之外的检查（在不在、重没重）在各条命令自己里。`,
    "",
    "参数的样子（十二种）：guid = 小写 8-4-4-4-12；string = 非空的字符串；number；boolean；json = 任何 JSON；list = 清单，默认非空（「可以空」另写；「不许重」= 里面不许有一样的）；"
      + "map = 字典，键是 guid 或 string，默认非空（「可以空」另写）；tuple = 定长的清单，一格一种样子；record = 固定键的字典（多出来的键、少了必有的键都不对；带 ? 的键可省）；"
      + "a | b = 几种样子里合上一种就算对；numbers<f64 / f32 / i32 / u8> = 数的数组（类型化数组或者普通的数的清单）；buffers = 名字 → 类型化数组的字典，只看是哪种数组、不看里面的数。类型化数组收这几种：8、16、32 位的整数（有符号、无符号）、Uint8ClampedArray、Float32Array、Float64Array。",
    "",
    "## 模块和号", "",
    "号是三个数，意思和文件协议的一样；管的是对外的样子（名字、参数）。删了、改名、参数的样子变了 = 这个模块升 major；加了命令、加了可以省的参数 = 升 minor。只在升 app 的版本号的时候对一次。", "",
    `API 总的号：${formatVersion(api.version)}`, "",
    ...modules.map((m) => `- \`${m.prefix}\` ${formatVersion(m.version)}（${LAYER_NAME[m.layer]}）`),
    ...outside.map((m) => `- \`${m.prefix}\` ${formatVersion(m.version)}（在文档外面）`), "",
    ...LAYERS.flatMap(([layer, head, what]) => {
      const cs = list.filter((c) => c.layer === layer);
      return [`## ${head}（${cs.length} 条）`, "", what, "", ...cs.flatMap(section)];
    }),
    `## 在文档外面（${outsideEntries.length} 条）`, "",
    "管的是文档本身的生死，不是编辑命令：不在一份文档的 APIRegistry 里、不在一步里跑、不进历史；要等（交回 Promise）。整页一个登记处（src/systems/api/outside-document.ts）。要人点头的地方经装它的那一方递进来的问人的口。", "",
    ...outsideEntries.flatMap(section),
    `## 历史（${actions.length} 条）`, "",
    "不是编辑命令：不在手势里跑、不进历史、不能预演。是 document 的 undo / redo 两个口。", "",
    ...actions.flatMap((h) => [`### ${h.name}`, "", h.doc, ""]),
  ].join("\n");
}

/** 产品里在文档外面的那一类有哪些模块（和总接线 src/app/boot.ts 建登记处时递的一样）。 */
export const PRODUCT_OUTSIDE = [DOC_SURFACE] as const satisfies readonly ApiOutsideSurface[];
// 静态检查（同 src/app/boot.ts 的 OUTSIDE_MODULES 那一句）：这张名单里各模块的条目名并起来 = ApiOutsideCommandMap 的名字，一字不差；差了这一行编译不过。
const PRODUCT_OUTSIDE_MATCH_COMMAND_MAP: OutsideModulesMatchCommandMap<typeof PRODUCT_OUTSIDE> = true;
void PRODUCT_OUTSIDE_MATCH_COMMAND_MAP;
/** 产品的 API 里有哪些模块（和总接线 src/app/boot.ts 的 API_MODULES 一样：文件模型 API、自由建模、部件引擎）。 */
export const PRODUCT_API_MODULES = [...DOCUMENT_MODEL_API, FREEFORM.api, PARTS_API, SELECTION_API, MODIFIERS_API, UV_API, AUTO_UV_API, PAINT_API, ASSET_API] as const;
// 静态检查（同 src/app/boot.ts 的 API_MODULES 那一句）：这张名单里各模块的命令名并起来 = ApiCommandMap 的名字，一字不差；差了这一行编译不过。
const PRODUCT_API_MODULES_MATCH_COMMAND_MAP: ModulesMatchCommandMap<typeof PRODUCT_API_MODULES> = true;
void PRODUCT_API_MODULES_MATCH_COMMAND_MAP;
/** 脚本和测试里一张画怎么建：graphics = 画画内核的显卡接口（不给 = 画落不了层；只生成命令清单的用不着）。 */
export const scriptPaintingOpts = (graphics?: () => PaintingGraphics | null) => Object.freeze({ wroteWith: "CatsUp script", warn: (msg: string) => console.warn(msg), ...(graphics ? { graphics } : {}) });
/** 照产品的登记建一份空的文档（more = 另外加的登记单；graphics = 画画内核的显卡接口，要画的才给）。 */
export function productDocument(more: readonly Registration[] = [], graphics?: () => PaintingGraphics | null): Document {
  return createDocument(productDocumentOptions(more, graphics));
}
/** 建那一份文档的选项（存了再开时照同一份登记再建一次用）。 */
export function productDocumentOptions(more: readonly Registration[] = [], graphics?: () => PaintingGraphics | null): DocumentOptions {
  let n = 0;
  return { types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registrationWith(modifierClipPlanes), MODIFIERS_REGISTRATION, AUTO_UV_REGISTRATION as Registration, PAINT_REGISTRATION as Registration, paintingRegistration(scriptPaintingOpts(graphics)) as Registration, ...more] };
}
/** 照产品的登记建一份空的文档和它的 APIRegistry。 */
export function productApi(): APIRegistry { const doc = withGeometryReadings(productDocument()); return new APIRegistry(doc, PRODUCT_API_MODULES); }
/** 照现在登记的命令生成这一页。 */
export function commandsPage(): string { return render(productApi()); }

const proc = (globalThis as { process?: { argv: string[] } }).process;
if (proc?.argv[1]) {
  const { pathToFileURL } = (await import("node:url" as string)) as { pathToFileURL(p: string): URL };
  if (import.meta.url === pathToFileURL(proc.argv[1]).href) {
    const { writeFileSync } = (await import("node:fs" as string)) as { writeFileSync(p: string, s: string): void };
    const page = commandsPage();
    writeFileSync(OUT, page);
    console.log(`[gen-commands] ${OUT} ← ${page.split("\n").filter((l) => l.startsWith("### ")).length - 2 - PRODUCT_OUTSIDE.flatMap((m) => m.entries).length} 条命令 + 在文档外面的 ${PRODUCT_OUTSIDE.flatMap((m) => m.entries).length} 条 + 历史 2 个动作`);
  }
}
