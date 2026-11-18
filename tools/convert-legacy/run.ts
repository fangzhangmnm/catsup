// tools/convert-legacy/run.ts —— 把一个文件夹里的老 .catsup / .glb 逐份转成契约第四稿的工程文件，跑验收（施工单第十六节第 3 条、第四十六节）。
// 用法：node tools/convert-legacy/run.ts <老文件夹> <输出文件夹> [--skip=文件名,…] [--tank=文件名]
// 只读老文件；输出写到给的文件夹（不进仓）。任何一份抛错 = 这一份记「转不了」+ 原因，接着做下一份；最后有一份失败就退出码 1。
// 每一份查：① 新库读回来、每个块解开再编码逐字节一样，整份不改再存一次逐字节一样；② 同一份老文件从头再转一遍逐字节一样；
//   ③ verify.ts 和现行读法逐项比；④ 数据层名单里人的东西为零（第三十七节）；⑤ 老文件和新文件各展开一次，每个物体的路径、世界位置、几何内容对得上（expand.ts）。
//   官方库读每一份 = check-official.py（另跑）。--skip 的那几份照样试转一次，转不了是意料之中的（报告里说原因）；转成了反而算没过。
//   一份一份转，每份之间回一次事件循环（施工单第四十六节：画画内核的 WeakRef 要等这一轮任务结束才放）。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
// 第二段丙（2026-11-17，Claude Opus 5.5，Catsup小弟）：整份改写——转换、读回、存盘全走 lib/file-format + lib/binary-layout，工具自己不读写。
// 刀 5 丁（2026-11-18，Claude Opus 5.5，Catsup小弟）：第四稿——存部件的块、定义 / 部件 / 孤儿的数、展开比内容、坦克照定义加部件查。
import fs from "node:fs";
import path from "node:path";
import { readLegacy } from "./read-legacy.ts";
import { APP_VERSION } from "../../src/version.ts";
import { convert, type Notes, type OrphanNote } from "./convert.ts";
import { compareExpansions, type ExpandCompare } from "./expand.ts";
import { verify, type VerifyResult } from "./verify.ts";
import { ProjectFile, blockId, encodeGeometryBlock, encodeTablesBlock, type BlockId } from "../../lib/file-format/index.ts";
import { memorySink, memorySource, readSafetensors, ZipReader, type ZipEntryInfo } from "../../lib/binary-layout/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";

const args = process.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const [inDir, outDir] = args.filter((a) => !a.startsWith("--"));
if (!inDir || !outDir) { console.error("usage: node tools/convert-legacy/run.ts <in-dir> <out-dir> [--skip=a,b] [--tank=name]"); process.exit(2); }
const skip = new Set((opt("skip") ?? "").split(",").filter(Boolean));
const tankName = opt("tank");
const SAVED_BY = `CatsUp tools/convert-legacy (app ${APP_VERSION})`;
const CONTRACT = "契约号 5 = 第四稿 + 第十一节（ai-docs/20261117-file-contract-draft4.md；第 3 集刀 1a 起，edited by Claude Opus 5.5 2026-11-18）";
const TODAY = "2026-11-18";
fs.mkdirSync(outDir, { recursive: true });

/** 老文件头上的 asset.generator（哪一版程序存的）：只读 glb 的 JSON 块，不经现行读法。 */
function generatorOf(bytes: Uint8Array): string {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return "（不是 glb）";
  const len = dv.getUint32(12, true);
  try { const j = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len))) as { asset?: { generator?: string; version?: string } }; return `${j.asset?.generator ?? "（没写）"}（glTF ${j.asset?.version ?? "?"}）`; } catch { return "（JSON 块读不出来）"; }
}
const kb = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);
const groupOf = (p: string): string => (p === "manifest.json" ? "清单" : p === "workpiece/common.safetensors" ? "公共表" : p.startsWith("workpiece/parts/") ? "部件" : p.startsWith("workpiece/geometry/") ? "几何" : p.startsWith("workpiece/textures/") ? "贴图" : p.startsWith("workbench/") ? "工作台" : p === "thumbnail.jpg" ? "缩略图" : "别的");
const GROUPS = ["清单", "公共表", "部件", "几何", "贴图", "工作台", "缩略图"];
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.length), Buffer.from(b.buffer, b.byteOffset, b.length)) === 0;

interface Roundtrip { blocks: number; blockDiffs: string[]; resaveSame: boolean; entries: readonly ZipEntryInfo[] }
/** 读回来：每个块解开再编码要逐字节一样（表的块用 encodeTablesBlock、几何的块用 encodeGeometryBlock）；整份不改、把工作台原样交回去再存一次也要一样。 */
async function roundtrip(bytes: Uint8Array): Promise<Roundtrip> {
  const zip = await ZipReader.open(memorySource(bytes), nodeZipCodec);
  const f = await ProjectFile.open(memorySource(bytes), { codec: nodeZipCodec, savedBy: SAVED_BY, devChecks: true });
  f.unlock();
  await f.loadAll();
  const blockDiffs: string[] = [];
  let blocks = 0;
  for (const b of f.blocks()) {
    const raw = await zip.read(b.path);
    let again: Uint8Array | null = null;
    if (b.kind === "common" || b.kind === "parts") again = encodeTablesBlock(f.doc.block(b.id)!, { what: b.path });
    else if (b.kind === "geometry") { const { header, tensors } = readSafetensors(raw); const t = new Map(tensors); t.delete("padding"); again = encodeGeometryBlock(t, header.meta); }
    else { if (!same(f.bytesOf(b.id), raw)) blockDiffs.push(`${b.path}：读出来的字节和文件里的不一样`); blocks++; continue; }
    blocks++;
    if (!same(again, raw)) blockDiffs.push(`${b.path}：解开再编码，字节不一样（${raw.length} → ${again.length}）`);
  }
  const workbench = new Map<string, Uint8Array | null>();
  for (const k of f.workbenchEntries()) workbench.set(k, await f.readEntry(k));
  const sink = memorySink();
  await f.save({ sink, workbench });
  return { blocks, blockDiffs, resaveSame: same(sink.bytes(), bytes), entries: zip.entries() };
}

interface Row { file: string; oldSize: number; oldImages: number; newSize?: number; groups?: Record<string, number>; ok: boolean; why?: string; defs?: number; parts?: number; orphans?: OrphanNote[]; objects?: number; skipped?: string }
const rows: Row[] = [];
let tankResult = "（没指定坦克）";
let maxPos = 0, maxMat = 0, maxPt = 0, sibGroups = 0, sibKept = 0, exObjects = 0, exPos = 0, exMat = 0, exPt = 0, exBad = 0;
const openNew = (b: Uint8Array): Promise<ProjectFile> => ProjectFile.open(memorySource(b), { codec: nodeZipCodec, savedBy: SAVED_BY, devChecks: true });

for (const file of fs.readdirSync(inDir).filter((f) => /\.(glb|catsup)$/i.test(f)).sort()) {
  await new Promise<void>((done) => setTimeout(done, 0));
  const stem = file.replace(/\.(glb|catsup)$/i, "");
  const src = new Uint8Array(fs.readFileSync(path.join(inDir, file)));
  const t0 = performance.now();
  const lines: string[] = [`# ${file} 的转换报告`, "", `> ${CONTRACT} · 转换工具 tools/convert-legacy · ${SAVED_BY} · ${TODAY}`, ""];
  const row: Row = { file, oldSize: src.length, oldImages: 0, ok: false };
  try {
    const { doc: d, minted } = readLegacy(src);
    row.oldImages = d.textures.reduce((a, t) => a + (t.content.kind === "image" ? t.content.bytes.length : t.content.kind === "layered" ? t.content.ora?.length ?? 0 : 0), 0) + (d.thumbnail?.bytes.length ?? 0) + d.references.files.reduce((a, f) => a + f.bytes.length, 0);
    const { bytes, notes, counts, orphans } = await convert(d, SAVED_BY);
    if (skip.has(file)) throw new Error("说好这一轮不转的一份却转成了（--skip 列着它）");
    row.defs = counts.definitions; row.parts = counts.parts; row.orphans = orphans;
    if (minted) notes.special.push(`老文件里有 ${minted} 个条目没写身份（definitions 7.0 之前存的），现行读法每次打开都现铸；这次按文件字节的 sha256 和铸的先后算出来，同一份文件转几次都一样（第六节「新铸的要能重现」）`);
    const rt = await roundtrip(bytes);
    const twice = (await convert(readLegacy(src).doc, SAVED_BY)).bytes;
    const sameTwice = same(bytes, twice);
    const v = await verify(d, bytes, notes.known);
    const ex = await compareExpansions(d, bytes, openNew);
    row.objects = ex.objects; exObjects += ex.objects; exPos = Math.max(exPos, ex.maxPositionM); exMat = Math.max(exMat, ex.maxMatrix); exPt = Math.max(exPt, ex.maxPointM); if (ex.diffs.length) exBad++;
    const ms = performance.now() - t0;
    maxPos = Math.max(maxPos, v.maxPositionErrorM); maxMat = Math.max(maxMat, v.maxMatrixError); maxPt = Math.max(maxPt, v.maxPointErrorM);
    sibGroups += v.siblingGroups; sibKept += v.siblingRowOrderKept;
    row.newSize = bytes.length; row.groups = {};
    for (const e of rt.entries) row.groups[groupOf(e.path)] = (row.groups[groupOf(e.path)] ?? 0) + e.compressedSize;
    row.ok = rt.blockDiffs.length === 0 && rt.resaveSame && sameTwice && v.diffs.length === 0 && v.custom.length === 0 && ex.diffs.length === 0;
    if (rt.blockDiffs.length) row.why = `解开再编码有 ${rt.blockDiffs.length} 个块不一样`;
    else if (!rt.resaveSame) row.why = "不改再存一次，字节不一样";
    else if (!sameTwice) row.why = "同一份老文件转两次，字节不一样";
    else if (v.custom.length) row.why = `名单里有 ${v.custom.length} 样人的东西`;
    else if (v.diffs.length) row.why = `和现行读法对不上 ${v.diffs.length} 处`;
    else if (ex.diffs.length) row.why = `展开对不上 ${ex.diffs.length} 处`;
    fs.writeFileSync(path.join(outDir, `${stem}.catsup`), bytes);
    if (file === tankName) tankResult = await checkTank(bytes);
    lines.push(...reportBody(src, d.definitions.length, notes, v, rt, sameTwice, bytes.length, ms, ex));
  } catch (e) {
    if (skip.has(file) && !(e as Error).message.startsWith("说好")) { row.skipped = (e as Error).message; row.ok = true; }
    else row.why = `转不了：${(e as Error).message}`;
    lines.push(`**${row.skipped ? "这一轮不转" : "转不了"}**：${(e as Error).message}`, "", "这一份没有新文件。");
  }
  rows.push(row);
  fs.writeFileSync(path.join(outDir, `${stem}.report.md`), lines.join("\n") + "\n");
  console.log(`${row.skipped ? "·" : row.ok ? "✓" : "✗"} ${file}  ${kb(row.oldSize)} → ${row.newSize === undefined ? "—" : kb(row.newSize)}${row.defs === undefined ? "" : `  定义 ${row.defs} 部件 ${row.parts} 孤儿 ${row.orphans!.length} 物体 ${row.objects}`}${row.why ? `  ${row.why}` : ""}${row.skipped ? `  这一轮不转：${row.skipped}` : ""}`);
}

function reportBody(src: Uint8Array, nDefs: number, notes: Notes, v: VerifyResult, rt: Roundtrip, sameTwice: boolean, size: number, ms: number, ex: ExpandCompare): string[] {
  const L: string[] = [];
  L.push(`- 老文件：${kb(src.length)}，${generatorOf(src)} 存的；定义 ${nDefs} 个`);
  L.push(`- 新文件：${kb(size)}（zip 里 ${rt.entries.length} 个条目、${rt.blocks} 个块）；转换 + 读回 + 核对用了 ${ms.toFixed(0)} ms`);
  L.push(`- 读回来：每个块解开再编码逐字节一样：${rt.blockDiffs.length ? `**${rt.blockDiffs.length} 个不一样**` : "是"}；整份不改再存一次逐字节一样：${rt.resaveSame ? "是" : "**否**"}；同一份老文件从头再转一遍逐字节一样：${sameTwice ? "是" : "**否**"}`);
  L.push(`- 数据层名单里人的东西（自定义属性块、不认识的条目和清单的键）：${v.custom.length ? `**${v.custom.join("、")}**` : "没有"}`);
  L.push(`- 和现行读法逐项比：比了 ${v.checks} 项，${v.diffs.length ? `**${v.diffs.length} 处对不上**` : "全对上"}；部件 ${v.known.parts ?? 0} 个，位置最大差 ${(v.maxPositionErrorM * 1e6).toFixed(3)} µm、旋转和缩放乘回矩阵最大差 ${v.maxMatrixError.toExponential(2)}；自由建模的点取整最大差 ${(v.maxPointErrorM * 1e6).toFixed(3)} µm`);
  L.push(`- 展开比内容：老文件展开 ${ex.objects} 个物体，${ex.diffs.length ? `**${ex.diffs.length} 处对不上**` : "路径、世界位置、几何内容全对上"}；世界位置最大差 ${(ex.maxPositionM * 1e6).toFixed(3)} µm、旋转缩放最大差 ${ex.maxMatrix.toExponential(2)}、几何的点最大差 ${(ex.maxPointM * 1e6).toFixed(3)} µm（比了 ${ex.shapesCompared} 份几何）`);
  if (v.siblingGroups) L.push(`- 有不止一个部件的定义 ${v.siblingGroups} 个，部件的行照老文件的先后写的有 ${v.siblingRowOrderKept} 个（第四稿没有放先后的列）`);
  L.push("");
  if (rt.blockDiffs.length) { L.push("## 解开再编码不一样的块", "", ...rt.blockDiffs.map((x) => `- ${x}`), ""); }
  if (v.diffs.length) { L.push("## 对不上的", "", ...v.diffs.map((x) => `- ${x}`), ""); }
  if (ex.diffs.length) { L.push("## 展开对不上的", "", ...ex.diffs.map((x) => `- ${x}`), ""); }
  L.push("## 转了什么", "", ...notes.converted.map((x) => `- ${x}`), "");
  L.push("## 没带过来的（逐项点名）", "", ...(notes.dropped.length ? notes.dropped.map((x) => `- ${x}`) : ["- 没有"]), "");
  L.push("## 这一份特有的事", "", ...(notes.special.length ? notes.special.map((x) => `- ${x}`) : ["- 没有"]), "");
  L.push("## 新文件里各占多少（压过之后）", "", "| 条目 | 存的 | 原大小 |", "|---|---:|---:|", ...rt.entries.map((e) => `| ${e.path} | ${kb(e.compressedSize)} | ${kb(e.size)} |`), "");
  return L;
}

/** 坦克（第四稿）：6 个定义；根带 scene、自成一块，种类硬表面、几何零行、绘图轴在定义那一行；部件 16 个都在根那一块；轮子被 12 个部件摆；炮塔这几样各被摆一次。 */
async function checkTank(bytes: Uint8Array): Promise<string> {
  const out: string[] = [];
  let bad = false;
  const ok = (c: boolean, s: string): void => { out.push(`${c ? "✓" : "✗"} ${s}`); if (!c) bad = true; };
  const f = await openNew(bytes);
  f.unlock(); await f.loadAll();
  const desk = JSON.parse(new TextDecoder().decode(await f.readEntry("workbench/desk.json"))) as { open_scene: string };
  const live = (t: { end: number; alive(r: number): boolean }): number[] => { const o: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) o.push(r); return o; };
  const C = f.table("common", "entity"), dt = f.table("common", "definition"), nt = f.table("common", "name");
  const nameOf = (g: string): string => { for (const r of live(nt)) if (C.guid(nt.col("entity")[r]) === g) return nt.text("text", r); return ""; };
  const defs = live(dt).map((r) => ({ g: C.guid(dt.col("entity")[r]), r }));
  ok(defs.length === 6, `定义 ${defs.length} 个（应该 6 个：根、车身、炮塔、舱门、炮管、轮子）`);
  const scenes = live(f.table("common", "scene")).map((r) => C.guid(f.table("common", "scene").col("entity")[r]));
  ok(scenes.length === 1 && scenes[0] === desk.open_scene, "只有根带 scene 的记号，打开时看的是它");
  const R = desk.open_scene, root = defs.find((x) => x.g === R);
  const pb = f.blocks().filter((b) => b.kind === "parts");
  ok(pb.length === 1 && pb[0].id === blockId("parts", R), "存部件的块只有根那一块");
  ok(!!root && dt.text("kind", root.r) === "brep", "根是硬表面");
  if (root) {
    const a = readSafetensors(f.bytesOf(blockId("geometry", R)));
    const rowsOf = (n: string): number => a.tensors.get(n)?.shape[0] ?? (a.header.meta[`omitted.${n}`] ? -1 : 0);
    ok(rowsOf("point.position") === 0 && rowsOf("edge.point") === 0 && rowsOf("face.plane") === 0, "根的几何零行（点、边、面都没有）");
    ok(!!dt.has("draw_frame")[root.r], "根的绘图轴写在定义那一行（draw_frame）");
  }
  const RB = blockId("parts", R), pe = f.table(RB, "entity"), pt = f.table(RB, "part");
  const parts = live(pt);
  ok(parts.length === 16, `部件 ${parts.length} 个（应该 16）`);
  const ofCount = new Map<string, number>();
  for (const r of parts) { const g = pe.guid(pt.col("of")[r]); ofCount.set(g, (ofCount.get(g) ?? 0) + 1); }
  const wheel = [...ofCount].find(([, n]) => n === 12);
  ok(!!wheel, `有一个定义被 12 个部件摆（轮子）：${wheel ? `「${nameOf(wheel[0])}」` : "没有"}`);
  const once = [...ofCount].filter(([, n]) => n === 1).map(([g]) => `「${nameOf(g)}」`);
  out.push(`  各被摆一次的定义：${once.join("、")}`);
  ok(once.length >= 4, `各被摆一次的定义 ${once.length} 个（炮塔、舱门、炮管、车身）`);
  return (bad ? "**有不对的**\n" : "全对\n") + out.join("\n");
}

// ---- 汇总 ----
const done = rows.filter((r) => !r.skipped);
const S: string[] = [`# ${CONTRACT}：真文件的转换汇总`, "", `> ${SAVED_BY} · ${TODAY} · 输入 ${inDir}`, ""];
S.push(`试了 ${rows.length} 份：转了 ${done.length} 份，${done.filter((r) => r.ok).length} 份全过（读回来逐块一样、不改再存一样、转两次一样、和现行读法全对上、名单里人的东西为零、展开对得上）；${done.filter((r) => !r.ok).length} 份没过。`, "");
for (const r of rows.filter((x) => x.skipped)) S.push(`- 这一轮不转：${r.file}——${r.skipped}`);
S.push("");
S.push(`全部部件里：位置最大差 ${(maxPos * 1e6).toFixed(3)} µm（容差 1 µm）；旋转和缩放乘回矩阵最大差 ${maxMat.toExponential(2)}（容差 1e-9）；自由建模的点取整最大差 ${(maxPt * 1e6).toFixed(3)} µm。`);
S.push(`展开比内容：两边各展开 ${exObjects} 个物体，${exBad ? `**${exBad} 份对不上**` : "全对上"}；世界位置最大差 ${(exPos * 1e6).toFixed(3)} µm、旋转缩放最大差 ${exMat.toExponential(2)}、几何的点最大差 ${(exPt * 1e6).toFixed(3)} µm。`);
S.push(`有不止一个部件的定义共 ${sibGroups} 个，部件的行照老文件的先后写的 ${sibKept} 个（第四稿没有放先后的列，读的人不该靠行的先后）。`, "");
S.push("## 每份几个定义、几个部件、几个孤儿", "", "| 文件 | 定义 | 部件 | 展开的物体 | 孤儿 |", "|---|---:|---:|---:|---|");
for (const r of done) S.push(`| ${r.file} | ${r.defs ?? "—"} | ${r.parts ?? "—"} | ${r.objects ?? "—"} | ${r.orphans === undefined ? "—" : r.orphans.length ? `${r.orphans.length}：${r.orphans.map((o) => `${o.kind}「${o.name || "没名字"}」`).join("、")}` : "0"} |`);
S.push("");
S.push("## 对比表（大小 = 压过之后存在 zip 里的；「老文件里的图」= 贴图 + 缩略图 + 参考窗字节，两边都是原样存）", "");
S.push(`| 文件 | 老文件 | 老文件里的图 | 新文件 | 新 / 老 | ${GROUPS.join(" | ")} | 结果 |`, `|---|---:|---:|---:|---:|${GROUPS.map(() => "---:").join("|")}|---|`);
for (const r of done) S.push(`| ${r.file} | ${kb(r.oldSize)} | ${kb(r.oldImages)} | ${r.newSize === undefined ? "—" : kb(r.newSize)} | ${r.newSize === undefined ? "—" : `${((100 * r.newSize) / r.oldSize).toFixed(0)}%`} | ${GROUPS.map((g) => (r.groups?.[g] ? kb(r.groups[g]) : "—")).join(" | ")} | ${r.ok ? "过" : r.why} |`);
const tot = (f: (r: Row) => number): number => done.reduce((a, r) => a + f(r), 0);
S.push(`| **合计** | ${kb(tot((r) => r.oldSize))} | ${kb(tot((r) => r.oldImages))} | ${kb(tot((r) => r.newSize ?? 0))} | | ${GROUPS.map((g) => kb(tot((r) => r.groups?.[g] ?? 0))).join(" | ")} | |`, "");
S.push("## 坦克", "", tankName ? `${tankName}：${tankResult}` : tankResult, "");
fs.writeFileSync(path.join(outDir, "summary.md"), S.join("\n") + "\n");
console.log(`\n坦克：${tankResult}`);
console.log(`位置最大差 ${(maxPos * 1e6).toFixed(3)} µm；矩阵最大差 ${maxMat.toExponential(2)}；点取整最大差 ${(maxPt * 1e6).toFixed(3)} µm；多部件的定义 ${sibGroups} 个、行序照旧 ${sibKept}`);
console.log(`展开：${exObjects} 个物体，${exBad} 份对不上；世界位置最大差 ${(exPos * 1e6).toFixed(3)} µm、旋转缩放 ${exMat.toExponential(2)}、几何的点 ${(exPt * 1e6).toFixed(3)} µm`);
if (rows.some((r) => !r.ok) || tankResult.startsWith("**")) process.exit(1);
