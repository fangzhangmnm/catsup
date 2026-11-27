// lib/document/standard.ts —— 新的线自带的三张登记单（大刀第二十一刀第 2 节）+ 不算改过的地方（大刀第三十五刀，STANDARD_UNSTAMPED）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 2 段）。
// 照这个先后：底层命令、管引用的、部件（部件那张同时建部件图和 PlaceChanges，大刀第二十二刀第 4 节；edited 2026-11-25 Opus）。「到时候再给」的那个取表的函数（partRules(() => derived().parts)）从此只在这一个文件里出现。
import { registerAssetCommands } from "../asset-commands/index.ts";
import { DependencyGraph, registerDependencyCommands } from "../dependency/index.ts";
import { InstanceTables, PartGraph, partRules, PlaceChanges, registerPartCommands } from "../expansion/index.ts";
import type { Registration } from "./index.ts";

const LIST: Registration[] = [
  { name: "asset-commands", commands: registerAssetCommands },
  { name: "dependency", commands: registerDependencyCommands, derived: (src) => ({ dependency: new DependencyGraph(src) }) },
  { name: "parts", commands: registerPartCommands, rules: (derived) => partRules(() => derived().parts), derived: (src) => ({ parts: new PartGraph(src), placeChanges: new PlaceChanges(src), instances: new InstanceTables(src) }) },
];
export const STANDARD_REGISTRATIONS: readonly Registration[] = Object.freeze(LIST.map((r) => Object.freeze(r)));

/** 新的线自带的「不算改过的地方」（大刀第三十五刀）：选区和现在在哪一层算看法——不换戳、锁着也能写、进撤销、进文件、抄的时候照带。
 *  definitions：点、边、面三张表各一列 select（u8，宽 1，不可以空着；0 = 没选、1 = 选了；第一次选的时候才加）。
 *  editor_scenes：整个 view_layer（active_path / selected / active）。root 不在里面：换根算改过。
 *  谁开 document 谁把它交给 unstamped（不交 = 这些写都算改过、锁着时被拒）。 */
export const STANDARD_UNSTAMPED = Object.freeze({
  definitions: Object.freeze({ columns: Object.freeze(["point.select", "edge.select", "face.select"]) }),
  editor_scenes: Object.freeze({ paths: Object.freeze([Object.freeze(["view_layer"])]) }),
});
