// test/file-format-scale.ts —— 数据层 lib/file-format 的规模报数（第 2 集刀 3 第一段；第二段甲重报）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 施工单 ai-docs/20261117-episode2-base-workorder.md 第十六节「块和块之间的关系」最后一条 + 第八节第 4 条最后一行。只报数，不设死线，不算标准测试。
//
//   node test/file-format-scale.ts                  村庄、城各一份
//   node test/file-format-scale.ts --size=city
//
// 造的文件（合成的，不是真作品）：
//   村庄 = 1471 份小几何（每份 30 张四边形面，侦察报告里村庄平均一个零件约 30 面）、40 张图（每张 256 KB 不好压的字节）、40 个材质、
//          一个场景 1471 个部件（每个摆一份几何）。
//   城   = 3000 份小几何、40 张图、40 个材质、一个场景那一块 2 万个部件（200 个组 = 空的定义，场景里各摆一次；19800 个部件摆着几何，
//          在场景里或随机一个组里）。
//   刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：照契约第四稿换成定义 + 部件；几何的定义和组都住在场景那一块，所以部件只有一块，
//   和以前「一棵树」可比（以前组是树里的物体、物体挂在组下面；现在组是定义、组里的部件写着 in = 那个组）。
//   刀 5 丙：输出里的「树」都改叫存部件的块（施工单第四十五节）。
// 量的：
//   ① 全部存一次多久、多大；② 只打开（读清单 + common）读了多少；
//   ③ 把所有块的名单读一遍（scanUses）多久、读了多少字节，按存部件的块和几何分开（第二段甲起名单的数组排在每块最前面，只解开头）；
//   ④ 只改一份小几何再存：多久、重新编码了几块、原样抄了几块；
//   ⑤ 只改一个部件再存：存部件的块要重新编码，存盘时照读的时候那样解开、跑契约的自检（第二十节第 4 条）——这一遍的代价。
//   ⑥（第二段乙后一半，edited by Claude Opus 5.5 2026-11-17）存盘卡住多久：去处每写一段让出一次（像真的硬盘那样），量存盘期间
//      两次让出之间最长的一段（= 界面卡住的最长一下）和 save() 自己同步跑的那一截（编码 + 契约自检，第二十七节第 9 条要报的）。
//   ⑦ 只读地取存部件的块的一列：第一次取要把整块解开查一遍规矩（第二十八节），多读的字节和时间。

import { ContractError, NAMES_FIRST, ProjectFile, decodeTablesBlock, encodeTablesBlock, stampOfBytes } from "../lib/file-format/index.ts";
import type { Block } from "../lib/undo-tables/index.ts";
const encodeTablesBlockForScale = (p: Block): Uint8Array => encodeTablesBlock(p, { what: "scale" });
import { ZipReader, memorySink, memorySource, type ByteSink } from "../lib/binary-layout/index.ts";
import { nodeZipCodec } from "../tools/convert-legacy/node-zip-codec.ts";
import { geoBlock, guidSeq, handBack, makeGeometryBlock as meshPackage, opts, partsBlock, saveBytes } from "./file-format/kit.ts";

type Cartridge = ProjectFile;
async function openF(bytes: Uint8Array): Promise<ProjectFile> { const f = await ProjectFile.open(memorySource(bytes), opts({ devChecks: false })); f.unlock(); return f; }
const save = (c: ProjectFile) => saveBytes(c);
const nextTick = (): Promise<void> => new Promise((r) => (globalThis as unknown as { setImmediate(f: () => void): void }).setImmediate(r));

interface Spec { readonly name: string; readonly geos: number; readonly texs: number; readonly texBytes: number; readonly mats: number; readonly groups: number; readonly objs: number }
const VILLAGE: Spec = { name: "村庄", geos: 1471, texs: 40, texBytes: 256 << 10, mats: 40, groups: 0, objs: 1471 };
const CITY: Spec = { name: "城", geos: 3000, texs: 40, texBytes: 256 << 10, mats: 40, groups: 200, objs: 19800 };

function noise(n: number, seed: number): Uint8Array {
  const out = new Uint8Array(n);
  let x = (seed * 2654435761) >>> 0 || 1;
  for (let i = 0; i < n; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; out[i] = x & 255; }
  return out;
}
const ms = (t: number): string => `${t.toFixed(t < 10 ? 1 : 0)} ms`;
const kb = (n: number): string => (n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(2)} MB` : `${(n / 1024).toFixed(1)} KB`);
const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };

function build(sp: Spec): { c: Cartridge; scene: string; geos: string[] } {
  const mint = guidSeq(sp.geos);
  const c = ProjectFile.create(opts({ devChecks: false, mintGuid: mint }));
  const s = c.doc.begin({ name: "build" });
  const texs: string[] = [];
  for (let i = 0; i < sp.texs; i++) texs.push(c.addTexture(s, { value: "color", content: "photo", media_type: "image/png", ext: "png", bytes: noise(sp.texBytes, i + 1) }));
  const ent = c.table("common", "entity");
  const commonRow = new Map<string, number>();
  for (let r = 0; r < ent.end; r++) if (ent.alive(r)) commonRow.set(ent.guid(r), r);
  const mats: string[] = [];
  for (let i = 0; i < sp.mats; i++) {
    const g = mint();
    const e = ent.addRow(s, { guid: g, absent: 0 });
    c.table("common", "material").addRow(s, { entity: e, color: [0.5, 0.5, 0.5], color_texture: commonRow.get(texs[i % texs.length])! });
    mats.push(g);
  }
  // 刀 5 乙：场景 = 自成一块的空定义；几何的定义、组（空的定义）都住在场景那一块；部件全在这一块里
  const scene = c.addScene(s);
  const geos: string[] = [];
  for (let i = 0; i < sp.geos; i++) geos.push(c.addDefinition(s, { kind: "mesh", geometry: meshPackage(30, [mats[i % mats.length]], i + 1), livesIn: scene }));
  const groups: string[] = [];
  for (let i = 0; i < sp.groups; i++) groups.push(c.addDefinition(s, { kind: "empty", livesIn: scene }));
  const PB = partsBlock(scene);
  const te = c.table(PB, "entity"), rows = new Map<string, number>();
  const ref = (g: string): number => { let r = rows.get(g); if (r === undefined) { r = te.addRow(s, { guid: g, absent: 1 }); rows.set(g, r); } return r; };
  const partT = c.table(PB, "part"), posT = c.table(PB, "position"), rotT = c.table(PB, "rotation"), nameT = c.table(PB, "name");
  let k = 0;
  const add = (inDef: string, ofDef: string): void => {
    const e = te.addRow(s, { guid: mint(), absent: 0 });
    partT.addRow(s, { entity: e, in: ref(inDef), of: ref(ofDef) });
    posT.addRow(s, { entity: e, xyz: [(k * 7919) % 2_000_000 - 1_000_000, (k * 104729) % 2_000_000 - 1_000_000, (k % 50) * 1000] });
    if (k % 2 === 0) rotT.addRow(s, { entity: e, axis: [0, 0, 1], angle: (k * 37) % 179 + 0.5 });
    if (k % 3 === 0) nameT.addRow(s, { entity: e, text: `物件 ${k}` });
    k++;
  };
  for (const g of groups) add(scene, g);
  for (let i = 0; i < sp.objs; i++) add(groups.length && i % 5 !== 0 ? groups[(i * 31) % groups.length] : scene, geos[sp.objs === sp.geos ? i : (i * 7) % geos.length]);
  s.commit();
  return { c, scene, geos };
}

async function run(sp: Spec): Promise<void> {
  console.log(`\n── ${sp.name}：${sp.geos} 份几何、${sp.texs} 张图、存部件的那一块 ${sp.groups + sp.objs} 个部件 ──`);
  let t = performance.now();
  const { c, scene, geos } = build(sp);
  console.log(`造（一步落定，开发检查关）：${ms(performance.now() - t)}`);
  t = performance.now();
  const issues = c.check();
  console.log(`契约自检一次：${ms(performance.now() - t)}，${issues.length} 条`);
  if (issues.length) throw new ContractError(issues);

  // ① 全部存一次
  const saves: number[] = [];
  let b0 = new Uint8Array(0);
  for (let i = 0; i < 3; i++) { const f = i === 0 ? c : await openF(b0); t = performance.now(); b0 = (await save(f)).bytes; saves.push(performance.now() - t); }
  const zip = await ZipReader.open(memorySource(b0), nodeZipCodec);
  const blocks = (await openF(b0)).blocks();
  const sizes = (kind: string): { n: number; c: number; u: number } => {
    let n = 0, cs = 0, us = 0;
    for (const b of blocks) if (b.kind === kind) { const e = zip.info(b.path); n++; cs += e.compressedSize; us += e.size; }
    return { n, c: cs, u: us };
  };
  const tr = sizes("parts"), ge = sizes("geometry"), tx = sizes("texture"), co = sizes("common");
  console.log(`① 全部存一次（编码 + 压缩每一块 + common 和存部件的块的契约自检）：${ms(saves[0])}；整个工程文件 ${kb(b0.length)}`);
  console.log(`   打开后什么都不装再存（全部按段原样抄；没改过的块不看头、不解开，第三十三节）：${ms(saves[1])}、${ms(saves[2])}`);
  {
    // 同一份打开的文件、什么都不装，接连存两次（第三十三节第 8 条）：各多久、各读了多少（桌面条目先交回，不算进存盘）
    const f = await openF(b0);
    const wb = await handBack(f);
    const rows: string[] = [];
    for (let i = 0; i < 2; i++) {
      const s0 = f.readStats(); t = performance.now();
      await saveBytes(f, { workbench: wb });
      const dt = performance.now() - t, s1 = f.readStats();
      rows.push(`第${i ? "二" : "一"}次 ${ms(dt)}（读压过的 ${s1.compressedRead - s0.compressedRead} 字节、头 ${s1.directoryBytes - s0.directoryBytes} 字节、解开 ${s1.inflated - s0.inflated} 字节、按段抄 ${kb(s1.rawCopied - s0.rawCopied)}）`);
    }
    console.log(`   同一份文件什么都不装接连存两次：${rows.join("；")}`);
  }
  console.log(`   common ${kb(co.c)}（解开 ${kb(co.u)}）· 存部件的块 ${tr.n} 块 ${kb(tr.c)}（解开 ${kb(tr.u)}）· 几何 ${ge.n} 份 ${kb(ge.c)}（解开 ${kb(ge.u)}）· 图 ${tx.n} 张 ${kb(tx.c)}`);

  // ② 只打开
  t = performance.now();
  const c1 = await ProjectFile.open(memorySource(b0), opts({ devChecks: false }));
  const tOpen = performance.now() - t, st = c1.readStats();
  console.log(`② 只打开（清单 + common 整块，common 的规矩查一遍）：${ms(tOpen)}；读压过的 ${kb(st.compressedRead)}、解出 ${kb(st.inflated)}、目录 ${kb(st.directoryBytes)}`);

  // ③ 名单
  const runs: { ms: number; cr: number; inf: number; n: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const ci = await openF(b0);
    const r = await ci.scanUses();
    runs.push({ ms: r.ms, cr: r.compressedRead, inf: r.inflated, n: r.blocks });
  }
  const r0 = runs[0];
  console.log(`③ 名单读一遍（scanUses，${r0.n} 块，只解每块的开头）：中位 ${ms(median(runs.map((x) => x.ms)))}（5 次 ${runs.map((x) => x.ms.toFixed(0)).join(" / ")} ms）`);
  console.log(`   读压过的 ${kb(r0.cr)}、解出 ${kb(r0.inf)}；这几块整块是压过的 ${kb(tr.c + ge.c)}、解开 ${kb(tr.u + ge.u)}（解出的占 ${pct(r0.inf, tr.u + ge.u)}）`);
  // 只量存部件的块、只量几何各多少（把对方先装进来就不会再读）
  {
    const a = await openF(b0);
    for (const b of a.blocks()) if (b.kind === "geometry") await a.load(b.id);
    const rt = await a.scanUses();
    const g2 = await openF(b0);
    await g2.load(partsBlock(scene));
    const rg = await g2.scanUses();
    console.log(`   单量存部件的块：${ms(rt.ms)}（${rt.blocks} 块）读压过的 ${kb(rt.compressedRead)} / ${kb(tr.c)}、解出 ${kb(rt.inflated)} / ${kb(tr.u)}（${pct(rt.inflated, tr.u)}）`);
    console.log(`   单量几何：${ms(rg.ms)}（${rg.blocks} 块）读压过的 ${kb(rg.compressedRead)} / ${kb(ge.c)}、解出 ${kb(rg.inflated)} / ${kb(ge.u)}（${pct(rg.inflated, ge.u)}）`);
  }
  {
    const a = await openF(b0);
    const hdr = await a.directory(partsBlock(scene));
    const nameBytes = hdr.arrays.filter((x) => (NAMES_FIRST as readonly string[]).includes(x.name)).reduce((n, x) => n + x.bytes, 0);
    await a.load(partsBlock(scene));
    const te = a.table(partsBlock(scene), "entity"), ab = te.col("absent");
    let absent = 0, live = 0;
    for (let q = 0; q < te.end; q++) if (te.alive(q)) { if (ab[q]) absent++; else live++; }
    console.log(`   存部件的块里 ${live} 个部件（住在这里的实体）、${absent} 行占位；名单用的数组一共 ${kb(nameBytes)}（entity.guid 是每个实体都有一行，不只占位的），整块解开 ${kb(tr.u)}`);
  }
  {
    const a = await openF(b0);
    const hdr = await a.directory(partsBlock(scene));
    const names = hdr.arrays.map((x) => `${x.name}(${x.dtype})`);
    console.log(`   存部件的块里的数组顺序：${names.join("、")}`);
  }

  // ④ 只改一份小几何再存
  const res: { ms: number; enc: number; copied: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const a = await openF(b0);
    const g = geos[(i * 97) % geos.length];
    await a.load(geoBlock(g));
    const s = a.doc.begin({ name: "replace" });
    a.replaceGeometry(s, g, meshPackage(30, [], 9000 + i));
    s.commit();
    t = performance.now();
    const out = await save(a);
    res.push({ ms: performance.now() - t, enc: out.stats.encoded.length, copied: out.stats.copied.length });
  }
  console.log(`④ 只改一份小几何再存：${res.map((x) => ms(x.ms)).join(" / ")}；新写 ${res[0].enc} 块、原样抄 ${res[0].copied} 块`);

  // ⑤ 只改一个部件再存（存部件的块要重新编码 + 存盘时的契约自检）
  {
    const a = await openF(b0);
    await a.load(partsBlock(scene));
    const pos = a.table(partsBlock(scene), "position");
    let row = -1;
    for (let q = 0; q < pos.end; q++) if (pos.alive(q)) { row = q; break; }
    const times: number[] = [];
    let last = { enc: 0, copied: 0 };
    for (let i = 0; i < 3; i++) {
      const s = a.doc.begin({ name: "nudge" });
      pos.set(s, "xyz", row, [i + 1, 2, 3]);
      s.commit();
      t = performance.now();
      const out = await save(a);
      times.push(performance.now() - t);
      last = { enc: out.stats.encoded.length, copied: out.stats.copied.length };
    }
    // 分开量：这一块编码、压缩、解开（存盘时的契约自检先解开再查）；剩下的 ≈ 自检本身 + 写 zip
    const tree = a.doc.block(partsBlock(scene))!;
    t = performance.now();
    const enc = encodeTablesBlockForScale(tree);
    const tEnc = performance.now() - t;
    t = performance.now();
    nodeZipCodec.deflateRaw(enc);
    const tZip = performance.now() - t;
    t = performance.now();
    decodeTablesBlock(enc, "scale", stampOfBytes(enc), partsBlock(scene));
    const tDec = performance.now() - t;
    console.log(`⑤ 只改一个部件再存：${times.map(ms).join(" / ")}；重新编码 ${last.enc} 块、原样抄 ${last.copied}`);
    console.log(`   存部件的块（${kb(enc.length)}）编码 ${ms(tEnc)}、压缩 ${ms(tZip)}、为自检解开 ${ms(tDec)}；剩下的 ≈ 契约自检本身 + 写 zip`);

    // ⑥ 存盘卡住多久：去处每写一段让出一次；量 save() 同步那一截 + 两次让出之间最长的一段
    const s = a.doc.begin({ name: "nudge" });
    pos.set(s, "xyz", row, [9, 9, 9]);
    s.commit();
    const inner = memorySink();
    const yielding: ByteSink = { write: async (d) => { await inner.write(d); await nextTick(); } };
    let gapMax = 0, last2 = performance.now(), going = true;
    const watch = (async () => { while (going) { await nextTick(); const now = performance.now(); gapMax = Math.max(gapMax, now - last2); last2 = now; } })();
    const wb = new Map<string, Uint8Array | null>();
    t = performance.now();
    last2 = t;
    const p = a.save({ sink: yielding, workbench: wb });
    const tSync = performance.now() - t;
    await p;
    const tAll = performance.now() - t;
    going = false; await watch;
    console.log(`⑥ 存盘时界面卡住：save() 自己同步跑的一截（编码存部件的块 + 契约自检）${ms(tSync)}；整个存盘 ${ms(tAll)}、期间最长一下没让出 ${ms(gapMax)}`);
  }

  // ⑦ 只读地取存部件的块的一列：第一次取 = 整块解开查规矩
  {
    const a = await ProjectFile.open(memorySource(b0), opts({ devChecks: false }));
    const s0 = a.readStats();
    t = performance.now();
    await a.take(partsBlock(scene), ["position.xyz"]);
    const t1 = performance.now() - t, s1 = a.readStats();
    t = performance.now();
    await a.take(partsBlock(scene), ["position.xyz"]);
    const t2 = performance.now() - t;
    console.log(`⑦ 锁着只读地取存部件的块的一列：第一次 ${ms(t1)}（查规矩多解开 ${kb(s1.checkInflated - s0.checkInflated)}，这一列本身另算）；第二次 ${ms(t2)}；毛病 ${a.issues().length} 条`);
  }
}
function pct(a: number, b: number): string { return b ? `${((a / b) * 100).toFixed(1)}%` : "—"; }

const argv = (globalThis as unknown as { process: { argv: string[] } }).process.argv;
const size = argv.find((a) => a.startsWith("--size="))?.slice(7) ?? "both";
if (size === "village" || size === "both") await run(VILLAGE);
if (size === "city" || size === "both") await run(CITY);
