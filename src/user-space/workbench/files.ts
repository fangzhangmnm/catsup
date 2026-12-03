// src/user-space/workbench/files.ts —— 工作台存进文件的样子：三个模块各一个文件，各带自己的版本拍子（上岸表第 133 件）。
// created 2026-12-03 by Claude Fable 5.2。提案 = ai-docs/20261202-no-library-home-interface-proposal.md 第六节。
// user 定的：2026-11-20「工作台（视角、工具、面板）归壳。存盘时壳递给装包的函数，写进 workbench/。不进工件，不能撤销，不标脏。」；
//   2026-12-02 夜「工作台不建议一个uber json，也许是一个专门的文件夹，然后不同模块有自己的版本拍子」；分成配置、视图、AppState 三个文件，12-02 深夜「先这样分」。
// 这个文件是「每个模块叫什么文件名、第几拍、文件里长什么样」的唯一主人。它只过 JSON：变成字节、放进包里的哪个路径归文件库（src/catsup-file）。
// 存的样子（每个模块一个 JSON 对象，开头一个 beat）：
//   config     { beat, groups: { 配置组: { beat, values } } }     配置里住文件的那一家；每个配置组自己还有一个拍子（config.ts）
//   view       { beat, keys: { 键: { scope: 值 } } }               视图：相机、现在在哪一层
//   app-state  { beat, keys: { 键: { scope: 值 } } }               AppState：手上的工具、模式
// 读的规矩（家族硬规则 #9：文件上怎么写就怎么读，没有转换）：
//   · 这个模块的文件不在 = 这个模块照现在的默认。
//   · 文件的样子不对、beat 比这一版认识的新 = 这个模块的文件整个不读，照默认；别的模块照读。
//   · 里面不认识的键、不合法的值 = 只这一格不读，照默认。
//   · 不认识的模块名 = 不读。
//   上面每一样没读的都交回一条（哪里、为什么），叫的人说一句；不替人修。存的时候只写这一版认识的。
// 版本拍子什么时候升：只在一个模块的文件里某样东西的意思变了、又不换名字的时候；加键、删键不用升。现在都是第 1 拍，没有升级的代码。
import type { Json, Workbench } from "./index.ts";

/** 没读的一样：at = 哪里（模块的文件名，后面可以跟配置组、键），why = 为什么。 */
export interface WorkbenchUnread { readonly at: string; readonly why: string }

interface Module {
  /** 模块名 = 包里的文件名（不带 .json）。 */
  readonly name: string;
  readonly beat: number;
  /** 文件里放内容的那一格叫什么。 */
  readonly body: string;
  out(wb: Workbench): Json;
  /** 读进来；交回没读的（at 不带文件名）。 */
  in(wb: Workbench, stored: Json): readonly WorkbenchUnread[];
}
const MODULES: readonly Module[] = [
  { name: "config", beat: 1, body: "groups", out: (wb) => wb.config.exportFile(),
    in: (wb, j) => wb.config.importFile(j).map((d) => ({ at: [d.group, d.key].filter((x) => x).join("."), why: d.why })) },
  { name: "view", beat: 1, body: "keys", out: (wb) => wb.view.exportFile(), in: (wb, j) => wb.view.importFile(j).map((d) => ({ at: d.key, why: d.why })) },
  { name: "app-state", beat: 1, body: "keys", out: (wb) => wb.appState.exportFile(), in: (wb, j) => wb.appState.importFile(j).map((d) => ({ at: d.key, why: d.why })) },
];
/** 三个模块的名字（包里 workbench/<名字>.json）。 */
export const WORKBENCH_MODULES: readonly string[] = MODULES.map((m) => m.name);

const isObj = (v: unknown): v is { readonly [k: string]: Json } => v !== null && typeof v === "object" && !Array.isArray(v);
const fileOf = (name: string): string => `workbench/${name}.json`;

/** 存的时候叫：三个模块各一份（模块名 → JSON）。不动工作台。 */
export function exportWorkbenchFiles(wb: Workbench): Record<string, Json> {
  const out: Record<string, Json> = {};
  for (const m of MODULES) out[m.name] = { beat: m.beat, [m.body]: m.out(wb) };
  return out;
}

/** 开文件时叫：住文件的那几样整份换成读进来的（没有那个模块的文件 = 照默认）。交回没读的每一条。 */
export function importWorkbenchFiles(wb: Workbench, files: ReadonlyMap<string, Json>): readonly WorkbenchUnread[] {
  const unread: WorkbenchUnread[] = [];
  for (const name of [...files.keys()].sort()) if (!MODULES.some((m) => m.name === name)) unread.push({ at: fileOf(name), why: "不认识这个模块，整个没读" });
  for (const m of MODULES) {
    const at = fileOf(m.name), j = files.get(m.name);
    let body: Json = null;
    if (j !== undefined) {
      if (!isObj(j) || !Number.isInteger(j.beat) || (j.beat as number) < 1) unread.push({ at, why: "存的样子不对，整个没读" });
      else if ((j.beat as number) > m.beat) unread.push({ at, why: `是更新的一版存的（第 ${j.beat} 拍，这一版认到第 ${m.beat} 拍），整个没读` });
      else {
        body = j[m.body] ?? null;
        for (const k of Object.keys(j)) if (k !== "beat" && k !== m.body) unread.push({ at: `${at}：${k}`, why: "不认识这一格" });
      }
    }
    for (const d of m.in(wb, body)) unread.push({ at: d.at ? `${at}：${d.at}` : at, why: d.why });
  }
  return unread;
}
