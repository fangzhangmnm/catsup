// lib/definition-graph/address.ts —— 家里的身份和文件里写的地址（提案第一节「地址」；定稿 3.2；施工单第四十一节第 2 刀）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 纯算：不碰家、不碰文件。地址从哪儿算起（最近的项目根，没有就是这份文件所在的文件夹）由 World 问家之后递进来。
// 地址照写的字比、不归一（大小写不同 = 两份；提案 Q8 没定，照字面）。
import { externalPathProblem } from "../file-format/index.ts";
import type { HomePath } from "./types.ts";

/** 项目文件的后缀（契约第十一节第 6 条）：按整个后缀认，前面的名字随人。 */
export const PROJECT_SUFFIX = ".catsupproject";
/** 模型文件的后缀（第 3 刀：「帮我找」「谁在用它」只扫这一种）。 */
export const MODEL_SUFFIX = ".catsup";
/** 文件里写的地址（external_file.path）：最前面可以有几个 ".."，后面是普通的段。 */
export type WrittenAddress = string;

/** 家里的身份：家根下的相对路径，正斜杠，没有空段、. 段、.. 段。家根（一个文件夹）= ""。写法不对 = null。 */
export function homePath(p: string): HomePath | null {
  if (p === "") return p as HomePath;
  if (p.startsWith("/") || p.includes("\\")) return null;
  for (const s of p.split("/")) if (s === "" || s === "." || s === "..") return null;
  return p as HomePath;
}
/** 所在的文件夹（家根下的 = ""）。 */
export function folderOf(p: HomePath): HomePath {
  const i = p.lastIndexOf("/");
  return (i < 0 ? "" : p.slice(0, i)) as HomePath;
}
/** 文件夹里的一项（文件夹 + 名字）。 */
export function childOf(folder: HomePath, name: string): HomePath {
  return (folder === "" ? name : `${folder}/${name}`) as HomePath;
}
export const isProjectFile = (p: string): boolean => p.endsWith(PROJECT_SUFFIX) && p.length > PROJECT_SUFFIX.length && !p.endsWith(`/${PROJECT_SUFFIX}`);

/** 一份文件的地址从哪儿算起（定稿 3.2）。 */
export interface AddressBase {
  readonly file: HomePath;
  /** 最近的项目根（文件夹里有项目文件的祖先文件夹，含这份文件所在的那一个）；一个都没有 = 这份文件所在的文件夹。 */
  readonly base: HomePath;
  readonly kind: "project-root" | "own-folder";
  /** 从近到远所有的项目根（最后一个 = 最外面一层）。没有 = 空。 */
  readonly roots: readonly HomePath[];
  /**
   * 往上问的那几层文件夹都列全了。列得不全（同步库 complete:false）又没在那一层看到项目文件 = 说不准更近的根在不在，
   * 这份文件里的地址先不算（链接的状态 = pending），不当「没有项目」用。
   */
  readonly complete: boolean;
}

export type AddressProblem = "bad-syntax" | "escapes-home";
/** 地址 → 家里的身份。写法不对 = bad-syntax；往上走出家根 = escapes-home。 */
export function resolveAddress(base: AddressBase, written: WrittenAddress): { readonly ok: true; readonly target: HomePath } | { readonly ok: false; readonly problem: AddressProblem } {
  if (externalPathProblem(written) !== null) return { ok: false, problem: "bad-syntax" };
  const at = base.base === "" ? [] : base.base.split("/");
  for (const s of written.split("/")) {
    if (s === "..") { if (!at.length) return { ok: false, problem: "escapes-home" }; at.pop(); }
    else at.push(s);
  }
  return { ok: true, target: at.join("/") as HomePath };
}
/** 家里的身份 → 这份文件里该写的地址：先往上到公共的祖先，再往下（最短的那一种）。只写得出家里的。 */
export function writeAddress(base: AddressBase, target: HomePath): WrittenAddress {
  const b = base.base === "" ? [] : base.base.split("/"), t = target.split("/");
  let k = 0;
  while (k < b.length && k < t.length - 1 && b[k] === t[k]) k++;
  return [...Array<string>(b.length - k).fill(".."), ...t.slice(k)].join("/");
}
