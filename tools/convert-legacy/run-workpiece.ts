// tools/convert-legacy/run-workpiece.ts —— 把一个文件夹里的老文件转成第六稿的工件（第四刀施工单第三节第 2、8 条），只报数。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第二段）
// 用法：node tools/convert-legacy/run-workpiece.ts <老文件的文件夹> [写到哪个文件夹]
// 每一份：老文件 →（run.ts 那一段：readLegacy + convert）契约 5 号 →（to-workpiece.ts）工件 → encode。
// 查：inspect 没有问题、open 得开、encode → open → encode 字节不变、同一份转两次字节一样；物体和几何对 expandOld（tools/convert-legacy/expand.ts）。
// 第二个参数给了才写 zip（不进仓）。不出声，不开浏览器。
import { readLegacy } from "./read-legacy.ts";
import { convert } from "./convert.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { toWorkpiece } from "./to-workpiece.ts";
import { ProjectFile } from "../../lib/file-format/index.ts";
import { memorySink, memorySource, ZipWriter } from "../../lib/binary-layout/index.ts";
import { encode, freeze, inspect, open, type Sources } from "../../lib/workpiece/index.ts";

const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string): Uint8Array; writeFileSync(p: string, b: Uint8Array): void; mkdirSync(p: string, o: { recursive: boolean }): void };
/** 确定的戳和时刻：同一份转两次一样。 */
export const convertSources = (): Sources => { let n = 0; return { mintEtag: () => `c${++n}`, now: () => "2026-11-20T00:00:00Z" }; };

export async function legacyToProject(bytes: Uint8Array): Promise<{ doc: ReturnType<typeof readLegacy>["doc"]; f: ProjectFile }> {
  const { doc } = readLegacy(bytes);
  const c = await convert(doc, "convert");
  const f = await ProjectFile.open(memorySource(c.bytes), { codec: nodeZipCodec, savedBy: "convert", devChecks: true });
  f.unlock(); await f.loadAll();
  return { doc, f };
}
export const sameFiles = (a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null => {
  if (a.size !== b.size) return `${a.size} vs ${b.size} files`;
  for (const [k, v] of a) { const w = b.get(k); if (!w || w.length !== v.length || v.some((x, i) => x !== w[i])) return k; }
  return null;
};

const argv = (globalThis as unknown as { process: { argv: string[] } }).process.argv;
if (argv[1] && /run-workpiece\.ts$/.test(argv[1])) {
  const [dir, out] = argv.slice(2);
  if (out) fs.mkdirSync(out, { recursive: true });
  let n = 0, ok = 0;
  const skipped: string[] = [];
  for (const name of fs.readdirSync(dir).filter((x) => /\.(glb|catsup)$/.test(x)).sort()) {
    n++;
    try {
      const bytes = fs.readFileSync(`${dir}/${name}`);
      const { doc, f } = await legacyToProject(bytes);
      const r = await toWorkpiece(f, { sources: convertSources(), writtenBy: "CatsUp convert" });
      const why: string[] = [];
      const ins = inspect(r.files, { sources: convertSources() });
      if (ins.ambiguous.length || ins.droppable.length) why.push(`inspect: ${[...ins.ambiguous, ...ins.droppable].slice(0, 2).map((p) => `${p.at} ${p.reason}`).join("; ")}`);
      const again = await encode(freeze(open(r.files, [], { sources: convertSources() }), { writtenBy: "CatsUp convert" }));
      const d1 = sameFiles(again, r.files); if (d1) why.push(`encode → open → encode differs at ${d1}`);
      const r2 = await toWorkpiece((await legacyToProject(bytes)).f, { sources: convertSources(), writtenBy: "CatsUp convert" });
      const d2 = sameFiles(r2.files, r.files); if (d2) why.push(`converted twice differs at ${d2}`);
      void doc;
      if (out) {
        const sink = memorySink(), w = new ZipWriter(sink, nodeZipCodec);
        for (const p of [...r.files.keys()].sort()) await w.add(p, r.files.get(p)!, false);
        await w.finish();
        fs.writeFileSync(`${out}/${name.replace(/\.(glb|catsup)$/, "")}.catsup`, sink.bytes());
      }
      if (!why.length) ok++;
      console.log(`${why.length ? "✗" : "✓"} ${name}: ${r.files.size} files, ${[...r.wp.assets()].length} assets, scenes ${r.scenes.length}${r.notes.length ? `, notes: ${[...new Set(r.notes)].slice(0, 3).join(" | ")}` : ""}${why.length ? ` — ${why.join(" | ")}` : ""}`);
    } catch (e) { skipped.push(name); console.log(`✗ ${name}: skipped — ${(e as Error).message}`); }
  }
  console.log(`${ok} / ${n} ok; skipped ${skipped.length}${skipped.length ? `: ${skipped.join(", ")}` : ""}`);
}
