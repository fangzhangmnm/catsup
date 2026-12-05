// test/derived-guard.test.ts —— 大刀第十六刀测试第 7 条：守卫（施工单 ai-docs/20261121-big-knife-workorder.md「第十六刀」第 6 节第 7 条）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 4 段）。读源码（lib、src、scripts 里不是 .test.ts 的文件；注释也算）+ 两张真图。
// 三条：src/document-model/derived 只 import src/document-model/undo 的类型；算差那一族的名字不回来；两张图上没有 settled、now。上一代 lib/workpiece 第三十一刀删了，没有例外。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十七刀第 3 段）：「纯数值」那一族（mayChangeRefs、endsInRef、isPlainVal）也不回来；账上的每一条只有 at、children。
import { describe, it, eq, assert } from "./runner.mjs";
import { wired } from "./ref-walk-kit.ts";
import { gid } from "./asset-workpiece-kit.ts";
import { doCall } from "./gesture-kit.ts";

const fs = (await import("node:fs" as string)) as { readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(p: string, e: "utf8"): string };
const J = (v: unknown) => JSON.stringify(v);
function* walk(dir: string): Generator<string> {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${d.name}`;
    if (d.isDirectory()) { if (d.name !== "node_modules") yield* walk(p); }
    else if (/\.(ts|mts|mjs|js)$/.test(d.name) && !d.name.endsWith(".test.ts")) yield p;
  }
}
const sources = (...roots: string[]) => roots.flatMap((r) => [...walk(r)]);

/** 一份源码里每一处 import（静态的、只为副作用的、动态的、require）：不合规矩的交回来。规矩 = `import type … from "../undo/…"`。 */
function badImports(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/(?:^|[;\n])\s*(import\s+(type\s+)?[^;]*?\bfrom\s*["']([^"']+)["'])/g)) if (!m[2] || !/^\.\.\/undo\//.test(m[3])) out.push(m[1].replace(/\s+/g, " "));
  for (const m of src.matchAll(/(?:^|[;\n])\s*(import\s*["'][^"']+["'])/g)) out.push(m[1]);
  for (const m of src.matchAll(/(\bimport\s*\(|\brequire\s*\()/g)) out.push(m[1]);
  return out;
}
/** 算差那一族：第十六刀第 4 节删掉的口（注释也算）。 */
const GONE: readonly (readonly [RegExp, string])[] = [[/\bjsonDiff\b/, "jsonDiff"], [/\brefChanges\b/, "refChanges"], [/\bunpublished\b/, "unpublished"], [/\bpartsOfOwner\b/, "partsOfOwner"],
  [/\bmayChangeRefs\b/, "mayChangeRefs"], [/\bendsInRef\b/, "endsInRef"], [/\bisPlainVal\b/, "isPlainVal"]];   // 后三个：第十七刀第 3 节
const wordsIn = (src: string) => GONE.filter(([re]) => re.test(src)).map(([, w]) => w);
/** 这样东西上（自己的、原型链上的）有没有这两个名字。 */
const twoMoments = (o: object) => ["settled", "now"].filter((k) => k in o);

describe("大刀第十六刀测试第 7 条：守卫（带对照）", () => {
  it("派生数据的基类、名单、次数表只 import 撤销库的类型和彼此（上岸表第 93 件：老的 src/document-model/derived 退役，名单搬到 src/derived-data/subscribers.ts）", () => {
    const ok = (f: string, src: string) => badImports(src).filter((x) => !(f.endsWith("subscribers.ts") && /from "\.\/base\.ts"/.test(x)) && !/import type [^;]* from "\.\.\/document-model\/undo\/index\.ts"/.test(x));
    for (const f of ["src/derived-data/base.ts", "src/derived-data/subscribers.ts", "src/derived-data/pair-counts.ts"]) eq(J(ok(f, fs.readFileSync(f, "utf8"))), "[]", f);
    eq(badImports(`import { JsonStore } from "../undo/index.ts";`).length, 1, "对照：src/document-model/undo 的值");
    eq(badImports(`import type { Guid } from "../asset-workpiece/index.ts";`).length, 1, "对照：别的库的类型");
    eq(badImports(`import "../undo/index.ts";`).length, 1, "对照：只为副作用");
    eq(badImports(`const m = await import("../undo/index.ts");`).length, 1, "对照：动态的");
  });
  it("lib、src、scripts 里没有 jsonDiff、refChanges、unpublished、partsOfOwner、mayChangeRefs、endsInRef、isPlainVal（注释也算）", () => {
    const files = sources("lib", "src", "scripts");
    assert(files.includes("src/document-model/undo/json.ts") && files.includes("src/document-model/asset-workpiece/index.ts") && files.includes("src/document-model/expansion/part-commands.ts"), "扫到了");
    for (const f of files) eq(J(wordsIn(fs.readFileSync(f, "utf8"))), "[]", f);
    eq(J(wordsIn("a.jsonDiff((at) => n++); const r = refChanges(c, reader);")), J(["jsonDiff", "refChanges"]), "对照：用它");
    eq(J(wordsIn("// 照旧问 changes(\"unpublished\")；partsOfOwner 现编一张")), J(["unpublished", "partsOfOwner"]), "对照：注释里");
    eq(J(wordsIn("const published = 1; const refChange = 2; partsOf(owner);")), "[]", "对照：别的名字不算");
    eq(J(wordsIn("if (!mayChangeRefs(ts)) continue; // endsInRef(t) / isPlainVal(v)")), J(["mayChangeRefs", "endsInRef", "isPlainVal"]), "对照：纯数值那一族");
  });
  it("依赖图、部件图上没有 settled、now（自己的、原型链上的都算）", () => {
    const { dep, parts } = wired();
    eq(J(twoMoments(dep)), "[]", "依赖图"); eq(J(twoMoments(parts)), "[]", "部件图");
    eq(J(twoMoments({ settled: {} })), J(["settled"]), "对照：自己的");
    class Old { now(): number { return 0; } }
    eq(J(twoMoments(new Old())), J(["now"]), "对照：原型上的");
    eq(J(twoMoments({ nowish: 1, unsettled: 2 })), "[]", "对照：别的名字不算");
  });
  it("第十七刀第 3 节：账上的每一条只有 at、children（没有 plain）", () => {
    const { k } = wired(), A = k.aw, g = gid(1);
    A.load.asset(g, { _type: "plain", _etag: null, _timestamp: null, n: { value: 1 }, l: { items: [{ id: 1 }] } } as never);
    const c = A.subscribeChanges({ json: true }); c.take();
    doCall(A.gestures, { name: "setProp", args: { guid: g, name: "n", value: { value: 2 } } });
    const ts = c.take()?.get(g)?.json ?? [];
    assert(ts.length > 0, "账上记着");
    for (const t of ts) eq(J(Object.keys(t).sort()), J(["at", "children"]), "一条的键");
    eq(J(Object.keys({ at: [], children: null, plain: true }).filter((x) => x !== "at" && x !== "children")), J(["plain"]), "对照：多一个键点得出来");
    c.close();
  });
});
