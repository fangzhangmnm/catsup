// src/adaptive/index.ts —— 自适应的规则（user 说的「财政部」；第五十九刀，名字暂定）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。成文定义 = ai-docs/20261127-rows-only-grow-central-compaction-definition.md 第七节 + 第八节丁。
//
// 对外一句：给它时刻、读的面、要看的东西，交回该叫的命令（名字和参数）。它不执行、不写数据，也不 import 壳和页面的代码。
// 所有的门槛和「该不该做」只写在这里（第七节唯一的硬规矩）；别处只报数、只照办。
// 现在两条规则，都支配填洞那一条命令（asset.packRows：只让出死行占的号，不碰活着的东西 = 约束 0）：
//   ① 离开物体编辑：那样东西有死行（packOnLeave）。
//   ② 一步落定之后：那样东西的死行占到一半，并且不少于 4096 行（packIdle）。内存那一条这一刀不写。
// 「一样东西」= 一个素材：它所有表的死行、末尾各自加起来比（暂定，统筹报 user）。数从读的面上拿（每张表的 dead / end，量一次不随行数涨 = 约束 4）。
// 先后（约束 7）：同一个时刻只看一条——离开物体编辑只看 ①（它比 ② 宽：有死行就填）；落定之后只看 ②。同一样东西一轮最多一条命令。
// 自己叫出来的那一步（填完死行是 0）不会再过线；壳也只在人的那一步落定之后问，不在它跑出来的那一步之后问。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Call } from "../../lib/undo/index.ts";

/** 说好的时刻（约束 5）：以后加时刻 = 改这里。 */
export type Moment = "afterCommit" | "leaveObjectEdit";

/** 开关和数（约束 2）：给开发和测试的，不是用户设置。测试能整个关掉、能把数调小。 */
export interface AdaptiveConfig {
  readonly on: boolean;
  readonly packOnLeave: boolean;
  readonly packIdle: { readonly on: boolean; readonly minDead: number; readonly fraction: number };
}
export const ADAPTIVE_CONFIG: AdaptiveConfig = { on: true, packOnLeave: true, packIdle: { on: true, minDead: 4096, fraction: 0.5 } };

/** 交回去的一条：叫哪条命令；哪条规则、哪样东西、当时的数（约束 3：每次触发都说出来）。 */
export interface Order {
  readonly call: Call;
  readonly rule: "packOnLeave" | "packIdle";
  readonly guid: Guid;
  readonly dead: number;
  readonly end: number;
  readonly say: string;
}

/** 一样东西所有表的死行和末尾，各自加起来。 */
function rowsOf(read: AssetReader, guid: Guid): { dead: number; end: number } {
  let dead = 0, end = 0;
  for (const d of read.domains(guid)) { const t = read.table(guid, d); if (t) { dead += t.dead; end += t.end; } }
  return { dead, end };
}

/** 这个时刻、这几样东西，该下哪些命令（可以是空的）。 */
export function ordersFor(moment: Moment, read: AssetReader, things: readonly Guid[], cfg: AdaptiveConfig = ADAPTIVE_CONFIG): Order[] {
  if (!cfg.on) return [];
  const out: Order[] = [], seen = new Set<Guid>();
  for (const guid of things) {
    if (seen.has(guid) || !read.has(guid)) continue;
    seen.add(guid);
    const { dead, end } = rowsOf(read, guid);
    if (dead === 0) continue;
    const call: Call = { name: "asset.packRows", args: { guid } };
    if (moment === "leaveObjectEdit") {
      if (cfg.packOnLeave) out.push({ call, rule: "packOnLeave", guid, dead, end, say: `离开物体编辑：${guid} 有 ${dead} 行死行（共 ${end} 行），填洞` });
    } else if (cfg.packIdle.on && dead >= cfg.packIdle.minDead && dead >= end * cfg.packIdle.fraction) {
      out.push({ call, rule: "packIdle", guid, dead, end, say: `死行 ${dead} / ${end}（门槛：占到 ${cfg.packIdle.fraction}、不少于 ${cfg.packIdle.minDead} 行），填洞` });
    }
  }
  return out;
}

/** 现在有哪些规则、各自的数（约束 6：给开发看）。 */
export function describeRules(cfg: AdaptiveConfig = ADAPTIVE_CONFIG): readonly string[] {
  return [
    `总开关：${cfg.on ? "开" : "关"}`,
    `packOnLeave（离开物体编辑，有死行就填洞）：${cfg.packOnLeave ? "开" : "关"}`,
    `packIdle（一步落定之后，死行占到 ${cfg.packIdle.fraction} 并且不少于 ${cfg.packIdle.minDead} 行就填洞）：${cfg.packIdle.on ? "开" : "关"}`,
  ];
}
