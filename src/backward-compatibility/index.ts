// src/backward-compatibility/index.ts —— 文件协议里所有和版本有关的判断，对外的口。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件）。设计 = 文件协议大局图 ai-docs/golden/文件契约.svg。
//
// 这个文件夹里有什么：
//   version.ts            三个数（major.minor.patch）：类型、文件里的写法、比较
//   judge.ts              判断的函数：文件里一个客户的号 × 程序里这个客户现在的号 → 怎么办（大局图第二组那张表）
//   client.ts             客户的抽象类：占哪块地方、现在的号、有哪些字段、读和写；转租；离不了谁；号归客户自己管；成员（member）
//   tree.ts               照客户的声明读进来（open）、写出去（save）；带着的东西和它的单子
//   old-major-readers.ts  「读旧 major」的代码的登记处（现在是空的；代码按客户分子文件夹 <客户>/）
// 纯模块：不 import 这个文件夹外面的任何东西，不碰 DOM、不碰文件。别处不许出现版本的比较。
// 接到这里的客户（上岸表第 165 件，2026-12-03）：zip 容器、三维内核、每种 asset 类型、每种 property、每种几何类型（src/catsup-file/）；
//   工作台、工作台的三个模块、每个配置组（src/user-space/workbench/files.ts）；参考窗（src/app/reference-window-host.ts 交是谁和号）。
//   name-changes.ts       改名和退役的表（手写的数据）；换租客名字的函数（文件协议收尾工单第 4 刀）
//   out-the-door.ts       出过门的名字：走一遍客户的树数名字、往登记里追加、对着登记查（文件协议收尾工单第 3 刀；运行时不叫）
//   names-out-the-door.json  出过门的名字的登记（生成的数据，只增不减；升补丁号的脚本追加；运行时不读）
//   api-surface.ts        API 的号（部件引擎工单第 2 刀）：对外的样子变了之后号升得够不够；API 的改名和退役的表（现在是空的）

export { version, parseVersion, formatVersion, compareVersions, newestVersion } from "./version.ts";
export type { Version } from "./version.ts";
export { judge, contentJudgement } from "./judge.ts";
export type { Judgement, JudgedClient } from "./judge.ts";
export { Client, Unreadable, member, sizeOf } from "./client.ts";
export type { AnyClient, KeptLease, Lease, NotReadWhy, Parts, ReadParts, Written } from "./client.ts";
export { open, save, listCarried, withoutCarried, NOTHING_CARRIED } from "./tree.ts";
export type { Carried, CarriedEntry, CarriedField, CarriedLease, CarriedWhy, Conversion, Damaged, Notice, OpenOptions, Opened, Skipped } from "./tree.ts";
export { OLD_MAJOR_READERS } from "./old-major-readers.ts";
export type { OldMajorReader } from "./old-major-readers.ts";
export { NAME_CHANGES, tenantNames } from "./name-changes.ts";
export type { NameChange, NameChanges, TenantNames } from "./name-changes.ts";
export { declaredNames, recordNames, namesWithoutDestination, namesUsedAgain, frozenProblems } from "./out-the-door.ts";
export type { DeclaredNames, FrozenDeclaration, NamesOutTheDoor } from "./out-the-door.ts";
export { API_NAME_CHANGES, bumpDone, majorRaised, withoutApiDestination } from "./api-surface.ts";
export type { ApiChange, Bump } from "./api-surface.ts";
