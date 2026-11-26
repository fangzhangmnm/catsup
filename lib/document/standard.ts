// lib/document/standard.ts —— 新的线自带的三张登记单（大刀第二十一刀第 2 节）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 2 段）。
// 照这个先后：底层命令、管引用的、部件（部件那张同时建部件图和 PlaceChanges，大刀第二十二刀第 4 节；edited 2026-11-25 Opus）。「到时候再给」的那个取表的函数（partRules(() => tables().parts)）从此只在这一个文件里出现。
import { registerAssetCommands } from "../asset-commands/index.ts";
import { DependencyGraph, registerDependencyCommands } from "../dependency/index.ts";
import { PartGraph, partRules, PlaceChanges, registerPartCommands } from "../expansion/index.ts";
import type { Registration } from "./index.ts";

const LIST: Registration[] = [
  { name: "asset-commands", commands: registerAssetCommands },
  { name: "dependency", commands: registerDependencyCommands, tables: (src) => ({ dependency: new DependencyGraph(src) }) },
  { name: "parts", commands: registerPartCommands, rules: (tables) => partRules(() => tables().parts), tables: (src) => ({ parts: new PartGraph(src), placeChanges: new PlaceChanges(src) }) },
];
export const STANDARD_REGISTRATIONS: readonly Registration[] = Object.freeze(LIST.map((r) => Object.freeze(r)));
