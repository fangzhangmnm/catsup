// test/tool-leaves-open-guard.test.ts —— 守卫：用户态里交「这一笔后面还有」（paint.stroke 的 unfinished）的文件，必须经手势的 leavesOpen 交（绘制返工工单第 3 刀；user 12-16：工具声明「我需要收尾」，两层静态检查）。
// created 2026-12-16 by Claude Opus 5.5。头一层 = 类型：leavesOpen 写了 frame 没写 finish 编译不过（src/user-space/tools/tool.ts GestureLeavesOpen）。这是第二层：扫源码。
//   第三层在运行时：没收尾就落定 = 元婴整步取消，底座在提示行说出来。
// 以后别的命令也有「后面还有」的写法 = 把那个参数名加进 OPENS。
import { describe, it, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o?: { recursive: true }): string[] };

const OPENS = /\bunfinished\s*:/, DECLARES = /\bleavesOpen\s*:\s*\{/;
/** 去掉注释：注释里提到的不算。 */
const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const opening = fs.readdirSync("src/user-space", { recursive: true }).filter((f) => f.endsWith(".ts")).map((f) => `src/user-space/${f.replace(/\\/g, "/")}`).filter((f) => OPENS.test(code(fs.readFileSync(f, "utf8"))));

describe("开着一样要收尾的东西的工具", () => {
  it("交「后面还有」的文件都写了 leavesOpen，而且都在工具里", () => {
    assert(opening.length > 0, "一个都没扫到：参数改名了，OPENS 要跟着改");
    const bad = opening.filter((f) => !f.startsWith("src/user-space/tools/") || !DECLARES.test(code(fs.readFileSync(f, "utf8"))));
    assert(bad.length === 0, `这些文件交了「后面还有」，没有经 leavesOpen 收尾：\n${bad.join("\n")}`);
  });
});
