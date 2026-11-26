// scripts/kernel-bridge-measure.mts —— 大刀第二十九刀第 4 节：一万张面、十万张面的方格网，读进老内核一趟、写回一趟（改一个点 / 改全部点）、落定一趟多少。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十九刀）。跑法：node --experimental-strip-types scripts/kernel-bridge-measure.mts
// 「每条命令都从表重读一遍内核」这种做法的底价。每格量 5 次取中位数（毫秒）；落定 = 手势 commit（规矩 index 在这里查）。
import { create } from "../lib/catsup-file/index.ts";
import type { ColumnInit } from "../lib/undo/index.ts";
import { loadKernel, writeBack } from "../src/freeform/kernel-bridge.ts";
import { gid, opts } from "../test/catsup-file-kit.ts";

const G = gid(1);
const ix = (name: string, of: string, data: ArrayLike<number>, width = 1): ColumnInit => ({ spec: { name, type: "index", of, width, optional: true }, data, has: new Uint8Array(data.length / width).fill(1) });
function grid(n: number) {
  const f = create(opts(), { conventions: { unit: "m" }, writtenBy: "kernel-bridge-measure" }), aw = f.workpiece, m = n + 1;
  const pos = new Float64Array(3 * m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const p = j * m + i; pos[3 * p] = i * 1e4; pos[3 * p + 1] = j * 1e4; }
  const nF = n * n, cp = new Int32Array(4 * nF), cf = new Int32Array(4 * nF), cn = new Int32Array(4 * nF), fc = new Int32Array(nF);
  const ep: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const f0 = j * n + i, c0 = 4 * f0, a = j * m + i, ring = [a, a + 1, a + 1 + m, a + m];
    fc[f0] = c0;
    for (let k = 0; k < 4; k++) { cp[c0 + k] = ring[k]; cf[c0 + k] = f0; cn[c0 + k] = c0 + ((k + 1) % 4); }
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const p = j * m + i; if (i < n) ep.push(p, p + 1); if (j < n) ep.push(p, p + m); }
  const x = aw.gestures.begin({ label: "造", direct: true });
  aw.writer.add(x.pass, G, "definitions", { name: "grid" });
  aw.writer.addTable(x.pass, G, "point", m * m, [{ spec: { name: "position", type: "f64", width: 3 }, data: pos }]);
  aw.writer.addTable(x.pass, G, "corner", 4 * nF, [ix("point", "point", cp), ix("face", "face", cf), ix("next", "corner", cn)]);
  aw.writer.addTable(x.pass, G, "face", nF, [ix("corner", "corner", fc)]);
  aw.writer.addTable(x.pass, G, "edge", ep.length / 2, [ix("point", "point", ep, 2)]);
  aw.writer.setTableNote(x.pass, G, "unit.point.position", "1e-6 m");
  x.commit();
  return aw;
}
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const ms = (t0: number) => performance.now() - t0;
for (const n of [100, 316]) {
  const aw = grid(n), out: Record<string, number[]> = { load: [], "writeBack 改一个点": [], "落定 改一个点": [], "writeBack 改全部点": [], "落定 改全部点": [] };
  for (let rep = 0; rep < 5; rep++) {
    for (const all of [false, true]) {
      let t0 = performance.now();
      const r = loadKernel(aw.reader, G);
      if (!all) out.load.push(ms(t0));
      if (r.kind !== "loaded") throw new Error(r.detail);
      const k = r.work.kernel, vs = all ? k.verts() : [k.verts()[0]];
      for (const v of vs) k.pos[3 * v + 2] += 0.001 * (rep + 1);
      const x = aw.gestures.begin({ label: "写回", direct: true });
      t0 = performance.now(); writeBack(aw.writer, x.pass, G, r.work); out[`writeBack ${all ? "改全部点" : "改一个点"}`].push(ms(t0));
      t0 = performance.now(); x.commit(); out[`落定 ${all ? "改全部点" : "改一个点"}`].push(ms(t0));
    }
  }
  const t = aw.reader.table(G, "face")!;
  console.log(`${t.end} 张面（${aw.reader.table(G, "point")!.end} 个点、${aw.reader.table(G, "corner")!.end} 个角、${aw.reader.table(G, "edge")!.end} 条边）：` +
    Object.entries(out).map(([k, v]) => `${k} ${med(v).toFixed(1)}（${Math.min(...v).toFixed(1)}–${Math.max(...v).toFixed(1)}）`).join("；"));
}
