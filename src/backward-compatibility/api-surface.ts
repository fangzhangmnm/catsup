// src/backward-compatibility/api-surface.ts —— API 的号：对外的样子变了之后，一个模块的号升得够不够；改名和退役的表。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀后一半）。user 2026-12-04：「我建议是 API 也做大版本、小版本和补丁，然后 API 里面的每个大模块也做」
//   「号的原因是如果以后我们做脚本的话就可以迁移了。现在不用担心脚本，但是先把基建搭起来」。
// 三个数的意思和文件协议的一样（version.ts）。号管的是对外的样子（命令的名字、参数）：
//   major = 删了一条命令、改了名字、参数的 schema变了、多了一个必有的参数；minor = 加了一条命令、加了一个可以省的参数、一个必有的参数变成可以省的。
//   签名没变、意思变了的，机器看不出来，由改的人自己升。
// 只在升 app 的版本号的时候对一次（scripts/api-out-the-door.mts；user 2026-12-05 同意）。这里只有判断和表；怎么从命令清单里读出对外的样子在那个脚本里。
// 这一期不做的：调用方的号和程序的号对不上怎么办的判断、迁移脚本的工具、老名字的兼容（不留老路，不悄悄转名字）。
import { compareVersions, type Version } from "./version.ts";

/** 对外的样子变了之后，号至少要升哪一位。 */
export type Bump = "none" | "minor" | "major";
/** before → after 升得够不够。号往回走 = 不够。 */
export function bumpDone(before: Version, after: Version, needed: Bump): boolean {
  if (compareVersions(after, before) < 0) return false;
  if (needed === "major") return after.major > before.major;
  if (needed === "minor") return after.major > before.major || after.minor > before.minor;
  return true;
}
/** after 的 major 比 before 的新（升 major 的那一次要在改名和退役的表里有去向）。 */
export function majorRaised(before: Version, after: Version): boolean { return after.major > before.major; }

/** 改名和退役的表的一行：哪个模块、升到哪个 major 的那一次、怎么变的。数据，只增不减；以后迁移脚本照它做。 */
export type ApiChange =
  | { readonly module: string; readonly atMajor: number; readonly kind: "rename"; readonly from: string; readonly to: string }
  | { readonly module: string; readonly atMajor: number; readonly kind: "retire"; readonly name: string }
  | { readonly module: string; readonly atMajor: number; readonly kind: "params"; readonly name: string; readonly note: string };
/** 表本身（数据）在 src/systems/api/name-changes.ts（2026-12-11 起；这个文件夹不认识任何一条真的命令），叫的人递进来。 */
/** 一个模块从 was 这个 major 升到 now，名单上不见了的命令在表里有没有去向（改名的 from、退役的 name；was 之后、到 now 为止的每一次 major 登记的都算）。交回没有去向的。
 *  比的两页之间可以隔着不止一次 major（一轮 major 没收口时对着开工之前的那一页比）。 */
export function withoutApiDestination(module: string, was: number, now: number, gone: readonly string[], table: readonly ApiChange[]): string[] {
  const rows = table.filter((r) => r.module === module && r.atMajor > was && r.atMajor <= now);
  return gone.filter((n) => !rows.some((r) => (r.kind === "rename" && r.from === n) || (r.kind === "retire" && r.name === n)));
}
