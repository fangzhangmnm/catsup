// test/reference-window-guard.test.ts —— 参考窗的接缝（新程序）：
//   · src 里认识 @internal/reference-window 的只有新程序的宿主 src/app/reference-window-host.ts（老程序的那一份 src/app/reference-host.ts 不进编译，原样留着）。
//   · 宿主不认识文档的生命周期、文件库、元婴、交互内核、输入闸：由总接线 src/app/boot.ts 接（user 2026-12-03：「管这个的模块不认识注册的模块。然后参考库也许也不用认识，组装壳做就可以了」）。
//   · 文档的生命周期、文件库、交互内核不认识参考窗。
// created 2026-12-03 by Claude Fable 5.2。
import { describe, it, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o?: { recursive: true }): string[] };

const at = (p: string): string => p;   // 测试从仓根跑
const read = (p: string): string => fs.readFileSync(at(p), "utf8");
const importsOf = (p: string): string[] => [...read(p).matchAll(/(?:from|import)\s+["']([^"']+)["']/g)].map((m) => m[1]!);

describe("参考窗的接缝", () => {
  it("src 里只有宿主（和老程序的那一份）import @internal/reference-window", () => {
    const hits = fs.readdirSync(at("src"), { recursive: true }).map((f: string) => f.replace(/\\/g, "/"))
      .filter((f: string) => /\.ts$/.test(f) && !f.includes("vendor") && importsOf(`src/${f}`).some((i) => i.startsWith("@internal/reference-window")));
    assert(hits.sort().join() === "app/reference-host.ts,app/reference-window-host.ts", `这些文件认识参考窗库：${hits}`);
  });
  it("宿主只 import 库、弹出菜单、和文件协议的三个数（它在容器的清单里那一行的号；上岸表第 165 件）", () => {
    const rest = importsOf("src/app/reference-window-host.ts").filter((i) => !i.startsWith("@internal/reference-window") && i !== "./ui/popup-menu.ts" && i !== "../backward-compatibility/index.ts");
    assert(rest.length === 0, `宿主多 import 了：${rest}`);
  });
  it("文档的生命周期、壳里接文件的那一个、文件库、交互内核里没有参考窗的字样", () => {
    const files = ["src/systems/document-lifecycle/document-lifecycle.ts", "src/systems/document-lifecycle/document-file.ts", "src/user-space/interaction/kernel.ts", ...fs.readdirSync(at("src/catsup-file")).map((f: string) => `src/catsup-file/${f}`)];
    for (const f of files) assert(!/reference-window|REFERENCE_DIRECTORY|\.catsup\/references/.test(read(f)), `${f} 认识参考窗`);
  });
});
