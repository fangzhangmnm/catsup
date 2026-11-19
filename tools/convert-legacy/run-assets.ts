// tools/convert-legacy/run-assets.ts —— 把一个文件夹里的老文件转成定义第三稿的写法，打开、展开，和老文件展开出来的对（筑基第一刀第 6 步）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 用法：node tools/convert-legacy/run-assets.ts <老文件的文件夹> <写到哪个文件夹>
// 对的是现成的 expandOld（老文件现行读法）：每个物体的路径、摆的定义、世界矩阵（差 < 1 µm / 1e-9）。转出来的写到第二个参数，不进仓。
import { readLegacy } from "./read-legacy.ts";
import { convert } from "./convert.ts";
import { expandOld } from "./expand.ts";
import { toAssets } from "./to-assets.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { ProjectFile } from "../../lib/file-format/index.ts";
import { memorySink, memorySource, ZipWriter } from "../../lib/binary-layout/index.ts";
import { AssetStore, MemorySlot, ZipFile, type JsonObject } from "../../lib/asset-pack/index.ts";
import { expand, summarize } from "../../lib/asset-graph/index.ts";

const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string): Uint8Array; writeFileSync(p: string, b: Uint8Array): void; mkdirSync(p: string, o: { recursive: boolean }): void };
const [dir, out] = (globalThis as unknown as { process: { argv: string[] } }).process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
type M = number[];
const mul = (a: M, b: M): M => { const o = new Array<number>(12); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o[4 * i + j] = a[4 * i] * b[j] + a[4 * i + 1] * b[4 + j] + a[4 * i + 2] * b[8 + j] + (j === 3 ? a[4 * i + 3] : 0); return o; };
const I: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
function matOf(t: JsonObject | undefined): M {
  const p = (t?.position as number[]) ?? [0, 0, 0], s = (t?.scale as number[]) ?? [1, 1, 1];
  let rm = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const ro = t?.rotation as { axis: number[]; angle: number } | undefined;
  if (ro) {
    const n = Math.hypot(...ro.axis), u = ro.axis.map((v) => v / n), th = (ro.angle * Math.PI) / 180, c = Math.cos(th), si = Math.sin(th), q = 1 - c;
    rm = [c + u[0] * u[0] * q, u[0] * u[1] * q - u[2] * si, u[0] * u[2] * q + u[1] * si, u[1] * u[0] * q + u[2] * si, c + u[1] * u[1] * q, u[1] * u[2] * q - u[0] * si, u[2] * u[0] * q - u[1] * si, u[2] * u[1] * q + u[0] * si, c + u[2] * u[2] * q];
  }
  return [0, 1, 2].flatMap((i) => [rm[3 * i] * s[0], rm[3 * i + 1] * s[1], rm[3 * i + 2] * s[2], p[i]]);
}
let n = 0, okCount = 0, guideCount = 0;
for (const name of fs.readdirSync(dir).filter((x) => /\.(glb|catsup)$/.test(x)).sort()) {
  n++;
  try {
    const { doc } = readLegacy(fs.readFileSync(`${dir}/${name}`));
    const c = await convert(doc, "convert");
    const f = await ProjectFile.open(memorySource(c.bytes), { codec: nodeZipCodec, savedBy: "convert", devChecks: true });
    f.unlock(); await f.loadAll();
    const { files, notes, scenes } = await toAssets(f, "CatsUp convert", (g) => `c-${g.slice(0, 8)}`);
    const sink = memorySink(), w = new ZipWriter(sink, nodeZipCodec);
    for (const p of [...files.keys()].sort()) await w.add(p, files.get(p)!, false);
    await w.finish();
    const bytes = sink.bytes();
    fs.writeFileSync(`${out}/${name.replace(/\.(glb|catsup)$/, "")}.catsup`, bytes);
    let k = 0;
    const slot = new MemorySlot(bytes);
    const s = await AssetStore.open(await ZipFile.open(slot, nodeZipCodec), { mint: () => `x${k++}`, summarize, writtenBy: "check" });
    const probs = s.problems();
    let geoBad = 0;
    for (const a of s.all()) if (a.hasGeometry) { const g = await s.loadGeometry(a.guid); if (!g.ok) { geoBad++; if (geoBad < 3) console.log("   geo", a.guid, g.detail); } }
    // 展开对拍
    const old = expandOld(doc).objects;
    const ex = await expand(s, scenes[0]);
    const worlds: M[] = [];
    const diffs: string[] = [];
    ex.objects.forEach((o, i) => {
      if (o.parent < 0) { worlds.push(I); return; }
      const parentDef = ex.objects[o.parent].of!;
      const parts = s.property(parentDef, "parts") as JsonObject[];
      const item = parts.find((x) => x.guid === o.path[o.path.length - 1])!;
      worlds.push(mul(worlds[o.parent], matOf((item.override as JsonObject).transform as JsonObject | undefined)));
      if (o.status !== "ok") diffs.push(`${o.path.join("/")}: ${o.status}`);
      void i;
    });
    if (ex.objects.length !== old.length) diffs.push(`objects ${ex.objects.length} vs old ${old.length}`);
    else {
      const byPath = new Map(ex.objects.map((o, i) => [o.path.join("/"), i]));
      for (const a of old) {
        const i = byPath.get(a.path);
        if (i === undefined) { diffs.push(`missing ${a.path}`); continue; }
        if (a.def !== ex.objects[i].of) diffs.push(`${a.path}: ${ex.objects[i].of} vs ${a.def}`);
        const d = Math.max(...a.world.map((v, j) => Math.abs(v - worlds[i][j])));
        if (d > 1e-6) diffs.push(`${a.path}: world differs by ${d}`);
      }
    }
    // 不改再存一次：什么都不写，文件不换（补刀第 7 条）
    const re = await s.save();
    if (re.written.length || slot.value !== bytes) diffs.push(`resave rewrote ${re.written.length} asset(s)`);
    // 参考线成了 geometry 里的图元；贴图写着用 corner.uv
    for (const a of s.all()) if (a.type === "textures") { await s.load(a.guid); if (s.property(a.guid, "uv") !== "corner.uv") diffs.push(`texture ${a.guid} uv is ${s.property(a.guid, "uv")}`); }
    for (const a of s.all()) if (a.type === "definitions") { await s.loadGeometry(a.guid); if (s.columnsOf(a.guid, "corner").includes("corner.uv_at")) diffs.push(`${a.guid} still has corner.uv_at`); guideCount += s.count(a.guid, "guide_line"); }
    const ok = diffs.length === 0 && geoBad === 0 && scenes.length === 1;
    if (ok) okCount++;
    console.log(`${ok ? "✓" : "✗"} ${name}: ${s.all().length} assets, ${ex.objects.length} objects, problems ${probs.length}, geometry unreadable ${geoBad}, scenes ${scenes.length}${diffs.length ? `, diffs ${diffs.length}: ${diffs.slice(0, 3).join("; ")}` : ""}${notes.length ? `\n   notes: ${[...new Set(notes)].slice(0, 4).join(" | ")}` : ""}`);
    for (const p of probs.slice(0, 3)) console.log("   problem", p.guid, p.what);
  } catch (e) { console.log(`✗ ${name}: ${(e as Error).message}`); }
}
console.log(`${okCount} / ${n} ok; guide_line elements ${guideCount}`);
