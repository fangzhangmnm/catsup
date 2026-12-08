// src/backward-compatibility/judge.ts —— 判断：文件里一个客户的号，对上程序里这个客户现在的号，怎么办。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件；文件协议大局图第二组那张表，一格一格照着写）。
//
//                          文件比程序老                              文件比程序新
//   minor 不一样           读。没写的按现在的默认补。不说话。          读看得懂的；看不懂的字段带着。提示一句。
//   （major 相同）
//   major 不一样           客户声明了「老的可以直接读」：照读。        拒读，原样带着，一个字节不动。提示一句。
//   （别的客户）           有「读旧 major」的代码：弹框，同意了才转。
//                          都没有：拒读，原样带着，提示一句。
//   major 不一样           走转换工具；没有工具就整份不开。            整份不开：要更新的程序。
//   （离不了的：容器、内核）
//
// patch 那一位不参与。全仓的版本判断只有这一个函数。
// edited 2026-12-04 by Claude Fable 5.2（user 12-04：「封着的东西」改名【版本不对拒读的东西】）：结果里的 sealed 改叫 not-read（拒读），refused 改叫 cannot-open（整份不开）。

import type { Version } from "./version.ts";

export type Judgement =
  /** 读。不说话。 */
  | { readonly kind: "read" }
  /** 读看得懂的，看不懂的字段带着。提示一句。 */
  | { readonly kind: "read-with-notice" }
  /** 走「读旧 major」的代码：弹框，同意了才转。 */
  | { readonly kind: "read-old-major" }
  /** 拒读，原样带着，一个字节不动。提示一句。 */
  | { readonly kind: "not-read"; readonly why: "older-major" | "newer-major" }
  /** 整份不开。 */
  | { readonly kind: "cannot-open"; readonly why: "older-major" | "newer-major" };

/** 判断时要知道的、这个客户自己声明的三件事。 */
export interface JudgedClient {
  /** 离不了的：从它一路到最外面的客户，每一层都声明了离不了下一层（容器、内核）。它拒读 = 整份不开。 */
  readonly essential: boolean;
  /** 客户声明的「老的 major 可以直接读」：是哪几个 major。 */
  readonly oldMajorsReadDirectly: readonly number[];
  /** 这个客户有「读旧 major」的代码的那几个 major。 */
  readonly oldMajorsWithReader: readonly number[];
}

export function judge(file: Version, program: Version, client: JudgedClient): Judgement {
  if (file.major === program.major) return file.minor > program.minor ? { kind: "read-with-notice" } : { kind: "read" };
  if (file.major > program.major) return { kind: client.essential ? "cannot-open" : "not-read", why: "newer-major" };
  if (client.oldMajorsReadDirectly.includes(file.major)) return { kind: "read" };
  if (client.oldMajorsWithReader.includes(file.major)) return { kind: "read-old-major" };
  return { kind: client.essential ? "cannot-open" : "not-read", why: "older-major" };
}

/** 一小块自己带着号、又不是客户的内容（现在只有修改器清单里一个条目的参数：号归那一种修改器自己管，写在条目里）：这个程序读不读。
 *  规矩和不是离不了的、没有「读旧 major」的代码的客户一样。added 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）。 */
export function contentJudgement(file: Version, program: Version): "read" | "read-with-notice" | "not-read" {
  const j = judge(file, program, { essential: false, oldMajorsReadDirectly: [], oldMajorsWithReader: [] });
  return j.kind === "read" || j.kind === "read-with-notice" ? j.kind : "not-read";
}

/** 写的时候：客户交的「这份内容最低需要的号」不许比客户现在的号新，major 要一样。不对 = 程序写错了。 */
export function needsIsWritable(needs: Version, program: Version): boolean {
  return needs.major === program.major && (needs.minor < program.minor || (needs.minor === program.minor && needs.patch <= program.patch));
}
