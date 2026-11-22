// tools/convert-legacy/freeze-fixtures.ts —— 把测试用的老样本转成工件、冻进 test/fixtures/workpiece-frozen/（大刀第零刀第 2 条：删转换工具之前先冻）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第零刀）。这个文件跟着转换工具一起删；以后要再转 = 检出冻数据那个提交，在仓根跑
//   node tools/convert-legacy/freeze-fixtures.ts
// 每份样本两个文件：
//   <名>.zip  = 转出来的工件，工件自己的 encode 写的那几份文件原样进一个 zip（戳和时刻用 convertSources() 那一份确定的，written_by = "t"，和原来的测试一样）
//   <名>.json = mints：老读法读这份 .glb 时现铸的 GUID（按顺序；测试里 replayMints 放回去，读出来的老文档和转换工具那份身份一样）
//               root：老文档的根定义；scenes：转换工具认出的场景；objects：expandOld 的物体表（标准答案）
// 转不出来的（legacyToProject / toWorkpiece 抛的）照旧没有，名单打在最后。
import crypto from "node:crypto";
import fs from "node:fs";
import { readCatsup } from "../../src/format/read.ts";
import { recordMints, replayMints, type Guid } from "../../src/identity/guid.ts";
import { ZipWriter, memorySink } from "../../lib/binary-layout/index.ts";
import { mintFrom } from "./mint.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { convertSources, legacyToProject } from "./run-workpiece.ts";
import { toWorkpiece } from "./to-workpiece.ts";
import { expandOld } from "./expand.ts";

const DIRS = ["v1", "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0"];
const OUT = "test/fixtures/workpiece-frozen";

/** 和 read-legacy.ts 同一个算法：数出要铸几个，按「文件字节的 sha256 + 第几个」算出来。 */
function mintsOf(bytes: Uint8Array): Guid[] {
  let n = -1;
  recordMints(() => readCatsup(bytes), (m: Guid[]) => { n = m.length; });
  const seed = crypto.createHash("sha256").update(bytes).digest("hex");
  return Array.from({ length: n }, (_, i) => mintFrom(`${seed}#${i}`, "reader mint"));
}

const skipped: string[] = [];
let total = 0;
for (const dir of DIRS) {
  fs.mkdirSync(`${OUT}/${dir}`, { recursive: true });
  for (const name of fs.readdirSync(`test/fixtures/format/${dir}`).filter((x) => /\.glb$/.test(x)).sort()) {
    const bytes = new Uint8Array(fs.readFileSync(`test/fixtures/format/${dir}/${name}`));
    let r, doc;
    try { const x = await legacyToProject(bytes); doc = x.doc; r = await toWorkpiece(x.f, { sources: convertSources(), writtenBy: "t" }); }
    catch (e) { skipped.push(`${dir}/${name}: ${String(e).slice(0, 120)}`); continue; }
    // 开着开发检查再转一次：结果要一样（原来有三个测试是开着转的）
    const x2 = await legacyToProject(bytes), r2 = await toWorkpiece(x2.f, { sources: convertSources(), writtenBy: "t", devChecks: true });
    const same = (a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>) => a.size === b.size && [...a].every(([k, v]) => { const w = b.get(k); return !!w && w.length === v.length && w.every((y, i) => y === v[i]); });
    if (!same(r.files, r2.files)) throw new Error(`${dir}/${name}: devChecks changes the output`);
    const mints = mintsOf(bytes);
    const replayed = replayMints(mints, () => readCatsup(bytes));
    if (JSON.stringify(replayed.definitions.map((d) => d.guid)) !== JSON.stringify(doc.definitions.map((d) => d.guid))) throw new Error(`${dir}/${name}: replayed GUIDs differ`);
    const sink = memorySink(), w = new ZipWriter(sink, nodeZipCodec);
    for (const p of [...r.files.keys()].sort()) await w.add(p, r.files.get(p)!, false);
    await w.finish();
    const stem = name.replace(/\.glb$/, "");
    fs.writeFileSync(`${OUT}/${dir}/${stem}.zip`, sink.bytes());
    const answer = { mints, root: doc.definitions[doc.rootIndex].guid, scenes: r.scenes, objects: expandOld(doc).objects };
    fs.writeFileSync(`${OUT}/${dir}/${stem}.json`, JSON.stringify(answer) + "\n");
    total++;
  }
}
console.log(`frozen ${total}; skipped ${skipped.length}`);
for (const s of skipped) console.log(`  skipped ${s}`);
