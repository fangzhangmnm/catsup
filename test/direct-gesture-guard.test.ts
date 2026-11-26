// test/direct-gesture-guard.test.ts —— 开直接写的手势（direct: true）只许在撤销库和手势规矩库自己里面。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十八刀：统筹 11-26 定的，代替这一刀没做的丙「直接写收窄到一个 blob」）。
// 直接写的手势交出这一步的通行证，绕过命令；从 document 那个口本来就开不出来。lib/、src/、test/ 里（scripts 不算）
// 除了 lib/undo、lib/gesture-policy 自己和测它们的 test/undo-gestures、test/gesture-policy 两个文件，不许出现 direct: true。
// 红了 = 有人绕过命令直接写：改成走命令；真要开口子先报统筹。edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十刀收尾：扩到 test/）
import { describe, it, eq } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(p: string, e: "utf8"): string };
const path = (await import("node:path" as string)) as { join(...p: string[]): string };

const ROOTS = ["lib", "src", "test"];
const ALLOWED = ["lib/undo/", "lib/gesture-policy/", "test/undo-gestures.test.ts", "test/gesture-policy.test.ts", "test/direct-gesture-guard.test.ts"];
const PATTERN = /\bdirect\s*:\s*true\b/;

function* walk(dir: string): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules") yield* walk(p); }
    else if (/\.(ts|mts|js|mjs)$/.test(e.name)) yield p.replace(/\\/g, "/");
  }
}
function hits(text: string, file: string): string[] {
  const out: string[] = [];
  text.split("\n").forEach((l, i) => { if (PATTERN.test(l)) out.push(`${file}:${i + 1}: ${l.trim().slice(0, 120)}`); });
  return out;
}

describe("开直接写的手势只在撤销库和手势规矩库里", () => {
  it("lib/、src/、test/ 里别处没有 direct: true", () => {
    const bad: string[] = [];
    for (const root of ROOTS) for (const f of walk(root)) {
      if (ALLOWED.some((a) => f.startsWith(a))) continue;
      bad.push(...hits(fs.readFileSync(f, "utf8"), f));
    }
    eq(bad.join("\n"), "");
  });
  it("对照：认得出各种写法，放行的两处真有这种文件", () => {
    for (const s of ['g.begin({ label: "x", direct: true })', "begin({label:'x',direct:true})", "{ direct :  true }"]) eq(hits(s, "x").length, 1, s);
    for (const s of ["direct: false", "indirect: true", 'grammar = "direct" as const', "directly: true"]) eq(hits(s, "x").length, 0, s);
    for (const a of ALLOWED) eq(a.endsWith("/") ? [...walk(a.slice(0, -1))].length > 0 : fs.readFileSync(a, "utf8").length > 0, true, a);
  });
});
