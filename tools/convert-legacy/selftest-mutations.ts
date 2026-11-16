// tools/convert-legacy/selftest-mutations.ts —— 对抗自测：核对（verify.ts）和读回（codec.ts）抓不抓得到故意改坏的地方。
// 用法：node tools/convert-legacy/selftest-mutations.ts <老文件夹> [--skip=文件名,…]
// 每一条：挑一份用得上的老文件 → 转换 → 写成包 → 读回 → 故意改坏一处 → verify 必须报出不一样；
// 包层面的几条：直接改包的字节（翻一个字节、多塞一个不认识的文件、图片改成压过的），读回必须抛错。
// 一条都没抓到 = 退出码 1。某一条在给的文件里找不到能改的东西 = 跳过、照实报。
// 只读老文件，不写任何东西。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单；由临时目录里的两份对抗脚本合成）
import fs from "node:fs";
import path from "node:path";
import { readLegacy, type LegacyDoc } from "./read-legacy.ts";
import { convert } from "./convert.ts";
import { decodeModel, encodeModel, type Model } from "./codec.ts";
import { verify } from "./verify.ts";
import { readZip, writeZip } from "./zip.ts";

const args = process.argv.slice(2);
const inDir = args.find((a) => !a.startsWith("--"));
if (!inDir) { console.error("usage: node tools/convert-legacy/selftest-mutations.ts <in-dir> [--skip=a,b]"); process.exit(2); }
const skip = new Set((args.find((a) => a.startsWith("--skip="))?.slice(7) ?? "").split(",").filter(Boolean));
const files = fs.readdirSync(inDir).filter((f) => /\.(glb|catsup)$/i.test(f) && !skip.has(f)).sort();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
/** 一条改坏：返回 false = 这一份里没有能改的东西。 */
type Mutation = [what: string, mutate: (m: Any) => boolean];

const MODEL_CASES: Mutation[] = [
  ["摆模型的实体挪 1e-9 m", (m) => { const e = m.entities.find((e: Any) => e.model !== null); if (!e) return false; e.transform = [...e.transform]; e.transform[3] += 1e-9; return true; }],
  ["两个兄弟换顺序", (m) => {
    const byParent = new Map<number, number[]>();
    m.entities.forEach((e: Any, i: number) => { if (e.parent !== null) byParent.set(e.parent, [...(byParent.get(e.parent) ?? []), i]); });
    const kids = [...byParent.values()].find((k) => k.length >= 2); if (!kids) return false;
    const [a, b] = [m.entities[kids[0]], m.entities[kids[1]]]; const t = { ...a };
    Object.assign(a, { ...b, parent: a.parent }); Object.assign(b, { ...t, parent: b.parent }); return true;
  }],
  ["实体改名", (m) => { const e = m.entities.find((e: Any) => e.parent !== null); if (!e) return false; e.name += "x"; return true; }],
  ["实体的层改掉", (m) => { const e = m.entities.find((e: Any) => e.layer !== null); if (e) { e.layer = null; return true; } if (!m.layers.length) return false; const f = m.entities.find((e: Any) => e.parent !== null); if (!f) return false; f.layer = 0; return true; }],
  ["锁翻", (m) => { const e = m.entities[m.entities.length - 1]; e.locked = !e.locked; return true; }],
  ["场景根的藏翻", (m) => { const e = m.entities.find((e: Any) => e.guid === m.root); e.hidden = !e.hidden; return true; }],
  ["摆模型的实体改成普通实体", (m) => { const e = m.entities.find((e: Any) => e.model !== null); if (!e) return false; e.geometry = m.entities[e.model].geometry; e.model = null; return true; }],
  ["硬表面点挪 1 µm", (m) => { const g = m.geometries.find((g: Any) => g.kind === "brep" && g.pkg.position.length); if (!g) return false; g.pkg.position[0] += 1; return true; }],
  ["硬表面边标记翻一个", (m) => { for (const g of m.geometries) if (g.kind === "brep" && g.pkg.edgePoint.length) { const k = Object.keys(g.pkg.marks)[0] ?? "soft"; const col = g.pkg.marks[k] ?? new Uint8Array(g.pkg.edgePoint.length / 2); col[0] ^= 1; g.pkg.marks[k] = col; return true; } return false; }],
  ["曲线半径改最后一位", (m) => { for (const g of m.geometries) if (g.kind === "brep" && g.pkg.curves.has.some((x: number) => x)) { const i = g.pkg.curves.has.indexOf(1); g.pkg.curves.radius[i] = g.pkg.curves.radius[i] * (1 + 2 ** -52); return true; } return false; }],
  ["硬表面面一侧的材质换", (m) => { const g = m.geometries.find((g: Any) => g.kind === "brep" && g.pkg.material && g.pkg.material.has.some((x: number) => x)); if (!g) return false; const i = g.pkg.material.has.indexOf(1); g.pkg.material.has[i ^ 1] = g.pkg.material.has[i ^ 1] ? 0 : 1; g.pkg.material.index[i ^ 1] = 0; return true; }],
  ["硬表面藏面翻", (m) => { const g = m.geometries.find((g: Any) => g.kind === "brep" && g.pkg.facePlane.length); if (!g) return false; g.pkg.hidePoly = g.pkg.hidePoly ?? new Uint8Array(g.pkg.facePlane.length); g.pkg.hidePoly[0] ^= 1; return true; }],
  ["硬表面面换平面", (m) => { const g = m.geometries.find((g: Any) => g.kind === "brep" && g.pkg.planeOffset.length > 1); if (!g) return false; g.pkg.facePlane[0] = (g.pkg.facePlane[0] + 1) % g.pkg.planeOffset.length; return true; }],
  ["硬表面第一圈换起点", (m) => { const g = m.geometries.find((g: Any) => g.kind === "brep" && g.pkg.loopCornerEnd.length); if (!g) return false; const c = g.pkg.cornerPoint; const e = g.pkg.loopCornerEnd[0]; const t = c[0]; for (let i = 0; i < e - 1; i++) c[i] = c[i + 1]; c[e - 1] = t; return true; }],
  ["网格体点挪 2 µm", (m) => { const g = m.geometries.find((g: Any) => g.kind === "mesh" && g.pkg.position.length); if (!g) return false; g.pkg.position[0] += 2; return true; }],
  ["网格体边标记翻（最后一条边）", (m) => { const g = m.geometries.find((g: Any) => g.kind === "mesh" && g.pkg.position.length); if (!g) return false; const col = g.pkg.marks.soft ?? new Uint8Array(g.pkg.edgePoint.length / 2); col[col.length - 1] ^= 1; g.pkg.marks.soft = col; return true; }],
  ["网格体边少一条", (m) => { const g = m.geometries.find((g: Any) => g.kind === "mesh" && g.pkg.position.length); if (!g) return false; const n = g.pkg.edgePoint.length / 2; g.pkg.edgePoint = g.pkg.edgePoint.slice(0, 2 * (n - 1)); for (const k of Object.keys(g.pkg.marks)) g.pkg.marks[k] = g.pkg.marks[k].slice(0, n - 1); return true; }],
  ["网格体面的材质：有的改成没有", (m) => { const g = m.geometries.find((g: Any) => g.kind === "mesh" && g.pkg.material && g.pkg.material.has.some((x: number) => x)); if (!g) return false; const i = g.pkg.material.has.indexOf(1); g.pkg.material.has[i] = 0; g.pkg.material.index[i] = 0; return true; }],
  ["网格体面的材质：槽表里两个换位", (m) => { const g = m.geometries.find((g: Any) => g.kind === "mesh" && g.pkg.material?.slots.length > 1); if (!g) return false; g.pkg.material.slots.reverse(); return true; }],
  ["网格体贴图坐标改一格", (m) => { const g = m.geometries.find((g: Any) => g.kind === "mesh" && g.pkg.uv); if (!g) return false; g.pkg.uv.at[0] += 1; return true; }],
  ["对称轴换", (m) => { const g = m.geometries.find((g: Any) => g.mirror); if (!g) return false; g.mirror = { ...g.mirror, axis: g.mirror.axis === "x" ? "y" : "x" }; return true; }],
  ["参考线换方向", (m) => { const g = m.geometries.find((g: Any) => g.pkg?.guides.lines.length); if (!g) return false; const l = g.pkg.guides.lines[0]; l.dir = [-l.dir[0] || 1, l.dir[1], l.dir[2]]; return true; }],
  ["贴图字节改一个", (m) => { const t = m.textures.find((t: Any) => !t.absent); if (!t) return false; t.bytes = t.bytes.slice(); t.bytes[t.bytes.length - 1] ^= 1; return true; }],
  ["排法宽度改", (m) => { const l = m.layouts.find((l: Any) => !l.absent); if (!l) return false; l.width += 1; return true; }],
  ["材质颜色改 1e-12", (m) => { if (!m.materials.length) return false; const c = m.materials[0].color; m.materials[0].color = [c[0], c[1], c[2] + 1e-12]; return true; }],
  ["设置改", (m) => { m.settings = { ...m.settings, absoluteGrid: !m.settings.absoluteGrid }; return true; }],
  ["桌面态改", (m) => { m.desk = { ...m.desk, menuTabs: { x: "y" } }; return true; }],
  ["缩略图丢了", (m) => { if (!m.thumbnail) return false; m.thumbnail = null; return true; }],
];

/** 包层面：直接改字节，decodeModel 必须抛。 */
type PkgMutation = [what: string, mutate: (pkg: Uint8Array) => Uint8Array];
const PKG_CASES: PkgMutation[] = [
  ["包里翻一个字节（CRC 要对不上）", (p) => { const q = p.slice(); q[Math.floor(q.length / 3)] ^= 0x40; return q; }],
  ["多塞一个不认识的文件", (p) => { const z = readZip(p); return writeZip([...[...z].map(([path, r]) => ({ path, data: r.data, store: r.method === 0 })), { path: "extra/unknown.bin", data: new Uint8Array([1, 2, 3]), store: false }]); }],
  ["缩略图改成压过的", (p) => { const z = readZip(p); return writeZip([...z].map(([path, r]) => ({ path, data: r.data, store: path === "thumbnail.jpg" ? false : r.method === 0 }))); }],
  ["清单丢了", (p) => { const z = readZip(p); return writeZip([...z].filter(([path]) => path !== "manifest.json").map(([path, r]) => ({ path, data: r.data, store: r.method === 0 }))); }],
];

interface Prepared { file: string; d: LegacyDoc; known: Record<string, number>; pkg: Uint8Array }
const prepared: Prepared[] = [];
for (const file of files) {
  try {
    const { doc: d } = readLegacy(new Uint8Array(fs.readFileSync(path.join(inDir, file))));
    const { model, notes } = convert(d, "selftest");
    prepared.push({ file, d, known: notes.known, pkg: encodeModel(model) });
  } catch (e) { console.log(`- ${file}：转不了（${(e as Error).message}），不拿它做自测`); }
}

let missed = 0, skipped = 0, caught = 0;
for (const [what, mutate] of MODEL_CASES) {
  let done = false;
  for (const p of prepared) {
    const m: Model = decodeModel(p.pkg);
    if (!mutate(m)) continue;
    const v = verify(p.d, m, p.known);
    if (v.diffs.length) { caught++; console.log(`✓ ${p.file} ${what} → ${v.diffs[0]}`); } else { missed++; console.log(`✗ ${p.file} ${what} → 没抓到`); }
    done = true; break;
  }
  if (!done) { skipped++; console.log(`- ${what}：给的文件里都没有这样东西，跳过`); }
}
const thumbFile = prepared.find((p) => readZip(p.pkg).has("thumbnail.jpg")) ?? prepared[0];
for (const [what, mutate] of PKG_CASES) {
  if (!thumbFile) break;
  try { decodeModel(mutate(thumbFile.pkg)); missed++; console.log(`✗ ${thumbFile.file} ${what} → 读回没报错`); }
  catch (e) { caught++; console.log(`✓ ${thumbFile.file} ${what} → ${(e as Error).message}`); }
}
console.log(`\n抓到 ${caught}，漏了 ${missed}，跳过 ${skipped}`);
if (missed) process.exit(1);
