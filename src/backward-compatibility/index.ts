// src/backward-compatibility/index.ts —— 文件协议里所有和版本有关的判断，对外的口。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件）。设计 = 文件协议大局图 ai-docs/20261203-file-format-contract.svg。
//
// 这个文件夹里有什么：
//   version.ts            三个数（major.minor.patch）：类型、文件里的写法、比较
//   judge.ts              判断的函数：文件里一个客户的号 × 程序里这个客户现在的号 → 怎么办（大局图第二组那张表）
//   client.ts             客户的抽象类：占哪块地方、现在的号、有哪些字段、读和写；转租；离不了谁
//   tree.ts               照客户的声明读进来（open）、写出去（save）；带着的东西和它的单子
//   old-major-readers.ts  「读旧 major」的代码的登记处（现在是空的；代码按客户分子文件夹 <客户>/）
// 纯模块：不 import 这个文件夹外面的任何东西，不碰 DOM、不碰文件。别处不许出现版本的比较。
// 现在没有任何现成的客户接到这里（上岸表第 165 件）；名字的登记和改名表没做（第 167 件）。

export { version, parseVersion, formatVersion, compareVersions, newestVersion } from "./version.ts";
export type { Version } from "./version.ts";
export { judge } from "./judge.ts";
export type { Judgement, JudgedClient } from "./judge.ts";
export { Client, sizeOf } from "./client.ts";
export type { AnyClient, Lease, Parts, ReadParts, Written } from "./client.ts";
export { open, save, listCarried, NOTHING_CARRIED } from "./tree.ts";
export type { Carried, CarriedEntry, CarriedField, CarriedLease, CarriedWhy, Conversion, Notice, OpenOptions, Opened, SealedWhy } from "./tree.ts";
export { OLD_MAJOR_READERS } from "./old-major-readers.ts";
export type { OldMajorReader } from "./old-major-readers.ts";
