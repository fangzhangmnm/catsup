// test/input-module-entry-guard.test.ts —— 输入模块的入口（输入模块施工单第 11 刀）：
//   · src/user-space/input-abstraction/、src/user-space/input-devices/ 以外的代码（src、test）只从 input-abstraction/index.ts 取
//     （user 2026-12-11「等以后做好之后，可以就是定个规则，只能从这个 abstraction 里面取东西」）。
//   · 设备层（input-devices/）不认识抽象层、不认识交互内核：上层引下层（施工单第 11 刀「设备层不认识交互内核」）。
// created 2026-12-11 by Claude Opus 5.5。
import { describe, it, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o?: { recursive: true }): string[] };
const path = (await import("node:path" as string)) as { posix: { normalize(p: string): string; join(...p: string[]): string; dirname(p: string): string } };

const ABSTRACTION = "src/user-space/input-abstraction/";
const DEVICES = "src/user-space/input-devices/";
const ENTRY = "src/user-space/input-abstraction/index.ts";

const read = (p: string): string => fs.readFileSync(p, "utf8");
/** 一个文件 import 的相对路径，换成仓根起的路径（不是相对的不管）。 */
const importsOf = (p: string): string[] => [...read(p).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!)
  .filter((i) => i.startsWith(".")).map((i) => path.posix.normalize(path.posix.join(path.posix.dirname(p), i)));
const tsUnder = (dir: string): string[] => fs.readdirSync(dir, { recursive: true }).map((f: string) => `${dir}/${f.replace(/\\/g, "/")}`)
  .filter((f: string) => /\.(ts|mts|mjs)$/.test(f) && !f.includes("/vendor/"));

describe("输入模块的入口", () => {
  it("两个目录以外只从 input-abstraction/index.ts 取", () => {
    const bad: string[] = [];
    for (const f of [...tsUnder("src"), ...tsUnder("test")]) {
      if (f.startsWith(ABSTRACTION) || f.startsWith(DEVICES)) continue;
      for (const i of importsOf(f)) if ((i.startsWith(ABSTRACTION) && i !== ENTRY) || i.startsWith(DEVICES)) bad.push(`${f} → ${i}`);
    }
    assert(bad.length === 0, `这些地方绕过了 input-abstraction/index.ts：\n${bad.join("\n")}`);
  });
  it("设备层不 import 抽象层、交互内核、工具", () => {
    const bad: string[] = [];
    for (const f of tsUnder(DEVICES.slice(0, -1)))
      for (const i of importsOf(f)) if (i.startsWith(ABSTRACTION) || i.startsWith("src/user-space/interaction/") || i.startsWith("src/user-space/tools/")) bad.push(`${f} → ${i}`);
    assert(bad.length === 0, `设备层认识上层：\n${bad.join("\n")}`);
  });
  it("没有 central/、hardware-driver/ 这两个旧目录", () => {
    const left = tsUnder(ABSTRACTION.slice(0, -1)).filter((f) => /\/(central|hardware-driver)\//.test(f));
    assert(left.length === 0, `旧目录还有文件：${left}`);
  });
});
