// test/dep-refs-guard.test.ts —— 大刀第十五刀第 3 节的三条守卫：工件不认识引用；旧的口不回来；什么是引用只在一处说（施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 2 段）。只读源码（lib、src、scripts 里不是 .test.ts 的文件；注释也算）。
// 例外名单只有上一代的 lib/workpiece（那个库不动；它自己的 RefGraph / isRef 是它那一代的事）。名单外出现 = 红。
import { describe, it, eq, assert } from "./runner.mjs";

const fs = (await import("node:fs" as string)) as { readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(p: string, e: "utf8"): string };
const J = (v: unknown) => JSON.stringify(v);
/** 上一代，不动（施工单第 3 节的守卫碰上它，统筹 11-23 问过；名单只许减）。 */
const OLD_GENERATION = ["lib/workpiece/"];
const isOld = (f: string) => OLD_GENERATION.some((d) => f.startsWith(d));
function* walk(dir: string): Generator<string> {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${d.name}`;
    if (d.isDirectory()) { if (d.name !== "node_modules") yield* walk(p); }
    else if (/\.(ts|mts|mjs|js)$/.test(d.name) && !d.name.endsWith(".test.ts")) yield p;
  }
}
const sources = (...roots: string[]) => roots.flatMap((r) => [...walk(r)]);
type Words = readonly (readonly [RegExp, string])[];
const wordsIn = (src: string, words: Words): string[] => words.filter(([re]) => re.test(src)).map(([, w]) => w);

/** 工件的源码里不许出现的（注释也算）：它不认识引用。 */
const WORKPIECE_WORDS: Words = [[/引用/, "引用"], [/\bref\b/, "ref"], [/\brefs\b/, "refs"], [/repoint/i, "repoint"]];
/** lib、src 里不许再出现的旧的口（注释也算）。 */
const GONE: Words = [[/\bonWrite\b/, "onWrite"], [/\bRefGraph\b/, "RefGraph"], [/\brebuildRefs\b/, "rebuildRefs"], [/\bRefsBrokenError\b/, "RefsBrokenError"],
  [/\brefsFault\b/, "refsFault"], [/\breader\.refs\b/, "reader.refs"]];
/** isRef 的定义（函数、变量、带 export 的都算；对象上叫 isRef 的属性不算）。 */
const IS_REF_DEF = /(?:\bfunction\s+isRef\b|\b(?:const|let|var)\s+isRef\b)/;

describe("大刀第十五刀第 3 节：守卫（带对照）", () => {
  it("lib/asset-workpiece 的源码里没有「引用」、整词 ref、refs、repoint（注释也算）", () => {
    const files = sources("lib/asset-workpiece");
    assert(files.includes("lib/asset-workpiece/index.ts"), "扫到了");
    assert(!files.includes("lib/asset-workpiece/refs.ts"), "refs.ts 不在了");
    for (const f of files) eq(J(wordsIn(fs.readFileSync(f, "utf8"), WORKPIECE_WORDS)), "[]", f);
    eq(J(wordsIn("// 换掉里面的引用", WORKPIECE_WORDS)), J(["引用"]), "对照：中文");
    eq(J(wordsIn("if (k === \"ref\") n++;", WORKPIECE_WORDS)), J(["ref"]), "对照：整词 ref");
    eq(J(wordsIn("readonly refs: RefChange[];", WORKPIECE_WORDS)), J(["refs"]), "对照：refs");
    eq(J(wordsIn("w.repoint(p, map);", WORKPIECE_WORDS)), J(["repoint"]), "对照：repoint");
    eq(J(wordsIn("const prefix = refresh(reference);", WORKPIECE_WORDS)), "[]", "对照：词里带 ref 的不算");
  });
  it("lib、src、scripts 里没有 onWrite、RefGraph、rebuildRefs、RefsBrokenError、refsFault、reader.refs（注释也算；上一代 lib/workpiece 除外）", () => {
    const files = sources("lib", "src", "scripts");
    assert(files.includes("lib/undo/json.ts") && files.includes("lib/dependency/refs.ts") && files.some((f) => f.startsWith("src/app/")), "扫到了");
    assert(files.some(isOld), "例外名单里的那个库还在（不在了就把名单删掉）");
    for (const f of files) if (!isOld(f)) eq(J(wordsIn(fs.readFileSync(f, "utf8"), GONE)), "[]", f);
    eq(J(wordsIn("new JsonStore(wp, \"j\", { onWrite: f });", GONE)), J(["onWrite"]), "对照：onWrite");
    eq(J(wordsIn("// 照旧问 reader.refs.to(g)；坏了 rebuildRefs()", GONE)), J(["rebuildRefs", "reader.refs"]), "对照：注释里");
    eq(J(wordsIn("let g: RefGraph; throw new RefsBrokenError(); a.refsFault", GONE)), J(["RefGraph", "RefsBrokenError", "refsFault"]), "对照：类型、错、读数");
    eq(J(wordsIn("const g = new RefsGraph(); for (const x of a.refs) n++;", GONE)), "[]", "对照：别的名字不算");
  });
  it("isRef 的定义全仓（lib、src、scripts）只有 lib/dependency/refs.ts 一处（上一代 lib/workpiece 除外）", () => {
    const where = sources("lib", "src", "scripts").filter((f) => !isOld(f) && IS_REF_DEF.test(fs.readFileSync(f, "utf8")));
    eq(J(where), J(["lib/dependency/refs.ts"]));
    assert(IS_REF_DEF.test("export function isRef(v: unknown) {}"), "对照：函数");
    assert(IS_REF_DEF.test("const isRef = (v: unknown) => true;"), "对照：变量");
    assert(!IS_REF_DEF.test("this.isRef = decl.ref !== undefined;"), "对照：对象上的属性不算");
    assert(!IS_REF_DEF.test("if (isRef(v)) n++;"), "对照：用它不算");
  });
});
