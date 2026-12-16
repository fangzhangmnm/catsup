// scripts/api-out-the-door.mts —— API 的号：升 app 的版本号的时候对一次（bump.sh 叫）。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀后一半）。user 2026-12-05：号的守卫「只在升 app 的版本号的那一刻对一次」同意；
//   快照「就在这份清单上印出每个模块的号，对的时候对它」可以考虑、试行——所以这里没有另立快照文件：
//   上一次升号时的样子 = 上一次改 src/version.ts 的那个提交里的 api/commands.md；现在的样子 = 现在生成的那一页。两页用同一个读法读出对外的样子再比。
// 比什么（判断在 src/backward-compatibility/api-surface.ts）：一个模块里删了命令、参数的 schema变了、多了必有的参数 = 要升 major（参数是 record、只多了可以省的键 = minor，2026-12-09）；
//   加了命令、加了可以省的参数 = 要升 minor；少了一个模块 = API 总的号升 major，多了一个模块 = 升 minor；
//   升 major 的那一次，不见了的命令要在改名和退役的表（API_NAME_CHANGES）里有去向。不够 = 列出来、退出码 1（bump.sh 停在这里，不升号）。
// 上一次升号时的清单上还没有号（这套东西之前的版本）= 这一次算起点，什么都不比。
import { bumpDone, majorRaised, parseVersion, withoutApiDestination, type Bump, type Version } from "../src/backward-compatibility/index.ts";
import { OUT, commandsPage } from "./gen-commands.mts";
import { API_NAME_CHANGES } from "../src/systems/api/name-changes.ts";

interface Surface { readonly api: Version | null; readonly modules: Map<string, Version>; readonly commands: Map<string, { readonly module: string; readonly params: Map<string, { readonly optional: boolean; readonly sig: string }> }> }
/** 从命令清单那一页读出对外的样子：API 总的号、每个模块的号、每条命令的每个参数（可不可省 + 样子；说明不算）。 */
export function surfaceOf(page: string): Surface {
  const lines = page.split("\n"), modules = new Map<string, Version>(), commands: Surface["commands"] = new Map();
  let api: Version | null = null, cur: { module: string; params: Map<string, { optional: boolean; sig: string }> } | null = null, last: { optional: boolean; sig: string } | null = null;
  const noDoc = (t: string): string => t.replace(/ — .*$/, "");
  for (const l of lines) {
    let m: RegExpExecArray | null;
    if ((m = /^API 总的号：(\S+)$/.exec(l))) api = parseVersion(m[1]);
    else if ((m = /^- `([^`]+)` (\d+\.\d+\.\d+)（/.exec(l))) { const v = parseVersion(m[2]); if (v) modules.set(m[1], v); }
    else if ((m = /^### (.+)$/.exec(l))) { cur = { module: "", params: new Map() }; commands.set(m[1], cur); last = null; }
    else if (/^## /.test(l)) { cur = null; last = null; }
    else if (cur && (m = /^- 模块：(.+)$/.exec(l))) cur.module = m[1];
    else if (cur && (m = /^  - `([^`]+)`（(必有|可省)）：(.*)$/.exec(l))) { last = { optional: m[2] === "可省", sig: noDoc(m[3]) }; cur.params.set(m[1], last); }
    else if (cur && last && /^ {4,}- `/.test(l)) last.sig += `\n${noDoc(l)}`;   // record 的键：算进这个参数的 schema
  }
  for (const [n, c] of [...commands]) if (!c.module) commands.delete(n);   // 历史的动作没有「模块」那一行：不是命令
  return { api, modules, commands };
}
/** 一个参数的 schema（第一行 + record 的键一行一个）前后两版：后一版是不是只比前一版多了几个可以省的键（连同它们底下的键）。
 *  user 2026-12-09：「改回minor」——record 里多一栏可以省的字段和多一个可以省的参数是同一回事，老的叫法照样叫得通。
 *  record 那一行的概要 `record { a, b? }` 里带问号的名字不算进比较（多出来的那一栏在下面自己有一行）。少了一个键、一个键的样子变了、多了必有的键 = 不是。 */
function onlyOptionalFieldsAdded(before: string, after: string): boolean {
  const norm = (l: string): string => l.replace(/record \{([^}]*)\}/g, (_, body: string) => `record { ${body.split(",").map((x) => x.trim()).filter((x) => x && !x.endsWith("?")).join(", ")} }`);
  const old = before.split("\n"), now = after.split("\n");
  let i = 0, skip = -1, added = 0;
  for (const l of now) {
    const indent = l.length - l.trimStart().length;
    if (skip >= 0 && indent > skip) continue;   // 多出来的那个键底下的键
    skip = -1;
    if (i < old.length && norm(l) === norm(old[i])) { i++; continue; }
    if (!/^ +- `[^`]+`（可省）/.test(l)) return false;
    skip = indent; added++;
  }
  return i === old.length && added > 0;
}
const worse = (a: Bump, b: Bump): Bump => (a === "major" || b === "major" ? "major" : a === "minor" || b === "minor" ? "minor" : "none");

/** 两页比：哪里的号升得不够。空的 = 都够。before 那一页上没有号 = 起点，交回空的。 */
export function apiProblems(before: string, after: string): string[] {
  const a = surfaceOf(before), b = surfaceOf(after), out: string[] = [];
  if (a.api === null || a.modules.size === 0) return out;
  if (b.api === null) return ["the commands page has no API version line"];
  let apiNeeds: Bump = "none";
  for (const [prefix, was] of a.modules) {
    const now = b.modules.get(prefix);
    if (!now) { apiNeeds = "major"; out.push(`module ${prefix} is gone: the API version must go up a major`); continue; }
    let needs: Bump = "none"; const why: string[] = [], gone: string[] = [];
    for (const [name, c] of a.commands) {
      if (c.module !== prefix) continue;
      const n = b.commands.get(name);
      if (!n || n.module !== prefix) { needs = "major"; gone.push(name); why.push(`${name} is gone`); continue; }
      for (const [k, p] of c.params) {
        const q = n.params.get(k);
        if (!q) { needs = "major"; why.push(`${name}: param ${k} is gone`); }
        else if (p.optional && !q.optional) { needs = "major"; why.push(`${name}: param ${k} changed`); }
        else if (q.sig !== p.sig) {
          if (onlyOptionalFieldsAdded(p.sig, q.sig)) { needs = worse(needs, "minor"); why.push(`${name}: param ${k} has new optional fields`); }
          else { needs = "major"; why.push(`${name}: param ${k} changed`); }
        }
        else if (!p.optional && q.optional) { needs = worse(needs, "minor"); why.push(`${name}: param ${k} became optional`); }
      }
      for (const [k, q] of n.params) if (!c.params.has(k)) { needs = worse(needs, q.optional ? "minor" : "major"); why.push(`${name}: new ${q.optional ? "optional" : "required"} param ${k}`); }
    }
    for (const [name, n] of b.commands) if (n.module === prefix && !a.commands.has(name)) { needs = worse(needs, "minor"); why.push(`${name} is new`); }
    if (!bumpDone(was, now, needs)) out.push(`module ${prefix} needs a ${needs} bump (${why.join("; ")})`);
    if (majorRaised(was, now)) { const lost = withoutApiDestination(prefix, was.major, now.major, gone, API_NAME_CHANGES); if (lost.length) out.push(`module ${prefix} went up a major: ${lost.join(", ")} need a row in API_NAME_CHANGES (src/backward-compatibility/api-surface.ts)`); }
  }
  for (const prefix of b.modules.keys()) if (!a.modules.has(prefix)) { apiNeeds = worse(apiNeeds, "minor"); out.push(`module ${prefix} is new: the API version must go up a minor`); }
  if (bumpDone(a.api, b.api, apiNeeds)) return out.filter((l) => !/the API version must go up/.test(l));
  return out;
}

const proc = (globalThis as { process?: { argv: string[]; exit(code: number): never } }).process;
if (proc?.argv[1]) {
  const { pathToFileURL } = (await import("node:url" as string)) as { pathToFileURL(p: string): URL };
  if (import.meta.url === pathToFileURL(proc.argv[1]).href) {
    const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string };
    const cp = (await import("node:child_process" as string)) as { execFileSync(c: string, a: string[], o: { encoding: "utf8" }): string };
    const now = commandsPage();
    if (fs.readFileSync(OUT, "utf8") !== now) { console.error(`[api-out-the-door] ${OUT} is stale: run node scripts/gen-commands.mts`); proc.exit(1); }
    let before = "";
    try {
      // 一轮 major 还没收口（api/open-major-round.txt 在）：对着那一轮开工之前的清单比，这一轮里的更正不再另升 major。
      //   user 2026-12-11：「整个改名只允许用一次major」。文件里第一行 = 开工之前的那个提交；这一轮收口 = 删掉这个文件。
      let round = ""; try { round = fs.readFileSync("api/open-major-round.txt", "utf8").split("\n")[0].trim(); } catch { /* 没有开着的一轮 */ }
      const commit = round || cp.execFileSync("git", ["log", "-1", "--format=%H", "--", "src/version.ts"], { encoding: "utf8" }).trim();
      if (round) console.log(`[api-out-the-door] a major round is open: comparing with ${round}`);
      before = cp.execFileSync("git", ["show", `${commit}:${OUT}`], { encoding: "utf8" });
    } catch { /* 没有上一次：起点 */ }
    const problems = apiProblems(before, now);
    if (problems.length) { console.error(`[api-out-the-door] the API changed since the last version bump and the numbers did not follow:\n${problems.map((p) => `  · ${p}`).join("\n")}`); proc.exit(1); }
    console.log(`[api-out-the-door] ok (${surfaceOf(before).modules.size ? "compared with the page at the last version bump" : "the page at the last version bump has no numbers yet: this is the starting point"})`);
  }
}
