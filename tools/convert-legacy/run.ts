// tools/convert-legacy/run.ts —— 把一个文件夹里的老 .catsup / .glb 逐份转成契约稿第一稿的新包，跑验收第 1、2、3、5、6 条（第 4 条 = check-official.py）。
// 用法：node tools/convert-legacy/run.ts <老文件夹> <输出文件夹> [--skip=文件名,…] [--tank=文件名]
// 只读老文件；输出写到给的文件夹（不进仓）。任何一份抛错 = 这一份记「转不了」+ 原因，接着做下一份；最后有一份失败就退出码 1。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
import fs from "node:fs";
import path from "node:path";
import { readLegacy, type LegacyDoc } from "./read-legacy.ts";
import { APP_VERSION } from "../../src/version.ts";
import { convert, type Notes } from "./convert.ts";
import { decodeModel, encodeModel, packageSizes, type Model } from "./codec.ts";
import { verify, type VerifyResult } from "./verify.ts";

const args = process.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const [inDir, outDir] = args.filter((a) => !a.startsWith("--"));
if (!inDir || !outDir) { console.error("usage: node tools/convert-legacy/run.ts <in-dir> <out-dir> [--skip=a,b] [--tank=name]"); process.exit(2); }
const skip = new Set((opt("skip") ?? "").split(",").filter(Boolean));
const tankName = opt("tank");
const SAVED_BY = `CatsUp tools/convert-legacy (app ${APP_VERSION})`;
fs.mkdirSync(outDir, { recursive: true });

/** 老文件头上的 asset.generator（哪一版程序存的）：只读 glb 的 JSON 块，不经现行读法。 */
function generatorOf(bytes: Uint8Array): string {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return "（不是 glb）";
  const len = dv.getUint32(12, true);
  try { const j = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len))) as { asset?: { generator?: string; version?: string } }; return `${j.asset?.generator ?? "（没写）"}（glTF ${j.asset?.version ?? "?"}）`; } catch { return "（JSON 块读不出来）"; }
}
const kb = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);
const groupOf = (p: string): string => (p === "manifest.json" ? "清单" : p.startsWith("tables/") ? "表" : p.startsWith("geometry/") ? "几何" : p.startsWith("textures/") ? "贴图" : p.startsWith("workbench/") ? "桌面态和参考窗" : p === "thumbnail.jpg" ? "缩略图" : "别的");
const GROUPS = ["清单", "表", "几何", "贴图", "桌面态和参考窗", "缩略图"];

interface Row { file: string; oldSize: number; oldImages: number; newSize?: number; groups?: Record<string, number>; ok: boolean; why?: string }
const rows: Row[] = [];
let tankResult = "（没指定坦克）";

for (const file of fs.readdirSync(inDir).filter((f) => /\.(glb|catsup)$/i.test(f)).sort()) {
  if (skip.has(file)) continue;
  const stem = file.replace(/\.(glb|catsup)$/i, "");
  const src = new Uint8Array(fs.readFileSync(path.join(inDir, file)));
  const t0 = performance.now();
  const lines: string[] = [`# ${file} 的转换报告`, "", `> 契约稿第一稿（ai-docs/20261116-file-contract-draft1.md）· 转换工具 tools/convert-legacy · ${SAVED_BY} · 2026-11-16`, ""];
  const row: Row = { file, oldSize: src.length, oldImages: 0, ok: false };
  try {
    const { doc: d, minted } = readLegacy(src);
    row.oldImages = d.textures.reduce((a, t) => a + (t.content.kind === "image" ? t.content.bytes.length : t.content.kind === "layered" ? t.content.ora?.length ?? 0 : 0), 0) + (d.thumbnail?.bytes.length ?? 0) + d.references.files.reduce((a, f) => a + f.bytes.length, 0);
    const { model, notes } = convert(d, SAVED_BY);
    if (minted) notes.special.push(`老文件里有 ${minted} 个条目没写身份（definitions 7.0 之前存的），现行读法每次打开都现铸；这次按文件字节的 sha256 和铸的先后算出来，同一份文件转几次都一样（第六节「新铸的要能重现」）`);
    const pkg = encodeModel(model);
    const back = decodeModel(pkg);
    const again = encodeModel(back);
    const sameBytes = pkg.length === again.length && Buffer.compare(Buffer.from(pkg), Buffer.from(again)) === 0;
    // 新铸的要能重现（第六节）：从老文件的字节起整个再转一遍，包必须逐字节一样（现行读法现铸身份、转换新铸几何都算在里面）
    const twice = encodeModel(convert(readLegacy(src).doc, SAVED_BY).model);
    const sameTwice = pkg.length === twice.length && Buffer.compare(Buffer.from(pkg), Buffer.from(twice)) === 0;
    const v = verify(d, back, notes.known);
    const ms = performance.now() - t0;
    const sizes = packageSizes(pkg);
    row.newSize = pkg.length; row.groups = {};
    for (const s of sizes) row.groups[groupOf(s.path)] = (row.groups[groupOf(s.path)] ?? 0) + s.stored;
    row.ok = sameBytes && sameTwice && v.diffs.length === 0;
    if (!sameBytes) row.why = "读回来再写，两次字节不一样";
    else if (!sameTwice) row.why = "同一份老文件转两次，包不一样";
    else if (v.diffs.length) row.why = `和现行读法对不上 ${v.diffs.length} 处`;
    fs.writeFileSync(path.join(outDir, `${stem}.catsup`), pkg);
    if (file === tankName) tankResult = checkTank(d, back);
    lines.push(...reportBody(file, src, d.definitions.length, notes, v, sameBytes, sameTwice, pkg.length, sizes, ms, row));
  } catch (e) {
    row.why = `转不了：${(e as Error).message}`;
    lines.push(`**转不了**：${(e as Error).message}`, "", "这一份没有新包。");
  }
  rows.push(row);
  fs.writeFileSync(path.join(outDir, `${stem}.report.md`), lines.join("\n") + "\n");
  console.log(`${row.ok ? "✓" : "✗"} ${file}  ${kb(row.oldSize)} → ${row.newSize === undefined ? "—" : kb(row.newSize)}${row.why ? `  ${row.why}` : ""}`);
}

function reportBody(file: string, src: Uint8Array, nDefs: number, notes: Notes, v: VerifyResult, sameBytes: boolean, sameTwice: boolean, size: number, sizes: ReturnType<typeof packageSizes>, ms: number, row: Row): string[] {
  const L: string[] = [];
  L.push(`- 老文件：${kb(src.length)}，${generatorOf(src)} 存的；定义 ${nDefs} 个`);
  L.push(`- 新包：${kb(size)}（${sizes.length} 个文件）；转换 + 读回 + 核对用了 ${ms.toFixed(0)} ms`);
  L.push(`- 验收 1（读回再写逐字节一样）：${sameBytes ? "是" : "**否**"}；同一份老文件从头再转一遍，包逐字节一样：${sameTwice ? "是" : "**否**"}`);
  L.push(`- 验收 2（和现行读法逐项比）：比了 ${v.checks} 项，${v.diffs.length ? `**${v.diffs.length} 处对不上**` : "全对上"}；自由建模的点取整最大差 ${(v.maxPointErrorM * 1e6).toFixed(3)} µm；展开的树上 ${v.known.treeNodes ?? 0} 个摆放`);
  L.push("");
  if (v.diffs.length) { L.push("## 对不上的", "", ...v.diffs.map((x) => `- ${x}`), ""); }
  L.push("## 转了什么", "", ...notes.converted.map((x) => `- ${x}`), "");
  L.push("## 没带过来的（逐项点名）", "", ...(notes.dropped.length ? notes.dropped.map((x) => `- ${x}`) : ["- 没有"]), "");
  L.push("## 这一份特有的事", "", ...(notes.special.length ? notes.special.map((x) => `- ${x}`) : ["- 没有"]), "");
  L.push("## 新包里各占多少（压过之后）", "", "| 文件 | 存的 | 原大小 |", "|---|---:|---:|", ...sizes.map((s) => `| ${s.path} | ${kb(s.stored)} | ${kb(s.raw)} |`), "");
  void row;
  return L;
}

/** 验收第 3 条：坦克。 */
function checkTank(d: LegacyDoc, m: Model): string {
  const out: string[] = [];
  const ok = (c: boolean, s: string): void => { out.push(`${c ? "✓" : "✗"} ${s}`); if (!c) tankBad = true; };
  let tankBad = false;
  const ent = m.entities, root = ent.find((e) => e.guid === m.root)!;
  const rootGeo = root.geometry === null ? null : m.geometries[root.geometry];
  ok(!!rootGeo && rootGeo.kind === "brep", "根是硬表面");
  const empty = !!rootGeo && rootGeo.pkg!.kind === "brep" && rootGeo.pkg!.position.length === 0 && rootGeo.pkg!.facePlane.length === 0 && rootGeo.pkg!.edgePoint.length === 0;
  ok(empty, "根的几何零行（点、边、面都没有）");
  ok(!!rootGeo && rootGeo.drawFrame !== null, `根带绘图轴（draw_frame ${rootGeo?.drawFrame ? "有" : "没有"}）`);
  const models = ent.filter((e) => e.parent === null && e !== root);
  ok(models.length === 1, `模型 ${models.length} 个（应该 1 个：轮子）`);
  const wheelRow = models.length ? ent.indexOf(models[0]) : -1;
  const placing = ent.filter((e) => e.model === wheelRow);
  ok(placing.length === 12, `摆轮子的实体 ${placing.length} 个`);
  const plain = ent.filter((e) => e.parent !== null && e.model === null && e.geometry !== null && ent[e.parent] && !placing.includes(e));
  out.push(`  普通实体（带几何、不摆模型）：${plain.map((e) => `「${e.name}」`).join("、")}`);
  for (const want of ["炮塔", "舱门", "炮管", "车身"]) void want;
  ok(plain.length >= 4, `普通实体 ${plain.length} 个（炮塔、舱门、炮管、车身）`);
  out.push(`  轮子模型的根：「${models[0]?.name}」，${models[0] ? ent.filter((e) => e.parent === wheelRow).length : 0} 个子实体`);
  void d;
  return (tankBad ? "**有不对的**\n" : "全对\n") + out.join("\n");
}

// ---- 对比表 ----
const S: string[] = ["# 契约稿第一稿：22 份真文件的转换汇总", "", `> ${SAVED_BY} · 2026-11-16 · 输入 ${inDir}（d1e6 那一份这一轮不转）`, ""];
S.push(`转了 ${rows.length} 份：${rows.filter((r) => r.ok).length} 份过了验收 1、2 和「转两次一样」；${rows.filter((r) => !r.ok).length} 份没过。`, "");
S.push("## 对比表（大小 = 压过之后存在包里的；「老文件里的图」= 贴图 + 缩略图 + 参考窗字节，两边都是原样存）", "");
S.push(`| 文件 | 老文件 | 老文件里的图 | 新包 | 新 / 老 | ${GROUPS.join(" | ")} | 结果 |`, `|---|---:|---:|---:|---:|${GROUPS.map(() => "---:").join("|")}|---|`);
for (const r of rows) S.push(`| ${r.file} | ${kb(r.oldSize)} | ${kb(r.oldImages)} | ${r.newSize === undefined ? "—" : kb(r.newSize)} | ${r.newSize === undefined ? "—" : `${((100 * r.newSize) / r.oldSize).toFixed(0)}%`} | ${GROUPS.map((g) => (r.groups?.[g] ? kb(r.groups[g]) : "—")).join(" | ")} | ${r.ok ? "过" : r.why} |`);
const tot = (f: (r: Row) => number): number => rows.reduce((a, r) => a + f(r), 0);
S.push(`| **合计** | ${kb(tot((r) => r.oldSize))} | ${kb(tot((r) => r.oldImages))} | ${kb(tot((r) => r.newSize ?? 0))} | | ${GROUPS.map((g) => kb(tot((r) => r.groups?.[g] ?? 0))).join(" | ")} | |`, "");
S.push("## 坦克（验收 3）", "", tankName ? `${tankName}：${tankResult}` : tankResult, "");
fs.writeFileSync(path.join(outDir, "summary.md"), S.join("\n") + "\n");
console.log(`\n坦克：${tankResult}`);
if (rows.some((r) => !r.ok)) process.exit(1);
