// 现状测量：每个样本 硬表面 → 自由建模 → 硬表面，中间什么都不改。
import { SAMPLES, FLAT, SLANT, K } from "./samples.ts";
import { sigOf, diff } from "./sig.ts";
import { brepToMesh, meshToBrep } from "../snap/src/scene/kinds.ts";
import { edgeMarkReader, SOFT } from "../snap/src/mesh/reserved-columns.ts";
const verbose = process.argv.includes("-v");
for (const [mapName, M] of [["平放", FLAT], ["斜放", SLANT]] as const) {
  console.log(`\n===== ${mapName} =====`);
  for (const smp of SAMPLES) {
    let line = `${smp.name}: `;
    try {
      const s = smp.build(M), k = K(s), before = sigOf(k);
      line += `面 ${before.nFaces}（洞 ${before.holes}，外环有点走两次的面 ${before.repeats}）边 ${before.edges.length} → `;
      let mesh;
      try { mesh = brepToMesh(s.brep(s.root)); } catch (e) { console.log(line + `出去报错：${(e as Error).message}`); continue; }
      const m = mesh.kernel, hist = new Map<number, number>(); for (const f of m.faces()) { const n = (m as unknown as { faceLen: Int32Array }).faceLen[f]; hist.set(n, (hist.get(n) ?? 0) + 1); }
      const soft = edgeMarkReader(m, SOFT); let nSoft = 0; for (const e of m.edges()) if (soft(e)) nSoft++;
      line += `出去 ${m.faces().length} 张（${[...hist].sort((a, b) => a[0] - b[0]).map(([n, c]) => `${n} 边形×${c}`).join("，")}；软边 ${nSoft}）→ `;
      let back;
      try { back = meshToBrep(mesh, 20); } catch (e) { console.log(line + `回来报错：${(e as Error).message}`); continue; }
      const after = sigOf(back.kernel), df = diff(before.faces, after.faces), de = diff(before.edges, after.edges);
      const same = !df.gone.length && !df.came.length && !de.gone.length && !de.came.length;
      console.log(line + `回来 面 ${after.nFaces}（洞 ${after.holes}）边 ${after.edges.length}：${same ? "一样" : `不一样——面少 ${df.gone.length} 多 ${df.came.length}，边少 ${de.gone.length} 多 ${de.came.length}`}`);
      if (!same && verbose) { for (const x of df.gone) console.log("    面没了:", x); for (const x of df.came) console.log("    面多了:", x); for (const x of de.gone) console.log("    边没了:", x); for (const x of de.came) console.log("    边多了:", x); }
    } catch (e) { console.log(line + `搭样本报错：${(e as Error).message}`); }
  }
}
