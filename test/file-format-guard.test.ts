// 数据层 lib/binary-layout、lib/file-format 的边界（第 2 集刀 3；施工单第十六节验收第 4 条）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// ① lib/binary-layout 只 import 自己目录里的文件（不认识表，也不认识契约）。
// ② lib/file-format 只 import 自己目录里的文件、lib/undo-tables 和 lib/binary-layout（只经它们的 index.ts）。
// ③ 两个库都不 import 包（node: 也不行）：压缩、解压由调的人递进来（第十九节第 4 条）。
//    认 import 的写法要求 from / import 前面是词的边界（刀 5 乙，edited by Claude Opus 5.5 2026-11-17：表名 copied_from 后面接引号被当成过一句 import）。
// ④ lib/binary-layout 里没有手写的解压（第十九节第 4 条：「只解开开头」写进递进来的接口）。
// ⑤ 只读的路（lib/file-format/read-only.ts 顺着 import 走到的每一个文件，import type、export … from 都算）碰不到 lib/undo-tables（第 83 条；第二十七节第 2 条）。
//    edited by Claude Opus 5.5 2026-11-17（第二段乙后一半）
// ⑥ tools/ 里没有自己的读写（第二段丙，施工单第十六节第 3 条「只有一份读写实现」）：不写 zip 的签名、不碰 safetensors 的头、不自己定义 readZip / writeSafetensors 这类、
//    node:zlib 只许出现在递给库的压缩解压（node-zip-codec.ts）；转换工具得经 lib/file-format 读写。check-official.py 是拿别人的实现对照的那一份，不在这里管。
//    added by Claude Opus 5.5 2026-11-17（第二段丙）
// ⑦ 几何的块里程序保留的 `<T>.guid`（网格、硬表面两份名单）每一个都在 GEOMETRY_REF_TARGETS 里有一行（刀 5 丁第 0 步，施工单第四十六节）：
//    新加一个往外指的槽却忘了说它该指着什么 = 红。人加的 `<T>.guid`（自定义属性块）不归这张表。
//    added by Claude Opus 5.5 2026-11-18（刀 5 丁）
// ⑧ component 这个词在新线里退役（user，总账 1.167；第 3 集刀 1a 统筹补）：lib/ 里不出现 component（大小写都算，注释、字符串也算）。
//    退不掉的只有接画画内核的那个文件 lib/undo-tables/doc.ts：内核自己的词（CollectorComponent、_componentWrite），那里也只许这两个。
//    added by Claude Opus 5.5 2026-11-18
import { describe, it, eq } from "./runner.mjs";
import { GEOMETRY_ARRAYS } from "../lib/file-format/names.ts";
import { GEOMETRY_REF_TARGETS } from "../lib/file-format/schema.ts";
interface Dirent { name: string; isDirectory(): boolean }
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { withFileTypes: true }): Dirent[]; readFileSync(u: URL, enc: "utf8"): string; existsSync(u: URL): boolean };

const ROOT = new URL("../", import.meta.url);
const LAYOUT = new URL("lib/binary-layout/", ROOT);
const TOOLS = new URL("tools/", ROOT);
const FORMAT = new URL("lib/file-format/", ROOT);
function* walk(dir: URL): Generator<URL> {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const u = new URL(d.isDirectory() ? `${d.name}/` : d.name, dir);
    if (d.isDirectory()) yield* walk(u); else if (/\.(m?[jt]s)$/.test(d.name)) yield u;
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

/** 从 entry 顺着相对 import 走（import type、export … from 都算），走到 forbidden 下面的文件 = 一条链。 */
function chainsInto(entry: URL, forbidden: URL): string[] {
  const rel = (u: string): string => u.slice(ROOT.href.length);
  const seen = new Set<string>([entry.href]);
  const from = new Map<string, string>();
  const queue = [entry.href];
  const out: string[] = [];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const m of code(fs.readFileSync(new URL(cur), "utf8")).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) {
      if (!m[1].startsWith(".")) continue;
      const t = new URL(m[1], cur).href;
      if (t.startsWith(forbidden.href)) {
        const chain = [rel(t), rel(cur)];
        for (let k = cur; from.has(k); ) { k = from.get(k)!; chain.push(rel(k)); }
        out.push(chain.reverse().join(" → "));
        continue;
      }
      if (seen.has(t)) continue;
      seen.add(t); from.set(t, cur); queue.push(t);
    }
  }
  return out;
}

describe("数据层 lib/binary-layout、lib/file-format 的边界", () => {
  it("#83 只读的路（read-only.ts 走到的全部文件，连 import type）碰不到 lib/undo-tables", () => {
    eq(chainsInto(new URL("read-only.ts", FORMAT), new URL("lib/undo-tables/", ROOT)).join("；"), "");
  });
  it("#83 对照：从 project-file.ts 走，守卫看得见那条路（能改的那一边本来就用 lib/undo-tables）", () => {
    const c = chainsInto(new URL("project-file.ts", FORMAT), new URL("lib/undo-tables/", ROOT));
    eq(c.length > 0 && c[0].startsWith("lib/file-format/project-file.ts → "), true, c.join("；"));
  });
  it("lib/binary-layout 只 import 自己目录里的文件", () => {
    eq(badImports(LAYOUT, []).join("；"), "");
  });
  it("lib/file-format 只 import 自己、lib/undo-tables 和 lib/binary-layout（经 index.ts）", () => {
    eq(badImports(FORMAT, [new URL("lib/undo-tables/index.ts", ROOT).href, new URL("lib/binary-layout/index.ts", ROOT).href]).join("；"), "");
  });
  it("tools/ 里没有自己的读写：zip 签名、safetensors 的头、自己定义的读写函数都没有；node:zlib 只在递给库的压缩解压里", () => {
    const bad: string[] = [];
    const CODEC = new URL("convert-legacy/node-zip-codec.ts", TOOLS).href;
    for (const u of walk(TOOLS)) {
      const rel = u.href.slice(ROOT.href.length);
      const s = code(fs.readFileSync(u, "utf8"));
      if (/0x0[2468]0[1357]4b50|PK\\x0[1357]\\x0[2468]/i.test(s)) bad.push(`${rel}：zip 的签名`);
      if (/__metadata__/.test(s)) bad.push(`${rel}：safetensors 的头`);
      if (/(?:function|const|let)\s+(?:read|write)(?:Zip|Safetensors|Package|Model)\b/.test(s)) bad.push(`${rel}：自己定义的读写函数`);
      if (/["']node:zlib["']/.test(s) && u.href !== CODEC) bad.push(`${rel}：node:zlib`);
    }
    eq(bad.join("；"), "");
  });
  it("tools/ 守卫的对照：转换工具确实经 lib/file-format 存盘", () => {
    const s = code(fs.readFileSync(new URL("convert-legacy/convert.ts", TOOLS), "utf8"));
    eq(/from\s*["']\.\.\/\.\.\/lib\/file-format\/index\.ts["']/.test(s) && /\.save\(/.test(s), true);
  });
  it("lib/file-format 不调 readSafetensors（第三十七节：只解程序的数组，人的数组只拿字节；整份解开留给工具和测试）", () => {
    const bad: string[] = [];
    for (const u of walk(FORMAT)) if (/\breadSafetensors\b/.test(code(fs.readFileSync(u, "utf8")))) bad.push(u.href.slice(ROOT.href.length));
    eq(bad.join("、"), "");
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

/** 名单里的 `<T>.guid` 中，在 targets 里没有一行的那些（写成「种类 名字」）。 */
function unregisteredRefs(lists: Readonly<Record<string, readonly string[]>>, targets: Readonly<Record<string, readonly string[]>>): string[] {
  const out: string[] = [];
  for (const [kind, names] of Object.entries(lists)) for (const n of names) {
    const m = /^([^.]+)\.guid$/.exec(n);
    if (m && !(m[1] in targets)) out.push(`${kind} ${n}`);
  }
  return out;
}

describe("几何往外指的槽都登记了该指着什么（刀 5 丁第 0 步）", () => {
  it("网格、硬表面两份保留名单里的每个 <T>.guid 都在 GEOMETRY_REF_TARGETS 里", () => {
    eq(unregisteredRefs(GEOMETRY_ARRAYS, GEOMETRY_REF_TARGETS).join("、"), "");
  });
  it("名单里确实有往外指的槽（材质槽两种几何都有，排法的槽只在网格里）", () => {
    eq(GEOMETRY_ARRAYS.mesh.filter((n) => n.endsWith(".guid")).sort().join(), "layout_slot.guid,material_slot.guid");
    eq(GEOMETRY_ARRAYS.brep.filter((n) => n.endsWith(".guid")).join(), "material_slot.guid");
  });
  it("排法的槽只收本文件的排法（没有外来的排法）", () => {
    eq(GEOMETRY_REF_TARGETS.layout_slot.join(), "uv_layout");
  });
  it("对照：表里少一行 / 名单里多一个没登记的槽，守卫点得出名字", () => {
    const { layout_slot: _, ...less } = GEOMETRY_REF_TARGETS;
    eq(unregisteredRefs(GEOMETRY_ARRAYS, less).join("、"), "mesh layout_slot.guid");
    eq(unregisteredRefs({ ...GEOMETRY_ARRAYS, brep: [...GEOMETRY_ARRAYS.brep, "texture_slot.guid"] }, GEOMETRY_REF_TARGETS).join("、"), "brep texture_slot.guid");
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
    eq(componentWords([["lib/file-format/x.ts", "const COMPONENT_TABLES = 1;"]]).join(), "lib/file-format/x.ts:1 COMPONENT_TABLES");
  });
});
