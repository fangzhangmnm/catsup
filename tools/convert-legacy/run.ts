// tools/convert-legacy/run.ts —— 把一个文件夹里的老 .catsup / .glb 逐份转成契约第三稿的工程文件，跑施工单第十六节第 3 条的验收。
// 用法：node tools/convert-legacy/run.ts <老文件夹> <输出文件夹> [--skip=文件名,…] [--tank=文件名]
// 只读老文件；输出写到给的文件夹（不进仓）。任何一份抛错 = 这一份记「转不了」+ 原因，接着做下一份；最后有一份失败就退出码 1。
// 每一份查：① 新库读回来、每个块解开再编码逐字节一样，整份不改再存一次逐字节一样；② 同一份老文件从头再转一遍逐字节一样；
//   ③ verify.ts 和现行读法逐项比；④ 数据层名单里人的东西为零（第三十七节）。官方库读每一份 = check-official.py（另跑）。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
// 第二段丙（2026-11-17，Claude Opus 5.5，Catsup小弟）：整份改写——转换、读回、存盘全走 lib/file-format + lib/binary-layout，工具自己不读写。
import fs from "node:fs";
import path from "node:path";
import { readLegacy } from "./read-legacy.ts";
import { APP_VERSION } from "../../src/version.ts";
import { convert, type Notes } from "./convert.ts";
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
const CONTRACT = "契约第三稿（ai-docs/20261117-file-contract-draft3.md）";
fs.mkdirSync(outDir, { recursive: true });

/** 老文件头上的 asset.generator（哪一版程序存的）：只读 glb 的 JSON 块，不经现行读法。 */
function generatorOf(bytes: Uint8Array): string {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return "（不是 glb）";
  const len = dv.getUint32(12, true);
  try { const j = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len))) as { asset?: { generator?: string; version?: string } }; return `${j.asset?.generator ?? "（没写）"}（glTF ${j.asset?.version ?? "?"}）`; } catch { return "（JSON 块读不出来）"; }
}
const kb = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);
const groupOf = (p: string): string => (p === "manifest.json" ? "清单" : p === "workpiece/common.safetensors" ? "公共表" : p.startsWith("workpiece/trees/") ? "树" : p.startsWith("workpiece/geometry/") ? "几何" : p.startsWith("workpiece/textures/") ? "贴图" : p.startsWith("workbench/") ? "工作台" : p === "thumbnail.jpg" ? "缩略图" : "别的");
const GROUPS = ["清单", "公共表", "树", "几何", "贴图", "工作台", "缩略图"];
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
    if (b.kind === "common" || b.kind === "tree") again = encodeTablesBlock(f.doc.block(b.id)!, { what: b.path });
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

interface Row { file: string; oldSize: number; oldImages: number; newSize?: number; groups?: Record<string, number>; ok: boolean; why?: string }
const rows: Row[] = [];
let tankResult = "（没指定坦克）";
let maxPos = 0, maxMat = 0, maxPt = 0, sibGroups = 0, sibKept = 0;

for (const file of fs.readdirSync(inDir).filter((f) => /\.(glb|catsup)$/i.test(f)).sort()) {
  if (skip.has(file)) continue;
  const stem = file.replace(/\.(glb|catsup)$/i, "");
  const src = new Uint8Array(fs.readFileSync(path.join(inDir, file)));
  const t0 = performance.now();
  const lines: string[] = [`# ${file} 的转换报告`, "", `> ${CONTRACT} · 转换工具 tools/convert-legacy · ${SAVED_BY} · 2026-11-17`, ""];
  const row: Row = { file, oldSize: src.length, oldImages: 0, ok: false };
  try {
    const { doc: d, minted } = readLegacy(src);
    row.oldImages = d.textures.reduce((a, t) => a + (t.content.kind === "image" ? t.content.bytes.length : t.content.kind === "layered" ? t.content.ora?.length ?? 0 : 0), 0) + (d.thumbnail?.bytes.length ?? 0) + d.references.files.reduce((a, f) => a + f.bytes.length, 0);
    const { bytes, notes } = await convert(d, SAVED_BY);
    if (minted) notes.special.push(`老文件里有 ${minted} 个条目没写身份（definitions 7.0 之前存的），现行读法每次打开都现铸；这次按文件字节的 sha256 和铸的先后算出来，同一份文件转几次都一样（第六节「新铸的要能重现」）`);
    const rt = await roundtrip(bytes);
    const twice = (await convert(readLegacy(src).doc, SAVED_BY)).bytes;
    const sameTwice = same(bytes, twice);
    const v = await verify(d, bytes, notes.known);
    const ms = performance.now() - t0;
    maxPos = Math.max(maxPos, v.maxPositionErrorM); maxMat = Math.max(maxMat, v.maxMatrixError); maxPt = Math.max(maxPt, v.maxPointErrorM);
    sibGroups += v.siblingGroups; sibKept += v.siblingRowOrderKept;
    row.newSize = bytes.length; row.groups = {};
    for (const e of rt.entries) row.groups[groupOf(e.path)] = (row.groups[groupOf(e.path)] ?? 0) + e.compressedSize;
    row.ok = rt.blockDiffs.length === 0 && rt.resaveSame && sameTwice && v.diffs.length === 0 && v.custom.length === 0;
    if (rt.blockDiffs.length) row.why = `解开再编码有 ${rt.blockDiffs.length} 个块不一样`;
    else if (!rt.resaveSame) row.why = "不改再存一次，字节不一样";
    else if (!sameTwice) row.why = "同一份老文件转两次，字节不一样";
    else if (v.custom.length) row.why = `名单里有 ${v.custom.length} 样人的东西`;
    else if (v.diffs.length) row.why = `和现行读法对不上 ${v.diffs.length} 处`;
    fs.writeFileSync(path.join(outDir, `${stem}.catsup`), bytes);
    if (file === tankName) tankResult = await checkTank(bytes);
    lines.push(...reportBody(src, d.definitions.length, notes, v, rt, sameTwice, bytes.length, ms));
  } catch (e) {
    row.why = `转不了：${(e as Error).message}`;
    lines.push(`**转不了**：${(e as Error).message}`, "", "这一份没有新文件。");
  }
  rows.push(row);
  fs.writeFileSync(path.join(outDir, `${stem}.report.md`), lines.join("\n") + "\n");
  console.log(`${row.ok ? "✓" : "✗"} ${file}  ${kb(row.oldSize)} → ${row.newSize === undefined ? "—" : kb(row.newSize)}${row.why ? `  ${row.why}` : ""}`);
}

function reportBody(src: Uint8Array, nDefs: number, notes: Notes, v: VerifyResult, rt: Roundtrip, sameTwice: boolean, size: number, ms: number): string[] {
  const L: string[] = [];
  L.push(`- 老文件：${kb(src.length)}，${generatorOf(src)} 存的；定义 ${nDefs} 个`);
  L.push(`- 新文件：${kb(size)}（zip 里 ${rt.entries.length} 个条目、${rt.blocks} 个块）；转换 + 读回 + 核对用了 ${ms.toFixed(0)} ms`);
  L.push(`- 读回来：每个块解开再编码逐字节一样：${rt.blockDiffs.length ? `**${rt.blockDiffs.length} 个不一样**` : "是"}；整份不改再存一次逐字节一样：${rt.resaveSame ? "是" : "**否**"}；同一份老文件从头再转一遍逐字节一样：${sameTwice ? "是" : "**否**"}`);
  L.push(`- 数据层名单里人的东西（自定义属性块、不认识的条目和清单的键）：${v.custom.length ? `**${v.custom.join("、")}**` : "没有"}`);
  L.push(`- 和现行读法逐项比：比了 ${v.checks} 项，${v.diffs.length ? `**${v.diffs.length} 处对不上**` : "全对上"}；摆放 ${v.known.treeNodes ?? 0} 个，位置最大差 ${(v.maxPositionErrorM * 1e6).toFixed(3)} µm、旋转和缩放乘回矩阵最大差 ${v.maxMatrixError.toExponential(2)}；自由建模的点取整最大差 ${(v.maxPointErrorM * 1e6).toFixed(3)} µm`);
  if (v.siblingGroups) L.push(`- 有不止一个孩子的地方 ${v.siblingGroups} 处，行的先后照老文件的先后写的有 ${v.siblingRowOrderKept} 处（第三稿没有放先后的列）`);
  L.push("");
  if (rt.blockDiffs.length) { L.push("## 解开再编码不一样的块", "", ...rt.blockDiffs.map((x) => `- ${x}`), ""); }
  if (v.diffs.length) { L.push("## 对不上的", "", ...v.diffs.map((x) => `- ${x}`), ""); }
  L.push("## 转了什么", "", ...notes.converted.map((x) => `- ${x}`), "");
  L.push("## 没带过来的（逐项点名）", "", ...(notes.dropped.length ? notes.dropped.map((x) => `- ${x}`) : ["- 没有"]), "");
  L.push("## 这一份特有的事", "", ...(notes.special.length ? notes.special.map((x) => `- ${x}`) : ["- 没有"]), "");
  L.push("## 新文件里各占多少（压过之后）", "", "| 条目 | 存的 | 原大小 |", "|---|---:|---:|", ...rt.entries.map((e) => `| ${e.path} | ${kb(e.compressedSize)} | ${kb(e.size)} |`), "");
  return L;
}

/** 坦克：根是一棵树（场景 + 最上面的物体用一份零行、带绘图轴的硬表面几何）；轮子摆了 12 份 = 一棵树 + 12 个摆树的物体；炮塔这几样只摆一次 = 普通物体。 */
async function checkTank(bytes: Uint8Array): Promise<string> {
  const out: string[] = [];
  let bad = false;
  const ok = (c: boolean, s: string): void => { out.push(`${c ? "✓" : "✗"} ${s}`); if (!c) bad = true; };
  const f = await ProjectFile.open(memorySource(bytes), { codec: nodeZipCodec, savedBy: SAVED_BY, devChecks: true });
  f.unlock(); await f.loadAll();
  const desk = JSON.parse(new TextDecoder().decode(await f.readEntry("workbench/desk.json"))) as { open_scene: string };
  const trees = f.blocks().filter((b) => b.kind === "tree").map((b) => b.id);
  ok(trees.length === 2, `树 ${trees.length} 棵（应该 2 棵：根、轮子）`);
  ok(trees.includes(blockId("tree", desk.open_scene)), "打开时看的是根那棵树");
  const C = f.table("common", "entity"), geo = f.table("common", "geometry"), names = f.table("common", "name");
  const nameOf = (block: BlockId, e: number): string => { const t = f.table(block, "name"); for (let r = 0; r < t.end; r++) if (t.alive(r) && t.col("entity")[r] === e) return t.text("text", r); return ""; };
  void names;
  const R = desk.open_scene, RB = blockId("tree", R);
  const ent = f.table(RB, "entity"), par = f.table(RB, "parent"), ug = f.table(RB, "use_geometry"), pt = f.table(RB, "place_tree");
  const rowOf = (g: string): number => { for (let r = 0; r < ent.end; r++) if (ent.alive(r) && ent.guid(r) === g) return r; return -1; };
  const sceneRow = rowOf(R);
  let top = -1;
  for (let r = 0; r < par.end; r++) if (par.alive(r) && par.col("parent")[r] === sceneRow) top = par.col("entity")[r];
  let topGeo: string | null = null;
  for (let r = 0; r < ug.end; r++) if (ug.alive(r) && ug.col("entity")[r] === top) topGeo = ent.guid(ug.col("geometry")[r]);
  let gr = -1;
  for (let r = 0; r < geo.end; r++) if (geo.alive(r) && C.guid(geo.col("entity")[r]) === topGeo) gr = r;
  ok(gr >= 0 && geo.text("kind", gr) === "brep", "根最上面的物体用的是硬表面几何");
  if (gr >= 0) {
    const a = readSafetensors(f.bytesOf(blockId("geometry", topGeo!)));
    const rowsOf = (n: string): number => a.tensors.get(n)?.shape[0] ?? (a.header.meta[`omitted.${n}`] ? -1 : 0);
    ok(rowsOf("point.position") === 0 && rowsOf("edge.point") === 0 && rowsOf("face.plane") === 0, "那份几何零行（点、边、面都没有）");
    ok(!!geo.has("draw_frame")[gr], "那份几何带绘图轴（draw_frame）");
  }
  let placing = 0;
  for (let r = 0; r < pt.end; r++) if (pt.alive(r)) placing++;
  ok(placing === 12, `摆轮子那棵树的物体 ${placing} 个（应该 12）`);
  const plain: string[] = [];
  for (let r = 0; r < ug.end; r++) if (ug.alive(r) && ug.col("entity")[r] !== top) plain.push(`「${nameOf(RB, ug.col("entity")[r])}」`);
  out.push(`  根那棵树里带几何的普通物体：${plain.join("、")}`);
  ok(plain.length >= 4, `普通物体 ${plain.length} 个（炮塔、舱门、炮管、车身）`);
  const wheel = trees.find((t) => t !== RB);
  if (wheel) { const we = f.table(wheel, "entity"); let n = 0; for (let r = 0; r < we.end; r++) if (we.alive(r) && we.col("absent")[r] === 0) n++; out.push(`  轮子那棵树：${n} 个物体（含最上面那个）`); }
  return (bad ? "**有不对的**\n" : "全对\n") + out.join("\n");
}

// ---- 汇总 ----
const S: string[] = [`# ${CONTRACT}：22 份真文件的转换汇总`, "", `> ${SAVED_BY} · 2026-11-17 · 输入 ${inDir}（有组的那一份这一轮不转）`, ""];
S.push(`转了 ${rows.length} 份：${rows.filter((r) => r.ok).length} 份全过（读回来逐块一样、不改再存一样、转两次一样、和现行读法全对上、名单里人的东西为零）；${rows.filter((r) => !r.ok).length} 份没过。`, "");
S.push(`全部摆放里：位置最大差 ${(maxPos * 1e6).toFixed(3)} µm（容差 1 µm）；旋转和缩放乘回矩阵最大差 ${maxMat.toExponential(2)}（容差 1e-9）；自由建模的点取整最大差 ${(maxPt * 1e6).toFixed(3)} µm。`);
S.push(`有不止一个孩子的地方共 ${sibGroups} 处，行的先后照老文件写的 ${sibKept} 处（第三稿没有放先后的列，读的人不该靠行的先后）。`, "");
S.push("## 对比表（大小 = 压过之后存在 zip 里的；「老文件里的图」= 贴图 + 缩略图 + 参考窗字节，两边都是原样存）", "");
S.push(`| 文件 | 老文件 | 老文件里的图 | 新文件 | 新 / 老 | ${GROUPS.join(" | ")} | 结果 |`, `|---|---:|---:|---:|---:|${GROUPS.map(() => "---:").join("|")}|---|`);
for (const r of rows) S.push(`| ${r.file} | ${kb(r.oldSize)} | ${kb(r.oldImages)} | ${r.newSize === undefined ? "—" : kb(r.newSize)} | ${r.newSize === undefined ? "—" : `${((100 * r.newSize) / r.oldSize).toFixed(0)}%`} | ${GROUPS.map((g) => (r.groups?.[g] ? kb(r.groups[g]) : "—")).join(" | ")} | ${r.ok ? "过" : r.why} |`);
const tot = (f: (r: Row) => number): number => rows.reduce((a, r) => a + f(r), 0);
S.push(`| **合计** | ${kb(tot((r) => r.oldSize))} | ${kb(tot((r) => r.oldImages))} | ${kb(tot((r) => r.newSize ?? 0))} | | ${GROUPS.map((g) => kb(tot((r) => r.groups?.[g] ?? 0))).join(" | ")} | |`, "");
S.push("## 坦克", "", tankName ? `${tankName}：${tankResult}` : tankResult, "");
fs.writeFileSync(path.join(outDir, "summary.md"), S.join("\n") + "\n");
console.log(`\n坦克：${tankResult}`);
console.log(`位置最大差 ${(maxPos * 1e6).toFixed(3)} µm；矩阵最大差 ${maxMat.toExponential(2)}；点取整最大差 ${(maxPt * 1e6).toFixed(3)} µm；多孩子 ${sibGroups} 处、行序照旧 ${sibKept}`);
if (rows.some((r) => !r.ok)) process.exit(1);
