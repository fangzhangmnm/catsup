// scripts/ts-lang.mts —— 语言服务的命令行：找引用、转到定义、看类型、照符号改名（rename symbol）。
// created 2026-12-12 by Claude Fable 5.2（给 API 加类型的工单的第零刀；user 12-12：「不装语言服务……脚本开worktree做，以及相关的规则，做好合」）。
// 用的是 node_modules 里 TypeScript 自带的 LanguageService（编辑器按 F2 时用的同一个引擎），不装插件、不装全局的东西。
// 为什么不装 Claude Code 的 typescript-lsp 插件、调查的结果 = ai-docs/20261212-typed-api-workorder.md「第零刀」。
//
// 用法（在仓的根或者一个 worktree 的根跑；路径相对当前目录）：
//   node scripts/ts-lang.mts refs   <位置>            这个符号的全部引用（声明处标 [声明]，写的地方标 [写]）
//   node scripts/ts-lang.mts def    <位置>            转到定义
//   node scripts/ts-lang.mts type   <位置>            这个符号的类型和文档（编辑器里悬停看到的）
//   node scripts/ts-lang.mts rename <位置> <新名字>   照符号改名：把每一处写进文件，报改了哪些文件、各几处
//                                    --dry            只列出会改的地方，不写文件
// <位置> 三种写法：
//   src/a.ts:120:15        第 120 行第 15 列（都从 1 数）
//   src/a.ts:120 fooBar    第 120 行上第一个整词 fooBar
//   src/a.ts fooBar        文件里第一个整词 fooBar（会报出找到的是哪一行）
// 整词是字符串里的内容也行（命令名 "part.transform"：写 part.transform，不带引号）。
// 看哪些文件：tsconfig.json 的 include（去掉 exclude）+ scripts/ 里的 .ts、.mts。再加目录：--with experiments（可以写几次）。
// 改名不碰 node_modules 和仓外面的文件；语言服务说改不了的（库里的名字、关键字）= 不改、说明原因。
// 改完跑一次类型检查：npm run typecheck（scripts/、experiments/ 不在类型检查里，那两处改了的自己看一眼）。
import ts from "typescript";
import { resolve, relative, sep } from "node:path";

function fail(msg: string): never { console.error("[ts-lang] " + msg); process.exit(1); }

const argv = process.argv.slice(2);
const flags = { dry: false, withDirs: [] as string[] };
const words: string[] = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]!;
  if (a === "--dry") flags.dry = true;
  else if (a === "--with") flags.withDirs.push(argv[++i] ?? fail("--with 后面要一个目录"));
  else words.push(a);
}
const [verb, place, ...rest] = words;
if (!verb || !place || !["refs", "def", "type", "rename"].includes(verb)) {
  fail("用法：node scripts/ts-lang.mts refs|def|type|rename <位置> [整词] [新名字] [--dry] [--with 目录]（文件头有全文）");
}

// ---- 工程：tsconfig 的名单 + scripts/（+ --with 的目录） ----
const cwd = process.cwd();
const configPath = ts.findConfigFile(cwd, ts.sys.fileExists, "tsconfig.json") ?? fail("当前目录往上找不到 tsconfig.json");
const root = resolve(configPath, "..");
const parsed = ts.parseJsonConfigFileContent(ts.readConfigFile(configPath, ts.sys.readFile).config, ts.sys, root);
const extraDirs = ["scripts", ...flags.withDirs];
const extraFiles = extraDirs.flatMap((d) => ts.sys.readDirectory(resolve(root, d), [".ts", ".mts"], ["**/node_modules"], undefined));
const fileNames = [...new Set([...parsed.fileNames, ...extraFiles].map((f) => resolve(f)))];

const versions = new Map<string, number>();   // 这个脚本写过的文件：每写一次换一个数，语言服务照它重读
const host: ts.LanguageServiceHost = {
  getScriptFileNames: () => fileNames,
  getScriptVersion: (f) => String(versions.get(f) ?? 0),
  getScriptSnapshot: (f) => { const text = ts.sys.readFile(f); return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text); },
  getCurrentDirectory: () => root,
  getCompilationSettings: () => parsed.options,
  getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
  readDirectory: ts.sys.readDirectory,
  directoryExists: ts.sys.directoryExists,
  getDirectories: ts.sys.getDirectories,
};
const service = ts.createLanguageService(host, ts.createDocumentRegistry());

// ---- 位置 ----
function isWordChar(c: string | undefined): boolean { return c !== undefined && /[A-Za-z0-9_$]/.test(c); }
/** text 里从 from 到 to 之间第一个整词 word 的位置；没有 = -1。word 两头是字母数字时，前后不许紧挨着字母数字。 */
function findWord(text: string, word: string, from: number, to: number): number {
  for (let at = text.indexOf(word, from); at !== -1 && at < to; at = text.indexOf(word, at + 1)) {
    const headOk = !isWordChar(word[0]) || !isWordChar(text[at - 1]);
    const tailOk = !isWordChar(word[word.length - 1]) || !isWordChar(text[at + word.length]);
    if (headOk && tailOk) return at;
  }
  return -1;
}
function locate(placeText: string, word: string | undefined): { file: string; pos: number } {
  const m = /^(.*?)(?::(\d+))?(?::(\d+))?$/.exec(placeText)!;
  const file = resolve(cwd, m[1]!);
  const text = ts.sys.readFile(file) ?? fail("读不到文件 " + m[1]);
  if (!fileNames.includes(file)) fileNames.push(file);   // 名单外的文件也能问（它 import 到的照样解析）
  const starts = ts.computeLineStarts(text);
  const lineNo = m[2] === undefined ? undefined : Number(m[2]);
  if (lineNo !== undefined && (lineNo < 1 || lineNo > starts.length)) fail(`${m[1]} 没有第 ${lineNo} 行`);
  if (m[3] !== undefined) return { file, pos: starts[lineNo! - 1]! + Number(m[3]) - 1 };
  if (word === undefined) fail("位置没有写列，就要在后面写整词（src/a.ts:120 fooBar）");
  const from = lineNo === undefined ? 0 : starts[lineNo - 1]!;
  const to = lineNo === undefined ? text.length : (starts[lineNo] ?? text.length);
  // 注释里的同一个词不算：取第一个语言服务认得出符号的；一个都认不出就取第一个
  let at = -1;
  for (let k = findWord(text, word, from, to); k !== -1; k = findWord(text, word, k + 1, to)) {
    if (at === -1) at = k;
    if (service.getQuickInfoAtPosition(file, k) !== undefined) { at = k; break; }
  }
  if (at === -1) fail(lineNo === undefined ? `${m[1]} 里没有整词 ${word}` : `${m[1]} 第 ${lineNo} 行上没有整词 ${word}`);
  return { file, pos: at };
}

// ---- 打印 ----
function show(file: string): string { return relative(cwd, file).split(sep).join("/"); }
function lineOf(file: string, pos: number): { line: number; col: number; text: string } {
  const text = ts.sys.readFile(file) ?? "";
  const starts = ts.computeLineStarts(text);
  let line = starts.length - 1;
  while (line > 0 && starts[line]! > pos) line--;
  const lineText = text.slice(starts[line]!, starts[line + 1] ?? text.length).replace(/\r?\n$/, "").trim();
  return { line: line + 1, col: pos - starts[line]! + 1, text: lineText.length > 160 ? lineText.slice(0, 160) + "…" : lineText };
}
function printSpans(spans: readonly { fileName: string; textSpan: ts.TextSpan; tag?: string }[]): void {
  const byFile = new Map<string, typeof spans[number][]>();
  for (const s of spans) byFile.set(s.fileName, [...(byFile.get(s.fileName) ?? []), s]);
  for (const [file, list] of [...byFile].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`${show(file)}（${list.length}）`);
    for (const s of [...list].sort((a, b) => a.textSpan.start - b.textSpan.start)) {
      const l = lineOf(file, s.textSpan.start);
      console.log(`  ${l.line}:${l.col}${s.tag ? " " + s.tag : ""}  ${l.text}`);
    }
  }
}
function isImportLine(file: string, pos: number): boolean { return /^(import|export)\b/.test(lineOf(file, pos).text); }
function inRepo(file: string): boolean {
  const rel = relative(root, file);
  return !rel.startsWith("..") && !rel.split(sep).includes("node_modules");
}

// ---- 四件事 ----
const wordArg = verb === "rename" ? (rest.length >= 2 ? rest[0] : undefined) : rest[0];
const newName = verb === "rename" ? (rest[rest.length - 1] ?? fail("rename 要一个新名字")) : undefined;
if (verb === "rename" && rest.length === 0) fail("rename 要一个新名字");
const { file, pos } = locate(place, wordArg);
const here = lineOf(file, pos);
console.log(`[ts-lang] ${verb} @ ${show(file)}:${here.line}:${here.col}  ${here.text}`);

if (verb === "refs") {
  const found = service.findReferences(file, pos) ?? [];
  const spans = found.flatMap((sym) => sym.references.map((r) => ({ fileName: r.fileName, textSpan: r.textSpan, tag: r.isDefinition ? "[声明]" : r.isWriteAccess && !isImportLine(r.fileName, r.textSpan.start) ? "[写]" : undefined })));
  const seen = new Set<string>();
  const unique = spans.filter((s) => { const k = s.fileName + ":" + s.textSpan.start; if (seen.has(k)) return false; seen.add(k); return true; });
  if (unique.length === 0) fail("这个位置上没有符号");
  printSpans(unique);
  console.log(`[ts-lang] 一共 ${unique.length} 处，${new Set(unique.map((s) => s.fileName)).size} 个文件`);
} else if (verb === "def") {
  const defs = service.getDefinitionAtPosition(file, pos) ?? [];
  if (defs.length === 0) fail("这个位置上没有符号，或者找不到定义");
  printSpans(defs.map((d) => ({ fileName: d.fileName, textSpan: d.textSpan, tag: `[${d.kind} ${d.name}]` })));
} else if (verb === "type") {
  const info = service.getQuickInfoAtPosition(file, pos) ?? fail("这个位置上没有符号");
  console.log(ts.displayPartsToString(info.displayParts));
  const doc = ts.displayPartsToString(info.documentation);
  if (doc) console.log(doc);
} else {
  // 语言服务照编辑器的默认做法改名：不改变程序的意思。两种地方它会留一个别名——
  //   简写（{ x } 写成 { 新名: x }、解构同理）：留着，这是对的；
  //   转口和 import 的名单（export { X } from 写成 export { 新名 as X }）：转口后面的文件还叫旧名字。
  // 「改一次、处处跟着变」要穿过转口：每一轮改完，找这一轮在名单里留下的别名，对还叫旧名字的那一头再改一轮，直到没有；最后把 { 新名 as 新名 } 收成 { 新名 }。
  const prefs: ts.UserPreferences = { providePrefixAndSuffixTextForRename: true, allowRenameOfImportPath: false };
  const first = service.getRenameInfo(file, pos, prefs);
  if (!first.canRename) fail("语言服务说这里改不了名字：" + first.localizedErrorMessage);
  const oldName = first.displayName;
  type Place = { fileName: string; textSpan: ts.TextSpan };
  const done: Place[] = [];           // 每一轮改的地方（位置是那一轮改之前的；只用来报数和 --dry 的打印）
  const touched = new Set<string>();
  /** 一个文件的名单（import、export 的花括号）里，一头叫 a、另一头叫 b 的那些项。 */
  function specifiers(f: string, a: string, b: string): (ts.ImportSpecifier | ts.ExportSpecifier)[] {
    const sf = ts.createSourceFile(f, ts.sys.readFile(f)!, ts.ScriptTarget.Latest, true);
    const out: (ts.ImportSpecifier | ts.ExportSpecifier)[] = [];
    const visit = (n: ts.Node): void => {
      if ((ts.isImportSpecifier(n) || ts.isExportSpecifier(n)) && n.propertyName && n.propertyName.text === a && n.name.text === b) out.push(n);
      ts.forEachChild(n, visit);
    };
    visit(sf);
    return out;
  }
  const queue: { file: string; pos: number }[] = [{ file, pos }];
  for (let round = 0; queue.length > 0; round++) {
    if (round > 200) fail("改名转了 200 轮还没有完，停下（已经写了一部分文件：git diff 看一眼）");
    const at = queue.shift()!;
    if (!service.getRenameInfo(at.file, at.pos, prefs).canRename) continue;
    const places = service.findRenameLocations(at.file, at.pos, false, false, prefs) ?? [];
    const outside = places.filter((p) => !inRepo(p.fileName));
    if (outside.length > 0) fail(`这个名字有 ${outside.length} 处在 node_modules 或者仓外面（${show(outside[0]!.fileName)} 等），不改`);
    done.push(...places);
    if (flags.dry) break;   // 不写文件就没法接着转下一轮：只报第一轮
    const files = new Set(places.map((p) => p.fileName));
    for (const f of files) {
      let text = ts.sys.readFile(f)!;
      const mine = places.filter((p) => p.fileName === f).sort((a, b) => b.textSpan.start - a.textSpan.start);   // 从后往前改，前面的位置不挪
      for (const p of mine) text = text.slice(0, p.textSpan.start) + (p.prefixText ?? "") + newName + (p.suffixText ?? "") + text.slice(p.textSpan.start + p.textSpan.length);
      ts.sys.writeFile(f, text);
      versions.set(f, (versions.get(f) ?? 0) + 1);
      touched.add(f);
    }
    for (const f of files) {
      for (const sp of specifiers(f, newName!, oldName)) queue.push({ file: f, pos: sp.name.getStart() });           // { 新名 as 旧名 }：旧名那一头接着改
      for (const sp of specifiers(f, oldName, newName!)) queue.push({ file: f, pos: sp.propertyName!.getStart() });   // { 旧名 as 新名 }：同上
    }
  }
  if (flags.dry) {
    printSpans(done);
    const aliased = done.filter((p) => (p as ts.RenameLocation).prefixText || (p as ts.RenameLocation).suffixText).length;
    console.log(`[ts-lang] --dry：${oldName} → ${newName} 第一轮会改 ${done.length} 处，${new Set(done.map((p) => p.fileName)).size} 个文件` + (aliased ? `；其中 ${aliased} 处是简写或者转口，真改的时候转口后面的文件会接着改` : "") + "；没有写文件");
    process.exit(0);
  }
  for (const f of touched) {   // { 新名 as 新名 } → { 新名 }
    const same = specifiers(f, newName!, newName!).sort((a, b) => b.getStart() - a.getStart());
    if (same.length === 0) continue;
    let text = ts.sys.readFile(f)!;
    for (const sp of same) text = text.slice(0, sp.propertyName!.getStart()) + newName + text.slice(sp.name.getEnd());
    ts.sys.writeFile(f, text);
  }
  const counts = new Map<string, number>();
  for (const p of done) counts.set(p.fileName, (counts.get(p.fileName) ?? 0) + 1);
  for (const [f, n] of [...counts].sort((a, b) => a[0].localeCompare(b[0]))) console.log(`  ${show(f)}（${n}）`);
  console.log(`[ts-lang] ${oldName} → ${newName}：改了 ${touched.size} 个文件。接着跑 npm run typecheck，再 git diff 看一眼`);
}
