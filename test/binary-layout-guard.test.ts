// 数据层的边界：字节库 lib/binary-layout、tools/ 没有自己的读写、lib/ 里不出现 component（第 2 集刀 3；施工单第十六节验收第 4 条）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 原名 file-format-guard.test.ts。大刀第零刀（edited 2026-11-21 by Claude Opus 5.5，施工单 ai-docs/20261121-big-knife-workorder.md 第零刀第 4 条）：
//   上一代的格式库 lib/file-format 和转换工具 tools/convert-legacy 删了，管它们的几条（#83 只读的路、lib/file-format 的 import、转换工具经它存盘、不调 readSafetensors、
//   几何的块不指着外面那一组）跟着删；留下 ①③④⑥⑧，另加 ⑨。
// ① lib/binary-layout 只 import 自己目录里的文件（不认识表，也不认识契约）。
// ③ 不 import 包（node: 也不行）：压缩、解压由调的人递进来（第十九节第 4 条）。
//    认 import 的写法要求 from / import 前面是词的边界（刀 5 乙，edited by Claude Opus 5.5 2026-11-17：表名 copied_from 后面接引号被当成过一句 import）。
// ④ lib/binary-layout 里没有手写的解压（第十九节第 4 条：「只解开开头」写进递进来的接口）。
// ⑥ tools/ 里没有自己的读写（第二段丙，施工单第十六节第 3 条「只有一份读写实现」）：不写 zip 的签名、不碰 safetensors 的头、不自己定义 readZip / writeSafetensors 这类、
//    不碰 node:zlib（递给库的压缩解压 = test/node-zip-codec.ts，大刀第零刀从 tools/ 搬走了）。
//    added by Claude Opus 5.5 2026-11-17（第二段丙）
// ⑧ component 这个词在新线里退役（user，总账 1.167；第 3 集刀 1a 统筹补）：lib/ 里不出现 component（大小写都算，注释、字符串也算）。
//    退不掉的只有接画画内核的那个文件 lib/undo-tables/doc.ts：内核自己的词（CollectorComponent、_componentWrite），那里也只许这两个。
//    added by Claude Opus 5.5 2026-11-18
// ⑨ 清路（大刀第零刀）：tools/convert-legacy、lib/file-format 两个目录不存在；仓里没有一句 import 指着它们（from、import()、只为副作用的 import 都算）。
import { describe, it, eq } from "./runner.mjs";
interface Dirent { name: string; isDirectory(): boolean }
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { withFileTypes: true }): Dirent[]; readFileSync(u: URL, enc: "utf8"): string; existsSync(u: URL): boolean };

const ROOT = new URL("../", import.meta.url);
const LAYOUT = new URL("lib/binary-layout/", ROOT);
const TOOLS = new URL("tools/", ROOT);
function* walk(dir: URL): Generator<URL> {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const u = new URL(d.isDirectory() ? `${d.name}/` : d.name, dir);
    if (d.isDirectory()) { if (d.name !== "node_modules") yield* walk(u); } else if (/\.(m?[jt]s)$/.test(d.name)) yield u;
  }
}
const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
function badImports(lib: URL, allowed: readonly string[]): string[] {
  const bad: string[] = [];
  for (const u of walk(lib)) {
    const rel = u.href.slice(ROOT.href.length);
    for (const m of code(fs.readFileSync(u, "utf8")).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) {
      const spec = m[1];
      if (!spec.startsWith(".")) { bad.push(`${rel} → ${spec}（不许 import 包）`); continue; }
      const target = new URL(spec, u).href;
      if (target.startsWith(lib.href) || allowed.includes(target)) continue;
      bad.push(`${rel} → ${spec}`);
    }
  }
  return bad;
}

describe("数据层 lib/binary-layout 的边界、tools/ 没有自己的读写", () => {
  it("lib/binary-layout 只 import 自己目录里的文件", () => {
    eq(badImports(LAYOUT, []).join("；"), "");
  });
  it("tools/ 里没有自己的读写：zip 签名、safetensors 的头、自己定义的读写函数、node:zlib 都没有", () => {
    const bad: string[] = [];
    for (const u of walk(TOOLS)) {
      const rel = u.href.slice(ROOT.href.length);
      const s = code(fs.readFileSync(u, "utf8"));
      if (/0x0[2468]0[1357]4b50|PK\\x0[1357]\\x0[2468]/i.test(s)) bad.push(`${rel}：zip 的签名`);
      if (/__metadata__/.test(s)) bad.push(`${rel}：safetensors 的头`);
      if (/(?:function|const|let)\s+(?:read|write)(?:Zip|Safetensors|Package|Model)\b/.test(s)) bad.push(`${rel}：自己定义的读写函数`);
      if (/["']node:zlib["']/.test(s)) bad.push(`${rel}：node:zlib`);
    }
    eq(bad.join("；"), "");
  });
  it("lib/binary-layout 里没有手写的解压（由调的人递进来）", () => {
    const bad: string[] = [];
    for (const u of walk(LAYOUT)) {
      const rel = u.href.slice(ROOT.href.length);
      const s = code(fs.readFileSync(u, "utf8"));
      if (/huffman|lengthBase|distBase|BTYPE|fixedLit/i.test(s)) bad.push(rel);
    }
    eq(bad.join("、"), "");
  });
});

// ⑧ component 退役：一样东西最多一行的表叫属性表（property table），总称叫 table。
const LIB = new URL("lib/", ROOT);
const KERNEL_FACING = "lib/undo-tables/doc.ts";
const KERNEL_WORDS = new Set(["CollectorComponent", "_componentWrite"]);
/** lib/ 里每一处 component（大小写都算）：接内核的那个文件里，内核的词不算。 */
function componentWords(files: Iterable<[string, string]>): string[] {
  const out: string[] = [];
  for (const [rel, text] of files) {
    text.split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/[A-Za-z0-9_$]*component[A-Za-z0-9_$]*/gi)) {
        if (rel === KERNEL_FACING && KERNEL_WORDS.has(m[0])) continue;
        // 定义第五稿第〇节：「WorkpieceComponent」是定下的词、不翻译（工件上管一类数据的 system）——只放行这一个词，照原样（edited by Claude Opus 5.5 2026-11-20 刀一之二）
        if (m[0] === "WorkpieceComponent") continue;
        out.push(`${rel}:${i + 1} ${m[0]}`);
      }
    });
  }
  return out;
}
function* libFiles(): Generator<[string, string]> {
  for (const u of walk(LIB)) yield [u.href.slice(ROOT.href.length), fs.readFileSync(u, "utf8")];
}
describe("component 这个词退役（总账 1.167）", () => {
  it("lib/ 里不出现 component；只有接画画内核的 doc.ts 里留着内核自己的两个词", () => {
    eq(componentWords(libFiles()).join("、"), "");
  });
  it("对照：内核的词确实还在 doc.ts 里（守卫没有走空）；挪到别的文件、或者 doc.ts 里多一个别的，守卫点得出来", () => {
    const doc = [...libFiles()].find(([rel]) => rel === KERNEL_FACING);
    if (!doc) throw new Error(`${KERNEL_FACING} not walked`);
    eq(/CollectorComponent/.test(doc[1]) && /_componentWrite/.test(doc[1]), true);
    eq(componentWords([["lib/undo-tables/table.ts", "type X = CollectorComponent;"]]).join(), "lib/undo-tables/table.ts:1 CollectorComponent");
    eq(componentWords([[KERNEL_FACING, "// a Component table"]]).join(), `${KERNEL_FACING}:1 Component`);
    eq(componentWords([["lib/binary-layout/x.ts", "const COMPONENT_TABLES = 1;"]]).join(), "lib/binary-layout/x.ts:1 COMPONENT_TABLES");
    eq(componentWords([["lib/workpiece/x.ts", "class A implements WorkpieceComponent {} class MetaComponent {}"]]).join(), "lib/workpiece/x.ts:1 MetaComponent");
  });
});

// ⑨ 清路（大刀第零刀第 4 条）
const GONE = ["tools/convert-legacy/", "lib/file-format/"];
const SELF = "test/binary-layout-guard.test.ts";
/** 仓里的代码（lib、src、test、tools、scripts，加仓根的脚本）里每一句指着已删目录的 import。 */
function* repoCode(): Generator<[string, string]> {
  for (const d of ["lib/", "src/", "test/", "tools/", "scripts/"]) for (const u of walk(new URL(d, ROOT))) yield [u.href.slice(ROOT.href.length), fs.readFileSync(u, "utf8")];
  for (const e of fs.readdirSync(ROOT, { withFileTypes: true })) if (!e.isDirectory() && /\.(m?[jt]s)$/.test(e.name)) yield [e.name, fs.readFileSync(new URL(e.name, ROOT), "utf8")];
}
function goneImports(files: Iterable<[string, string]>): string[] {
  const out: string[] = [];
  for (const [rel, text] of files) {
    if (rel === SELF) continue;   // 自己的对照例子里写着这几句
    for (const m of code(text).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) {
      const to = m[1].startsWith(".") ? new URL(m[1], new URL(rel, ROOT)).href.slice(ROOT.href.length) : m[1];
      if (GONE.some((d) => to.startsWith(d))) out.push(`${rel} → ${m[1]}`);
    }
  }
  return out;
}
describe("清路：转换工具和上一代的格式库删了（大刀第零刀第 4 条）", () => {
  it("两个目录不存在", () => {
    eq(GONE.filter((d) => fs.existsSync(new URL(d, ROOT))).join("、"), "");
  });
  it("仓里没有一句 import 指着它们", () => {
    eq(goneImports(repoCode()).join("；"), "");
  });
  it("对照：守卫认得出 from、import()、只为副作用的 import 三种写法，也看得见 lib/ 里面的相对路径", () => {
    eq(goneImports([
      ["test/a.ts", `import { x } from "../tools/convert-legacy/to-workpiece.ts";`],
      ["test/b.ts", `const y = await import("../lib/file-format/index.ts");`],
      ["test/c.ts", `import "../tools/convert-legacy/run.ts";`],
      ["lib/workpiece/d.ts", `import type { P } from "../file-format/index.ts";`],
      ["test/e.ts", `import { ok } from "./binary-layout-guard.ts"; // file-format 只出现在注释里`],
    ]).length, 4);
  });
});
